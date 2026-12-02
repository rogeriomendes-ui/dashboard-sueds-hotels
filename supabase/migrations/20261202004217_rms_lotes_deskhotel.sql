begin;
alter table public.rms_envios_deskhotel
  add column aceitas jsonb not null default '{}',
  add column cadastros jsonb not null default '{}';

-- Um cliente antigo também invalida o estado local antes de escrever no canal.
create function public.rms_limpar_envio_anterior() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.tentativa is distinct from old.tentativa and new.tentativa is not null then
    new.aceitas='{}';
    new.cadastros='{}';
  end if;
  return new;
end $$;
create trigger rms_inicio_envio before update of tentativa on public.rms_envios_deskhotel
for each row execute function public.rms_limpar_envio_anterior();

create function public.rms_lote_deskhotel(p_hotel uuid,p_token uuid,p_dias jsonb,p_finalizar boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  dia record;
  linha public.rms_envios_deskhotel;
  candidatos jsonb;
  chaves text[];
  resultado jsonb='{}';
begin
  for dia in select key::date as noite,value as itens from jsonb_each(p_dias) order by key loop
    if p_finalizar then
      update public.rms_envios_deskhotel set
        aceitas=aceitas || (dia.itens->'aceitas'), cadastros=cadastros || (dia.itens->'cadastros'),
        confirmadas=confirmadas || (dia.itens->'confirmadas'), tentativa=null, ocupada_ate=null
      where hotel_id=p_hotel and noite=dia.noite and tentativa=p_token;
      if not found then raise exception 'Reserva de envio expirada'; end if;
      continue;
    end if;
    insert into public.rms_envios_deskhotel(hotel_id,noite) values(p_hotel,dia.noite) on conflict do nothing;
    select * into strict linha from public.rms_envios_deskhotel
      where hotel_id=p_hotel and noite=dia.noite for update;
    if linha.ocupada_ate>clock_timestamp() then
      resultado=resultado || jsonb_build_object(dia.noite,jsonb_build_object('ocupada',true));
      continue;
    end if;
    select coalesce(jsonb_object_agg(key,value),'{}'),array_agg(key) into candidatos,chaves
      from jsonb_each(dia.itens) where (linha.confirmadas || linha.aceitas)->key is distinct from value;
    if chaves is null then continue; end if;
    update public.rms_envios_deskhotel set tentativa=p_token,ocupada_ate=clock_timestamp()+interval '2 minutes',
      confirmadas=confirmadas-chaves where hotel_id=p_hotel and noite=dia.noite;
    update public.rms_envios_deskhotel set aceitas=linha.aceitas-chaves,cadastros=linha.cadastros-chaves
      where hotel_id=p_hotel and noite=dia.noite;
    resultado=resultado || jsonb_build_object(dia.noite,jsonb_build_object('valores',candidatos,'cadastros',linha.cadastros));
  end loop;
  return resultado;
end $$;
revoke all on function public.rms_limpar_envio_anterior() from public,anon,authenticated;
revoke all on function public.rms_lote_deskhotel(uuid,uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.rms_lote_deskhotel(uuid,uuid,jsonb,boolean) to service_role;
commit;
