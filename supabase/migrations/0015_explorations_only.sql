-- Curiosity: explorations only.
-- 1. "The answer so far" goes. Answers already written become explorations by the people who wrote them
--    (an answer a researcher had checked becomes the pinned one). The old answer text stays in the table
--    as a backup but the app no longer shows or edits it.
-- 2. Researchers and the admin pin one exploration per question as "Best so far".
-- 3. Statuses: just Open and Being explored ("Answered" is gone). Deleting the last exploration reopens a question.
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live. Safe to run more than once.

-- 1 and 2. The pin ------------------------------------------------------------------------------------------
alter table public.questions add column if not exists pinned_exploration_id uuid references public.explorations (id) on delete set null;
alter table public.questions add column if not exists pinned_by uuid references public.profiles (id) on delete set null;

insert into public.explorations (question_id, author_id, body, confidence, created_at, updated_at)
select q.id, q.summary_by, q.summary, 'likely', coalesce(q.summary_at, now()), coalesce(q.summary_at, now())
  from public.questions q
 where q.summary is not null and q.summary_by is not null
   and not exists (select 1 from public.explorations e where e.question_id = q.id and e.body = q.summary);

update public.questions q
   set pinned_exploration_id = e.id, pinned_by = q.checked_by
  from public.explorations e
 where q.checked_at is not null and q.pinned_exploration_id is null
   and e.question_id = q.id and e.body = q.summary;

-- Researchers and the admin pin an exploration of this question (or unpin with null).
create or replace function public.pin_exploration(p_question uuid, p_exploration uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_reviewer() then
    return false;
  end if;
  if p_exploration is not null
     and not exists (select 1 from public.explorations where id = p_exploration and question_id = p_question) then
    return false;
  end if;
  update public.questions
     set pinned_exploration_id = p_exploration,
         pinned_by = case when p_exploration is null then null else (select auth.uid()) end
   where id = p_question;
  return found;
end;
$$;
revoke execute on function public.pin_exploration(uuid, uuid) from public, anon;
grant execute on function public.pin_exploration(uuid, uuid) to authenticated;

-- The old answer functions are no longer used.
drop function if exists public.save_question_summary(uuid, text);
drop function if exists public.check_question_answer(uuid, boolean);

-- 3. Statuses -----------------------------------------------------------------------------------------------
update public.questions set status = 'exploring' where status = 'answered';
update public.questions q set status = 'exploring'
 where status = 'open' and exists (select 1 from public.explorations e where e.question_id = q.id);
alter table public.questions drop constraint if exists questions_status_check;
alter table public.questions add constraint questions_status_check check (status in ('open', 'exploring'));

create or replace function public.question_unexplored()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.questions q set status = 'open'
   where q.id = old.question_id and q.status = 'exploring'
     and not exists (select 1 from public.explorations e where e.question_id = old.question_id);
  return old;
end;
$$;
drop trigger if exists question_unexplored on public.explorations;
create trigger question_unexplored after delete on public.explorations
  for each row execute function public.question_unexplored();
