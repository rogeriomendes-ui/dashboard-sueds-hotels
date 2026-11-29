begin;
alter table public.dashboard_snapshots add column if not exists conference_parent bigint;
-- Only new conference snapshots have a parent. Zero denotes an empty history.
create unique index dashboard_conference_one_successor
  on public.dashboard_snapshots (conference_parent)
  where source = 'integration_status_v1' and conference_parent is not null;

create function public.check_conference_parent() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  head public.dashboard_snapshots%rowtype;
begin
  select id, created_at into head.id, head.created_at
    from public.dashboard_snapshots where source = 'integration_status_v1'
    order by created_at desc, id desc limit 1;
  if new.conference_parent is distinct from coalesce(head.id, 0)
     or new.created_at <= head.created_at then
    raise sqlstate 'PT409' using message = 'CONFERENCE_VERSION_CONFLICT';
  end if;
  return new;
end;
$$;
create trigger conference_parent_before_insert before insert on public.dashboard_snapshots
  for each row when (new.source = 'integration_status_v1')
  execute function public.check_conference_parent();
commit;
