-- Cada revisão é uma alteração do gestor. A chave composta também impede
-- que duas gravações concorrentes substituam a mesma revisão da noite.
create table public.rms_ajustes_noite (
  hotel_id uuid not null references public.hotels(id),
  noite date not null,
  revisao integer not null check (revisao > 0),
  estado jsonb not null,
  alteracao jsonb not null,
  usuario_id uuid not null,
  usuario text not null,
  gravado_em timestamptz not null default clock_timestamp(),
  primary key (hotel_id, noite, revisao)
);
alter table public.rms_ajustes_noite enable row level security;
revoke all on public.rms_ajustes_noite from public, anon, authenticated;
grant select, insert on public.rms_ajustes_noite to service_role;
create view public.rms_ajustes_noite_atuais with (security_invoker=true) as
select distinct on (hotel_id,noite) hotel_id,noite,revisao,estado
from public.rms_ajustes_noite order by hotel_id,noite,revisao desc;
revoke all on public.rms_ajustes_noite_atuais from public, anon, authenticated;
grant select on public.rms_ajustes_noite_atuais to service_role;
