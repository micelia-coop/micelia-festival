-- =============================================================
-- 0019 · Códigos de comunidad: descuentan solo entradas que cobra Micelia; mensaje sin el %
-- =============================================================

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
    -- El código descuenta solo las entradas que cobra Micelia (no las de otra cuenta, como la Mañana).
    -- Redondeo por entrada, así cada una queda al mismo precio (ej. $9.333 − 36,91% = $5.888).
    v_desc := coalesce((select sum(i.cantidad * round(i.precio_unit * v_cod.pct / 100))::int from public.pedido_items i
                        join public.tipos_entrada t on t.id = i.item_id
                        where i.pedido_id = v_pedido.id and t.pago_alias is null), 0);
    if v_desc <= 0 and v_cod.pct > 0 then
      raise exception 'Este código no aplica a la entrada que elegiste.' using errcode = 'P0001';
    end if;
    v_desc := least(v_desc, v_total);
    update public.pedidos set codigo_descuento_id = v_cod.id, descuento = v_desc, descuento_entrada = upper(v_cod.codigo)
    where id = v_pedido.id;
    v_total := v_total - v_desc;
  end if;

  update public.pedidos set total = v_total where id = v_pedido.id;

  return jsonb_build_object('codigo', v_pedido.codigo, 'token', v_pedido.token,
                            'total', v_total, 'vence_at', v_pedido.vence_at);
end; $$;

create or replace function public.verificar_codigo_marca(p_codigo text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object('ok', true, 'pct', c.pct, 'marca', m.nombre,
       'mensaje', case when c.pct > 0 then format('¡Listo! Código de %s aplicado.', coalesce(m.nombre, 'la comunidad'))
                       else format('Código de %s registrado. ¡Gracias por venir de su parte!', coalesce(m.nombre, 'una marca aliada')) end)
     from public.codigos_descuento c left join public.marcas m on m.id = c.marca_id
     where upper(c.codigo) = upper(trim(coalesce(p_codigo, ''))) and c.activo),
    jsonb_build_object('ok', false, 'mensaje', 'Ese código no existe o ya no está activo.'));
$$;
