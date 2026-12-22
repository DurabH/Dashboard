-- =============================================================================
-- Migration 0001: Foundation Auth, Staff Profiles, Dual-Approval Deactivation,
--                 Shared Controlled Lists, Audit Logs, and Row Level Security
-- Project: Administration Department Dashboard (Riphah International University)
--
-- Notes:
-- - Auto-grant is disabled in Supabase, so every schema/table grant is explicit.
-- - No DELETE grants are given on business or audit tables (soft-deactivation
--   preserves historical attribution and audit trails).
-- - Normal browser/SSR requests run under the signed-in user's JWT so RLS applies.
--   Sensitive multi-step writes (creating auth users, dual-approval deactivation,
--   audit logging) run in server actions after strict role verification.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Utility Trigger: Keep updated_at current
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Controlled Module Catalog (named by work area, not person)
-- -----------------------------------------------------------------------------
create table public.modules (
  key text primary key check (
    key in (
      'store',
      'dispatch',
      'finance',
      'petty-cash',
      'technical',
      'maintenance'
    )
  ),
  title text not null,
  short_title text not null,
  default_staff_title text not null,
  summary text not null,
  display_order smallint not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_modules_updated_at
  before update on public.modules
  for each row execute function public.set_updated_at();

insert into public.modules (key, title, short_title, default_staff_title, summary, display_order)
values
  ('store', 'Store & Inventory', 'Store', 'Store Officer', 'Item requests, stock checks, issuing, purchase requisitions (PR), and goods received notes (GRN).', 1),
  ('dispatch', 'Dispatch & Mail', 'Dispatch', 'Dispatch Assistant', 'Incoming and outgoing letters, parcels, courier tracking references, and delivery records.', 2),
  ('finance', 'FICO, Invoices & Utilities', 'Finance', 'FICO & Invoices Coordinator', 'Direct invoices, SAP FICO references, utility bills, visiting salaries, and cash/vendor handoffs.', 3),
  ('petty-cash', 'Petty Cash & Refreshments', 'Petty Cash', 'Petty Cash & Refreshments Coordinator', 'Internal cash requests, refreshments, worker coordination, and Given / To / Returned settlement tracking.', 4),
  ('technical', 'Technical & Auditorium', 'Technical', 'Technical & Auditorium Supervisor', 'CCTV, projectors, sound systems, fiber, electrical repair attempts, and event support.', 5),
  ('maintenance', 'Maintenance & Cash Purchases', 'Maintenance', 'Maintenance & Cash Purchase Supervisor', 'Trade maintenance, attendant coordination, itemized bills, and repair consumables vs. asset purchases.', 6)
on conflict (key) do nothing;

-- -----------------------------------------------------------------------------
-- 3. Staff & User Profiles (1:1 with auth.users)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  email text not null unique,
  full_name text not null check (length(trim(full_name)) >= 2),
  role text not null check (
    role in ('developer', 'manager', 'deputy_manager', 'employee')
  ),
  assigned_module_key text references public.modules(key) on delete restrict,
  job_title text,
  -- Operational employees start read-only; Phase 3 enables self-entry per user.
  can_write_own_module boolean not null default false,
  status text not null default 'active' check (
    status in ('active', 'deactivated')
  ),
  deactivated_at timestamptz,
  deactivated_by uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_employee_has_module check (
    (role = 'employee' and assigned_module_key is not null)
    or (role <> 'employee')
  )
);

create index idx_profiles_role on public.profiles(role);
create index idx_profiles_status on public.profiles(status);
create index idx_profiles_assigned_module on public.profiles(assigned_module_key);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Dual-Approval Employee Deletion / Deactivation Requests
--    Rule: Neither Manager nor Deputy Manager can deactivate an employee alone.
--          Both must approve on the dashboard. Developer has overall authority.
-- -----------------------------------------------------------------------------
create table public.deletion_requests (
  id uuid primary key default gen_random_uuid(),
  target_profile_id uuid not null references public.profiles(id) on delete restrict,
  reason text,
  status text not null default 'pending' check (
    status in ('pending', 'approved', 'cancelled')
  ),
  requested_by uuid not null references public.profiles(id) on delete restrict,
  manager_approved_by uuid references public.profiles(id) on delete restrict,
  manager_approved_at timestamptz,
  deputy_manager_approved_by uuid references public.profiles(id) on delete restrict,
  deputy_manager_approved_at timestamptz,
  completed_by uuid references public.profiles(id) on delete restrict,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index idx_deletion_requests_one_pending
  on public.deletion_requests(target_profile_id)
  where status = 'pending';

create index idx_deletion_requests_status on public.deletion_requests(status);
create index idx_deletion_requests_target on public.deletion_requests(target_profile_id);

create trigger trg_deletion_requests_updated_at
  before update on public.deletion_requests
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Shared Controlled Lists (used across all Phase 2 operational modules)
-- -----------------------------------------------------------------------------
create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) >= 2),
  code text unique,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_departments_updated_at
  before update on public.departments
  for each row execute function public.set_updated_at();

create table public.cost_centers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (length(trim(code)) >= 1),
  name text not null check (length(trim(name)) >= 2),
  department_id uuid references public.departments(id) on delete restrict,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_cost_centers_department on public.cost_centers(department_id);

create trigger trg_cost_centers_updated_at
  before update on public.cost_centers
  for each row execute function public.set_updated_at();

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) >= 2),
  area text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_locations_updated_at
  before update on public.locations
  for each row execute function public.set_updated_at();

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) >= 2),
  contact_info text,
  notes text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_vendors_updated_at
  before update on public.vendors
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. Audit Logs (append-only; who, when, old value, new value)
-- -----------------------------------------------------------------------------
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  actor_role text,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  old_value jsonb,
  new_value jsonb,
  created_at timestamptz not null default now()
);

create index idx_audit_logs_entity on public.audit_logs(entity_type, entity_id);
create index idx_audit_logs_created_at on public.audit_logs(created_at desc);
create index idx_audit_logs_actor on public.audit_logs(actor_id);

-- -----------------------------------------------------------------------------
-- 7. Security-Definer Helper Functions for RLS
-- -----------------------------------------------------------------------------
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and p.status = 'active'
  limit 1;
$$;

create or replace function public.current_user_module()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.assigned_module_key
  from public.profiles p
  where p.id = auth.uid()
    and p.status = 'active'
  limit 1;
$$;

create or replace function public.is_management()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.current_user_role() in ('developer', 'manager', 'deputy_manager'),
    false
  );
$$;

create or replace function public.is_developer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() = 'developer', false);
$$;

revoke all on function public.current_user_role() from public, anon;
revoke all on function public.current_user_module() from public, anon;
revoke all on function public.is_management() from public, anon;
revoke all on function public.is_developer() from public, anon;

grant execute on function public.current_user_role() to authenticated, service_role;
grant execute on function public.current_user_module() to authenticated, service_role;
grant execute on function public.is_management() to authenticated, service_role;
grant execute on function public.is_developer() to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 8. Explicit Grants (required because auto-grant is disabled)
-- -----------------------------------------------------------------------------
grant usage on schema public to authenticated, service_role;

grant select on public.modules to authenticated;
grant select on public.profiles to authenticated;
grant select on public.deletion_requests to authenticated;
grant select, insert, update on public.departments to authenticated;
grant select, insert, update on public.cost_centers to authenticated;
grant select, insert, update on public.locations to authenticated;
grant select, insert, update on public.vendors to authenticated;
grant select on public.audit_logs to authenticated;

grant all on public.modules to service_role;
grant all on public.profiles to service_role;
grant all on public.deletion_requests to service_role;
grant all on public.departments to service_role;
grant all on public.cost_centers to service_role;
grant all on public.locations to service_role;
grant all on public.vendors to service_role;
grant all on public.audit_logs to service_role;

-- -----------------------------------------------------------------------------
-- 9. Row Level Security (RLS) Policies
-- -----------------------------------------------------------------------------
alter table public.modules enable row level security;
alter table public.profiles enable row level security;
alter table public.deletion_requests enable row level security;
alter table public.departments enable row level security;
alter table public.cost_centers enable row level security;
alter table public.locations enable row level security;
alter table public.vendors enable row level security;
alter table public.audit_logs enable row level security;

-- modules: management sees all; employees see only their own assigned module
create policy "modules_select_authorized"
  on public.modules for select
  to authenticated
  using (public.is_management() or key = public.current_user_module());

-- profiles: management sees all; employees see only their own profile
-- Writes go through strictly guarded server actions (prevents bypassing dual-approval)
create policy "profiles_select_self_or_management"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_management());

-- deletion_requests: management can view; writes go through guarded server actions
create policy "deletion_requests_select_management"
  on public.deletion_requests for select
  to authenticated
  using (public.is_management());

-- shared controlled lists: any active authenticated user can read; management writes
create policy "departments_select_active_users"
  on public.departments for select
  to authenticated
  using (public.current_user_role() is not null);

create policy "departments_insert_management"
  on public.departments for insert
  to authenticated
  with check (public.is_management());

create policy "departments_update_management"
  on public.departments for update
  to authenticated
  using (public.is_management())
  with check (public.is_management());

create policy "cost_centers_select_active_users"
  on public.cost_centers for select
  to authenticated
  using (public.current_user_role() is not null);

create policy "cost_centers_insert_management"
  on public.cost_centers for insert
  to authenticated
  with check (public.is_management());

create policy "cost_centers_update_management"
  on public.cost_centers for update
  to authenticated
  using (public.is_management())
  with check (public.is_management());

create policy "locations_select_active_users"
  on public.locations for select
  to authenticated
  using (public.current_user_role() is not null);

create policy "locations_insert_management"
  on public.locations for insert
  to authenticated
  with check (public.is_management());

create policy "locations_update_management"
  on public.locations for update
  to authenticated
  using (public.is_management())
  with check (public.is_management());

create policy "vendors_select_active_users"
  on public.vendors for select
  to authenticated
  using (public.current_user_role() is not null);

create policy "vendors_insert_management"
  on public.vendors for insert
  to authenticated
  with check (public.is_management());

create policy "vendors_update_management"
  on public.vendors for update
  to authenticated
  using (public.is_management())
  with check (public.is_management());

-- audit_logs: management can read; only service_role inserts (append-only)
create policy "audit_logs_select_management"
  on public.audit_logs for select
  to authenticated
  using (public.is_management());

-- =============================================================================
-- ONE-TIME BOOTSTRAP (Run manually in Supabase SQL Editor AFTER creating your
-- first user in Authentication -> Users -> Add user):
--
-- insert into public.profiles (id, email, full_name, role, job_title, status)
-- select id, email, 'Project Owner', 'developer', 'Administrator & Developer', 'active'
-- from auth.users
-- where email = 'your-email@riphah.edu.pk';
-- =============================================================================
