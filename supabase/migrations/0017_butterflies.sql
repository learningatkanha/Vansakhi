-- A "Butterflies & moths" kind and tab, apart from other insects. Species of the order Lepidoptera are stored
-- with group_name 'Lepidoptera'. Species already in the app are sorted once by the admin (Admin page ->
-- "Sort butterflies & moths"), which asks GBIF each insect's order.
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live. Safe to run more than once.

alter table public.observations drop constraint if exists observations_kind_check;
alter table public.observations add constraint observations_kind_check
  check (kind in ('mammals', 'birds', 'reptiles', 'amphibians', 'insects', 'butterflies', 'arachnids', 'fungi', 'plants', 'others'));

-- Keep in step with src/lib/categories.ts.
create or replace function public.kind_for_group(g text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when g = 'Mammalia' then 'mammals'
    when g = 'Aves' then 'birds'
    when g in ('Reptilia', 'Squamata', 'Testudines', 'Crocodylia', 'Sauria') then 'reptiles'
    when g = 'Amphibia' then 'amphibians'
    when g = 'Insecta' then 'insects'
    when g = 'Lepidoptera' then 'butterflies'
    when g = 'Arachnida' then 'arachnids'
    when g in ('Fungi', 'Agaricomycetes', 'Sordariomycetes', 'Leotiomycetes', 'Pezizomycetes', 'Dothideomycetes',
               'Lecanoromycetes', 'Eurotiomycetes', 'Tremellomycetes', 'Dacrymycetes', 'Pucciniomycetes',
               'Ustilaginomycetes', 'Exobasidiomycetes', 'Arthoniomycetes', 'Lichinomycetes', 'Geoglossomycetes',
               'Saccharomycetes') then 'fungi'
    when g in ('Plantae', 'Magnoliopsida', 'Liliopsida', 'Polypodiopsida', 'Pinopsida', 'Cycadopsida', 'Gnetopsida',
               'Ginkgoopsida', 'Lycopodiopsida', 'Equisetopsida', 'Bryopsida', 'Sphagnopsida', 'Polytrichopsida',
               'Andreaeopsida', 'Marchantiopsida', 'Jungermanniopsida', 'Anthocerotopsida') then 'plants'
    else 'others'
  end;
$$;

-- Sightings of species already known to be butterflies or moths.
update public.observations o set kind = 'butterflies'
  from public.species s
 where s.id = o.species_id and s.group_name = 'Lepidoptera' and o.kind = 'insects';
