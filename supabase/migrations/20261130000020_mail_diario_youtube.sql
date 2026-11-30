-- 0020 · El mail diario lleva el link directo al video de YouTube

create or replace function public.desafio_pendientes_hoy(p_secreto text, p_limite int default 90)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d public.desafio_dias;
begin
  if not public.secreto_valido(p_secreto) then raise exception 'no autorizado' using errcode = '42501'; end if;
  select * into d from public.desafio_dias
  where publicado and fecha = public.ahora_mendoza()::date and nullif(trim(coalesce(youtube_url, '')), '') is not null
  order by dia limit 1;
  return jsonb_build_object(
    'total_inscriptas', (select count(*) from public.desafio_inscripciones),
    'dia', case when d.dia is null then null else jsonb_build_object('dia', d.dia, 'titulo', d.titulo, 'descripcion', d.descripcion, 'fecha', d.fecha, 'youtube_url', d.youtube_url) end,
    'pendientes', case when d.dia is null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'nombre', i.nombre, 'email', i.email))
      from (select i.id, i.nombre, i.email from public.desafio_inscripciones i
            where not i.baja and i.acepta_comunicaciones
              and not exists (select 1 from public.desafio_mails m where m.inscripcion_id = i.id and m.dia = d.dia)
            order by i.created_at limit greatest(p_limite, 0)) i), '[]'::jsonb) end);
end; $$;
