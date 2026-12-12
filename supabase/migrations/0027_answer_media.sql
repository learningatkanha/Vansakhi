-- Photos, videos and sound on Curiosity answers (explorations), each with a required "What does it show?"
-- caption, in order. Safe to run again.

create table if not exists public.exploration_media (
  exploration_id uuid not null references public.explorations (id) on delete cascade,
  media_id uuid not null references public.media (id) on delete cascade,
  position int not null default 0,
  caption text not null check (char_length(btrim(caption)) between 1 and 300),
  primary key (exploration_id, media_id)
);
create index if not exists exploration_media_media_idx on public.exploration_media (media_id);

alter table public.exploration_media enable row level security;

drop policy if exists "members read answer media" on public.exploration_media;
create policy "members read answer media" on public.exploration_media
  for select to authenticated using (public.is_member());

-- The answer's author (or the admin) adds and removes its files; only files they uploaded themselves.
drop policy if exists "author manages answer media" on public.exploration_media;
create policy "author manages answer media" on public.exploration_media
  for all to authenticated
  using (public.is_admin() or exists (select 1 from public.explorations e where e.id = exploration_id and e.author_id = (select auth.uid())))
  with check (
    (public.is_admin() or exists (select 1 from public.explorations e where e.id = exploration_id and e.author_id = (select auth.uid())))
    and (public.is_admin() or public.owns_media(media_id))
  );

-- Files on an answer are visible to the team, like files on a sighting.
drop policy if exists "read visible media" on public.media;
create policy "read visible media" on public.media
  for select to authenticated using (
    (flagged_at is null or owner_id = (select auth.uid()) or public.is_admin())
    and (
      owner_id = (select auth.uid())
      or public.is_admin()
      or exists (select 1 from public.observation_media om where om.media_id = media.id)
      or exists (select 1 from public.creation_media cm where cm.media_id = media.id)
      or exists (select 1 from public.exploration_media em where em.media_id = media.id)
      or exists (
        select 1 from public.links l
        join public.journal_entries j on j.id = l.from_entry_id
        where l.to_media_id = media.id and (j.is_shared or j.owner_id = (select auth.uid()))
      )
    )
  );

-- Newer Supabase projects don't give signed-in users access to new tables by themselves.
grant select, insert, update, delete on public.exploration_media to authenticated;
grant all on public.exploration_media to service_role;
