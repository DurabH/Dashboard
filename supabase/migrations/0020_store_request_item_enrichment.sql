-- Migration 0020: Store request item enrichment (manual entry like stationary register)
-- Adds description, rate, amount and per-department quantity breakdown.
-- Safe additive changes only; no existing tables/columns dropped.

alter table public.store_request_items
  add column if not exists description text,
  add column if not exists rate numeric(14,2) not null default 0 check (rate >= 0),
  add column if not exists amount numeric(14,2) not null default 0 check (amount >= 0),
  add column if not exists department_quantities jsonb not null default '{}'::jsonb;
