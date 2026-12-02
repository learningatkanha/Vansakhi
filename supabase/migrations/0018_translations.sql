-- Creative Adda: a story or poem can carry a translation in a second language (e.g. Hindi and English).
-- The page switches between the two versions; search finds words from either.
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live. Safe to run more than once.

alter table public.creations add column if not exists text_lang text;          -- the language it was written in
alter table public.creations add column if not exists translation text;         -- the other version
alter table public.creations add column if not exists translation_lang text;
alter table public.creations add column if not exists translation_title text;   -- optional title in that language
