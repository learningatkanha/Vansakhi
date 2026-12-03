-- "Plants" becomes "Plants & grasses" (same key), a "Trees" kind is added (chosen by hand: trees aren't a class),
-- and any plant or tree sighting can be marked as having medicinal value (shown with a leaf mark).
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live. Safe to run more than once.

alter table public.observations drop constraint if exists observations_kind_check;
alter table public.observations add constraint observations_kind_check
  check (kind in ('mammals', 'birds', 'reptiles', 'amphibians', 'insects', 'butterflies', 'arachnids', 'fungi', 'plants', 'trees', 'others'));

alter table public.observations add column if not exists medicinal boolean not null default false;

-- When a sighting's species changes, its kind follows the new species, but a tree stays a tree if the new
-- species is still a plant (trees are chosen by hand). The medicinal mark only applies to plants and trees.
create or replace function public.observation_kind()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  k text;
begin
  if new.species_id is not null
     and ((tg_op = 'INSERT' and new.kind is null)
          or (tg_op = 'UPDATE' and new.species_id is distinct from old.species_id and new.kind is not distinct from old.kind)) then
    select public.kind_for_group(s.group_name) into k from public.species s where s.id = new.species_id;
    if not (coalesce(new.kind, '') = 'trees' and k = 'plants') then
      new.kind := k;
    end if;
  end if;
  if new.kind is distinct from 'plants' and new.kind is distinct from 'trees' then
    new.medicinal := false;
  end if;
  return new;
end;
$$;
