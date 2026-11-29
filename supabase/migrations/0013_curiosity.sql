-- 0013: Curiosity (28 Nov 2026)
--
-- Questions that sightings raise, the team's explorations (what they found, with sources and how solid it
-- is), and an answer summary on top that anyone with answers can write or improve (every version is kept).
-- A researcher can mark the answer "Checked by a researcher". Everything is readable and searchable by the team.
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live. Safe to run more than once.

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  asker_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  question text not null check (char_length(question) between 5 and 300),
  details text check (char_length(details) <= 5000),
  topics text[] not null default '{}'
    check (topics <@ array['behaviour', 'feeding', 'breeding', 'habitat', 'sounds', 'interactions', 'seasons', 'people']::text[]),
  status text not null default 'open' check (status in ('open', 'exploring', 'answered')),
  summary text check (char_length(summary) <= 20000),
  summary_by uuid references public.profiles (id) on delete set null,
  summary_at timestamptz,
  checked_by uuid references public.profiles (id) on delete set null,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists questions_created_idx on public.questions (created_at desc);

-- Sightings that sparked a question.
create table if not exists public.question_links (
  question_id uuid not null references public.questions (id) on delete cascade,
  observation_id uuid not null references public.observations (id) on delete cascade,
  primary key (question_id, observation_id)
);
create index if not exists question_links_observation_idx on public.question_links (observation_id);

-- Explorations: what someone found. Sources are optional ("Our hunch" is fine).
create table if not exists public.explorations (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 20000),
  sources text check (char_length(sources) <= 5000),
  confidence text not null default 'hunch' check (confidence in ('established', 'likely', 'hunch')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists explorations_question_idx on public.explorations (question_id, created_at);

-- More sightings offered as evidence in an exploration.
create table if not exists public.exploration_links (
  exploration_id uuid not null references public.explorations (id) on delete cascade,
  observation_id uuid not null references public.observations (id) on delete cascade,
  primary key (exploration_id, observation_id)
);

-- Every version of an answer summary.
create table if not exists public.question_summary_history (
  id bigint generated always as identity primary key,
  question_id uuid not null references public.questions (id) on delete cascade,
  summary text,
  edited_by uuid references public.profiles (id) on delete set null,
  edited_at timestamptz not null default now()
);
create index if not exists question_summary_history_idx on public.question_summary_history (question_id, edited_at desc);

alter table public.questions enable row level security;
alter table public.question_links enable row level security;
alter table public.explorations enable row level security;
alter table public.exploration_links enable row level security;
alter table public.question_summary_history enable row level security;

-- Questions: the team reads; you ask and edit your own question; you or the admin delete it.
-- (The answer summary and "checked" are changed only through the functions below.)
drop policy if exists "members read questions" on public.questions;
create policy "members read questions" on public.questions for select to authenticated using (public.is_member());
drop policy if exists "ask questions" on public.questions;
create policy "ask questions" on public.questions
  for insert to authenticated with check (asker_id = (select auth.uid()) and public.is_member());
drop policy if exists "edit own questions" on public.questions;
create policy "edit own questions" on public.questions
  for update to authenticated using (asker_id = (select auth.uid())) with check (asker_id = (select auth.uid()));
drop policy if exists "delete own questions" on public.questions;
create policy "delete own questions" on public.questions
  for delete to authenticated using (asker_id = (select auth.uid()) or public.is_admin());
-- Askers may change only the question itself.
revoke update on public.questions from authenticated;
grant update (question, details, topics, updated_at) on public.questions to authenticated;

drop policy if exists "members read question links" on public.question_links;
create policy "members read question links" on public.question_links for select to authenticated using (public.is_member());
drop policy if exists "asker manages question links" on public.question_links;
create policy "asker manages question links" on public.question_links
  for all to authenticated
  using (exists (select 1 from public.questions q where q.id = question_id and q.asker_id = (select auth.uid())))
  with check (exists (select 1 from public.questions q where q.id = question_id and q.asker_id = (select auth.uid())));

-- Explorations: the team reads; anyone adds; you edit your own; you or the admin delete.
drop policy if exists "members read explorations" on public.explorations;
create policy "members read explorations" on public.explorations for select to authenticated using (public.is_member());
drop policy if exists "add explorations" on public.explorations;
create policy "add explorations" on public.explorations
  for insert to authenticated with check (author_id = (select auth.uid()) and public.is_member());
drop policy if exists "edit own explorations" on public.explorations;
create policy "edit own explorations" on public.explorations
  for update to authenticated using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
drop policy if exists "delete own explorations" on public.explorations;
create policy "delete own explorations" on public.explorations
  for delete to authenticated using (author_id = (select auth.uid()) or public.is_admin());

drop policy if exists "members read exploration links" on public.exploration_links;
create policy "members read exploration links" on public.exploration_links for select to authenticated using (public.is_member());
drop policy if exists "author manages exploration links" on public.exploration_links;
create policy "author manages exploration links" on public.exploration_links
  for all to authenticated
  using (exists (select 1 from public.explorations e where e.id = exploration_id and e.author_id = (select auth.uid())))
  with check (exists (select 1 from public.explorations e where e.id = exploration_id and e.author_id = (select auth.uid())));

drop policy if exists "members read summary history" on public.question_summary_history;
create policy "members read summary history" on public.question_summary_history
  for select to authenticated using (public.is_member());

-- The first exploration moves an open question to "being explored".
create or replace function public.question_explored()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.questions set status = 'exploring' where id = new.question_id and status = 'open';
  return new;
end;
$$;
drop trigger if exists question_explored on public.explorations;
create trigger question_explored after insert on public.explorations
  for each row execute function public.question_explored();

-- Anyone on the team writes or improves the answer summary. Each version is kept; a changed answer needs
-- checking again. An empty summary takes the question back to open / being explored.
create or replace function public.save_question_summary(p_id uuid, p_summary text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  s text := nullif(btrim(coalesce(p_summary, '')), '');
begin
  if not public.is_member() then
    return false;
  end if;
  update public.questions
     set summary = s,
         summary_by = (select auth.uid()),
         summary_at = now(),
         checked_by = null,
         checked_at = null,
         status = case
           when s is not null then 'answered'
           when exists (select 1 from public.explorations e where e.question_id = p_id) then 'exploring'
           else 'open' end,
         updated_at = now()
   where id = p_id;
  if not found then
    return false;
  end if;
  insert into public.question_summary_history (question_id, summary, edited_by) values (p_id, s, (select auth.uid()));
  return true;
end;
$$;

-- Researchers and admins mark an answer checked (or take it back).
create or replace function public.check_question_answer(p_id uuid, p_checked boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_reviewer() then
    return false;
  end if;
  update public.questions
     set checked_by = case when p_checked then (select auth.uid()) end,
         checked_at = case when p_checked then now() end
   where id = p_id and (not p_checked or summary is not null);
  return found;
end;
$$;

revoke execute on function public.save_question_summary(uuid, text) from public, anon;
revoke execute on function public.check_question_answer(uuid, boolean) from public, anon;
grant execute on function public.save_question_summary(uuid, text) to authenticated;
grant execute on function public.check_question_answer(uuid, boolean) to authenticated;

-- Newer Supabase projects don't open new tables to signed-in users automatically (see 0002).
grant select, insert, delete on public.questions to authenticated;
grant select, insert, update, delete on public.question_links, public.explorations, public.exploration_links to authenticated;
grant select on public.question_summary_history to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant all on public.questions, public.question_links, public.explorations, public.exploration_links,
  public.question_summary_history to service_role;
revoke all on public.questions, public.question_links, public.explorations, public.exploration_links,
  public.question_summary_history from anon;
