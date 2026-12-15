-- A Curiosity answer can be only evidence (photos, videos, sound or sightings, each saying what it shows) when nobody
-- knows the answer yet: the written part may then be empty. Safe to run again.
alter table public.explorations drop constraint if exists explorations_body_check;
alter table public.explorations drop constraint if exists explorations_body_len;
alter table public.explorations add constraint explorations_body_len check (char_length(body) <= 20000);
