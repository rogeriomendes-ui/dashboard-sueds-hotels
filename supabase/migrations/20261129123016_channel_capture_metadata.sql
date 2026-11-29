begin;

-- Read-only, pinned snapshot metadata. Never return reservation rows or payload.
create function public.channel_capture_metadata(snapshot_id bigint, snapshot_source text)
returns table(channels jsonb)
language sql stable security invoker
set search_path = ''
as $function$
  select (
    select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb)
    from jsonb_to_recordset(coalesce(s.payload->'channels', '[]'::jsonb)) as c(
      source jsonb, origin jsonb, "capturedAt" jsonb, "from" jsonb,
      "to" jsonb, hotels jsonb, available jsonb, "sourceCounts" jsonb,
      "archiveSha256" jsonb
    )
  ) as channels
  from public.dashboard_snapshots s
  where s.id = snapshot_id and s.source = snapshot_source
    and snapshot_source in ('integration_status_v1', 'channel_availability_v1');
$function$;

-- Same backend identity already allowed to read snapshots. No browser access.
revoke all on function public.channel_capture_metadata(bigint,text) from public, anon, authenticated;
grant execute on function public.channel_capture_metadata(bigint,text) to service_role;
notify pgrst, 'reload schema';
commit;
