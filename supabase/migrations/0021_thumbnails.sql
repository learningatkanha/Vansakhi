-- Small previews of photos (about 480 px) for cards and lists, so pages load fast on phones.
-- New photos get one when uploaded; older ones are made by the admin (Admin page -> "Make photo previews").
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live. Safe to run more than once.

alter table public.media add column if not exists thumb_key text;
