begin;
create table public.rms_conferencias_cvc (
  envio_id uuid not null,
  hotel_id uuid not null references public.hotels(id),
  noite date not null,
  quarto text not null check (length(quarto) between 1 and 150),
  tarifario text not null check (length(tarifario) between 1 and 220),
  adultos jsonb not null check (jsonb_typeof(adultos)='array' and jsonb_array_length(adultos)=4),
  criancas jsonb not null check (criancas='[0]'::jsonb or criancas='[0,0]'::jsonb),
  publicacao text not null check (length(publicacao) between 1 and 200),
  confirmado_em timestamptz not null,
  recebido_em timestamptz not null default now(),
  primary key (envio_id,noite)
);
create index rms_conferencias_cvc_hotel_noite on public.rms_conferencias_cvc(hotel_id,noite,envio_id);
alter table public.rms_conferencias_cvc enable row level security;
revoke all on public.rms_conferencias_cvc from public,anon,authenticated;
grant select,insert on public.rms_conferencias_cvc to service_role;
commit;
