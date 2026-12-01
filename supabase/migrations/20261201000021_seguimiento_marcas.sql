-- =============================================================
-- 0021 · Seguimiento de la convocatoria en Marcas aliadas
--   (reemplaza la planilla "Seguimiento_Convocatoria_Festival.xlsx")
--   + importación de las 30 marcas y personas de la planilla.
-- =============================================================

alter table public.marcas add column if not exists rol text;                 -- Guardiana, Stand, Sponsor, Actividad, Artista, Comida
alter table public.marcas add column if not exists nivel_sugerido text;
alter table public.marcas add column if not exists contacto_nombre text;
alter table public.marcas add column if not exists contacto_via text;        -- Instagram, WhatsApp o mail de contacto
alter table public.marcas add column if not exists responsable text;         -- quién la contacta
alter table public.marcas add column if not exists como text;                -- WhatsApp, Instagram, Mail, En persona, Web
alter table public.marcas add column if not exists primer_contacto date;
alter table public.marcas add column if not exists seguimiento_estado text not null default 'Por contactar';
alter table public.marcas add column if not exists proximo_paso text;
alter table public.marcas add column if not exists seguimiento_fecha date;
alter table public.marcas add column if not exists pago boolean not null default false;
alter table public.marcas add column if not exists pago_fecha date;
-- (anon no tiene permiso sobre estas columnas: son solo para el panel)

-- Las postulaciones que llegan desde la web entran como "Interesada" por la vía "Web".
create or replace function public.t_marca_postulacion_web()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.notas_internas ~ '^Nivel:' then
    new.como := coalesce(new.como, 'Web');
    if new.seguimiento_estado = 'Por contactar' then new.seguimiento_estado := 'Interesada'; end if;
    new.primer_contacto := coalesce(new.primer_contacto, (now() at time zone 'America/Argentina/Mendoza')::date);
  end if;
  return new;
end; $$;
drop trigger if exists marca_postulacion_web on public.marcas;
create trigger marca_postulacion_web before insert on public.marcas
  for each row execute function public.t_marca_postulacion_web();

-- Slug libre para las marcas importadas
create or replace function public.slug_libre(p_nombre text)
returns text language plpgsql stable set search_path = '' as $$
declare b text := coalesce(nullif(public.slugify(p_nombre), ''), 'marca'); s text := b; n int := 1;
begin
  while exists (select 1 from public.marcas where slug = s) loop n := n + 1; s := b || '-' || n; end loop;
  return s;
end; $$;

-- La importación de la planilla (con datos de contacto) NO se guarda en el repositorio:
-- se corrió una sola vez directo en Supabase.

revoke execute on function public.slug_libre(text) from public, anon, authenticated;
