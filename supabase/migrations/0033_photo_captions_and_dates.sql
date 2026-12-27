-- A caption and a date for each photo or video on a sighting.
--
-- A sighting's photos can show different things (the nest, the larva, the adult) or the same thing on different days
-- (a kingfisher on its roost, morning after morning). Each can now carry its own caption, and its own date and time:
-- filled in from the camera, and correctable (a photo copied from another phone carries the copy's date).
-- When taken_at is empty the photo's camera date (media.taken_at), else the sighting's date, is shown.
-- Safe to run again.

alter table public.observation_media add column if not exists caption text;
alter table public.observation_media add column if not exists taken_at timestamptz;

alter table public.observation_media drop constraint if exists observation_media_caption_len;
alter table public.observation_media add constraint observation_media_caption_len check (char_length(caption) <= 1000);
