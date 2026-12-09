-- =============================================================
-- 0024 · Mail de confirmación de marcas con el ACUERDO
--         + recordatorio automático de PAGO a las 36 hs (solo niveles que pagan: Raíz y Copa).
-- =============================================================
alter table public.marcas add column if not exists confirmada_at   timestamptz;
alter table public.marcas add column if not exists confirmacion    jsonb;        -- lo que se le mandó en el mail (para el recordatorio)
alter table public.marcas add column if not exists recordatorio_at timestamptz;  -- cuándo se le mandó el recordatorio

create or replace function public.confirmar_marca(p_marca uuid, p_email text, p_datos jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.marcas; datos jsonb;
begin
  if not public.tiene_rol('alianzas') then raise exception 'No tenés permiso.' using errcode = '42501'; end if;
  if coalesce(p_email, '') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Revisá el email de la marca.' using errcode = 'P0001';
  end if;
  select * into m from public.marcas where id = p_marca;
  if not found then raise exception 'Marca inexistente.' using errcode = 'P0001'; end if;
  datos := coalesce(p_datos, '{}'::jsonb) || jsonb_build_object(
    'nombre', m.nombre, 'email', lower(trim(p_email)), 'contacto_nombre', m.contacto_nombre);
  update public.marcas set estado = 'confirmada', participa_festival = true, seguimiento_estado = 'Confirmada',
         nivel_sugerido = coalesce(nullif(p_datos->>'nivel', ''), nivel_sugerido),
         confirmada_at = now(), confirmacion = datos, recordatorio_at = null
  where id = p_marca;
  perform public.notificar('marca_confirmada', datos);
  return jsonb_build_object('ok', true);
end; $$;
revoke execute on function public.confirmar_marca(uuid, text, jsonb) from public, anon;
grant execute on function public.confirmar_marca(uuid, text, jsonb) to authenticated;

-- Marcas confirmadas hace más de 36 hs, de un nivel CON monto (Raíz / Copa), que todavía no tienen tildado "Pagó"
-- y no recibieron recordatorio. Semilla no paga: no recibe este recordatorio.
create or replace function public.marcas_recordatorio_pendientes(p_secreto text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.secreto_valido(p_secreto) then raise exception 'no autorizado' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(m.confirmacion || jsonb_build_object('id', m.id))
    from public.marcas m
    where m.estado = 'confirmada' and not m.pago
      and m.confirmada_at < now() - interval '36 hours'
      and m.recordatorio_at is null
      and m.confirmacion ? 'email'
      and nullif(trim(coalesce(m.confirmacion->>'monto', '')), '') is not null), '[]'::jsonb);
end; $$;

create or replace function public.marcas_marcar_recordadas(p_secreto text, p_ids uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.secreto_valido(p_secreto) then raise exception 'no autorizado' using errcode = '42501'; end if;
  update public.marcas set recordatorio_at = now() where id = any(p_ids) and recordatorio_at is null;
  get diagnostics n = row_count;
  return n;
end; $$;

revoke execute on function public.marcas_recordatorio_pendientes(text) from public, authenticated;
revoke execute on function public.marcas_marcar_recordadas(text, uuid[]) from public, authenticated;
grant execute on function public.marcas_recordatorio_pendientes(text) to anon;
grant execute on function public.marcas_marcar_recordadas(text, uuid[]) to anon;
