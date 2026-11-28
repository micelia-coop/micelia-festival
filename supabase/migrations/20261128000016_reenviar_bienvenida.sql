-- =============================================================
-- 0016 · Reenviar el mail de bienvenida del desafío desde el panel
-- =============================================================
create or replace function public.reenviar_bienvenida(p_inscripcion uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare i public.desafio_inscripciones;
begin
  if not public.tiene_rol('desafio') then raise exception 'No tenés permiso.' using errcode = '42501'; end if;
  select * into i from public.desafio_inscripciones where id = p_inscripcion;
  if not found then raise exception 'Inscripta inexistente.' using errcode = 'P0001'; end if;
  perform public.notificar('desafio_inscripcion', jsonb_build_object(
    'nombre', i.nombre, 'email', i.email, 'reenvio', true));
  return jsonb_build_object('ok', true, 'email', i.email);
end; $$;
revoke execute on function public.reenviar_bienvenida(uuid) from public, anon;
grant execute on function public.reenviar_bienvenida(uuid) to authenticated;
