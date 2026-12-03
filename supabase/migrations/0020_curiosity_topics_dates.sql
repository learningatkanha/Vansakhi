-- Curiosity: sixteen topics (the old ones carried across), and a "noticed" date on each question so the When
-- search works like Explore: by when the thing was seen, not when the question was typed.
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live. Safe to run more than once.

-- Topics ------------------------------------------------------------------------------------------------------
alter table public.questions drop constraint if exists questions_topics_check;
update public.questions
   set topics = array(select distinct case t when 'sounds' then 'calls' when 'habitat' then 'homes' else t end from unnest(topics) t);
alter table public.questions add constraint questions_topics_check check (topics <@ array[
  'behaviour', 'feeding', 'breeding', 'movement', 'calls', 'homes', 'animals', 'interactions', 'plants', 'seasons',
  'land', 'health', 'signs', 'people', 'change', 'stories'
]::text[]);

-- When it was noticed: the earliest linked sighting's time, else when the question was asked -----------------
alter table public.questions add column if not exists noticed_at timestamptz;
update public.questions q
   set noticed_at = coalesce(
     (select min(o.observed_at) from public.question_links l join public.observations o on o.id = l.observation_id where l.question_id = q.id),
     q.created_at)
 where q.noticed_at is null;
alter table public.questions alter column noticed_at set default now();
alter table public.questions alter column noticed_at set not null;
create index if not exists questions_noticed_at on public.questions (noticed_at desc);
grant update (noticed_at) on public.questions to authenticated;
