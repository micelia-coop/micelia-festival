-- =============================================================
-- 0018 · Aviso por mail a quien cobra un tipo de entrada (ej. Den para la Mañana)
-- =============================================================
alter table public.tipos_entrada add column if not exists pago_aviso_email text;
update public.tipos_entrada set pago_aviso_email = 'respiraytransformate@gmail.com', pago_titular = coalesce(pago_titular, 'Denise Lara')
where id = '00000000-0000-4000-8000-000000000001';

create or replace function public.pedido_pago(p_pedido uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object('alias', t.pago_alias, 'titular', t.pago_titular, 'cvu', t.pago_cvu,
                               'billetera', null, 'cobra', t.pago_nombre, 'aviso_email', t.pago_aviso_email)
     from public.entradas e join public.tipos_entrada t on t.id = e.tipo_entrada_id
     where e.pedido_id = p_pedido and t.pago_alias is not null limit 1),
    public.cfg('pago'));
$$;
