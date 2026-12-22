-- =============================================================================
-- Migration 0004: Maintenance & Cash Purchases (Ehsan ul Haq Qureshi)
--
-- Bills have one header and one or more item rows. Amounts use exact numeric
-- values; line amounts are calculated by PostgreSQL from quantity and rate.
-- =============================================================================

create table public.maintenance_bills (
  id uuid primary key default gen_random_uuid(),
  bill_date date not null,
  bill_number text,
  supplier text not null check (length(trim(supplier)) >= 2),
  purchase_type text not null check (
    purchase_type in ('repair_consumable', 'third_party', 'asset_purchase')
  ),
  tax_charges numeric(14,2) not null default 0 check (tax_charges >= 0),
  payment_mode text,
  status text not null default 'pending' check (
    status in ('paid', 'pending', 'partially_paid', 'cancelled')
  ),
  purchased_by text not null check (length(trim(purchased_by)) >= 2),
  remarks text,
  cancel_reason text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (status = 'cancelled' and length(trim(coalesce(cancel_reason, ''))) >= 3)
    or (status <> 'cancelled' and cancel_reason is null)
  )
);

create table public.maintenance_bill_items (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.maintenance_bills(id) on delete restrict,
  description text not null check (length(trim(description)) >= 2),
  category text not null check (length(trim(category)) >= 2),
  location_id uuid references public.locations(id) on delete restrict,
  quantity numeric(14,3) not null check (quantity > 0),
  unit text not null check (length(trim(unit)) >= 1),
  rate numeric(14,2) not null check (rate >= 0),
  amount numeric(14,2) generated always as (round(quantity * rate, 2)) stored,
  created_at timestamptz not null default now()
);

create index idx_maintenance_bills_date
  on public.maintenance_bills(bill_date desc);
create index idx_maintenance_bills_status
  on public.maintenance_bills(status);
create index idx_maintenance_bills_purchase_type
  on public.maintenance_bills(purchase_type);
create index idx_maintenance_bill_items_bill
  on public.maintenance_bill_items(bill_id);
create index idx_maintenance_bill_items_category
  on public.maintenance_bill_items(category);

create trigger trg_maintenance_bills_updated_at
  before update on public.maintenance_bills
  for each row execute function public.set_updated_at();

-- A single RPC keeps bill headers and their required item rows atomic.
create or replace function public.create_maintenance_bill(
  p_bill_date date,
  p_bill_number text,
  p_supplier text,
  p_purchase_type text,
  p_tax_charges numeric,
  p_payment_mode text,
  p_status text,
  p_purchased_by text,
  p_remarks text,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_bill_id uuid;
begin
  if not (
    public.is_developer()
    or (
      public.current_user_module() = 'maintenance'
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid()
          and p.can_write_own_module = true
          and p.status = 'active'
      )
    )
  ) then
    raise exception 'Not authorized to create Maintenance bills';
  end if;

  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Bill items must be provided as an array';
  end if;

  if jsonb_array_length(p_items) < 1 then
    raise exception 'At least one bill item is required';
  end if;

  insert into public.maintenance_bills (
    bill_date,
    bill_number,
    supplier,
    purchase_type,
    tax_charges,
    payment_mode,
    status,
    purchased_by,
    remarks,
    created_by
  ) values (
    p_bill_date,
    nullif(trim(p_bill_number), ''),
    trim(p_supplier),
    p_purchase_type,
    p_tax_charges,
    nullif(trim(p_payment_mode), ''),
    p_status,
    trim(p_purchased_by),
    nullif(trim(p_remarks), ''),
    auth.uid()
  )
  returning id into new_bill_id;

  insert into public.maintenance_bill_items (
    bill_id,
    description,
    category,
    location_id,
    quantity,
    unit,
    rate
  )
  select
    new_bill_id,
    trim(item.description),
    trim(item.category),
    item.location_id,
    item.quantity,
    trim(item.unit),
    item.rate
  from jsonb_to_recordset(p_items) as item(
    description text,
    category text,
    location_id uuid,
    quantity numeric,
    unit text,
    rate numeric
  );

  return new_bill_id;
end;
$$;

revoke all on function public.create_maintenance_bill(
  date, text, text, text, numeric, text, text, text, text, jsonb
) from public, anon;
grant execute on function public.create_maintenance_bill(
  date, text, text, text, numeric, text, text, text, text, jsonb
) to authenticated;

grant select, update on public.maintenance_bills to authenticated;
grant select on public.maintenance_bill_items to authenticated;
grant select, insert, update on public.maintenance_bills to service_role;
grant select, insert on public.maintenance_bill_items to service_role;

alter table public.maintenance_bills enable row level security;
alter table public.maintenance_bill_items enable row level security;

create policy "maintenance_bills_select_authorized"
  on public.maintenance_bills for select
  to authenticated
  using (
    public.is_management()
    or public.current_user_module() = 'maintenance'
  );

create policy "maintenance_bills_insert_writer"
  on public.maintenance_bills for insert
  to authenticated
  with check (
    public.is_developer()
    or (
      public.current_user_module() = 'maintenance'
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid()
          and p.can_write_own_module = true
          and p.status = 'active'
      )
    )
  );

create policy "maintenance_bills_update_writer"
  on public.maintenance_bills for update
  to authenticated
  using (
    public.is_developer()
    or (
      public.current_user_module() = 'maintenance'
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid()
          and p.can_write_own_module = true
          and p.status = 'active'
      )
    )
  )
  with check (
    public.is_developer()
    or (
      public.current_user_module() = 'maintenance'
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid()
          and p.can_write_own_module = true
          and p.status = 'active'
      )
    )
  );

create policy "maintenance_bill_items_select_authorized"
  on public.maintenance_bill_items for select
  to authenticated
  using (
    public.is_management()
    or public.current_user_module() = 'maintenance'
  );

create policy "maintenance_bill_items_insert_writer"
  on public.maintenance_bill_items for insert
  to authenticated
  with check (
    public.is_developer()
    or (
      public.current_user_module() = 'maintenance'
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid()
          and p.can_write_own_module = true
          and p.status = 'active'
      )
    )
  );

-- Application writes to bills are limited to the status/cancellation fields.
revoke update on public.maintenance_bills from authenticated;
grant update (status, cancel_reason) on public.maintenance_bills to authenticated;
