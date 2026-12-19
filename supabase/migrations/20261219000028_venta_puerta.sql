-- =============================================================
-- 0028 · Venta de entradas en la puerta (rol Puerta o admin).
--   Crea el pedido ya pagado (canal 'puerta'), con las entradas activas
--   e ingresadas (la persona entra en ese momento) y su número de sorteo.
--   No manda mails (para no gastar el cupo de Gmail el día del festival).
-- =============================================================

-- Tipos que se pueden vender en la puerta (activos), con su precio.
create or replace function public.puerta_tipos()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.tiene_rol('puerta') then raise exception 'No tenés permiso.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nombre', t.nombre, 'precio', t.precio,
            'cobra_otra', t.pago_alias is not null,
            'restantes', case when t.cupo is null then null else greatest(t.cupo - public.ocupadas_tipo(t.id), 0) end) order by t.orden)
          from public.tipos_entrada t where t.activo), '[]'::jsonb);
end; $$;

create or replace function public.vender_en_puerta(
  p_tipo uuid, p_cantidad int, p_metodo public.metodo_pago,
  p_nombre text default null, p_whatsapp text default null, p_codigo text default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_tipo public.tipos_entrada; v_pedido public.pedidos; v_cod public.codigos_descuento;
  v_total int; v_desc int := 0; v_quien text; i int;
begin
  if not public.tiene_rol('puerta') then raise exception 'No tenés permiso.' using errcode = '42501'; end if;
  if coalesce(p_cantidad, 0) < 1 or p_cantidad > 10 then raise exception 'Cantidad entre 1 y 10.' using errcode = 'P0001'; end if;

  select * into v_tipo from public.tipos_entrada where id = p_tipo and activo for update;
  if not found then raise exception 'Ese tipo de entrada no está disponible.' using errcode = 'P0001'; end if;
  if v_tipo.cupo is not null and public.ocupadas_tipo(v_tipo.id) + p_cantidad > v_tipo.cupo then
    raise exception 'No quedan suficientes lugares para "%".', v_tipo.nombre using errcode = 'P0001';
  end if;

  v_total := v_tipo.precio * p_cantidad;
  if nullif(trim(coalesce(p_codigo, '')), '') is not null then
    if v_tipo.pago_alias is not null then
      raise exception 'Los códigos de comunidad no aplican a esta entrada.' using errcode = 'P0001';
    end if;
    select * into v_cod from public.codigos_descuento where upper(codigo) = upper(trim(p_codigo)) and activo;
    if not found then raise exception 'Ese código no existe o no está activo.' using errcode = 'P0001'; end if;
    v_desc := least(p_cantidad * round(v_tipo.precio * v_cod.pct / 100)::int, v_total);
    v_total := v_total - v_desc;
  end if;

  select coalesce(nullif(p.nombre, ''), p.email) into v_quien from public.perfiles p where p.user_id = auth.uid();

  insert into public.pedidos (tipo, nombre, whatsapp, total, metodo_pago, canal, estado, vence_at,
                              validado_por, validado_at, codigo_descuento_id, descuento, descuento_entrada, notas)
  values ('entrada', coalesce(nullif(trim(coalesce(p_nombre, '')), ''), 'Venta en puerta'),
          nullif(trim(coalesce(p_whatsapp, '')), ''), v_total, p_metodo, 'puerta', 'pagado', null,
          auth.uid(), now(), v_cod.id, v_desc, upper(v_cod.codigo), 'Vendida en puerta por ' || coalesce(v_quien, '—'))
  returning * into v_pedido;

  insert into public.pedido_items (pedido_id, item_tipo, item_id, nombre, cantidad, precio_unit)
  values (v_pedido.id, 'tipo_entrada', v_tipo.id, v_tipo.nombre, p_cantidad, v_tipo.precio);

  for i in 1..p_cantidad loop
    insert into public.entradas (pedido_id, tipo_entrada_id, titular_nombre, activa, ingreso_at, ingreso_por)
    values (v_pedido.id, v_tipo.id, v_pedido.nombre, true, now(), coalesce(v_quien, 'Puerta'));
  end loop;

  return jsonb_build_object('codigo', v_pedido.codigo, 'total', v_total, 'descuento', v_desc, 'metodo', p_metodo,
    'entradas', (select jsonb_agg(jsonb_build_object('numero', e.numero, 'token', e.token, 'codigo_corto', e.codigo_corto) order by e.numero)
                 from public.entradas e where e.pedido_id = v_pedido.id));
end; $$;

-- Las ventas de puerta no mandan mails (la persona ya está adentro).
create or replace function public.t_notif_pedido()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v public.pedidos; v_evento text;
begin
  select * into v from public.pedidos where id = new.id;
  if not found then return null; end if;
  if v.canal = 'puerta' then return null; end if;
  v_evento := case when tg_op = 'INSERT' then 'pedido_nuevo' else 'pedido_' || v.estado::text end;
  if v_evento not in ('pedido_nuevo', 'pedido_comprobante_enviado', 'pedido_pagado', 'pedido_rechazado') then
    return null;
  end if;
  perform public.notificar(v_evento, public.ver_pedido(v.token) || jsonb_build_object(
    'email', v.email, 'whatsapp', v.whatsapp, 'instagram', v.instagram, 'canal', v.canal,
    'regalo_mensaje', v.regalo_mensaje));
  return null;
end; $$;

revoke execute on function public.puerta_tipos() from public, anon;
revoke execute on function public.vender_en_puerta(uuid, int, public.metodo_pago, text, text, text) from public, anon;
grant execute on function public.puerta_tipos() to authenticated;
grant execute on function public.vender_en_puerta(uuid, int, public.metodo_pago, text, text, text) to authenticated;
