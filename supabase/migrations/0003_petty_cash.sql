-- =============================================================================
-- Migration 0003: Petty Cash & Refreshments Module (Khalil Ahmed)
--
-- Features:
-- - Explicit Given / To / Returned tracking per entry.
-- - Keeps unbilled/pending items clearly separated from settled/billed items.
-- - Separate movement rows ('bill' and 'return') preserve audit history.
-- - Exact numeric(14,2) money columns (never floating point).
-- - Soft-cancellation with reason (no DELETE grants).
-- - Auto-generated sequential reference numbers (PC-YYYY-NNNN).
-- =============================================================================

create sequence if not exists public.petty_cash_ref_seq start 1;

create table public.petty_cash_entries (
  id uuid primary key default gen_random_uuid(),
  reference_no text not null unique default (
    'PC-' || to_char(now() at time zone 'Asia/Karachi', 'YYYY') || '-' ||
    lpad(nextval('public.petty_cash_ref_seq')::text, 4, '0')
  ),
  entry_date date not null,
  recipient_name text not null check (length(trim(recipient_name)) >= 2),
  purpose text not null check (length(trim(purpose)) >= 2),
  category text not null check (
    category in ('refreshments', 'advance', 'vendor_payment', 'maintenance_cash', 'other')
  ),
  department_id uuid references public.departments(id) on delete restrict,
  vendor_id uuid references public.vendors(id) on delete restrict,
  currency text not null default 'PKR' check (currency in ('PKR', 'USD')),
  amount_given numeric(14,2) not null check (amount_given > 0),
  amount_billed numeric(14,2) not null default 0 check (amount_billed >= 0),
  amount_returned numeric(14,2) not null default 0 check (amount_returned >= 0),
  status text not null default 'unbilled' check (
    status in ('unbilled', 'settled', 'handed_to_finance', 'cancelled')
  ),
  cancel_reason text,
  notes text,
  performed_by_label text not null default 'Khalil Ahmed',
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_petty_cash_entries_date on public.petty_cash_entries(entry_date desc);
create index idx_petty_cash_entries_status on public.petty_cash_entries(status);
create index idx_petty_cash_entries_department on public.petty_cash_entries(department_id);
create index idx_petty_cash_entries_vendor on public.petty_cash_entries(vendor_id);

create trigger trg_petty_cash_entries_updated_at
  before update on public.petty_cash_entries
  for each row execute function public.set_updated_at();

create table public.petty_cash_movements (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.petty_cash_entries(id) on delete restrict,
  movement_date date not null,
  movement_type text not null check (movement_type in ('bill', 'return')),
  amount numeric(14,2) not null check (amount > 0),
  reference_note text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create index idx_petty_cash_movements_entry on public.petty_cash_movements(entry_id);

-- -----------------------------------------------------------------------------
-- Explicit Grants (no DELETE grants)
-- -----------------------------------------------------------------------------
grant usage, select on sequence public.petty_cash_ref_seq to authenticated, service_role;

grant select, insert, update on public.petty_cash_entries to authenticated;
grant select, insert on public.petty_cash_movements to authenticated;

grant all on public.petty_cash_entries to service_role;
grant all on public.petty_cash_movements to service_role;

-- -----------------------------------------------------------------------------
-- Row Level Security (RLS)
-- -----------------------------------------------------------------------------
alter table public.petty_cash_entries enable row level security;
alter table public.petty_cash_movements enable row level security;

create policy "petty_cash_entries_select_authorized"
  on public.petty_cash_entries for select
  to authenticated
  using (
    public.is_management()
    or public.current_user_module() = 'petty-cash'
  );

create policy "petty_cash_entries_insert_writer"
  on public.petty_cash_entries for insert
  to authenticated
  with check (
    public.is_developer()
    or (
      public.current_user_module() = 'petty-cash'
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid()
          and p.can_write_own_module = true
          and p.status = 'active'
      )
    )
  );

create policy "petty_cash_entries_update_writer"
  on public.petty_cash_entries for update
  to authenticated
  using (
    public.is_developer()
    or (
      public.current_user_module() = 'petty-cash'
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
      public.current_user_module() = 'petty-cash'
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid()
          and p.can_write_own_module = true
          and p.status = 'active'
      )
    )
  );

create policy "petty_cash_movements_select_authorized"
  on public.petty_cash_movements for select
  to authenticated
  using (
    public.is_management()
    or public.current_user_module() = 'petty-cash'
  );

create policy "petty_cash_movements_insert_writer"
  on public.petty_cash_movements for insert
  to authenticated
  with check (
    public.is_developer()
    or (
      public.current_user_module() = 'petty-cash'
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid()
          and p.can_write_own_module = true
          and p.status = 'active'
      )
    )
  );
