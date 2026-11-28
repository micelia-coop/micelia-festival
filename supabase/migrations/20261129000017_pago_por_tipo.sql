-- =============================================================
-- 0017 · Entradas cobradas por otra cuenta (la Mañana la cobra Respira y Transfórmate)
--   - cada tipo de entrada puede tener su propio alias de transferencia
--   - quién valida esos pagos (ej. rol 'desafio' = Den), sin acceso a los de Micelia
--   - se puede desactivar Mercado Pago por tipo (la cuenta de MP es de Micelia)
-- =============================================================

alter table public.tipos_entrada add column if not exists pago_alias text;
alter table public.tipos_entrada add column if not exists pago_titular text;
alter table public.tipos_entrada add column if not exists pago_cvu text;
alter table public.tipos_entrada add column if not exists pago_nombre text;      -- quién cobra (se muestra a la persona)
alter table public.tipos_entrada add column if not exists valida_rol public.rol_guardiana not null default 'admin';
alter table public.tipos_entrada add column if not exists permite_mp boolean not null default true;

update public.tipos_entrada
set pago_alias = 'denise.laram', pago_nombre = 'Respira y Transfórmate', valida_rol = 'desafio', permite_mp = false
where id = '00000000-0000-4000-8000-000000000001' and pago_alias is null;

-- Datos de pago de un pedido: los propios del tipo de entrada, o los de Micelia.
create or replace function public.pedido_pago(p_pedido uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object('alias', t.pago_alias, 'titular', t.pago_titular, 'cvu', t.pago_cvu,
                               'billetera', null, 'cobra', t.pago_nombre)
     from public.entradas e join public.tipos_entrada t on t.id = e.tipo_entrada_id
     where e.pedido_id = p_pedido and t.pago_alias is not null limit 1),
    public.cfg('pago'));
$$;

-- ¿Quién puede validar el pago de este pedido? (admin siempre; o el rol que cobra ese tipo de entrada)
create or replace function public.puede_validar(p_pedido uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.tiene_rol('admin') or exists (
    select 1 from public.entradas e join public.tipos_entrada t on t.id = e.tipo_entrada_id
    where e.pedido_id = p_pedido and t.valida_rol <> 'admin' and public.tiene_rol(t.valida_rol));
$$;

create or replace function public.puede_validar_token(p_token text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select public.puede_validar(id) from public.pedidos where token = p_token), false);
$$;

drop policy if exists comprobantes_ver on storage.objects;
create policy comprobantes_ver on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes' and (public.tiene_rol('admin') or public.puede_validar_token((storage.foldername(name))[1])));

drop function if exists public.tipos_entrada_disponibles();
drop function if exists public.pagos_pendientes();

create or replace function public.tipos_entrada_disponibles()
returns table (
  id uuid, nombre text, descripcion text, precio int, cupo int, restantes int,
  incluye_almuerzo boolean, incluye_festival boolean, valor_canje int, orden int, pregunta_mat boolean, descuento_bolsa boolean,
  pago_propio boolean, permite_mp boolean, pago_nombre text
)
language sql stable security definer set search_path = '' as $$
  select t.id, t.nombre, t.descripcion, t.precio, t.cupo,
         case when t.cupo is null then null else greatest(t.cupo - public.ocupadas_tipo(t.id), 0) end,
         t.incluye_almuerzo, t.incluye_festival, t.valor_canje, t.orden, t.pregunta_mat, t.descuento_bolsa,
         t.pago_alias is not null, t.permite_mp, t.pago_nombre
  from public.tipos_entrada t
  where t.activo and t.venta_online
  order by t.orden;
$$;

create or replace function public.crear_pedido_entradas(
  p_nombre text, p_email text, p_whatsapp text, p_metodo public.metodo_pago, p_items jsonb, p_instagram text default null, p_codigo_descuento text default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_pedido public.pedidos;
  v_item jsonb;
  v_tipo public.tipos_entrada;
  v_cant int;
  v_total int := 0;
  v_cant_total int := 0;
  v_titulares jsonb;
  v_titular text;
  v_mats jsonb;
  v_mat boolean;
  v_cod public.codigos_descuento;
  v_desc int := 0;
  i int;
begin
  if coalesce((public.cfg('ventas')->>'entradas_abiertas')::boolean, true) is not true then
    raise exception 'La venta de entradas está cerrada por ahora.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_nombre, ''))) < 2 then
    raise exception 'Falta tu nombre.' using errcode = 'P0001';
  end if;
  if length(regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g')) < 8 then
    raise exception 'Revisá tu número de WhatsApp.' using errcode = 'P0001';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Elegí al menos una entrada.' using errcode = 'P0001';
  end if;

  insert into public.pedidos (tipo, nombre, email, whatsapp, instagram, total, metodo_pago, canal, estado, vence_at)
  values ('entrada', trim(p_nombre), nullif(trim(coalesce(p_email, '')), ''), trim(p_whatsapp),
          public.limpiar_ig(p_instagram), 0,
          p_metodo, 'online', 'pendiente', now() + interval '48 hours')
  returning * into v_pedido;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_cant := coalesce((v_item->>'cantidad')::int, 0);
    if v_cant <= 0 then continue; end if;

    -- Bloqueo de fila: serializa la verificación de cupo entre compras simultáneas.
    select * into v_tipo from public.tipos_entrada
      where id = (v_item->>'tipo_entrada_id')::uuid and activo and venta_online
      for update;
    if not found then
      raise exception 'Ese tipo de entrada no está disponible.' using errcode = 'P0001';
    end if;

    if v_tipo.cupo is not null and public.ocupadas_tipo(v_tipo.id) + v_cant > v_tipo.cupo then
      raise exception 'No quedan suficientes lugares para "%". Quedan %.',
        v_tipo.nombre, greatest(v_tipo.cupo - public.ocupadas_tipo(v_tipo.id), 0) using errcode = 'P0001';
    end if;

    insert into public.pedido_items (pedido_id, item_tipo, item_id, nombre, cantidad, precio_unit)
    values (v_pedido.id, 'tipo_entrada', v_tipo.id, v_tipo.nombre, v_cant, v_tipo.precio);

    v_titulares := coalesce(v_item->'titulares', '[]'::jsonb);
    v_mats := coalesce(v_item->'mats', '[]'::jsonb);
    for i in 0..(v_cant - 1) loop
      v_titular := nullif(trim(coalesce(v_titulares->>i, '')), '');
      v_mat := case when jsonb_typeof(v_mats->i) = 'boolean' then (v_mats->>i)::boolean end;
      if v_tipo.pregunta_mat and v_mat is null then
        raise exception 'Contanos si cada persona trae su mat o necesita que se lo prestemos.' using errcode = 'P0001';
      end if;
      insert into public.entradas (pedido_id, tipo_entrada_id, titular_nombre, trae_mat)
      values (v_pedido.id, v_tipo.id, coalesce(v_titular, trim(p_nombre)),
              case when v_tipo.pregunta_mat then v_mat end);
    end loop;

    v_total := v_total + v_cant * v_tipo.precio;
    v_cant_total := v_cant_total + v_cant;
  end loop;

  -- Entradas que cobran cuentas distintas (ej. la mañana cobra Respira y Transfórmate) van en pedidos separados.
  if (select count(distinct coalesce(t.pago_alias, '')) from public.pedido_items i
      join public.tipos_entrada t on t.id = i.item_id where i.pedido_id = v_pedido.id) > 1 then
    raise exception 'La entrada de la mañana se compra en un pedido aparte (la cobra otra cuenta). Comprala sola y después la de la tarde.' using errcode = 'P0001';
  end if;
  if p_metodo::text = 'mercadopago' and exists (select 1 from public.pedido_items i
      join public.tipos_entrada t on t.id = i.item_id where i.pedido_id = v_pedido.id and not t.permite_mp) then
    raise exception 'Esta entrada se paga solo por transferencia.' using errcode = 'P0001';
  end if;

  if v_cant_total = 0 then
    raise exception 'Elegí al menos una entrada.' using errcode = 'P0001';
  end if;
  if v_cant_total > 10 then
    raise exception 'Máximo 10 entradas por pedido.' using errcode = 'P0001';
  end if;

  -- Código de descuento de una marca aliada
  if nullif(trim(coalesce(p_codigo_descuento, '')), '') is not null then
    select * into v_cod from public.codigos_descuento
    where upper(codigo) = upper(trim(p_codigo_descuento)) and activo;
    if not found then
      raise exception 'Ese código de descuento no existe o ya no está activo.' using errcode = 'P0001';
    end if;
    v_desc := least(round(v_total * v_cod.pct / 100)::int, v_total);
    update public.pedidos set codigo_descuento_id = v_cod.id, descuento = v_desc, descuento_entrada = upper(v_cod.codigo)
    where id = v_pedido.id;
    v_total := v_total - v_desc;
  end if;

  update public.pedidos set total = v_total where id = v_pedido.id;

  return jsonb_build_object('codigo', v_pedido.codigo, 'token', v_pedido.token,
                            'total', v_total, 'vence_at', v_pedido.vence_at);
end; $$;

create or replace function public.ver_pedido(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.pedidos;
begin
  select * into v from public.pedidos where token = p_token;
  if not found then return null; end if;

  if v.estado = 'pendiente' and v.vence_at is not null and v.vence_at <= now() then
    update public.pedidos set estado = 'vencido' where id = v.id returning * into v;
  end if;

  return jsonb_build_object(
    'codigo', v.codigo, 'token', v.token, 'tipo', v.tipo, 'nombre', v.nombre,
    'total', v.total, 'descuento', v.descuento, 'descuento_entrada', v.descuento_entrada, 'metodo_pago', v.metodo_pago, 'estado', v.estado,
    'vence_at', v.vence_at, 'tiene_comprobante', v.comprobante_path is not null,
    'es_regalo', v.es_regalo, 'regalo_para', v.regalo_para, 'entrega', v.entrega,
    'entregado', v.entregado, 'created_at', v.created_at,
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                'item_tipo', i.item_tipo, 'nombre', i.nombre, 'cantidad', i.cantidad,
                'precio_unit', i.precio_unit) order by i.item_tipo, i.nombre)
              from public.pedido_items i where i.pedido_id = v.id), '[]'::jsonb),
    'entradas', coalesce((select jsonb_agg(jsonb_build_object(
                'token', e.token, 'codigo_corto', e.codigo_corto, 'titular_nombre', e.titular_nombre,
                'tipo', t.nombre, 'activa', e.activa, 'trae_mat', e.trae_mat, 'numero', e.numero) order by e.created_at)
              from public.entradas e join public.tipos_entrada t on t.id = e.tipo_entrada_id
              where e.pedido_id = v.id), '[]'::jsonb),
    'pago', public.pedido_pago(v.id)
  );
end; $$;

create or replace function public.validar_pago(p_pedido_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.pedidos; r record;
begin
  if not public.puede_validar(p_pedido_id) then
    raise exception 'No tenés permiso para validar este pago.' using errcode = '42501';
  end if;
  select * into v from public.pedidos where id = p_pedido_id for update;
  if not found then raise exception 'Pedido inexistente.' using errcode = 'P0001'; end if;
  if v.estado = 'pagado' then return jsonb_build_object('ok', true, 'ya_pagado', true); end if;
  if v.estado = 'cancelado' then
    raise exception 'El pedido está cancelado.' using errcode = 'P0001';
  end if;

  -- Si el pedido estaba vencido o rechazado, ya no ocupaba cupo: hay que volver a verificarlo.
  if v.estado in ('vencido', 'rechazado') or (v.estado = 'pendiente' and v.vence_at <= now()) then
    for r in
      select t.id, t.nombre, t.cupo, count(*)::int as cant
      from public.entradas e join public.tipos_entrada t on t.id = e.tipo_entrada_id
      where e.pedido_id = v.id and t.cupo is not null
      group by t.id, t.nombre, t.cupo
    loop
      perform 1 from public.tipos_entrada where id = r.id for update;
      if public.ocupadas_tipo(r.id) + r.cant > r.cupo then
        raise exception 'No quedan lugares de "%" para reactivar este pedido.', r.nombre using errcode = 'P0001';
      end if;
    end loop;
  end if;

  update public.pedidos
  set estado = 'pagado', validado_por = auth.uid(), validado_at = now(), vence_at = null
  where id = v.id;
  update public.entradas set activa = true where pedido_id = v.id;
  return jsonb_build_object('ok', true);
end; $$;

create or replace function public.rechazar_pago(p_pedido_id uuid, p_motivo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.puede_validar(p_pedido_id) then
    raise exception 'No tenés permiso.' using errcode = '42501';
  end if;
  update public.pedidos
  set estado = 'rechazado', validado_por = auth.uid(), validado_at = now(),
      notas = concat_ws(E'\n', notas, 'Rechazado: ' || nullif(trim(coalesce(p_motivo, '')), ''))
  where id = p_pedido_id and estado <> 'pagado';
  if not found then raise exception 'No se puede rechazar este pedido.' using errcode = 'P0001'; end if;
  update public.entradas set activa = false where pedido_id = p_pedido_id;
  return jsonb_build_object('ok', true);
end; $$;

create or replace function public.pagos_pendientes()
returns table (
  id uuid, codigo text, tipo public.pedido_tipo, nombre text, email text, whatsapp text, instagram text, total int,
  metodo_pago public.metodo_pago, estado public.pedido_estado, comprobante_path text,
  vence_at timestamptz, created_at timestamptz, token text, detalle text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.tiene_rol('admin') or public.tiene_rol('desafio')) then
    raise exception 'No tenés permiso.' using errcode = '42501';
  end if;
  return query
    select p.id, p.codigo, p.tipo, p.nombre, p.email, p.whatsapp, p.instagram, p.total, p.metodo_pago, p.estado,
           p.comprobante_path, p.vence_at, p.created_at, p.token,
           (select string_agg(i.cantidad || ' × ' || i.nombre, ', ' order by i.item_tipo)
            from public.pedido_items i where i.pedido_id = p.id)
    from public.pedidos p
    where p.estado in ('pendiente', 'comprobante_enviado') and public.puede_validar(p.id)
    order by (p.estado = 'comprobante_enviado') desc, p.created_at;
end; $$;

revoke execute on function public.pedido_pago(uuid) from public, anon, authenticated;
grant execute on function public.puede_validar(uuid) to authenticated;
grant execute on function public.puede_validar_token(text) to authenticated;
grant execute on function public.tipos_entrada_disponibles() to anon, authenticated;
grant execute on function public.pagos_pendientes() to authenticated;
