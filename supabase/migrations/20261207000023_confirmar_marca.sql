-- =============================================================
-- 0023 · Confirmar el lugar de una marca cargada a mano y mandarle el mail
--         con su nivel, su aporte y los datos de pago.
-- =============================================================
create or replace function public.confirmar_marca(p_marca uuid, p_email text, p_datos jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.marcas;
begin
  if not public.tiene_rol('alianzas') then raise exception 'No tenés permiso.' using errcode = '42501'; end if;
  if coalesce(p_email, '') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Revisá el email de la marca.' using errcode = 'P0001';
  end if;
  update public.marcas set estado = 'confirmada', participa_festival = true, seguimiento_estado = 'Confirmada',
         nivel_sugerido = coalesce(nullif(p_datos->>'nivel', ''), nivel_sugerido)
  where id = p_marca returning * into m;
  if not found then raise exception 'Marca inexistente.' using errcode = 'P0001'; end if;
  perform public.notificar('marca_confirmada', p_datos || jsonb_build_object(
    'nombre', m.nombre, 'email', lower(trim(p_email)), 'contacto_nombre', m.contacto_nombre));
  return jsonb_build_object('ok', true);
end; $$;
revoke execute on function public.confirmar_marca(uuid, text, jsonb) from public, anon;
grant execute on function public.confirmar_marca(uuid, text, jsonb) to authenticated;
