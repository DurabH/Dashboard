do $$
begin
  if exists (
    select 1
    from public.dispatch_records
    where direction = 'outgoing'
      and (
        (received_by is null) <> (delivery_date is null)
        or (
          received_by is not null
          and length(trim(received_by)) < 2
        )
      )
  ) then
    raise exception
      'Cannot add outgoing receipt tracking: existing outgoing records have incomplete receipt details. Correct those records before applying this migration.';
  end if;
end;
$$;

alter table public.dispatch_records
  add constraint dispatch_outgoing_receipt_fields_complete
  check (
    direction <> 'outgoing'
    or (
      (received_by is null and delivery_date is null)
      or (
        received_by is not null
        and length(trim(received_by)) >= 2
        and delivery_date is not null
      )
    )
  );

grant update (received_by, delivery_date, signature)
  on public.dispatch_records to authenticated;
