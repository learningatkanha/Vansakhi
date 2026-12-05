-- Names at any level, with the family tree: a sighting can be named to a family ("jewel beetles"), subfamily, tribe,
-- genus or species, and every name keeps its tree (order, family, subfamily, genus), taken from iNaturalist.
-- Older names get their tree from the admin (Admin page -> "Fill in family trees").
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live, in the real project AND the test
-- project. Safe to run more than once.

-- iNaturalist's number for the name. Subfamilies and tribes often have no GBIF number, so a name needs one or the other.
alter table public.species add column if not exists inat_id bigint;
create unique index if not exists species_inat_id_key on public.species (inat_id);

-- How far the name goes: species, genus, tribe, subfamily or family.
alter table public.species add column if not exists rank text not null default 'species';

-- The tree from class down, as [{ "rank": "family", "name": "Nymphalidae", "common": "Brush-footed Butterflies" }, …].
alter table public.species add column if not exists lineage jsonb not null default '[]'::jsonb;
alter table public.species add column if not exists order_name text;
alter table public.species add column if not exists family text;
alter table public.species add column if not exists subfamily text;
alter table public.species add column if not exists genus text;
-- Every name in the tree, scientific and common, in one line, so Explore can find "Nymphalidae" or "milkweed".
alter table public.species add column if not exists lineage_names text;
-- When the tree was filled in (empty = still to do).
alter table public.species add column if not exists classified_at timestamptz;

create index if not exists species_family_idx on public.species (family);
