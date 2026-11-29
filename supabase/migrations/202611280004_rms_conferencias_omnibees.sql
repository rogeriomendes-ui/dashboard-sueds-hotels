begin;
create table public.rms_conferencias_omnibees (
  hotel_id uuid not null references public.hotels(id),
  noite date not null,
  grupo text not null check (grupo in ('WEB Café','WEB MAP','WEB PC')),
  quarto text not null,
  adultos jsonb not null check (jsonb_typeof(adultos)='object' and adultos ? '2'),
  conferido_em timestamptz not null,
  primary key (hotel_id,noite,grupo,quarto)
);
alter table public.rms_conferencias_omnibees enable row level security;
revoke all on public.rms_conferencias_omnibees from public, anon, authenticated;
grant select,insert,update on public.rms_conferencias_omnibees to service_role;
commit;
