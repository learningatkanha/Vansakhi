-- Calls and "heard only": a sighting can carry recordings of calls and sounds (media of type 'audio', which the
-- media table already allows), and can be marked as heard but not seen.
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live, in the real project AND the test
-- project. Safe to run more than once.

alter table public.observations add column if not exists heard_only boolean not null default false;
