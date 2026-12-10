-- Season of a sighting. Empty means "work it out from the date" (Winter Dec–Feb, Summer Mar–May,
-- Monsoon Jun–Sep, Post-monsoon Oct–Nov); it's only stored when someone changes it. Safe to run again.
alter table public.observations add column if not exists season text;

alter table public.observations drop constraint if exists observations_season_len;
alter table public.observations add constraint observations_season_len check (season is null or char_length(season) <= 50);
