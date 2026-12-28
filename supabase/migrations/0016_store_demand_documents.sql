-- Demand PDFs are staged for review before becoming Store department requests.
-- Their requested quantities never change inventory or the PR/GRN registers.

alter table public.store_requests
  add column source_request_number text,
  add column designation text,
  add column delivery_service_date date,
  add column location_department text,
  add column approval_progress smallint not null default 0
    check (approval_progress between 0 and 5);

alter table public.store_request_items
  add column estimated_cost numeric(14,2)
    check (estimated_cost is null or estimated_cost >= 0),
  add column budget_head text,
  add column available_budget text,
  add column budget_type text;

create table public.store_demand_imports (
  id uuid primary key default gen_random_uuid(),
  source_file_name text not null check (length(trim(source_file_name)) between 1 and 255),
  cloudinary_public_id text not null unique,
  status text not null default 'uploading'
    check (status in ('uploading', 'needs_review', 'confirmed', 'failed')),
  extracted_data jsonb not null default '{}'::jsonb,
  extraction_warning text,
  upload_error text,
  uploaded_by uuid not null references auth.users(id) on delete restrict,
  confirmed_request_id uuid unique
    references public.store_requests(id) on delete restrict,
  reviewed_by uuid references auth.users(id) on delete restrict,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint store_demand_imports_confirmation_consistent check (
    (status = 'confirmed' and confirmed_request_id is not null and confirmed_at is not null)
    or (status <> 'confirmed' and confirmed_request_id is null and confirmed_at is null)
  )
);

create index idx_store_demand_imports_uploader
  on public.store_demand_imports(uploaded_by, created_at desc);
create index idx_store_demand_imports_status
  on public.store_demand_imports(status, created_at desc);

create trigger trg_store_demand_imports_updated_at
  before update on public.store_demand_imports
  for each row execute function public.set_updated_at();

create or replace function public.guard_store_demand_import_update()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if new.id is distinct from old.id
    or new.uploaded_by is distinct from old.uploaded_by
    or new.cloudinary_public_id is distinct from old.cloudinary_public_id
    or new.created_at is distinct from old.created_at then
    raise exception 'Demand PDF identity and storage metadata are immutable';
  end if;

  if old.status = 'confirmed' then
    raise exception 'Confirmed demand PDF records cannot be changed';
  end if;

  if new.status = 'confirmed' then
    if old.status <> 'needs_review'
      or current_setting('app.store_demand_import_confirm_id', true)
        is distinct from new.id::text then
      raise exception 'Demand PDFs must be confirmed through the confirmation action';
    end if;
  elsif new.confirmed_request_id is distinct from old.confirmed_request_id
    or new.reviewed_by is distinct from old.reviewed_by
    or new.confirmed_at is distinct from old.confirmed_at then
    raise exception 'Demand PDF confirmation metadata is managed by the confirmation action';
  end if;

  if old.status = 'needs_review' and new.status not in ('needs_review', 'confirmed') then
    raise exception 'Demand PDF review status cannot be reverted';
  end if;
  if old.status = 'failed' and new.status not in ('failed', 'uploading') then
    raise exception 'Failed demand PDF uploads must be retried';
  end if;
  if old.status = 'uploading' and new.status not in ('uploading', 'needs_review', 'failed') then
    raise exception 'Invalid demand PDF upload status transition';
  end if;

  return new;
end;
$$;

create trigger trg_guard_store_demand_import_update
  before update on public.store_demand_imports
  for each row execute function public.guard_store_demand_import_update();

grant select, insert, update on public.store_demand_imports to authenticated;
alter table public.store_demand_imports enable row level security;

create policy "store_demand_imports_select_authorized"
  on public.store_demand_imports
  for select to authenticated
  using (uploaded_by = auth.uid() or public.is_management());

create policy "store_demand_imports_insert_authorized"
  on public.store_demand_imports
  for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and cloudinary_public_id = 'demands/' || id::text || '.pdf'
    and status = 'uploading'
    and confirmed_request_id is null
    and reviewed_by is null
    and confirmed_at is null
    and (
      public.is_developer()
      or (
        public.current_user_role() = 'employee'
        and public.current_user_module() = 'store'
        and exists (
          select 1
          from public.profiles p
          where p.id = auth.uid()
            and p.can_write_own_module = true
            and p.status = 'active'
        )
      )
    )
  );

create policy "store_demand_imports_update_authorized"
  on public.store_demand_imports
  for update to authenticated
  using (
    public.is_developer()
    or (
      uploaded_by = auth.uid()
      and public.current_user_role() = 'employee'
      and public.current_user_module() = 'store'
      and exists (
        select 1
        from public.profiles p
        where p.id = auth.uid()
          and p.can_write_own_module = true
          and p.status = 'active'
      )
    )
  )
  with check (
    public.is_developer()
    or (
      uploaded_by = auth.uid()
      and public.current_user_role() = 'employee'
      and public.current_user_module() = 'store'
      and exists (
        select 1
        from public.profiles p
        where p.id = auth.uid()
          and p.can_write_own_module = true
          and p.status = 'active'
      )
    )
  );

create or replace function public.confirm_store_demand_import(
  p_import_id uuid,
  p_request_date date,
  p_department_id uuid,
  p_requested_by text,
  p_remarks text,
  p_source_request_number text,
  p_designation text,
  p_delivery_service_date date,
  p_location_department text,
  p_approval_progress smallint,
  p_items jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  source_import public.store_demand_imports%rowtype;
  new_request_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  if not (
    public.is_developer()
    or (
      public.current_user_role() = 'employee'
      and public.current_user_module() = 'store'
      and exists (
        select 1
        from public.profiles p
        where p.id = auth.uid()
          and p.can_write_own_module = true
          and p.status = 'active'
      )
    )
  ) then
    raise exception 'Not authorized to confirm Store demand documents';
  end if;

  select *
  into source_import
  from public.store_demand_imports
  where id = p_import_id
  for update;

  if not found or source_import.status <> 'needs_review' then
    raise exception 'Demand document is not ready for confirmation';
  end if;

  if source_import.uploaded_by <> auth.uid() and not public.is_developer() then
    raise exception 'Only the uploader or Developer can confirm this demand';
  end if;

  if p_request_date is null
    or p_requested_by is null
    or length(trim(p_requested_by)) not between 2 and 120
    or length(trim(coalesce(p_remarks, ''))) > 2000
    or length(trim(coalesce(p_source_request_number, ''))) > 120
    or length(trim(coalesce(p_designation, ''))) > 120
    or length(trim(coalesce(p_location_department, ''))) > 240
    or p_approval_progress is null
    or p_approval_progress not between 0 and 5
    or p_items is null
    or jsonb_typeof(p_items) is distinct from 'array'
    or jsonb_array_length(p_items) < 1
    or jsonb_array_length(p_items) > 100 then
    raise exception 'Demand form contains invalid or incomplete values';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as item(
      item_name text,
      quantity numeric,
      unit text,
      estimated_cost numeric,
      budget_head text,
      available_budget text,
      budget_type text
    )
    where item.item_name is null
      or length(trim(item.item_name)) not between 2 and 300
      or item.quantity is null
      or item.quantity <= 0
      or item.quantity > 99999999999.999
      or item.quantity <> round(item.quantity, 3)
      or item.unit is null
      or length(trim(item.unit)) not between 1 and 40
      or (item.estimated_cost is not null and item.estimated_cost < 0)
      or item.estimated_cost > 999999999999.99
      or item.estimated_cost <> round(item.estimated_cost, 2)
      or length(trim(coalesce(item.budget_head, ''))) > 160
      or length(trim(coalesce(item.available_budget, ''))) > 160
      or length(trim(coalesce(item.budget_type, ''))) > 120
  ) then
    raise exception 'Demand form contains invalid item values';
  end if;

  insert into public.store_requests (
    request_date,
    department_id,
    requested_by,
    remarks,
    source_request_number,
    designation,
    delivery_service_date,
    location_department,
    approval_progress,
    created_by
  ) values (
    p_request_date,
    p_department_id,
    trim(p_requested_by),
    nullif(trim(p_remarks), ''),
    nullif(trim(p_source_request_number), ''),
    nullif(trim(p_designation), ''),
    p_delivery_service_date,
    nullif(trim(p_location_department), ''),
    p_approval_progress,
    auth.uid()
  )
  returning id into new_request_id;

  insert into public.store_request_items (
    request_id,
    item_name,
    quantity,
    unit,
    estimated_cost,
    budget_head,
    available_budget,
    budget_type
  )
  select
    new_request_id,
    trim(item.item_name),
    item.quantity,
    trim(item.unit),
    item.estimated_cost,
    nullif(trim(item.budget_head), ''),
    nullif(trim(item.available_budget), ''),
    nullif(trim(item.budget_type), '')
  from jsonb_to_recordset(p_items) as item(
    item_name text,
    quantity numeric,
    unit text,
    estimated_cost numeric,
    budget_head text,
    available_budget text,
    budget_type text
  );

  perform set_config(
    'app.store_demand_import_confirm_id',
    p_import_id::text,
    true
  );

  update public.store_demand_imports
  set status = 'confirmed',
      confirmed_request_id = new_request_id,
      reviewed_by = auth.uid(),
      confirmed_at = now(),
      upload_error = null
  where id = p_import_id;

  return new_request_id;
end;
$$;

revoke all on function public.confirm_store_demand_import(
  uuid, date, uuid, text, text, text, text, date, text, smallint, jsonb
) from public, anon;
grant execute on function public.confirm_store_demand_import(
  uuid, date, uuid, text, text, text, text, date, text, smallint, jsonb
) to authenticated;
