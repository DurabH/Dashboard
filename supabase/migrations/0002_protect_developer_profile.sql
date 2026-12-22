-- =============================================================================
-- Migration 0002: Protect Developer / Owner Profile from Deletion or Demotion
--
-- Defense-in-depth guarantee:
-- - Prevents hard deletion of any profile with role = 'developer'.
-- - Prevents deactivating or changing the role of any 'developer' profile.
-- - Prevents creating deletion requests targeting a 'developer' profile.
-- =============================================================================

create or replace function public.protect_developer_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.role = 'developer' then
      raise exception 'Developer profile cannot be deleted.';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if old.role = 'developer' then
      if new.status <> 'active' then
        raise exception 'Developer profile cannot be deactivated.';
      end if;
      if new.role <> 'developer' then
        raise exception 'Developer role cannot be revoked.';
      end if;
    end if;
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_developer_profile on public.profiles;
create trigger trg_protect_developer_profile
  before update or delete on public.profiles
  for each row execute function public.protect_developer_profile();

create or replace function public.block_developer_deletion_request()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  target_role text;
begin
  select p.role
    into target_role
  from public.profiles p
  where p.id = new.target_profile_id;

  if target_role = 'developer' then
    raise exception 'Deletion requests cannot target a developer profile.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_block_developer_deletion_request on public.deletion_requests;
create trigger trg_block_developer_deletion_request
  before insert or update on public.deletion_requests
  for each row execute function public.block_developer_deletion_request();
