-- =============================================================================
-- Migration 0006: Store & Inventory (Shakeel Ahmed)
--
-- Covers inventory, item requests, purchase requisitions (PR), goods received
-- notes (GRN), partial deliveries, and item issues.
-- =============================================================================

create sequence if not exists public.store_request_ref_seq start 1;
create sequence if not exists public.store_pr_ref_seq start 1;
create sequence if not exists public.store_grn_ref_seq start 1;
create sequence if not exists public.store_issue_ref_seq start 1;

create table public.store_inventory_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) >= 2),
  category text,
  unit text not null check (length(trim(unit)) >= 1),
  on_hand numeric(14,3) not null default 0 check (on_hand >= 0),
  reorder_level numeric(14,3) not null default 0 check (reorder_level >= 0),
  is_active boolean not null default true,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_store_inventory_items_name on public.store_inventory_items(name);
create index idx_store_inventory_items_active on public.store_inventory_items(is_active);

create trigger trg_store_inventory_items_updated_at
  before update on public.store_inventory_items
  for each row execute function public.set_updated_at();

create table public.store_requests (
  id uuid primary key default gen_random_uuid(),
  reference_no text not null unique default (
    'SR-' || to_char(now() at time zone 'Asia/Karachi', 'YYYY') || '-' ||
    lpad(nextval('public.store_request_ref_seq')::text, 4, '0')
  ),
  request_date date not null,
  department_id uuid references public.departments(id) on delete restrict,
  cost_center_id uuid references public.cost_centers(id) on delete restrict,
  requested_by text not null check (length(trim(requested_by)) >= 2),
  remarks text,
  status text not null default 'open' check (
    status in ('open', 'stock_available', 'purchasing', 'partially_issued', 'issued', 'cancelled')
  ),
  cancel_reason text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.store_request_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.store_requests(id) on delete restrict,
  inventory_item_id uuid references public.store_inventory_items(id) on delete restrict,
  item_name text not null check (length(trim(item_name)) >= 2),
  quantity numeric(14,3) not null check (quantity > 0),
  unit text not null check (length(trim(unit)) >= 1),
  issued_quantity numeric(14,3) not null default 0 check (issued_quantity >= 0),
  created_at timestamptz not null default now()
);

create index idx_store_requests_date on public.store_requests(request_date desc);
create index idx_store_requests_status on public.store_requests(status);
create index idx_store_request_items_request on public.store_request_items(request_id);
create index idx_store_request_items_inventory on public.store_request_items(inventory_item_id);

create trigger trg_store_requests_updated_at
  before update on public.store_requests
  for each row execute function public.set_updated_at();

create table public.store_purchase_requisitions (
  id uuid primary key default gen_random_uuid(),
  reference_no text not null unique default (
    'PR-' || to_char(now() at time zone 'Asia/Karachi', 'YYYY') || '-' ||
    lpad(nextval('public.store_pr_ref_seq')::text, 4, '0')
  ),
  demand_received_date date not null,
  department_id uuid references public.departments(id) on delete restrict,
  cost_center_id uuid references public.cost_centers(id) on delete restrict,
  gl_account text,
  pr_number text,
  sent_back_to_procurement_date date,
  remarks text,
  status text not null default 'open' check (
    status in ('open', 'sent_to_procurement', 'po_placed', 'cancelled')
  ),
  cancel_reason text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.store_purchase_requisition_items (
  id uuid primary key default gen_random_uuid(),
  requisition_id uuid not null references public.store_purchase_requisitions(id) on delete restrict,
  item_name text not null check (length(trim(item_name)) >= 2),
  quantity numeric(14,3) not null check (quantity > 0),
  unit text not null check (length(trim(unit)) >= 1),
  amount numeric(14,2) not null default 0 check (amount >= 0),
  created_at timestamptz not null default now()
);

create index idx_store_pr_date on public.store_purchase_requisitions(demand_received_date desc);
create index idx_store_pr_status on public.store_purchase_requisitions(status);
create index idx_store_pr_items_requisition on public.store_purchase_requisition_items(requisition_id);

create trigger trg_store_purchase_requisitions_updated_at
  before update on public.store_purchase_requisitions
  for each row execute function public.set_updated_at();

create table public.store_grns (
  id uuid primary key default gen_random_uuid(),
  reference_no text not null unique default (
    'GRN-' || to_char(now() at time zone 'Asia/Karachi', 'YYYY') || '-' ||
    lpad(nextval('public.store_grn_ref_seq')::text, 4, '0')
  ),
  invoice_received_date date not null,
  department_id uuid references public.departments(id) on delete restrict,
  grn_type text not null default 'goods',
  grn_number text,
  amount numeric(14,2) not null default 0 check (amount >= 0),
  po_number text,
  sent_back_to_procurement_date date,
  remarks text,
  status text not null default 'received' check (
    status in ('received', 'partial', 'cancelled')
  ),
  cancel_reason text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.store_grn_items (
  id uuid primary key default gen_random_uuid(),
  grn_id uuid not null references public.store_grns(id) on delete restrict,
  inventory_item_id uuid not null references public.store_inventory_items(id) on delete restrict,
  quantity_received numeric(14,3) not null check (quantity_received > 0),
  unit text not null check (length(trim(unit)) >= 1),
  unit_cost numeric(14,2) not null default 0 check (unit_cost >= 0),
  created_at timestamptz not null default now()
);

create index idx_store_grns_date on public.store_grns(invoice_received_date desc);
create index idx_store_grns_status on public.store_grns(status);
create index idx_store_grn_items_grn on public.store_grn_items(grn_id);

create trigger trg_store_grns_updated_at
  before update on public.store_grns
  for each row execute function public.set_updated_at();

create table public.store_issues (
  id uuid primary key default gen_random_uuid(),
  reference_no text not null unique default (
    'SI-' || to_char(now() at time zone 'Asia/Karachi', 'YYYY') || '-' ||
    lpad(nextval('public.store_issue_ref_seq')::text, 4, '0')
  ),
  issue_date date not null,
  department_id uuid references public.departments(id) on delete restrict,
  request_id uuid references public.store_requests(id) on delete restrict,
  issued_to text not null check (length(trim(issued_to)) >= 2),
  remarks text,
  status text not null default 'issued' check (
    status in ('issued', 'cancelled')
  ),
  cancel_reason text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.store_issue_items (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.store_issues(id) on delete restrict,
  inventory_item_id uuid not null references public.store_inventory_items(id) on delete restrict,
  request_item_id uuid references public.store_request_items(id) on delete restrict,
  quantity numeric(14,3) not null check (quantity > 0),
  unit text not null check (length(trim(unit)) >= 1),
  created_at timestamptz not null default now()
);

create index idx_store_issues_date on public.store_issues(issue_date desc);
create index idx_store_issues_request on public.store_issues(request_id);
create index idx_store_issue_items_issue on public.store_issue_items(issue_id);

create trigger trg_store_issues_updated_at
  before update on public.store_issues
  for each row execute function public.set_updated_at();

-- Atomic stock receipt: insert GRN and increase inventory.
create or replace function public.receive_store_grn(
  p_invoice_received_date date,
  p_department_id uuid,
  p_grn_type text,
  p_grn_number text,
  p_amount numeric,
  p_po_number text,
  p_sent_back_to_procurement_date date,
  p_remarks text,
  p_status text,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_grn_id uuid;
begin
  if not (
    public.is_developer()
    or (
      public.current_user_module() = 'store'
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid()
          and p.can_write_own_module = true
          and p.status = 'active'
      )
    )
  ) then raise exception 'Not authorized to receive Store goods'; end if;

  if p_items is null or jsonb_typeof(p_items) is distinct from 'array'
    or jsonb_array_length(p_items) < 1 then
    raise exception 'At least one GRN item is required';
  end if;

  insert into public.store_grns (
    invoice_received_date, department_id, grn_type, grn_number, amount,
    po_number, sent_back_to_procurement_date, remarks, status, created_by
  ) values (
    p_invoice_received_date, p_department_id, p_grn_type,
    nullif(trim(p_grn_number), ''), p_amount,
    nullif(trim(p_po_number), ''), p_sent_back_to_procurement_date,
    nullif(trim(p_remarks), ''), p_status, auth.uid()
  ) returning id into new_grn_id;

  insert into public.store_grn_items (
    grn_id, inventory_item_id, quantity_received, unit, unit_cost
  )
  select
    new_grn_id,
    item.inventory_item_id,
    item.quantity_received,
    trim(item.unit),
    item.unit_cost
  from jsonb_to_recordset(p_items) as item(
    inventory_item_id uuid,
    quantity_received numeric,
    unit text,
    unit_cost numeric
  );

  update public.store_inventory_items inventory
  set on_hand = inventory.on_hand + item.quantity_received
  from jsonb_to_recordset(p_items) as item(
    inventory_item_id uuid,
    quantity_received numeric,
    unit text,
    unit_cost numeric
  )
  where inventory.id = item.inventory_item_id;

  return new_grn_id;
end;
$$;

-- Atomic item issue: lock stock, reject insufficient quantities, and update issued quantities.
create or replace function public.issue_store_items(
  p_issue_date date,
  p_department_id uuid,
  p_request_id uuid,
  p_issued_to text,
  p_remarks text,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_issue_id uuid;
  item record;
begin
  if not (
    public.is_developer()
    or (
      public.current_user_module() = 'store'
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid()
          and p.can_write_own_module = true
          and p.status = 'active'
      )
    )
  ) then raise exception 'Not authorized to issue Store items'; end if;

  if p_items is null or jsonb_typeof(p_items) is distinct from 'array'
    or jsonb_array_length(p_items) < 1 then
    raise exception 'At least one issue item is required';
  end if;

  for item in
    select
      issue_item.inventory_item_id,
      issue_item.quantity
    from jsonb_to_recordset(p_items) as issue_item(
      inventory_item_id uuid,
      request_item_id uuid,
      quantity numeric,
      unit text
    )
  loop
    if (select on_hand from public.store_inventory_items
        where id = item.inventory_item_id for update) < item.quantity then
      raise exception 'Insufficient stock for item %', item.inventory_item_id;
    end if;
  end loop;

  insert into public.store_issues (
    issue_date, department_id, request_id, issued_to, remarks, created_by
  ) values (
    p_issue_date, p_department_id, p_request_id, trim(p_issued_to),
    nullif(trim(p_remarks), ''), auth.uid()
  ) returning id into new_issue_id;

  insert into public.store_issue_items (
    issue_id, inventory_item_id, request_item_id, quantity, unit
  )
  select
    new_issue_id,
    issue_item.inventory_item_id,
    issue_item.request_item_id,
    issue_item.quantity,
    trim(issue_item.unit)
  from jsonb_to_recordset(p_items) as issue_item(
    inventory_item_id uuid,
    request_item_id uuid,
    quantity numeric,
    unit text
  );

  update public.store_inventory_items inventory
  set on_hand = inventory.on_hand - issue_item.quantity
  from jsonb_to_recordset(p_items) as issue_item(
    inventory_item_id uuid,
    request_item_id uuid,
    quantity numeric,
    unit text
  )
  where inventory.id = issue_item.inventory_item_id;

  update public.store_request_items request_item
  set issued_quantity = request_item.issued_quantity + issue_item.quantity
  from jsonb_to_recordset(p_items) as issue_item(
    inventory_item_id uuid,
    request_item_id uuid,
    quantity numeric,
    unit text
  )
  where request_item.id = issue_item.request_item_id;

  if p_request_id is not null then
    update public.store_requests request
    set status = case
      when exists (
        select 1
        from public.store_request_items item
        where item.request_id = p_request_id
          and item.issued_quantity < item.quantity
      ) then 'partially_issued'
      else 'issued'
    end
    where request.id = p_request_id;
  end if;

  return new_issue_id;
end;
$$;

revoke all on function public.receive_store_grn(date, uuid, text, text, numeric, text, date, text, text, jsonb) from public, anon;
grant execute on function public.receive_store_grn(date, uuid, text, text, numeric, text, date, text, text, jsonb) to authenticated;
revoke all on function public.issue_store_items(date, uuid, uuid, text, text, jsonb) from public, anon;
grant execute on function public.issue_store_items(date, uuid, uuid, text, text, jsonb) to authenticated;

grant select, insert, update on public.store_inventory_items to authenticated;
grant select, insert, update on public.store_requests to authenticated;
grant select, insert, update on public.store_request_items to authenticated;
grant select, insert, update on public.store_purchase_requisitions to authenticated;
grant select, insert, update on public.store_purchase_requisition_items to authenticated;
grant select, insert, update on public.store_grns to authenticated;
grant select, insert on public.store_grn_items to authenticated;
grant select, insert, update on public.store_issues to authenticated;
grant select, insert on public.store_issue_items to authenticated;

grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

alter table public.store_inventory_items enable row level security;
alter table public.store_requests enable row level security;
alter table public.store_request_items enable row level security;
alter table public.store_purchase_requisitions enable row level security;
alter table public.store_purchase_requisition_items enable row level security;
alter table public.store_grns enable row level security;
alter table public.store_grn_items enable row level security;
alter table public.store_issues enable row level security;
alter table public.store_issue_items enable row level security;

create policy "store_inventory_select_authorized" on public.store_inventory_items
  for select to authenticated using (public.is_management() or public.current_user_module() = 'store');
create policy "store_inventory_write_authorized" on public.store_inventory_items
  for all to authenticated using (
    public.is_developer() or (public.current_user_module() = 'store' and exists (
      select 1 from public.profiles p where p.id = auth.uid()
        and p.can_write_own_module = true and p.status = 'active'
    ))
  ) with check (
    public.is_developer() or (public.current_user_module() = 'store' and exists (
      select 1 from public.profiles p where p.id = auth.uid()
        and p.can_write_own_module = true and p.status = 'active'
    ))
  );

create policy "store_requests_select_authorized" on public.store_requests
  for select to authenticated using (public.is_management() or public.current_user_module() = 'store');
create policy "store_requests_write_authorized" on public.store_requests
  for all to authenticated using (
    public.is_developer() or (public.current_user_module() = 'store' and exists (
      select 1 from public.profiles p where p.id = auth.uid()
        and p.can_write_own_module = true and p.status = 'active'
    ))
  ) with check (
    public.is_developer() or (public.current_user_module() = 'store' and exists (
      select 1 from public.profiles p where p.id = auth.uid()
        and p.can_write_own_module = true and p.status = 'active'
    ))
  );

create policy "store_request_items_select_authorized" on public.store_request_items
  for select to authenticated using (public.is_management() or public.current_user_module() = 'store');
create policy "store_request_items_write_authorized" on public.store_request_items
  for all to authenticated using (
    public.is_developer() or (public.current_user_module() = 'store' and exists (
      select 1 from public.profiles p where p.id = auth.uid()
        and p.can_write_own_module = true and p.status = 'active'
    ))
  ) with check (
    public.is_developer() or (public.current_user_module() = 'store' and exists (
      select 1 from public.profiles p where p.id = auth.uid()
        and p.can_write_own_module = true and p.status = 'active'
    ))
  );

grant usage, select on
  public.store_request_ref_seq,
  public.store_pr_ref_seq,
  public.store_grn_ref_seq,
  public.store_issue_ref_seq
to authenticated, service_role;

create policy "store_pr_select_authorized" on public.store_purchase_requisitions
  for select to authenticated using (public.is_management() or public.current_user_module() = 'store');
create policy "store_pr_write_authorized" on public.store_purchase_requisitions
  for all to authenticated using (
    public.is_developer() or (public.current_user_module() = 'store' and exists (
      select 1 from public.profiles p where p.id = auth.uid()
        and p.can_write_own_module = true and p.status = 'active'
    ))
  ) with check (
    public.is_developer() or (public.current_user_module() = 'store' and exists (
      select 1 from public.profiles p where p.id = auth.uid()
        and p.can_write_own_module = true and p.status = 'active'
    ))
  );

create policy "store_pr_items_select_authorized" on public.store_purchase_requisition_items
  for select to authenticated using (public.is_management() or public.current_user_module() = 'store');
create policy "store_pr_items_write_authorized" on public.store_purchase_requisition_items
  for all to authenticated using (
    public.is_developer() or (public.current_user_module() = 'store' and exists (
      select 1 from public.profiles p where p.id = auth.uid()
        and p.can_write_own_module = true and p.status = 'active'
    ))
  ) with check (
    public.is_developer() or (public.current_user_module() = 'store' and exists (
      select 1 from public.profiles p where p.id = auth.uid()
        and p.can_write_own_module = true and p.status = 'active'
    ))
  );

create policy "store_grns_select_authorized" on public.store_grns
  for select to authenticated using (public.is_management() or public.current_user_module() = 'store');
create policy "store_grns_write_authorized" on public.store_grns
  for all to authenticated using (
    public.is_developer() or (public.current_user_module() = 'store' and exists (
      select 1 from public.profiles p where p.id = auth.uid()
        and p.can_write_own_module = true and p.status = 'active'
    ))
  ) with check (
    public.is_developer() or (public.current_user_module() = 'store' and exists (
      select 1 from public.profiles p where p.id = auth.uid()
        and p.can_write_own_module = true and p.status = 'active'
    ))
  );

create policy "store_grn_items_select_authorized" on public.store_grn_items
  for select to authenticated using (public.is_management() or public.current_user_module() = 'store');
create policy "store_grn_items_write_authorized" on public.store_grn_items
  for all to authenticated using (
    public.is_developer() or (public.current_user_module() = 'store' and exists (
      select 1 from public.profiles p where p.id = auth.uid()
        and p.can_write_own_module = true and p.status = 'active'
    ))
  ) with check (
    public.is_developer() or (public.current_user_module() = 'store' and exists (
      select 1 from public.profiles p where p.id = auth.uid()
        and p.can_write_own_module = true and p.status = 'active'
    ))
  );

create policy "store_issues_select_authorized" on public.store_issues
  for select to authenticated using (public.is_management() or public.current_user_module() = 'store');
create policy "store_issues_write_authorized" on public.store_issues
  for all to authenticated using (
    public.is_developer() or (public.current_user_module() = 'store' and exists (
      select 1 from public.profiles p where p.id = auth.uid()
        and p.can_write_own_module = true and p.status = 'active'
    ))
  ) with check (
    public.is_developer() or (public.current_user_module() = 'store' and exists (
      select 1 from public.profiles p where p.id = auth.uid()
        and p.can_write_own_module = true and p.status = 'active'
    ))
  );

create policy "store_issue_items_select_authorized" on public.store_issue_items
  for select to authenticated using (public.is_management() or public.current_user_module() = 'store');
create policy "store_issue_items_write_authorized" on public.store_issue_items
  for all to authenticated using (
    public.is_developer() or (public.current_user_module() = 'store' and exists (
      select 1 from public.profiles p where p.id = auth.uid()
        and p.can_write_own_module = true and p.status = 'active'
    ))
  ) with check (
    public.is_developer() or (public.current_user_module() = 'store' and exists (
      select 1 from public.profiles p where p.id = auth.uid()
        and p.can_write_own_module = true and p.status = 'active'
    ))
  );
