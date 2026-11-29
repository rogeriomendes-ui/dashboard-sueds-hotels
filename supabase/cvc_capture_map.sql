begin;
create function public.guard_cvc_capture_map() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  incoming jsonb;
  current_channel jsonb;
  head_time timestamptz;
begin
  select item into incoming from jsonb_array_elements(new.payload->'channels') as item where item->>'source'='cvc';
  if incoming is null then return new; end if;
  perform pg_advisory_xact_lock(16017,4317);
  select item,s.created_at into current_channel,head_time
    from public.dashboard_snapshots s, lateral jsonb_array_elements(s.payload->'channels') as item
    where s.source='channel_availability_v1' and item->>'source'='cvc'
    order by s.created_at desc,s.id desc limit 1;
  if current_channel is not null and (
    (incoming->>'capturedAt')::timestamptz < (current_channel->>'capturedAt')::timestamptz
    or (incoming->>'to')::date < (current_channel->>'to')::date
    or ((incoming->>'capturedAt')::timestamptz = (current_channel->>'capturedAt')::timestamptz
        and incoming->'rows' is distinct from current_channel->'rows')
    or new.created_at < head_time
  ) then raise sqlstate 'PT409' using message='CVC_MAP_SUPERSEDED'; end if;
  return new;
end;
$$;
create trigger cvc_capture_map_version before insert on public.dashboard_snapshots
  for each row when (new.source='channel_availability_v1' and new.payload->'channels' @> '[{"source":"cvc"}]'::jsonb)
  execute function public.guard_cvc_capture_map();

create function public.publish_cvc_capture_map(candidate jsonb) returns bigint
language plpgsql security invoker set search_path = '' as $$
declare
  receipt bigint;
  previous jsonb;
begin
  if candidate->>'kind' is distinct from 'channel_availability'
    or jsonb_array_length(candidate->'channels') is distinct from 1
    or candidate#>>'{channels,0,source}' is distinct from 'cvc'
    or candidate#>>'{channels,0,origin}' is distinct from 'cloud'
    then raise sqlstate '22023' using message='INVALID_CVC_MAP'; end if;
  perform pg_advisory_xact_lock(16017,4317);
  select id,payload into receipt,previous from public.dashboard_snapshots
    where source='channel_availability_v1' and payload->'channels' @> '[{"source":"cvc"}]'::jsonb
    order by created_at desc,id desc limit 1;
  if previous->'channels' = candidate->'channels' then return receipt; end if;
  insert into public.dashboard_snapshots(source,period_month,created_at,payload)
    values ('channel_availability_v1',left(candidate->>'generatedAt',7),(candidate->>'generatedAt')::timestamptz,candidate)
    returning id into receipt;
  return receipt;
end;
$$;
revoke all on function public.publish_cvc_capture_map(jsonb) from public,anon,authenticated;
grant execute on function public.publish_cvc_capture_map(jsonb) to service_role;
commit;
