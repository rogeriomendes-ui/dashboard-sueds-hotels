begin;

alter table public.rms_ofertas add column ativa boolean not null default true;
grant update (ativa) on public.rms_ofertas to authenticated;

grant insert (hotel_id, origem, chave_origem, detalhes) on public.rms_ofertas to authenticated;

create policy rms_ofertas_origem_portal on public.rms_ofertas
  as restrictive for insert to authenticated with check (origem = 'portal');

create trigger rms_ofertas_autoria_cadastro before insert on public.rms_ofertas
  for each row execute function public.rms_registrar_gravacao();

commit;
