alter table public.dispatch_records
  alter column subject drop not null;

alter table public.dispatch_records
  drop constraint if exists dispatch_records_item_type_check;

alter table public.dispatch_records
  add constraint dispatch_records_item_type_check
  check (item_type in ('letter', 'envelope', 'parcel', 'other'));
