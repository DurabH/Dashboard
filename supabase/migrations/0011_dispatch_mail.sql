create table public.dispatch_records (
  id uuid primary key default gen_random_uuid(),
  direction text not null check (direction in ('incoming', 'outgoing')),
  item_type text not null check (item_type in ('letter', 'parcel', 'other')),
  tracking_number text,
  record_date date not null,
  sender text not null check (length(trim(sender)) >= 2),
  recipient text not null check (length(trim(recipient)) >= 2),
  department_id uuid references public.departments(id) on delete restrict,
  city text,
  subject text not null check (length(trim(subject)) >= 2),
  received_by text,
  delivery_date date,
  payment_details text,
  signature text,
  handoff_status text check (handoff_status in ('pending', 'delivered')),
  delivered_to text,
  handoff_date date,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dispatch_handoff_matches_direction check (
    (
      direction = 'incoming'
      and handoff_status is not null
      and (
        (
          handoff_status = 'pending'
          and delivered_to is null
          and handoff_date is null
        )
        or (
          handoff_status = 'delivered'
          and delivered_to is not null
          and length(trim(delivered_to)) >= 2
          and handoff_date is not null
        )
      )
    )
    or (
      direction = 'outgoing'
      and handoff_status is null
      and delivered_to is null
      and handoff_date is null
      and signature is null
    )
  )
);

create index idx_dispatch_records_direction_date
  on public.dispatch_records(direction, record_date desc);
create index idx_dispatch_records_handoff
  on public.dispatch_records(handoff_status, record_date desc)
  where direction = 'incoming';
create index idx_dispatch_records_tracking
  on public.dispatch_records(tracking_number)
  where tracking_number is not null;

create trigger trg_dispatch_records_updated_at
  before update on public.dispatch_records
  for each row execute function public.set_updated_at();

grant select, insert on public.dispatch_records to authenticated;
grant update (handoff_status, delivered_to, handoff_date)
  on public.dispatch_records to authenticated;
grant all on public.dispatch_records to service_role;

alter table public.dispatch_records enable row level security;

create policy "dispatch_records_select_authorized"
  on public.dispatch_records for select
  to authenticated
  using (
    public.is_management()
    or public.current_user_module() = 'dispatch'
  );

create policy "dispatch_records_insert_writer"
  on public.dispatch_records for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and (
      public.is_developer()
      or (
        public.current_user_role() = 'employee'
        and public.current_user_module() = 'dispatch'
      )
    )
  );

create policy "dispatch_records_update_writer"
  on public.dispatch_records for update
  to authenticated
  using (
    public.is_developer()
    or (
      public.current_user_role() = 'employee'
      and public.current_user_module() = 'dispatch'
    )
  )
  with check (
    public.is_developer()
    or (
      public.current_user_role() = 'employee'
      and public.current_user_module() = 'dispatch'
    )
  );
