-- Seed the initial Store department choices. Additional departments can be
-- managed later through the shared controlled-lists screen.

insert into public.departments (name)
select seed.name
from (values ('FC'), ('Islamic'), ('DELL')) as seed(name)
where not exists (
  select 1
  from public.departments existing
  where lower(trim(existing.name)) = lower(seed.name)
);
