-- Migration 0021: Store request item code (Cod) column
-- Adds a categorization code column (c/h/r/s style from the stationary register) to request items.
-- Safe additive change only.

alter table public.store_request_items
  add column if not exists code text;
