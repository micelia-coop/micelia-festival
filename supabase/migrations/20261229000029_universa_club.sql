-- =============================================================
-- 0029 · Universa Club: lista de reserva
--   - textos, precio y cuenta de cobro en config 'club' (se editan desde el panel)
--   - tabla propia club_reservas: solo el rol admin la ve
--   - el público usa funciones: crear, ver con el token, comprobante y arrepentirse
-- No modifica entradas, bolsa, desafío ni marcas. Se puede correr más de una vez.
-- =============================================================

-- ---------- Textos y datos de cobro (si ya existe, no pisa lo editado) ----------
insert into public.config (clave, valor, publico) values
('club', jsonb_build_object(
   'titulo', 'Universa Club',
   'bajada', 'Crecer en red, mes a mes.',
   'que_hacemos', 'Somos Micelia, una cooperativa que cultiva redes de personas que eligen crecer juntas. Creamos experiencias, encuentros y proyectos que integran bienestar, propósito y prosperidad.',
   'por_que', 'Porque el verdadero crecimiento ocurre en comunidad. Como en el bosque, cada vínculo fortalece a toda la red.',
   'que_es', 'Es el club de Micelia: un espacio para nutrirte y sostener tu crecimiento durante todo el año. Cada mes vas a recibir recursos digitales y físicos. Abre el 20 de marzo de 2027, con el año nuevo astrológico.',
   'por_que_te_invitamos', 'Porque el club se está gestando ahora, y queremos que estés desde la semilla. Quienes reservan hoy entran primero.',
   'texto_reserva', 'Ese valor queda completo a favor del precio definitivo. Cuando compartamos el precio y todo lo que incluye, elegís si entrás.',
   'texto_devolucion', 'Si preferís no seguir, te devolvemos lo que pagaste por la reserva.',
   'boton', 'Quiero reservar mi lugar',
   'texto_consentimiento', 'Leí las condiciones de la reserva y acepto que Micelia use mis datos para gestionarla y contarme novedades de Universa Club.',
   'precio', 8888,
   'reservas_abiertas', false,
   'alias', null, 'cvu', null, 'titular', null, 'billetera', null
 ), true)
on conflict (clave) do nothing;

-- ---------- Tabla ----------
do $$ begin
  create type public.club_reserva_estado as enum
    ('pendiente', 'comprobante_enviado', 'pagada', 'rechazada', 'devolucion_pedida', 'devuelta');
exception when duplicate_object then null; end $$;

-- Código corto legible: UNI-XXXX (mismo alfabeto que los pedidos, sin 0/O/1/I/L).
create or replace function public.gen_codigo_club()
returns text language plpgsql volatile set search_path = '' as $$
declare c text;
begin
  loop
    c := 'UNI-' || substr(public.gen_codigo_raw(), 5);
    exit when not exists (select 1 from public.club_reservas where codigo = c);
  end loop;
  return c;
end; $$;

create table if not exists public.club_reservas (
  id                    uuid primary key default gen_random_uuid(),
  codigo                text not null unique default public.gen_codigo_club(),
  token                 text not null unique default public.gen_token(),
  nombre                text not null,
  email                 text not null,
  whatsapp              text not null,
  monto                 int  not null check (monto > 0),
  estado                public.club_reserva_estado not null default 'pendiente',
  comprobante_path      text,
  comprobante_at        timestamptz,
  consentimiento_texto  text not null,
  consentimiento_at     timestamptz not null default now(),
  notas                 text,
  validado_por          uuid references auth.users (id) on delete set null,
  validado_at           timestamptz,
  devolucion_pedida_at  timestamptz,
  created_at            timestamptz not null default now()
);
create index if not exists club_reservas_email on public.club_reservas (email);

-- ---------- Seguridad ----------
alter table public.club_reservas enable row level security;
revoke all on public.club_reservas from anon, authenticated;
-- Los cambios de estado van por club_cambiar_estado(); directo, solo leer, anotar y borrar.
grant select, delete on public.club_reservas to authenticated;
grant update (notas) on public.club_reservas to authenticated;

drop policy if exists club_reservas_admin on public.club_reservas;
create policy club_reservas_admin on public.club_reservas for all to authenticated
  using ((select public.tiene_rol('admin'))) with check ((select public.tiene_rol('admin')));

-- ---------- Funciones públicas ----------
create or replace function public.crear_reserva_club(
  p_nombre text, p_email text, p_whatsapp text, p_acepta boolean, p_trampa text default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c jsonb := public.cfg('club');
  v_nombre text := regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g');
  v_email  text := lower(trim(coalesce(p_email, '')));
  v_wa     text := trim(coalesce(p_whatsapp, ''));
  v_digitos text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  v_precio_txt text;
  r public.club_reservas;
begin
  if c ->> 'reservas_abiertas' is distinct from 'true' then
    raise exception 'Las reservas de Universa Club todavía no están abiertas.' using errcode = 'P0001';
  end if;
  if nullif(trim(coalesce(c ->> 'alias', '')), '') is null then
    raise exception 'Las reservas están cerradas por ahora: falta cargar la cuenta para transferir.' using errcode = 'P0001';
  end if;
  -- El precio sale siempre de la configuración. Acepta "8888", "8.888" o "$ 8.888,00".
  v_precio_txt := regexp_replace(regexp_replace(coalesce(c ->> 'precio', ''), ',\d*\s*$', ''), '\D', '', 'g');
  if v_precio_txt !~ '^\d{1,8}$' or v_precio_txt::int = 0 then
    raise exception 'Las reservas están cerradas por ahora: falta cargar el valor.' using errcode = 'P0001';
  end if;

  -- Campo oculto: una persona no lo ve, un bot lo completa.
  if nullif(trim(coalesce(p_trampa, '')), '') is not null then
    raise exception 'No pudimos guardar la reserva. Recargá la página y probá de nuevo.' using errcode = 'P0001';
  end if;
  if length(v_nombre) < 3 or length(v_nombre) > 120 then
    raise exception 'Escribí tu nombre y apellido.' using errcode = 'P0001';
  end if;
  if length(v_email) > 200 or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'Revisá el email: parece que falta algo.' using errcode = 'P0001';
  end if;
  if length(v_wa) > 40 or length(v_digitos) not between 8 and 15 then
    raise exception 'Revisá el WhatsApp: escribilo con código de área.' using errcode = 'P0001';
  end if;
  if p_acepta is distinct from true then
    raise exception 'Para reservar necesitamos que aceptes las condiciones.' using errcode = 'P0001';
  end if;

  -- Si el email ya reservó, no se avisa acá: se guarda y el panel lo marca como repetido.
  insert into public.club_reservas (nombre, email, whatsapp, monto, consentimiento_texto)
  values (v_nombre, v_email, v_wa, v_precio_txt::int,
          concat_ws(E'\n', nullif(trim(c ->> 'texto_reserva'), ''), nullif(trim(c ->> 'texto_devolucion'), ''),
            coalesce(nullif(trim(c ->> 'texto_consentimiento'), ''),
              'Leí las condiciones de la reserva y acepto que Micelia use mis datos para gestionarla y contarme novedades de Universa Club.')))
  returning * into r;
  return jsonb_build_object('token', r.token, 'codigo', r.codigo);
end; $$;

create or replace function public.ver_reserva_club(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'codigo', r.codigo, 'token', r.token, 'nombre', r.nombre, 'monto', r.monto, 'estado', r.estado,
    'tiene_comprobante', r.comprobante_path is not null, 'created_at', r.created_at,
    'devolucion_pedida_at', r.devolucion_pedida_at,
    -- Solo la cuenta del club: nunca la del festival (config 'pago').
    'pago', jsonb_build_object('alias', c.v ->> 'alias', 'cvu', c.v ->> 'cvu',
                               'titular', c.v ->> 'titular', 'billetera', c.v ->> 'billetera'))
  from public.club_reservas r cross join (select public.cfg('club') as v) c
  where r.token = p_token;
$$;

create or replace function public.club_acepta_comprobante(p_token text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.club_reservas
                 where token = p_token and estado in ('pendiente', 'comprobante_enviado', 'rechazada'));
$$;

create or replace function public.registrar_comprobante_club(p_token text, p_path text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if p_path is null or split_part(p_path, '/', 1) is distinct from p_token then
    raise exception 'Archivo no válido.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'comprobantes' and name = p_path) then
    raise exception 'No encontramos el archivo. Probá subirlo de nuevo.' using errcode = 'P0001';
  end if;
  update public.club_reservas
  set comprobante_path = p_path, comprobante_at = now(), estado = 'comprobante_enviado'
  where token = p_token and estado in ('pendiente', 'comprobante_enviado', 'rechazada');
  if not found then
    raise exception 'Esta reserva ya no acepta comprobantes. Escribinos por WhatsApp.' using errcode = 'P0001';
  end if;
  return jsonb_build_object('ok', true);
end; $$;

create or replace function public.pedir_devolucion_club(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.club_reservas;
begin
  update public.club_reservas
  set estado = 'devolucion_pedida', devolucion_pedida_at = now()
  where token = p_token and estado not in ('devolucion_pedida', 'devuelta');
  -- Si ya estaba pedida, se devuelve la misma constancia.
  select * into r from public.club_reservas where token = p_token;
  if not found then raise exception 'No encontramos esta reserva. Revisá el link.' using errcode = 'P0001'; end if;
  return jsonb_build_object('codigo', r.codigo, 'devolucion_pedida_at', r.devolucion_pedida_at);
end; $$;

-- ---------- Panel (solo admin) ----------
create or replace function public.club_cambiar_estado(
  p_id uuid, p_estado public.club_reserva_estado, p_nota text default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.club_reservas; v_ok boolean;
begin
  if not public.tiene_rol('admin') then raise exception 'No tenés permiso.' using errcode = '42501'; end if;
  select * into r from public.club_reservas where id = p_id for update;
  if not found then raise exception 'No encontramos esa reserva.' using errcode = 'P0001'; end if;

  v_ok := case p_estado
    when 'pagada'    then r.estado in ('pendiente', 'comprobante_enviado', 'rechazada')
    when 'rechazada' then r.estado in ('pendiente', 'comprobante_enviado', 'pagada')
    when 'devuelta'  then r.estado in ('devolucion_pedida', 'pagada')
    else false end;
  if not v_ok then
    raise exception 'La reserva cambió mientras tanto. Actualizá la lista y fijate de nuevo.' using errcode = 'P0001';
  end if;

  update public.club_reservas set
    estado = p_estado,
    notas = nullif(concat_ws(E'\n', notas, nullif(trim(coalesce(p_nota, '')), '')), ''),
    validado_por = case p_estado when 'pagada' then auth.uid() when 'rechazada' then null else validado_por end,
    validado_at  = case p_estado when 'pagada' then now() when 'rechazada' then null else validado_at end
  where id = p_id;
  return jsonb_build_object('ok', true);
end; $$;

-- ---------- Comprobantes (bucket privado que ya existe) ----------
-- Igual que antes para los pedidos, y además la carpeta {token} de una reserva del club.
drop policy if exists comprobantes_subir on storage.objects;
create policy comprobantes_subir on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'comprobantes'
    and (public.pedido_acepta_comprobante((storage.foldername(name))[1])
         or public.club_acepta_comprobante((storage.foldername(name))[1]))
  );
-- Al borrar una reserva del club, admin también puede borrar sus archivos (no los de pedidos).
drop policy if exists comprobantes_borrar_club on storage.objects;
create policy comprobantes_borrar_club on storage.objects for delete to authenticated
  using (bucket_id = 'comprobantes' and public.tiene_rol('admin')
         and exists (select 1 from public.club_reservas r where r.token = (storage.foldername(objects.name))[1]));

-- ---------- Permisos ----------
revoke execute on function public.gen_codigo_club() from public, anon, authenticated;
revoke execute on function public.crear_reserva_club(text, text, text, boolean, text) from public;
revoke execute on function public.ver_reserva_club(text) from public;
revoke execute on function public.club_acepta_comprobante(text) from public;
revoke execute on function public.registrar_comprobante_club(text, text) from public;
revoke execute on function public.pedir_devolucion_club(text) from public;
revoke execute on function public.club_cambiar_estado(uuid, public.club_reserva_estado, text) from public, anon;

grant execute on function public.crear_reserva_club(text, text, text, boolean, text) to anon, authenticated;
grant execute on function public.ver_reserva_club(text) to anon, authenticated;
grant execute on function public.club_acepta_comprobante(text) to anon, authenticated;
grant execute on function public.registrar_comprobante_club(text, text) to anon, authenticated;
grant execute on function public.pedir_devolucion_club(text) to anon, authenticated;
grant execute on function public.club_cambiar_estado(uuid, public.club_reserva_estado, text) to authenticated;
