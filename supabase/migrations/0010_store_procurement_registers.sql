-- Move the Store screen toward request, PR and GRN registers without
-- deleting or rewriting the existing inventory and issue records.

alter table public.store_requests
  add column physical_issue_status text not null default 'not_issued'
  check (physical_issue_status in ('not_issued', 'partially_issued', 'issued'));

update public.store_requests
set physical_issue_status = case status
  when 'partially_issued' then 'partially_issued'
  when 'issued' then 'issued'
  else 'not_issued'
end;

create index idx_store_requests_physical_issue
  on public.store_requests(physical_issue_status);

alter table public.store_purchase_requisitions
  add column items_description text,
  add column pr_cost_center_code text,
  add column amount numeric(14,2) not null default 0 check (amount >= 0);

update public.store_purchase_requisitions pr
set amount = coalesce((
  select sum(item.amount)
  from public.store_purchase_requisition_items item
  where item.requisition_id = pr.id
), 0);

alter table public.store_grns
  add column items_description text,
  add column purchase_requisition_id uuid
    references public.store_purchase_requisitions(id) on delete restrict;

create index idx_store_grns_purchase_requisition
  on public.store_grns(purchase_requisition_id);
