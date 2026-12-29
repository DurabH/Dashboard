-- Expand the shared department choices to match the department filters used
-- in Daily SAP Processing.xlsx. Existing department links are preserved: the
-- previously seeded 'Islamic' choice is renamed to 'Islamic Studies' first.

update public.departments
set name = 'Islamic Studies'
where lower(trim(name)) = 'islamic'
  and not exists (
    select 1
    from public.departments existing
    where lower(trim(existing.name)) = 'islamic studies'
  );

insert into public.departments (name)
select seed.name
from (values
  ('CSD'),
  ('CSD - IT'),
  ('DBS'),
  ('DDL'),
  ('DELL'),
  ('DIS'),
  ('Exam'),
  ('FC'),
  ('FC Lab'),
  ('FEAS'),
  ('Finance'),
  ('FMSD'),
  ('Info Services'),
  ('ISD'),
  ('Islamic Studies'),
  ('Items for FC'),
  ('Jinnah Hall'),
  ('RIMS'),
  ('RIMS Studio'),
  ('SSD'),
  ('SSD & IT'),
  ('Student Services'),
  ('Tarbiya')
) as seed(name)
where not exists (
  select 1
  from public.departments existing
  where lower(trim(existing.name)) = lower(trim(seed.name))
);
