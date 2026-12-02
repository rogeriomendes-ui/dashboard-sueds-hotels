begin;

create table public.rms_envios_deskhotel (
  hotel_id uuid not null references public.hotels(id),
  noite date not null,
  confirmadas jsonb not null default '{}',
  tentativa uuid,
  ocupada_ate timestamptz,
  primary key (hotel_id, noite)
);
alter table public.rms_envios_deskhotel enable row level security;
revoke all on public.rms_envios_deskhotel from public, anon, authenticated;
grant select, insert, update on public.rms_envios_deskhotel to service_role;

-- Serializa os envios da mesma noite. Antes de tocar no canal, retira do
-- histórico as categorias que ficarão pendentes se a execução for interrompida.
create function public.rms_reservar_envio_deskhotel(
  p_hotel uuid, p_noite date, p_valores jsonb, p_tentativa uuid, p_reconferir text[]
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  registro public.rms_envios_deskhotel;
  pendentes jsonb;
begin
  insert into public.rms_envios_deskhotel (hotel_id, noite)
    values (p_hotel,p_noite) on conflict do nothing;
  select * into strict registro from public.rms_envios_deskhotel
    where hotel_id=p_hotel and noite=p_noite for update;
  if registro.ocupada_ate > clock_timestamp() then
    return jsonb_build_object('ocupada',true);
  end if;
  select coalesce(jsonb_object_agg(key,value),'{}') into pendentes
    from jsonb_each(p_valores)
    where registro.confirmadas->key is distinct from value or key=any(p_reconferir);
  if pendentes <> '{}' then
    update public.rms_envios_deskhotel set
      confirmadas=registro.confirmadas-array(select jsonb_object_keys(pendentes)),
      tentativa=p_tentativa, ocupada_ate=clock_timestamp()+interval '2 minutes'
    where hotel_id=p_hotel and noite=p_noite returning * into registro;
  end if;
  return jsonb_build_object('pendentes',pendentes,'confirmadas',registro.confirmadas);
end $$;
revoke all on function public.rms_reservar_envio_deskhotel(uuid,date,jsonb,uuid,text[]) from public, anon, authenticated;
grant execute on function public.rms_reservar_envio_deskhotel(uuid,date,jsonb,uuid,text[]) to service_role;
commit;
