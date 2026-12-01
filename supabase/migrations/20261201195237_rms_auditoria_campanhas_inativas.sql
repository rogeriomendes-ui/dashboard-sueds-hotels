create or replace function public.rms_registrar_cadastro_oferta()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.gravado_em := statement_timestamp();
  if new.origem = 'Campanha RMS' and new.ativa is false
     and current_user = 'postgres' and session_user = current_user and auth.uid() is null then
    new.gravado_por := 'Importação administrativa (' || session_user || ')';
  else
    select p.full_name into strict new.gravado_por
      from public.profiles p where p.id = auth.uid();
  end if;
  return new;
end
$$;

create or replace trigger rms_ofertas_autoria_cadastro before insert on public.rms_ofertas
  for each row execute function public.rms_registrar_cadastro_oferta();
