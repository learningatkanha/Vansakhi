-- Details for fungi: what it grows on, its growth form, cap width and height, host tree, and texture and smell.
-- (Growth stage, habitat and weather use the existing life_stage, habitat and weather columns.)
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live, in the real project AND the test
-- project. Safe to run more than once.

alter table public.observations add column if not exists substrate text[] not null default '{}'; -- dead wood, soil…
alter table public.observations add column if not exists growth_form text; -- cluster, bracket / shelf…
alter table public.observations add column if not exists cap_cm numeric(6, 1) check (cap_cm is null or (cap_cm > 0 and cap_cm <= 300));
alter table public.observations add column if not exists height_cm numeric(6, 1) check (height_cm is null or (height_cm > 0 and height_cm <= 300));
alter table public.observations add column if not exists host text; -- the tree it grows on
alter table public.observations add column if not exists texture text; -- hard and woody, slimy; smell
