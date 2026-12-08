-- Details for plants, grasses and trees: flowering and fruiting, condition, height, girth and visitors.
-- (Growth stage, habitat and weather use the existing life_stage, habitat and weather columns.)
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live, in the real project AND the test
-- project. Safe to run more than once.

alter table public.observations add column if not exists phenology text[] not null default '{}'; -- in flower, in fruit…
alter table public.observations add column if not exists condition text[] not null default '{}'; -- browsed, lopped…
alter table public.observations add column if not exists height_m numeric(6, 1) check (height_m is null or (height_m > 0 and height_m <= 150));
alter table public.observations add column if not exists girth_cm numeric(7, 1) check (girth_cm is null or (girth_cm > 0 and girth_cm <= 3000));
alter table public.observations add column if not exists visitors text;
