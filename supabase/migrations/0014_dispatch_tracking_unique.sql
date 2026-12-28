do $$
begin
  if exists (
    select lower(trim(tracking_number))
    from public.dispatch_records
    where tracking_number is not null
      and length(trim(tracking_number)) > 0
      and lower(trim(tracking_number)) <> 'by hand'
    group by lower(trim(tracking_number))
    having count(*) > 1
  ) then
    raise exception
      'Cannot make real tracking numbers unique: duplicate tracking numbers already exist across incoming or outgoing records. Correct those records before applying this migration.';
  end if;
end;
$$;

alter table public.dispatch_records
  drop constraint if exists dispatch_incoming_tracking_required;

alter table public.dispatch_records
  drop constraint if exists dispatch_tracking_number_nonblank;

alter table public.dispatch_records
  alter column tracking_number drop not null;

update public.dispatch_records
set tracking_number = null
where tracking_number is not null
  and length(trim(tracking_number)) = 0;

alter table public.dispatch_records
  add constraint dispatch_tracking_number_nonblank
  check (tracking_number is null or length(trim(tracking_number)) > 0);

drop index if exists public.idx_dispatch_records_tracking;

drop index if exists public.dispatch_records_tracking_number_global_unique;

create unique index dispatch_records_real_tracking_number_unique
  on public.dispatch_records (lower(trim(tracking_number)))
  where tracking_number is not null
    and length(trim(tracking_number)) > 0
    and lower(trim(tracking_number)) <> 'by hand';
