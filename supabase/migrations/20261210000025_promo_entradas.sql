-- =============================================================
-- 0025 · Cartelito de promoción en cada tipo de entrada (con fecha de fin opcional)
-- =============================================================
alter table public.tipos_entrada add column if not exists promo_texto text;
alter table public.tipos_entrada add column if not exists promo_hasta date;   -- vacío = se muestra siempre

drop function if exists public.tipos_entrada_disponibles();
create or replace function public.tipos_entrada_disponibles()
returns table (
  id uuid, nombre text, descripcion text, precio int, cupo int, restantes int,
  incluye_almuerzo boolean, incluye_festival boolean, valor_canje int, orden int, pregunta_mat boolean, descuento_bolsa boolean,
  pago_propio boolean, permite_mp boolean, pago_nombre text, promo_texto text
)
language sql stable security definer set search_path = '' as $$
  select t.id, t.nombre, t.descripcion, t.precio, t.cupo,
         case when t.cupo is null then null else greatest(t.cupo - public.ocupadas_tipo(t.id), 0) end,
         t.incluye_almuerzo, t.incluye_festival, t.valor_canje, t.orden, t.pregunta_mat, t.descuento_bolsa,
         t.pago_alias is not null, t.permite_mp, t.pago_nombre,
         case when nullif(trim(coalesce(t.promo_texto, '')), '') is not null
               and (t.promo_hasta is null or t.promo_hasta >= public.ahora_mendoza()::date)
              then t.promo_texto end
  from public.tipos_entrada t
  where t.activo and t.venta_online
  order by t.orden;
$$;
revoke execute on function public.tipos_entrada_disponibles() from public;
grant execute on function public.tipos_entrada_disponibles() to anon, authenticated;
