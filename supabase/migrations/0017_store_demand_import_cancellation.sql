alter table public.store_demand_imports
  drop constraint store_demand_imports_status_check,
  add constraint store_demand_imports_status_check
    check (status in ('uploading', 'needs_review', 'confirmed', 'failed', 'cancelled'));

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

  if old.status in ('confirmed', 'cancelled') then
    raise exception 'Confirmed or cancelled demand PDF records cannot be changed';
  end if;

  if new.status = 'confirmed' then
    if old.status <> 'needs_review'
      or current_setting('app.store_demand_import_confirm_id', true)
        is distinct from new.id::text then
      raise exception 'Demand PDFs must be confirmed through the confirmation action';
    end if;
  elsif new.status = 'cancelled' then
    if current_setting('app.store_demand_import_cancel_id', true)
      is distinct from new.id::text then
      raise exception 'Demand PDFs must be cancelled through the cancellation action';
    end if;
  elsif new.confirmed_request_id is distinct from old.confirmed_request_id
    or new.reviewed_by is distinct from old.reviewed_by
    or new.confirmed_at is distinct from old.confirmed_at then
    raise exception 'Demand PDF confirmation metadata is managed by the confirmation action';
  end if;

  if old.status = 'needs_review' and new.status not in ('needs_review', 'confirmed', 'cancelled') then
    raise exception 'Demand PDF review status cannot be reverted';
  end if;
  if old.status = 'failed' and new.status not in ('failed', 'uploading', 'cancelled') then
    raise exception 'Failed demand PDF uploads must be retried or cancelled';
  end if;
  if old.status = 'uploading' and new.status not in ('uploading', 'needs_review', 'failed', 'cancelled') then
    raise exception 'Invalid demand PDF upload status transition';
  end if;

  return new;
end;
$$;

create or replace function public.cancel_store_demand_import(p_import_id uuid)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  source_import public.store_demand_imports%rowtype;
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
    raise exception 'Not authorized to cancel Store demand documents';
  end if;

  select *
  into source_import
  from public.store_demand_imports
  where id = p_import_id
  for update;

  if not found then
    raise exception 'Demand document was not found';
  end if;

  if source_import.uploaded_by <> auth.uid() and not public.is_developer() then
    raise exception 'Only the uploader or Developer can cancel this demand';
  end if;

  if source_import.status = 'cancelled' then
    return;
  end if;
  if source_import.status = 'confirmed' then
    raise exception 'Confirmed Store requests must be cancelled from the request register';
  end if;

  perform set_config(
    'app.store_demand_import_cancel_id',
    p_import_id::text,
    true
  );

  update public.store_demand_imports
  set status = 'cancelled'
  where id = p_import_id;
end;
$$;

revoke all on function public.cancel_store_demand_import(uuid) from public, anon;
grant execute on function public.cancel_store_demand_import(uuid) to authenticated;
