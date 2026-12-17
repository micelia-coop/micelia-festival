-- =============================================================
-- 0027 · Listados para el Inicio del panel (solo admin):
--         entradas (con comprador y titular), bolsas y marcas (pago, nivel, código).
-- =============================================================
create or replace function public.panel_listados()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.tiene_rol('admin') then raise exception 'No tenés permiso.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'entradas', coalesce((select jsonb_agg(x order by x->>'fecha' desc) from (
      select jsonb_build_object(
        'pedido', p.codigo, 'fecha', p.created_at, 'estado', p.estado, 'metodo', p.metodo_pago, 'canal', p.canal,
        'comprador', p.nombre, 'email', p.email, 'whatsapp', p.whatsapp,
        'titular', e.titular_nombre, 'tipo', t.nombre, 'numero', e.numero,
        'codigo', c.codigo, 'ingreso', e.ingreso_at is not null) as x
      from public.entradas e
      join public.pedidos p on p.id = e.pedido_id
      join public.tipos_entrada t on t.id = e.tipo_entrada_id
      left join public.codigos_descuento c on c.id = p.codigo_descuento_id
      where p.estado not in ('cancelado', 'vencido')) s), '[]'::jsonb),
    'bolsas', coalesce((select jsonb_agg(x order by x->>'fecha' desc) from (
      select jsonb_build_object(
        'pedido', p.codigo, 'fecha', p.created_at, 'estado', p.estado, 'metodo', p.metodo_pago,
        'comprador', p.nombre, 'email', p.email, 'whatsapp', p.whatsapp, 'total', p.total,
        'entrega', p.entrega, 'entregado', p.entregado, 'regalo', case when p.es_regalo then coalesce(p.regalo_para, 'Sí') end,
        'detalle', (select string_agg(i.cantidad || ' × ' || i.nombre, ', ') from public.pedido_items i where i.pedido_id = p.id)) as x
      from public.pedidos p
      where p.tipo = 'bolsa' and p.estado not in ('cancelado', 'vencido')) s), '[]'::jsonb),
    'marcas', coalesce((select jsonb_agg(x order by x->>'nombre') from (
      select jsonb_build_object(
        'nombre', m.nombre, 'nivel', m.nivel_sugerido, 'estado', m.seguimiento_estado,
        'pago', m.pago, 'pago_fecha', m.pago_fecha, 'contacto', m.contacto_nombre, 'via', m.contacto_via,
        'responsable', m.responsable,
        'codigos', (select string_agg(c.codigo, ', ') from public.codigos_descuento c where c.marca_id = m.id and c.activo),
        'entradas_codigo', (select count(*) from public.entradas e join public.pedidos p on p.id = e.pedido_id
                            join public.codigos_descuento c on c.id = p.codigo_descuento_id
                            where c.marca_id = m.id and p.estado = 'pagado')) as x
      from public.marcas m
      where m.estado <> 'rechazada'
        and (m.estado = 'confirmada' or m.seguimiento_estado in ('Confirmada', 'Pagó') or m.pago)) s), '[]'::jsonb)
  );
end; $$;
revoke execute on function public.panel_listados() from public, anon;
grant execute on function public.panel_listados() to authenticated;
