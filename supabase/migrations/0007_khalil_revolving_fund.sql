-- =============================================================================
-- Migration 0007: Khalil's revolving refreshments fund and expense reports
-- =============================================================================

create sequence if not exists public.petty_cash_report_ref_seq start 1;

create table public.petty_cash_fund_settings (
  id smallint primary key check (id = 1),
  authorized_limit numeric(14,2) not null check (authorized_limit > 0),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.petty_cash_fund_settings (id, authorized_limit)
values (1, 300000.00)
on conflict (id) do nothing;

create table public.petty_cash_reports (
  id uuid primary key default gen_random_uuid(),
  reference_no text not null unique default (
    'PCR-' || to_char(now() at time zone 'Asia/Karachi', 'YYYY') || '-' ||
    lpad(nextval('public.petty_cash_report_ref_seq')::text, 4, '0')
  ),
  report_date date not null,
  status text not null default 'draft' check (
    status in ('draft', 'submitted', 'reviewed', 'reimbursed', 'cancelled')
  ),
  notes text,
  created_by uuid not null references auth.users(id) on delete restrict,
  submitted_by uuid references auth.users(id) on delete restrict,
  submitted_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  review_note text,
  reimbursed_by uuid references auth.users(id) on delete restrict,
  reimbursed_at timestamptz,
  reimbursement_amount numeric(14,2) check (
    reimbursement_amount is null or reimbursement_amount > 0
  ),
  cancelled_by uuid references auth.users(id) on delete restrict,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_petty_cash_report_submission check (
    (status = 'draft' and submitted_at is null and reviewed_at is null and reimbursed_at is null and cancelled_at is null)
    or (status = 'submitted' and submitted_at is not null and reviewed_at is null and reimbursed_at is null and cancelled_at is null)
    or (status = 'reviewed' and submitted_at is not null and reviewed_at is not null and reimbursed_at is null and cancelled_at is null)
    or (status = 'reimbursed' and submitted_at is not null and reviewed_at is not null and reimbursed_at is not null and reimbursement_amount is not null and cancelled_at is null)
    or (status = 'cancelled' and submitted_at is null and reviewed_at is null and reimbursed_at is null and cancelled_at is not null)
  )
);

create index idx_petty_cash_reports_date on public.petty_cash_reports(report_date desc);
create index idx_petty_cash_reports_status on public.petty_cash_reports(status);

create trigger trg_petty_cash_reports_updated_at
  before update on public.petty_cash_reports
  for each row execute function public.set_updated_at();

create table public.petty_cash_report_expenses (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.petty_cash_reports(id) on delete restrict,
  expense_date date not null,
  category text not null check (
    category in ('refreshments', 'daily_supplies', 'other')
  ),
  description text not null check (length(trim(description)) >= 2),
  vendor_name text,
  receipt_reference text,
  amount numeric(14,2) not null check (amount > 0),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create index idx_petty_cash_report_expenses_report
  on public.petty_cash_report_expenses(report_id, expense_date);

create table public.petty_cash_fund_movements (
  id uuid primary key default gen_random_uuid(),
  movement_date date not null,
  movement_type text not null check (
    movement_type in ('allocation', 'reimbursement', 'return')
  ),
  amount numeric(14,2) not null check (amount > 0),
  report_id uuid references public.petty_cash_reports(id) on delete restrict,
  reference_note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint chk_petty_cash_fund_movement_report check (
    (movement_type = 'reimbursement' and report_id is not null)
    or (movement_type <> 'reimbursement' and report_id is null)
  )
);

create unique index idx_petty_cash_one_reimbursement_per_report
  on public.petty_cash_fund_movements(report_id)
  where movement_type = 'reimbursement';
create index idx_petty_cash_fund_movements_date
  on public.petty_cash_fund_movements(movement_date desc);

insert into public.petty_cash_fund_movements (
  movement_date, movement_type, amount, reference_note
)
select
  (now() at time zone 'Asia/Karachi')::date,
  'allocation',
  300000.00,
  'Opening revolving refreshments fund allocation'
where not exists (
  select 1
  from public.petty_cash_fund_movements
  where movement_type = 'allocation'
    and reference_note = 'Opening revolving refreshments fund allocation'
);

grant usage, select on sequence public.petty_cash_report_ref_seq to authenticated, service_role;

grant select on public.petty_cash_fund_settings to authenticated;
grant select on public.petty_cash_reports to authenticated;
grant select on public.petty_cash_report_expenses to authenticated;
grant select on public.petty_cash_fund_movements to authenticated;

grant all on public.petty_cash_fund_settings to service_role;
grant all on public.petty_cash_reports to service_role;
grant all on public.petty_cash_report_expenses to service_role;
grant all on public.petty_cash_fund_movements to service_role;

alter table public.petty_cash_fund_settings enable row level security;
alter table public.petty_cash_reports enable row level security;
alter table public.petty_cash_report_expenses enable row level security;
alter table public.petty_cash_fund_movements enable row level security;

create policy "petty_cash_fund_settings_select_authorized"
  on public.petty_cash_fund_settings for select
  to authenticated
  using (public.is_management() or public.current_user_module() = 'petty-cash');

create policy "petty_cash_reports_select_authorized"
  on public.petty_cash_reports for select
  to authenticated
  using (public.is_management() or public.current_user_module() = 'petty-cash');

create policy "petty_cash_report_expenses_select_authorized"
  on public.petty_cash_report_expenses for select
  to authenticated
  using (
    public.is_management()
    or public.current_user_module() = 'petty-cash'
  );

create policy "petty_cash_fund_movements_select_authorized"
  on public.petty_cash_fund_movements for select
  to authenticated
  using (public.is_management() or public.current_user_module() = 'petty-cash');

-- All multi-row ledger changes use RPCs so they remain atomic and validate
-- the signed-in actor even if called outside the UI.
create or replace function public.create_petty_cash_report(
  p_report_date date,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_report_id uuid;
begin
  if not (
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
  ) then
    raise exception 'Not authorized to create Petty Cash reports';
  end if;

  insert into public.petty_cash_reports (report_date, notes, created_by)
  values (p_report_date, nullif(trim(p_notes), ''), auth.uid())
  returning id into new_report_id;

  return new_report_id;
end;
$$;

create or replace function public.add_petty_cash_report_expense(
  p_report_id uuid,
  p_expense_date date,
  p_category text,
  p_description text,
  p_vendor_name text,
  p_receipt_reference text,
  p_amount numeric
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_expense_id uuid;
  available_balance numeric(14,2);
begin
  if not (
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
  ) then
    raise exception 'Not authorized to add Petty Cash expenses';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Expense amount must be greater than zero';
  end if;

  if p_category not in ('refreshments', 'daily_supplies', 'other') then
    raise exception 'Invalid expense category';
  end if;

  perform 1
  from public.petty_cash_fund_settings
  where id = 1
  for update;

  perform 1
  from public.petty_cash_reports
  where id = p_report_id
    and status = 'draft'
  for update;

  if not exists (
    select 1
    from public.petty_cash_reports r
    where r.id = p_report_id
      and r.status = 'draft'
  ) then
    raise exception 'Only draft reports can receive expenses';
  end if;

  select
    coalesce(sum(
      case
        when m.movement_type in ('allocation', 'reimbursement') then m.amount
        else -m.amount
      end
    ), 0)
    - coalesce((
      select sum(e.amount)
      from public.petty_cash_report_expenses e
      join public.petty_cash_reports r on r.id = e.report_id
      where r.status <> 'cancelled'
    ), 0)
  into available_balance
  from public.petty_cash_fund_movements m;

  if p_amount > available_balance then
    raise exception 'Expense exceeds the available revolving-fund balance';
  end if;

  insert into public.petty_cash_report_expenses (
    report_id, expense_date, category, description, vendor_name,
    receipt_reference, amount, created_by
  )
  values (
    p_report_id, p_expense_date, p_category, trim(p_description),
    nullif(trim(p_vendor_name), ''), nullif(trim(p_receipt_reference), ''),
    p_amount, auth.uid()
  )
  returning id into new_expense_id;

  return new_expense_id;
end;
$$;

create or replace function public.submit_petty_cash_report(p_report_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (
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
  ) then
    raise exception 'Not authorized to submit Petty Cash reports';
  end if;

  perform 1
  from public.petty_cash_fund_settings
  where id = 1
  for update;

  update public.petty_cash_reports r
  set status = 'submitted',
      submitted_by = auth.uid(),
      submitted_at = now()
  where r.id = p_report_id
    and r.status = 'draft'
    and exists (
      select 1 from public.petty_cash_report_expenses e
      where e.report_id = r.id
    );

  if not found then
    raise exception 'Draft report not found or it has no expense items';
  end if;
end;
$$;

create or replace function public.cancel_petty_cash_report(p_report_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (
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
  ) then
    raise exception 'Not authorized to cancel Petty Cash reports';
  end if;

  perform 1
  from public.petty_cash_fund_settings
  where id = 1
  for update;

  update public.petty_cash_reports
  set status = 'cancelled',
      cancelled_by = auth.uid(),
      cancelled_at = now()
  where id = p_report_id
    and status = 'draft';

  if not found then
    raise exception 'Only draft reports can be cancelled';
  end if;
end;
$$;

create or replace function public.record_petty_cash_report_review(
  p_report_id uuid,
  p_review_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_management() then
    raise exception 'Only management can record Finance review';
  end if;

  update public.petty_cash_reports
  set status = 'reviewed',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      review_note = nullif(trim(p_review_note), '')
  where id = p_report_id
    and status = 'submitted';

  if not found then
    raise exception 'Only submitted reports can be marked reviewed';
  end if;
end;
$$;

create or replace function public.record_petty_cash_reimbursement(
  p_report_id uuid,
  p_movement_date date,
  p_reference_note text
)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  report_total numeric(14,2);
begin
  if not public.is_management() then
    raise exception 'Only management can record Finance reimbursement';
  end if;

  perform 1
  from public.petty_cash_fund_settings
  where id = 1
  for update;

  select coalesce(sum(e.amount), 0)
  into report_total
  from public.petty_cash_report_expenses e
  where e.report_id = p_report_id;

  perform 1
  from public.petty_cash_reports
  where id = p_report_id
    and status = 'reviewed'
  for update;

  if report_total <= 0 then
    raise exception 'Report has no reimbursable expense amount';
  end if;

  update public.petty_cash_reports
  set status = 'reimbursed',
      reimbursed_by = auth.uid(),
      reimbursed_at = now(),
      reimbursement_amount = report_total
  where id = p_report_id
    and status = 'reviewed';

  if not found then
    raise exception 'Only reviewed reports can be reimbursed';
  end if;

  insert into public.petty_cash_fund_movements (
    movement_date, movement_type, amount, report_id, reference_note, created_by
  )
  values (
    p_movement_date, 'reimbursement', report_total, p_report_id,
    nullif(trim(p_reference_note), ''), auth.uid()
  );

  return report_total;
end;
$$;

create or replace function public.adjust_petty_cash_fund_allocation(
  p_new_limit numeric,
  p_movement_date date,
  p_reference_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_limit numeric(14,2);
  difference numeric(14,2);
  available_balance numeric(14,2);
begin
  if not public.is_management() then
    raise exception 'Only management can adjust the fund allocation';
  end if;

  if p_new_limit is null or p_new_limit <= 0 then
    raise exception 'Fund allocation must be greater than zero';
  end if;

  select authorized_limit
  into old_limit
  from public.petty_cash_fund_settings
  where id = 1
  for update;

  if old_limit is null then
    raise exception 'Petty Cash fund settings are missing';
  end if;

  difference := p_new_limit - old_limit;

  if difference > 0 then
    insert into public.petty_cash_fund_movements (
      movement_date, movement_type, amount, reference_note, created_by
    )
    values (
      p_movement_date, 'allocation', difference,
      nullif(trim(p_reference_note), ''), auth.uid()
    );
  elsif difference < 0 then
    select
      coalesce(sum(
        case
          when m.movement_type in ('allocation', 'reimbursement') then m.amount
          else -m.amount
        end
      ), 0)
      - coalesce((
        select sum(e.amount)
        from public.petty_cash_report_expenses e
        join public.petty_cash_reports r on r.id = e.report_id
        where r.status <> 'cancelled'
      ), 0)
    into available_balance
    from public.petty_cash_fund_movements m;

    if available_balance < abs(difference) then
      raise exception 'Fund allocation cannot be reduced below cash currently held';
    end if;

    insert into public.petty_cash_fund_movements (
      movement_date, movement_type, amount, reference_note, created_by
    )
    values (
      p_movement_date, 'return', abs(difference),
      nullif(trim(p_reference_note), ''), auth.uid()
    );
  end if;

  update public.petty_cash_fund_settings
  set authorized_limit = p_new_limit,
      updated_by = auth.uid(),
      updated_at = now()
  where id = 1;
end;
$$;

revoke all on function public.create_petty_cash_report(date, text) from public, anon;
revoke all on function public.add_petty_cash_report_expense(uuid, date, text, text, text, text, numeric) from public, anon;
revoke all on function public.submit_petty_cash_report(uuid) from public, anon;
revoke all on function public.cancel_petty_cash_report(uuid) from public, anon;
revoke all on function public.record_petty_cash_report_review(uuid, text) from public, anon;
revoke all on function public.record_petty_cash_reimbursement(uuid, date, text) from public, anon;
revoke all on function public.adjust_petty_cash_fund_allocation(numeric, date, text) from public, anon;

grant execute on function public.create_petty_cash_report(date, text) to authenticated;
grant execute on function public.add_petty_cash_report_expense(uuid, date, text, text, text, text, numeric) to authenticated;
grant execute on function public.submit_petty_cash_report(uuid) to authenticated;
grant execute on function public.cancel_petty_cash_report(uuid) to authenticated;
grant execute on function public.record_petty_cash_report_review(uuid, text) to authenticated;
grant execute on function public.record_petty_cash_reimbursement(uuid, date, text) to authenticated;
grant execute on function public.adjust_petty_cash_fund_allocation(numeric, date, text) to authenticated;

update public.modules
set default_staff_title = 'SAP & Utility Bills Coordinator',
    summary = 'Utility-bill expenditure logbook (water, gas, electricity, and similar), SAP FICO references, and Excel records. Khalil''s revolving refreshments fund is tracked and reviewed separately.'
where key = 'finance';
