-- Add one atomic entry action: Khalil records each expense once, and the
-- database groups it under the current draft report for later export/review.

create or replace function public.record_petty_cash_expense(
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
  current_report_id uuid;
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
    raise exception 'Not authorized to record Petty Cash expenses';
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

  select r.id
  into current_report_id
  from public.petty_cash_reports r
  where r.status = 'draft'
  order by r.created_at desc
  limit 1
  for update;

  if current_report_id is null then
    insert into public.petty_cash_reports (
      report_date, notes, created_by
    )
    values (
      p_expense_date,
      'Automatically grouped from individual petty-cash entries',
      auth.uid()
    )
    returning id into current_report_id;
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
    current_report_id,
    p_expense_date,
    p_category,
    trim(p_description),
    nullif(trim(p_vendor_name), ''),
    nullif(trim(p_receipt_reference), ''),
    p_amount,
    auth.uid()
  )
  returning id into new_expense_id;

  return new_expense_id;
end;
$$;

revoke all on function public.record_petty_cash_expense(date, text, text, text, text, numeric) from public, anon;
grant execute on function public.record_petty_cash_expense(date, text, text, text, text, numeric) to authenticated;
