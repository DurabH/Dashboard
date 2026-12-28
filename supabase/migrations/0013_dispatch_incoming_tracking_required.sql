do $$
begin
  if exists (
    select 1
    from public.dispatch_records
    where direction = 'incoming'
      and (tracking_number is null or length(trim(tracking_number)) = 0)
  ) then
    raise exception
      'Cannot require incoming tracking numbers: existing incoming records have blank tracking numbers. Correct those records before applying this migration.';
  end if;
end;
$$;

alter table public.dispatch_records
  drop constraint if exists dispatch_incoming_tracking_required;

alter table public.dispatch_records
  add constraint dispatch_incoming_tracking_required
  check (
    direction <> 'incoming'
    or (
      tracking_number is not null
      and length(trim(tracking_number)) > 0
    )
  );
