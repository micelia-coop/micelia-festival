-- =============================================================
-- 0022 · Beneficio de la entrada en la Bolsa Celestial
--   - Entrada comprada con código de comunidad: lo pagado es 100% canjeable en la bolsa.
--   - Cualquier otra entrada (general, o en la puerta): % de descuento (config bolsa.descuento_entrada_pct, ej. 10).
--   Una entrada = un beneficio en una bolsa, una sola vez.
-- =============================================================

-- {"tipo": "canje", "monto": 6555}  ó  {"tipo": "pct", "pct": 10}  ó  null si no aplica
create or replace function public.beneficio_bolsa(p_entrada uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r record; v_pct numeric;
begin
  select en.id, t.descuento_bolsa, i.precio_unit, c.pct as pct_codigo, p.codigo_descuento_id
  into r
  from public.entradas en
  join public.tipos_entrada t on t.id = en.tipo_entrada_id
  join public.pedidos p on p.id = en.pedido_id
  left join public.pedido_items i on i.pedido_id = p.id and i.item_id = en.tipo_entrada_id and i.item_tipo = 'tipo_entrada'
  left join public.codigos_descuento c on c.id = p.codigo_descuento_id
  where en.id = p_entrada;
  if not found or not r.descuento_bolsa then return null; end if;
  if r.codigo_descuento_id is not null and r.precio_unit is not null then
    return jsonb_build_object('tipo', 'canje', 'monto', r.precio_unit - round(r.precio_unit * coalesce(r.pct_codigo, 0) / 100)::int);
  end if;
  v_pct := nullif(public.cfg('bolsa')->>'descuento_entrada_pct', '')::numeric;
  if v_pct is null or v_pct <= 0 then return null; end if;
  return jsonb_build_object('tipo', 'pct', 'pct', v_pct);
end; $$;

create or replace function public.monto_beneficio_bolsa(p_ben jsonb, p_precio int)
returns int language sql immutable set search_path = '' as $$
  select case when p_ben->>'tipo' = 'canje' then least((p_ben->>'monto')::int, p_precio)
              when p_ben->>'tipo' = 'pct' then round(p_precio * (p_ben->>'pct')::numeric / 100)::int
              else 0 end;
$$;

create or replace function public.verificar_codigo_descuento(p_codigo text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare e record; v_ben jsonb;
begin
  select en.id, en.activa, t.descuento_bolsa, p.estado into e
  from public.entradas en
  join public.tipos_entrada t on t.id = en.tipo_entrada_id
  join public.pedidos p on p.id = en.pedido_id
  where upper(en.codigo_corto) = upper(trim(coalesce(p_codigo, '')));
  if not found then
    return jsonb_build_object('ok', false, 'mensaje', 'No encontramos ese código de entrada. Revisalo (es el MIC-XXXX que está debajo del QR).');
  end if;
  if not e.descuento_bolsa then
    return jsonb_build_object('ok', false, 'mensaje', 'Esta entrada no tiene beneficio en la bolsa.');
  end if;
  if not e.activa or e.estado <> 'pagado' then
    return jsonb_build_object('ok', false, 'mensaje', 'Esa entrada todavía no está pagada.');
  end if;
  if public.entrada_descuento_usado(e.id) then
    return jsonb_build_object('ok', false, 'mensaje', 'Esa entrada ya usó su beneficio en la bolsa.');
  end if;
  v_ben := public.beneficio_bolsa(e.id);
  if v_ben is null then
    return jsonb_build_object('ok', false, 'mensaje', 'Por ahora no hay beneficio con esta entrada.');
  end if;
  return v_ben || jsonb_build_object('ok', true, 'mensaje',
    case when v_ben->>'tipo' = 'canje' then format('¡Listo! Tu entrada es 100%% canjeable: se descuentan $%s.', replace(to_char((v_ben->>'monto')::int, 'FM999,999,999'), ',', '.'))
         else format('¡Listo! %s%% de descuento en la bolsa.', trim(to_char((v_ben->>'pct')::numeric, 'FM999D##'))) end);
end; $$;

drop function if exists public.crear_pedido_bolsa(text, text, text, public.metodo_pago, uuid, int, jsonb, boolean, text, text, public.entrega_tipo, text, text);

create or replace function public.crear_pedido_bolsa(
  p_nombre text, p_email text, p_whatsapp text, p_metodo public.metodo_pago,
  p_bolsa_id uuid, p_cantidad int, p_extras jsonb,
  p_es_regalo boolean, p_regalo_para text, p_regalo_mensaje text, p_entrega public.entrega_tipo,
  p_instagram text default null, p_codigo_entrada text default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_pedido public.pedidos;
  v_bolsa public.bolsas;
  v_prod record;
  v_extra jsonb;
  v_cant int;
  v_total int := 0;
  v_desc jsonb;
  v_entrada_id uuid;
  v_monto int;
begin
  if coalesce((public.cfg('ventas')->>'bolsas_abiertas')::boolean, true) is not true then
    raise exception 'La venta de bolsas está cerrada por ahora.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_nombre, ''))) < 2 then
    raise exception 'Falta tu nombre.' using errcode = 'P0001';
  end if;
  if length(regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g')) < 8 then
    raise exception 'Revisá tu número de WhatsApp.' using errcode = 'P0001';
  end if;
  if p_entrega is null then
    raise exception 'Elegí dónde retirar la bolsa.' using errcode = 'P0001';
  end if;
  if coalesce(p_cantidad, 0) not between 1 and 10 then
    raise exception 'Cantidad de bolsas no válida.' using errcode = 'P0001';
  end if;

  select * into v_bolsa from public.bolsas where id = p_bolsa_id and activo;
  if not found then
    raise exception 'Esa bolsa no está disponible.' using errcode = 'P0001';
  end if;

  insert into public.pedidos (tipo, nombre, email, whatsapp, instagram, total, metodo_pago, canal, estado, vence_at,
                              es_regalo, regalo_para, regalo_mensaje, entrega)
  values ('bolsa', trim(p_nombre), nullif(trim(coalesce(p_email, '')), ''), trim(p_whatsapp), public.limpiar_ig(p_instagram), 0,
          p_metodo, 'online', 'pendiente', now() + interval '48 hours',
          coalesce(p_es_regalo, false),
          case when p_es_regalo then nullif(trim(coalesce(p_regalo_para, '')), '') end,
          case when p_es_regalo then nullif(trim(coalesce(p_regalo_mensaje, '')), '') end,
          p_entrega)
  returning * into v_pedido;

  insert into public.pedido_items (pedido_id, item_tipo, item_id, nombre, cantidad, precio_unit)
  values (v_pedido.id, 'bolsa', v_bolsa.id, v_bolsa.nombre, p_cantidad, v_bolsa.precio_base);
  v_total := p_cantidad * v_bolsa.precio_base;

  for v_extra in select * from jsonb_array_elements(coalesce(p_extras, '[]'::jsonb)) loop
    v_cant := coalesce((v_extra->>'cantidad')::int, 0);
    if v_cant <= 0 then continue; end if;
    if v_cant > 20 then
      raise exception 'Cantidad de extras no válida.' using errcode = 'P0001';
    end if;

    select p.id, p.nombre, p.precio, p.marca_id into v_prod
    from public.productos p join public.marcas m on m.id = p.marca_id
    where p.id = (v_extra->>'producto_id')::uuid
      and p.activo and p.agregable_a_bolsa and p.precio is not null and m.estado = 'confirmada';
    if not found then
      raise exception 'Uno de los productos extra ya no está disponible.' using errcode = 'P0001';
    end if;

    insert into public.pedido_items (pedido_id, item_tipo, item_id, nombre, marca_id, cantidad, precio_unit)
    values (v_pedido.id, 'producto', v_prod.id, v_prod.nombre, v_prod.marca_id, v_cant, v_prod.precio);
    v_total := v_total + v_cant * v_prod.precio;
  end loop;

  -- Descuento por entrada de la tarde (sobre el precio base de una bolsa)
  if nullif(trim(coalesce(p_codigo_entrada, '')), '') is not null then
    v_desc := public.verificar_codigo_descuento(p_codigo_entrada);
    if (v_desc->>'ok')::boolean is not true then
      raise exception '%', v_desc->>'mensaje' using errcode = 'P0001';
    end if;
    select e.id into v_entrada_id from public.entradas e where upper(e.codigo_corto) = upper(trim(p_codigo_entrada)) for update;
    v_monto := least(public.monto_beneficio_bolsa(v_desc, v_bolsa.precio_base), v_bolsa.precio_base, v_total);
    update public.pedidos set descuento = v_monto, descuento_entrada = upper(trim(p_codigo_entrada)) where id = v_pedido.id;
    update public.entradas set descuento_bolsa_pedido = v_pedido.id where id = v_entrada_id;
    v_total := v_total - v_monto;
  end if;

  update public.pedidos set total = v_total where id = v_pedido.id;

  return jsonb_build_object('codigo', v_pedido.codigo, 'token', v_pedido.token,
                            'total', v_total, 'vence_at', v_pedido.vence_at);
end; $$;

create or replace function public.descuento_bolsa_festival(p_codigo text, p_marcar boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid; e record; v_pct numeric; v_ben jsonb;
begin
  if not (public.tiene_rol('puerta') or public.tiene_rol('alianzas')) then raise exception 'No tenés permiso.' using errcode = '42501'; end if;
  v_pct := nullif(public.cfg('bolsa')->>'descuento_entrada_pct', '')::numeric;
  v_id := public.buscar_entrada(p_codigo);
  if v_id is null then return jsonb_build_object('resultado', 'no_valida', 'mensaje', 'No encontramos esta entrada.'); end if;
  select en.id, en.titular_nombre, en.numero, en.codigo_corto, en.activa, t.nombre as tipo, t.descuento_bolsa, p.estado
  into e from public.entradas en join public.tipos_entrada t on t.id = en.tipo_entrada_id join public.pedidos p on p.id = en.pedido_id
  where en.id = v_id for update of en;
  if not e.descuento_bolsa then
    return jsonb_build_object('resultado', 'no_aplica', 'mensaje', 'Esta entrada no tiene descuento en la bolsa (solo la de la tarde).', 'titular', e.titular_nombre, 'tipo', e.tipo);
  end if;
  if not e.activa or e.estado <> 'pagado' then
    return jsonb_build_object('resultado', 'no_valida', 'mensaje', 'Entrada sin pagar o anulada.', 'titular', e.titular_nombre, 'tipo', e.tipo);
  end if;
  v_ben := public.beneficio_bolsa(e.id);
  if v_ben is null then
    return jsonb_build_object('resultado', 'no_aplica', 'mensaje', 'Todavía no hay un % de descuento cargado.', 'titular', e.titular_nombre, 'tipo', e.tipo);
  end if;
  if public.entrada_descuento_usado(e.id) then
    return jsonb_build_object('resultado', 'usado', 'mensaje', 'Esta entrada ya usó su descuento.', 'titular', e.titular_nombre, 'tipo', e.tipo, 'numero', e.numero);
  end if;
  if p_marcar then
    update public.entradas set descuento_bolsa_at = now() where id = e.id;
    return jsonb_build_object('resultado', 'marcado', 'beneficio', v_ben, 'pct', v_ben->'pct', 'titular', e.titular_nombre, 'tipo', e.tipo, 'numero', e.numero);
  end if;
  return jsonb_build_object('resultado', 'disponible', 'beneficio', v_ben, 'pct', v_ben->'pct', 'titular', e.titular_nombre, 'tipo', e.tipo, 'numero', e.numero, 'codigo', e.codigo_corto);
end; $$;

create or replace function public.ver_entrada(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'token', e.token, 'codigo_corto', e.codigo_corto, 'numero', e.numero, 'titular_nombre', e.titular_nombre,
    'activa', e.activa, 'ingreso_at', e.ingreso_at, 'almuerzo_at', e.almuerzo_at, 'trae_mat', e.trae_mat,
    'tipo', jsonb_build_object('nombre', t.nombre, 'descripcion', t.descripcion,
                               'incluye_almuerzo', t.incluye_almuerzo,
                               'incluye_festival', t.incluye_festival, 'valor_canje', t.valor_canje,
                               'pregunta_mat', t.pregunta_mat, 'descuento_bolsa', t.descuento_bolsa),
    'descuento_bolsa_usado', public.entrada_descuento_usado(e.id),
    'beneficio_bolsa', public.beneficio_bolsa(e.id),
    'pedido', jsonb_build_object('codigo', p.codigo, 'estado', p.estado,
                                 'metodo_pago', p.metodo_pago),
    'canje', (select jsonb_build_object('puesto', pu.nombre, 'at', c.created_at)
              from public.canjes c join public.puestos pu on pu.id = c.puesto_id
              where c.entrada_id = e.id)
  )
  from public.entradas e
  join public.tipos_entrada t on t.id = e.tipo_entrada_id
  join public.pedidos p on p.id = e.pedido_id
  where e.token = p_token;
$$;

revoke execute on function public.beneficio_bolsa(uuid) from public, anon, authenticated;
grant execute on function public.verificar_codigo_descuento(text) to anon, authenticated;
grant execute on function public.crear_pedido_bolsa(text, text, text, public.metodo_pago, uuid, int, jsonb, boolean, text, text, public.entrega_tipo, text, text) to anon, authenticated;
