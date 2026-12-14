-- =============================================================
-- 0026 · Venta coordinada por WhatsApp (ej. la Mañana, que vende Den):
--   el pedido queda guardado en la web, la compradora abre un WhatsApp con
--   quien cobra y esa persona marca el pago en el panel cuando recibe el comprobante.
-- =============================================================
alter table public.tipos_entrada add column if not exists pago_whatsapp text;

-- Datos de pago del pedido: ahora incluye el WhatsApp de quien cobra.
create or replace function public.pedido_pago(p_pedido uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object('alias', t.pago_alias, 'titular', t.pago_titular, 'cvu', t.pago_cvu,
                               'billetera', null, 'cobra', t.pago_nombre, 'aviso_email', t.pago_aviso_email,
                               'whatsapp', nullif(trim(coalesce(t.pago_whatsapp, '')), ''))
     from public.entradas e join public.tipos_entrada t on t.id = e.tipo_entrada_id
     where e.pedido_id = p_pedido and t.pago_alias is not null limit 1),
    public.cfg('pago'));
$$;
revoke execute on function public.pedido_pago(uuid) from public, anon, authenticated;

-- Estos pedidos no vencen a las 48 hs: la venta se coordina a mano y puede llevar más tiempo.
create or replace function public.t_pedido_sin_vencimiento()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.tipos_entrada t
             where t.id = new.tipo_entrada_id and nullif(trim(coalesce(t.pago_whatsapp, '')), '') is not null) then
    update public.pedidos set vence_at = null where id = new.pedido_id and estado = 'pendiente';
  end if;
  return new;
end; $$;
drop trigger if exists pedido_sin_vencimiento on public.entradas;
create trigger pedido_sin_vencimiento after insert on public.entradas
  for each row execute function public.t_pedido_sin_vencimiento();

-- La página de Entradas necesita saber si ese tipo se coordina por WhatsApp.
drop function if exists public.tipos_entrada_disponibles();
create or replace function public.tipos_entrada_disponibles()
returns table (
  id uuid, nombre text, descripcion text, precio int, cupo int, restantes int,
  incluye_almuerzo boolean, incluye_festival boolean, valor_canje int, orden int, pregunta_mat boolean, descuento_bolsa boolean,
  pago_propio boolean, permite_mp boolean, pago_nombre text, promo_texto text, venta_whatsapp boolean
)
language sql stable security definer set search_path = '' as $$
  select t.id, t.nombre, t.descripcion, t.precio, t.cupo,
         case when t.cupo is null then null else greatest(t.cupo - public.ocupadas_tipo(t.id), 0) end,
         t.incluye_almuerzo, t.incluye_festival, t.valor_canje, t.orden, t.pregunta_mat, t.descuento_bolsa,
         t.pago_alias is not null, t.permite_mp, t.pago_nombre,
         case when nullif(trim(coalesce(t.promo_texto, '')), '') is not null
               and (t.promo_hasta is null or t.promo_hasta >= public.ahora_mendoza()::date)
              then t.promo_texto end,
         nullif(trim(coalesce(t.pago_whatsapp, '')), '') is not null
  from public.tipos_entrada t
  where t.activo and t.venta_online
  order by t.orden;
$$;
revoke execute on function public.tipos_entrada_disponibles() from public;
grant execute on function public.tipos_entrada_disponibles() to anon, authenticated;
