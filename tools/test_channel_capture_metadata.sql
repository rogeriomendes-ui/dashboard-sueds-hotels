-- Disposable PostgreSQL only. Run after creating an empty test database.
\set ON_ERROR_STOP on
create role anon;
create role authenticated;
create role service_role bypassrls;
create table public.dashboard_snapshots(id bigint primary key, source text, payload jsonb);
alter table public.dashboard_snapshots enable row level security;
grant select on public.dashboard_snapshots to service_role;
\ir ../supabase/migrations/20261129123016_channel_capture_metadata.sql

insert into public.dashboard_snapshots values
 (1,'integration_status_v1','{"channels":[{"source":"juniper","capturedAt":"2026-11-28T12:00:00Z","from":"2026-01-01","to":"2026-11-27","available":true,"hotels":["A"],"sourceCounts":{"reservations":1},"archiveSha256":"old","records":[{"guest":"PRIVATE"}]},{"source":"cvc","available":false}]}'),
 (2,'integration_status_v1','{"channels":[{"source":"juniper","archiveSha256":"new"}]}'),
 (3,'channel_availability_v1','{"channels":[]}'),
 (4,'unrelated','{"channels":[{"source":"juniper"}]}');

set role service_role;
do $test$
declare actual jsonb;
begin
  select channels into actual from public.channel_capture_metadata(1,'integration_status_v1');
  if actual->0->>'archiveSha256' <> 'old' then raise exception 'Snapshot pin lost'; end if;
  if actual->0->'sourceCounts'->>'reservations' <> '1' then raise exception 'Receipt counts lost'; end if;
  if actual->0->'available' <> 'true'::jsonb then raise exception 'Boolean changed'; end if;
  if jsonb_array_length(actual) <> 2 then raise exception 'Other channel lost'; end if;
  if actual::text like '%PRIVATE%' or actual->0 ? 'records' then raise exception 'Private data leaked'; end if;
  if exists(select from public.channel_capture_metadata(1,'channel_availability_v1')) then raise exception 'Source mismatch accepted'; end if;
  if exists(select from public.channel_capture_metadata(4,'unrelated')) then raise exception 'Unrelated source exposed'; end if;
  if exists(select from public.channel_capture_metadata(99,'integration_status_v1')) then raise exception 'Missing version accepted'; end if;
  if (select channels from public.channel_capture_metadata(3,'channel_availability_v1')) <> '[]'::jsonb then raise exception 'Empty capture changed'; end if;
end
$test$;
reset role;
do $test$
begin
  if has_function_privilege('anon','public.channel_capture_metadata(bigint,text)','execute')
    or has_function_privilege('authenticated','public.channel_capture_metadata(bigint,text)','execute')
    then raise exception 'Browser role has RPC access'; end if;
  if (select prosecdef from pg_proc where oid='public.channel_capture_metadata(bigint,text)'::regprocedure)
    then raise exception 'RPC bypasses caller permissions'; end if;
end
$test$;
select 'PASS: pinned version, metadata only, empty/missing/source checks, backend-only invoker' as result;
