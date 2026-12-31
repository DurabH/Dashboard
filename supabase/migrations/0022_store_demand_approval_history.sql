-- =============================================================================
-- Migration 0022: Store Demand Approval History
-- Stores parsed & reviewed approval history rows from Demand Request PDFs.
-- Safe additive change only.
-- =============================================================================

alter table public.store_requests
  add column if not exists approval_history jsonb not null default '[]'::jsonb;
