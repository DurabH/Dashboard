-- =============================================================================
-- Migration 0005: Completed Maintenance Work Log
--
-- Free-of-cost completed work is recorded separately from cash-purchase bills.
-- =============================================================================

create table public.maintenance_work_logs (
  id uuid primary key default gen_random_uuid(),
  work_date date not null,
  trade text not null check (
    trade in ('carpentry', 'plumbing', 'civil_masonry', 'electrical', 'other')
  ),
  work_details text not null check (length(trim(work_details)) >= 2),
  location_id uuid references public.locations(id) on delete restrict,
  worker_names text,
  remarks text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create index idx_maintenance_work_logs_date
  on public.maintenance_work_logs(work_date desc);
create index idx_maintenance_work_logs_trade
  on public.maintenance_work_logs(trade);
create index idx_maintenance_work_logs_location
  on public.maintenance_work_logs(location_id);

grant select, insert on public.maintenance_work_logs to authenticated;
grant select, insert on public.maintenance_work_logs to service_role;

alter table public.maintenance_work_logs enable row level security;

create policy "maintenance_work_logs_select_authorized"
  on public.maintenance_work_logs for select
  to authenticated
  using (
    public.is_management()
    or public.current_user_module() = 'maintenance'
  );

create policy "maintenance_work_logs_insert_writer"
  on public.maintenance_work_logs for insert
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
