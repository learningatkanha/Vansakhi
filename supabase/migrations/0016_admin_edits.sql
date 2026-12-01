-- The admin can edit anything: sightings, journal entries (private ones too), Adda creations, Curiosity
-- questions and explorations. Authors stay the authors. Each item the admin changes that isn't theirs gets a
-- visible "Edited by the admin" note (admin_edited_at), set by the app.
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live. Safe to run more than once.

-- The note ------------------------------------------------------------------------------------------------
alter table public.observations add column if not exists admin_edited_at timestamptz;
alter table public.journal_entries add column if not exists admin_edited_at timestamptz;
alter table public.creations add column if not exists admin_edited_at timestamptz;
alter table public.questions add column if not exists admin_edited_at timestamptz;
alter table public.explorations add column if not exists admin_edited_at timestamptz;
grant update (admin_edited_at) on public.questions to authenticated;

-- Sightings -----------------------------------------------------------------------------------------------
drop policy if exists "edit own observations" on public.observations;
create policy "edit own observations" on public.observations
  for update to authenticated
  using (observer_id = (select auth.uid()) or public.is_admin())
  with check (observer_id = (select auth.uid()) or public.is_admin());

drop policy if exists "observer attaches media" on public.observation_media;
create policy "observer attaches media" on public.observation_media
  for insert to authenticated with check (
    public.is_admin()
    or (
      exists (select 1 from public.observations o where o.id = observation_id and o.observer_id = (select auth.uid()))
      and exists (select 1 from public.media m where m.id = media_id and m.owner_id = (select auth.uid()))
    )
  );
drop policy if exists "observer detaches media" on public.observation_media;
create policy "observer detaches media" on public.observation_media
  for delete to authenticated using (
    public.is_admin()
    or exists (select 1 from public.observations o where o.id = observation_id and o.observer_id = (select auth.uid()))
  );

-- Journal entries -----------------------------------------------------------------------------------------
drop policy if exists "edit own entries" on public.journal_entries;
create policy "edit own entries" on public.journal_entries
  for update to authenticated
  using (owner_id = (select auth.uid()) or public.is_admin())
  with check (owner_id = (select auth.uid()) or public.is_admin());

drop policy if exists "owner manages links" on public.links;
create policy "owner manages links" on public.links
  for all to authenticated using (
    public.is_admin()
    or exists (select 1 from public.journal_entries j where j.id = from_entry_id and j.owner_id = (select auth.uid()))
    or exists (select 1 from public.notes n where n.id = from_note_id and n.owner_id = (select auth.uid()))
  ) with check (
    public.is_admin()
    or (
      (
        exists (select 1 from public.journal_entries j where j.id = from_entry_id and j.owner_id = (select auth.uid()))
        or exists (select 1 from public.notes n where n.id = from_note_id and n.owner_id = (select auth.uid()))
      )
      and (to_media_id is null or public.owns_media(to_media_id))
    )
  );

-- A photo the admin adds to someone's private entry must still be visible to that entry's owner.
drop policy if exists "read visible media" on public.media;
create policy "read visible media" on public.media
  for select to authenticated using (
    (flagged_at is null or owner_id = (select auth.uid()) or public.is_admin())
    and (
      owner_id = (select auth.uid())
      or public.is_admin()
      or exists (select 1 from public.observation_media om where om.media_id = media.id)
      or exists (select 1 from public.creation_media cm where cm.media_id = media.id)
      or exists (
        select 1 from public.links l
        join public.journal_entries j on j.id = l.from_entry_id
        where l.to_media_id = media.id and (j.is_shared or j.owner_id = (select auth.uid()))
      )
    )
  );

-- Adda creations ------------------------------------------------------------------------------------------
drop policy if exists "edit own creations" on public.creations;
create policy "edit own creations" on public.creations
  for update to authenticated
  using (author_id = (select auth.uid()) or public.is_admin())
  with check (author_id = (select auth.uid()) or public.is_admin());

drop policy if exists "author manages creation media" on public.creation_media;
create policy "author manages creation media" on public.creation_media
  for all to authenticated
  using (public.is_admin() or exists (select 1 from public.creations c where c.id = creation_id and c.author_id = (select auth.uid())))
  with check (
    public.is_admin()
    or (
      exists (select 1 from public.creations c where c.id = creation_id and c.author_id = (select auth.uid()))
      and public.owns_media(media_id)
    )
  );

drop policy if exists "author manages creation links" on public.creation_links;
create policy "author manages creation links" on public.creation_links
  for all to authenticated
  using (public.is_admin() or exists (select 1 from public.creations c where c.id = creation_id and c.author_id = (select auth.uid())))
  with check (public.is_admin() or exists (select 1 from public.creations c where c.id = creation_id and c.author_id = (select auth.uid())));

-- Curiosity questions and explorations ----------------------------------------------------------------------
drop policy if exists "edit own questions" on public.questions;
create policy "edit own questions" on public.questions
  for update to authenticated
  using (asker_id = (select auth.uid()) or public.is_admin())
  with check (asker_id = (select auth.uid()) or public.is_admin());

drop policy if exists "asker manages question links" on public.question_links;
create policy "asker manages question links" on public.question_links
  for all to authenticated
  using (public.is_admin() or exists (select 1 from public.questions q where q.id = question_id and q.asker_id = (select auth.uid())))
  with check (public.is_admin() or exists (select 1 from public.questions q where q.id = question_id and q.asker_id = (select auth.uid())));

drop policy if exists "edit own explorations" on public.explorations;
create policy "edit own explorations" on public.explorations
  for update to authenticated
  using (author_id = (select auth.uid()) or public.is_admin())
  with check (author_id = (select auth.uid()) or public.is_admin());

drop policy if exists "author manages exploration links" on public.exploration_links;
create policy "author manages exploration links" on public.exploration_links
  for all to authenticated
  using (public.is_admin() or exists (select 1 from public.explorations e where e.id = exploration_id and e.author_id = (select auth.uid())))
  with check (public.is_admin() or exists (select 1 from public.explorations e where e.id = exploration_id and e.author_id = (select auth.uid())));

-- Authors stay the authors: nobody can move an item to someone else by editing it.
create or replace function public.keep_author()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  col text := tg_argv[0];
begin
  if (to_jsonb(new) -> col) is distinct from (to_jsonb(old) -> col) then
    new := jsonb_populate_record(new, jsonb_build_object(col, to_jsonb(old) -> col));
  end if;
  return new;
end;
$$;
drop trigger if exists keep_author on public.observations;
create trigger keep_author before update on public.observations for each row execute function public.keep_author('observer_id');
drop trigger if exists keep_author on public.journal_entries;
create trigger keep_author before update on public.journal_entries for each row execute function public.keep_author('owner_id');
drop trigger if exists keep_author on public.creations;
create trigger keep_author before update on public.creations for each row execute function public.keep_author('author_id');
drop trigger if exists keep_author on public.questions;
create trigger keep_author before update on public.questions for each row execute function public.keep_author('asker_id');
drop trigger if exists keep_author on public.explorations;
create trigger keep_author before update on public.explorations for each row execute function public.keep_author('author_id');
