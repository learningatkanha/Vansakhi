-- Vansakhi: the whole database in one go, for a NEW, EMPTY Supabase project (the test environment).
-- Made from supabase/migrations/0001_init.sql to 0033_photo_captions_and_dates.sql by scripts/build-test-db.mjs. Do not edit by hand.
-- Supabase -> SQL Editor -> New query -> paste all of this -> Run. Never run it on the real project.

-- =====================================================================
-- 0001_init.sql
-- =====================================================================
-- Kanha Field Journal: initial schema
-- Run once in the Supabase SQL editor (or with `supabase db push`).

create extension if not exists postgis with schema extensions;

-- ---------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------
create type public.app_role as enum ('admin', 'researcher');
create type public.id_status as enum ('needs_id', 'suggested', 'verified');

-- ---------------------------------------------------------------
-- Profiles: one row per team member, created automatically on invite
-- ---------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  name text,
  role public.app_role not null default 'researcher',
  avatar_url text,
  created_at timestamptz not null default now()
);

-- Role is never taken from user-supplied metadata; admins change it from the app.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, new.email, nullif(new.raw_user_meta_data ->> 'name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

create or replace function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()));
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------
-- Species (from GBIF, saved the first time someone records them)
-- ---------------------------------------------------------------
create table public.species (
  id bigint generated always as identity primary key,
  gbif_key bigint unique,
  scientific_name text not null,
  common_name text,
  hindi_name text,
  group_name text,
  photo_url text,
  created_at timestamptz not null default now()
);

create table public.custom_fields (
  id bigint generated always as identity primary key,
  species_id bigint references public.species (id) on delete cascade,
  group_name text,
  label text not null,
  field_type text not null check (field_type in ('text', 'number', 'choice', 'boolean')),
  options text[],
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  check (species_id is not null or group_name is not null)
);

-- ---------------------------------------------------------------
-- Observations (shared with the team)
-- ---------------------------------------------------------------
create table public.observations (
  id uuid primary key default gen_random_uuid(),
  observer_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  species_id bigint references public.species (id),
  species_guess text,
  observed_at timestamptz not null,
  place_name text,
  location extensions.geography (point, 4326),
  count int check (count is null or count > 0),
  life_stage text,
  sex text,
  behaviour text,
  habitat text,
  weather text,
  notes text,
  custom_values jsonb not null default '{}'::jsonb,
  id_status public.id_status not null default 'needs_id',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index observations_observed_at_idx on public.observations (observed_at desc);
create index observations_species_idx on public.observations (species_id);
create index observations_observer_idx on public.observations (observer_id);
create index observations_location_idx on public.observations using gist (location);

create trigger observations_updated_at
  before update on public.observations
  for each row execute function public.set_updated_at();

create table public.identifications (
  id bigint generated always as identity primary key,
  observation_id uuid not null references public.observations (id) on delete cascade,
  member_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  species_id bigint not null references public.species (id),
  source text not null check (source in ('ai', 'manual')),
  confidence numeric(4, 3),
  comment text,
  created_at timestamptz not null default now()
);

create index identifications_observation_idx on public.identifications (observation_id);

-- ---------------------------------------------------------------
-- Media (files live in Cloudflare R2; rows hold their keys)
-- ---------------------------------------------------------------
create table public.media (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  file_key text not null unique,
  media_type text not null check (media_type in ('photo', 'video', 'audio')),
  mime_type text,
  size_bytes bigint,
  taken_at timestamptz,
  location extensions.geography (point, 4326),
  thumbnail_key text,
  transcript text,
  created_at timestamptz not null default now()
);

create index media_owner_idx on public.media (owner_id);

create table public.observation_media (
  observation_id uuid not null references public.observations (id) on delete cascade,
  media_id uuid not null references public.media (id) on delete cascade,
  position int not null default 0,
  primary key (observation_id, media_id)
);

-- ---------------------------------------------------------------
-- Journal and notes (private unless shared)
-- ---------------------------------------------------------------
create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null default '',
  body jsonb not null default '{}'::jsonb,
  entry_date date not null default current_date,
  place_name text,
  location extensions.geography (point, 4326),
  weather text,
  tags text[] not null default '{}',
  is_shared boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index journal_entries_owner_idx on public.journal_entries (owner_id, entry_date desc);

create trigger journal_entries_updated_at
  before update on public.journal_entries
  for each row execute function public.set_updated_at();

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null default '',
  body jsonb not null default '{}'::jsonb,
  tags text[] not null default '{}',
  is_shared boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index notes_owner_idx on public.notes (owner_id);

create trigger notes_updated_at
  before update on public.notes
  for each row execute function public.set_updated_at();

create table public.links (
  id bigint generated always as identity primary key,
  from_entry_id uuid references public.journal_entries (id) on delete cascade,
  from_note_id uuid references public.notes (id) on delete cascade,
  to_observation_id uuid references public.observations (id) on delete cascade,
  to_species_id bigint references public.species (id) on delete cascade,
  to_media_id uuid references public.media (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls (from_entry_id, from_note_id) = 1),
  check (num_nonnulls (to_observation_id, to_species_id, to_media_id) = 1)
);

create table public.comments (
  id bigint generated always as identity primary key,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  observation_id uuid references public.observations (id) on delete cascade,
  journal_entry_id uuid references public.journal_entries (id) on delete cascade,
  body text not null check (length(body) > 0),
  created_at timestamptz not null default now(),
  check (num_nonnulls (observation_id, journal_entry_id) = 1)
);

-- ---------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.species enable row level security;
alter table public.custom_fields enable row level security;
alter table public.observations enable row level security;
alter table public.identifications enable row level security;
alter table public.media enable row level security;
alter table public.observation_media enable row level security;
alter table public.journal_entries enable row level security;
alter table public.notes enable row level security;
alter table public.links enable row level security;
alter table public.comments enable row level security;

-- Profiles: members see each other; a member may edit only their own name and avatar.
create policy "members read profiles" on public.profiles
  for select to authenticated using (public.is_member());
create policy "edit own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke update on public.profiles from authenticated;
grant update (name, avatar_url) on public.profiles to authenticated;

-- Species: members read and add; admins edit and delete.
create policy "members read species" on public.species
  for select to authenticated using (public.is_member());
create policy "members add species" on public.species
  for insert to authenticated with check (public.is_member());
create policy "admins edit species" on public.species
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins delete species" on public.species
  for delete to authenticated using (public.is_admin());

-- Custom fields: members read; admins manage.
create policy "members read custom fields" on public.custom_fields
  for select to authenticated using (public.is_member());
create policy "admins manage custom fields" on public.custom_fields
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Observations: everyone in the team reads; you write your own.
create policy "members read observations" on public.observations
  for select to authenticated using (public.is_member());
create policy "add own observations" on public.observations
  for insert to authenticated with check (observer_id = (select auth.uid()) and public.is_member());
create policy "edit own observations" on public.observations
  for update to authenticated
  using (observer_id = (select auth.uid())) with check (observer_id = (select auth.uid()));
create policy "delete own observations" on public.observations
  for delete to authenticated using (observer_id = (select auth.uid()) or public.is_admin());

-- Identifications
create policy "members read identifications" on public.identifications
  for select to authenticated using (public.is_member());
create policy "add own identifications" on public.identifications
  for insert to authenticated with check (member_id = (select auth.uid()) and public.is_member());
create policy "delete own identifications" on public.identifications
  for delete to authenticated using (member_id = (select auth.uid()));

-- Media: private to the owner unless attached to an observation or linked from a shared entry.
create policy "read visible media" on public.media
  for select to authenticated using (
    owner_id = (select auth.uid())
    or exists (select 1 from public.observation_media om where om.media_id = media.id)
    or exists (
      select 1 from public.links l
      join public.journal_entries j on j.id = l.from_entry_id
      where l.to_media_id = media.id and j.is_shared
    )
  );
create policy "add own media" on public.media
  for insert to authenticated with check (owner_id = (select auth.uid()) and public.is_member());
create policy "edit own media" on public.media
  for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "delete own media" on public.media
  for delete to authenticated using (owner_id = (select auth.uid()));

create policy "members read observation media" on public.observation_media
  for select to authenticated using (public.is_member());
create policy "observer attaches media" on public.observation_media
  for insert to authenticated with check (
    exists (select 1 from public.observations o where o.id = observation_id and o.observer_id = (select auth.uid()))
    and exists (select 1 from public.media m where m.id = media_id and m.owner_id = (select auth.uid()))
  );
create policy "observer detaches media" on public.observation_media
  for delete to authenticated using (
    exists (select 1 from public.observations o where o.id = observation_id and o.observer_id = (select auth.uid()))
  );

-- Journal entries and notes: owner only, plus the team when shared.
create policy "read own or shared entries" on public.journal_entries
  for select to authenticated using (owner_id = (select auth.uid()) or (is_shared and public.is_member()));
create policy "add own entries" on public.journal_entries
  for insert to authenticated with check (owner_id = (select auth.uid()) and public.is_member());
create policy "edit own entries" on public.journal_entries
  for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "delete own entries" on public.journal_entries
  for delete to authenticated using (owner_id = (select auth.uid()));

create policy "read own or shared notes" on public.notes
  for select to authenticated using (owner_id = (select auth.uid()) or (is_shared and public.is_member()));
create policy "add own notes" on public.notes
  for insert to authenticated with check (owner_id = (select auth.uid()) and public.is_member());
create policy "edit own notes" on public.notes
  for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "delete own notes" on public.notes
  for delete to authenticated using (owner_id = (select auth.uid()));

-- Links follow their source entry or note.
create policy "read visible links" on public.links
  for select to authenticated using (
    exists (select 1 from public.journal_entries j where j.id = from_entry_id
            and (j.owner_id = (select auth.uid()) or j.is_shared))
    or exists (select 1 from public.notes n where n.id = from_note_id
               and (n.owner_id = (select auth.uid()) or n.is_shared))
  );
create policy "owner manages links" on public.links
  for all to authenticated using (
    exists (select 1 from public.journal_entries j where j.id = from_entry_id and j.owner_id = (select auth.uid()))
    or exists (select 1 from public.notes n where n.id = from_note_id and n.owner_id = (select auth.uid()))
  ) with check (
    exists (select 1 from public.journal_entries j where j.id = from_entry_id and j.owner_id = (select auth.uid()))
    or exists (select 1 from public.notes n where n.id = from_note_id and n.owner_id = (select auth.uid()))
  );

-- Comments: on observations, or on journal entries you can see.
create policy "read visible comments" on public.comments
  for select to authenticated using (
    (observation_id is not null and public.is_member())
    or exists (select 1 from public.journal_entries j where j.id = journal_entry_id
               and (j.owner_id = (select auth.uid()) or j.is_shared))
  );
create policy "add own comments" on public.comments
  for insert to authenticated with check (
    author_id = (select auth.uid())
    and (
      (observation_id is not null and public.is_member())
      or exists (select 1 from public.journal_entries j where j.id = journal_entry_id
                 and (j.owner_id = (select auth.uid()) or j.is_shared))
    )
  );
create policy "delete own comments" on public.comments
  for delete to authenticated using (author_id = (select auth.uid()));

-- =====================================================================
-- 0002_grants.sql
-- =====================================================================
-- Newer Supabase projects don't grant table access to signed-in users automatically.
-- Row-level security (0001) still decides which rows each person sees; these grants only open the tables.

grant usage on schema public to authenticated;

grant select on public.profiles to authenticated;
grant update (name, avatar_url) on public.profiles to authenticated;

grant select, insert, update, delete on
  public.species,
  public.custom_fields,
  public.observations,
  public.identifications,
  public.media,
  public.observation_media,
  public.journal_entries,
  public.notes,
  public.links,
  public.comments
to authenticated;

grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.is_admin(), public.is_member() to authenticated;

-- Signed-out visitors get nothing.
revoke all on all tables in schema public from anon;

-- =====================================================================
-- 0003_observation_coords.sql
-- =====================================================================
-- Plain latitude/longitude columns, kept in step with the PostGIS location, so the app can read
-- coordinates without decoding geography values.

alter table public.observations
  add column lat double precision generated always as (extensions.st_y(location::extensions.geometry)) stored,
  add column lng double precision generated always as (extensions.st_x(location::extensions.geometry)) stored;

alter table public.media
  add column lat double precision generated always as (extensions.st_y(location::extensions.geometry)) stored,
  add column lng double precision generated always as (extensions.st_x(location::extensions.geometry)) stored;

-- =====================================================================
-- 0004_service_role_grants.sql
-- =====================================================================
-- The server's admin key (service_role) bypasses row-level security, but newer Supabase projects
-- still don't grant it table access automatically. Used only by admin-only server code.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;

-- =====================================================================
-- 0005_journal_search.sql
-- =====================================================================
-- Phase 3: the journal.
-- Run once in the Supabase SQL editor, after 0001–0004.

-- A plain-text copy of each journal entry and note, written by the app on save,
-- so the journal can be searched by word without reading every rich-text body.
alter table public.journal_entries add column body_text text not null default '';
alter table public.notes add column body_text text not null default '';

create index journal_entries_tags_idx on public.journal_entries using gin (tags);

-- Plain latitude/longitude, as for observations in 0003.
alter table public.journal_entries
  add column lat double precision generated always as (extensions.st_y(location::extensions.geometry)) stored,
  add column lng double precision generated always as (extensions.st_x(location::extensions.geometry)) stored;

-- An entry may only link to photos and videos its owner uploaded. Without this, linking someone
-- else's private photo into a shared entry would show it to the whole team.
drop policy "owner manages links" on public.links;
create policy "owner manages links" on public.links
  for all to authenticated using (
    exists (select 1 from public.journal_entries j where j.id = from_entry_id and j.owner_id = (select auth.uid()))
    or exists (select 1 from public.notes n where n.id = from_note_id and n.owner_id = (select auth.uid()))
  ) with check (
    (
      exists (select 1 from public.journal_entries j where j.id = from_entry_id and j.owner_id = (select auth.uid()))
      or exists (select 1 from public.notes n where n.id = from_note_id and n.owner_id = (select auth.uid()))
    )
    and (
      to_media_id is null
      or exists (select 1 from public.media m where m.id = to_media_id and m.owner_id = (select auth.uid()))
    )
  );

-- =====================================================================
-- 0006_fix_links_rule.sql
-- =====================================================================
-- Fix: journal entries could not be linked to sightings (or to their photos).
-- Run once in the Supabase SQL editor, after 0005.
--
-- The rule added in 0005 checked the media table when a link was saved, and the media table's own
-- read rule checks the links table. Postgres refuses that loop ("infinite recursion detected in
-- policy for relation links"), so every new link was rejected. The ownership check now goes through
-- a small function that reads the media table directly, which breaks the loop. The rule itself is
-- unchanged: an entry may only link to photos and videos its owner uploaded.

create or replace function public.owns_media(media_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.media m where m.id = media_id and m.owner_id = (select auth.uid()));
$$;

revoke all on function public.owns_media(uuid) from public;
grant execute on function public.owns_media(uuid) to authenticated;

drop policy "owner manages links" on public.links;
create policy "owner manages links" on public.links
  for all to authenticated using (
    exists (select 1 from public.journal_entries j where j.id = from_entry_id and j.owner_id = (select auth.uid()))
    or exists (select 1 from public.notes n where n.id = from_note_id and n.owner_id = (select auth.uid()))
  ) with check (
    (
      exists (select 1 from public.journal_entries j where j.id = from_entry_id and j.owner_id = (select auth.uid()))
      or exists (select 1 from public.notes n where n.id = from_note_id and n.owner_id = (select auth.uid()))
    )
    and (to_media_id is null or public.owns_media(to_media_id))
  );

-- =====================================================================
-- 0007_admin_powers.sql
-- =====================================================================
-- 0007: admin powers and blocking members (24 Nov 2026)
--
-- 1. Admins can read and delete every journal entry, private ones included, with their photos and links.
--    (Members are told in the app that the admin can see private entries.)
-- 2. Admins can delete anyone's comments.
-- 3. Blocking: an admin can block a member. A blocked member counts as not on the team, so they can't read
--    or add anything, even with a session that is still open. Their sightings and entries stay.
--    (The app also bans their login in Supabase Auth so they can't sign in again.)
--
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live.

alter table public.profiles add column if not exists blocked_at timestamptz;

create or replace function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and blocked_at is null);
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin' and blocked_at is null
  );
$$;

-- Only admins may block or unblock (the app does it with the admin key; this stops anything else).
revoke update (blocked_at) on public.profiles from authenticated;

-- Journal entries: admins read and delete all of them.
drop policy "read own or shared entries" on public.journal_entries;
create policy "read own or shared entries" on public.journal_entries
  for select to authenticated using (
    owner_id = (select auth.uid()) or (is_shared and public.is_member()) or public.is_admin()
  );

drop policy "delete own entries" on public.journal_entries;
create policy "delete own entries" on public.journal_entries
  for delete to authenticated using (owner_id = (select auth.uid()) or public.is_admin());

-- Links from entries and notes: admins see them all, so an admin reading a private entry sees its sightings.
drop policy "read visible links" on public.links;
create policy "read visible links" on public.links
  for select to authenticated using (
    public.is_admin()
    or exists (select 1 from public.journal_entries j where j.id = from_entry_id
               and (j.owner_id = (select auth.uid()) or j.is_shared))
    or exists (select 1 from public.notes n where n.id = from_note_id
               and (n.owner_id = (select auth.uid()) or n.is_shared))
  );

-- Photos and videos: admins see them all, so the photos inside private entries show for them too.
drop policy "read visible media" on public.media;
create policy "read visible media" on public.media
  for select to authenticated using (
    owner_id = (select auth.uid())
    or public.is_admin()
    or exists (select 1 from public.observation_media om where om.media_id = media.id)
    or exists (
      select 1 from public.links l
      join public.journal_entries j on j.id = l.from_entry_id
      where l.to_media_id = media.id and j.is_shared
    )
  );

-- Comments: admins can delete anyone's.
drop policy "delete own comments" on public.comments;
create policy "delete own comments" on public.comments
  for delete to authenticated using (author_id = (select auth.uid()) or public.is_admin());

-- =====================================================================
-- 0008_observer_role.sql
-- =====================================================================
-- 0008: a third role, "observer", the default for new team members (24 Nov 2026)
--
-- Roles: observer (most of the team: guides, naturalists), researcher (can later name and verify anyone's
-- sightings), admin. Roles become plain text with a fixed list, so this runs in one go in the SQL Editor
-- (a new value in a Postgres enum can't be used in the same run it is added).
-- Everyone keeps their current role. Run this in Supabase -> SQL Editor BEFORE the matching app update goes live.

alter table public.profiles alter column role drop default;
alter table public.profiles alter column role type text using role::text;
alter table public.profiles add constraint profiles_role_check check (role in ('observer', 'researcher', 'admin'));
alter table public.profiles alter column role set default 'observer';
drop type public.app_role;

-- Researcher or admin: the people who will be able to name and verify anyone's sighting (next step).
create or replace function public.is_reviewer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role in ('researcher', 'admin') and blocked_at is null
  );
$$;

-- =====================================================================
-- 0009_admin_delete_suggestions.sql
-- =====================================================================
-- 0009: name suggestions (25 Nov 2026)
--
-- Name suggestions are rows in public.identifications with source = 'suggestion'. Anyone on the team can add
-- one to any sighting, their own included ("I think it's this, but I'm not sure"), and withdraw their own.
-- The owner's own naming history stays as source = 'manual'; AI guesses (later) are 'ai'.
-- 1. Allow the new source value.  2. The admin can delete anyone's suggestion.
--
-- Safe to run more than once. Run this in Supabase -> SQL Editor BEFORE the matching app update goes live.

alter table public.identifications drop constraint if exists identifications_source_check;
alter table public.identifications
  add constraint identifications_source_check check (source in ('ai', 'manual', 'suggestion'));

drop policy if exists "delete own identifications" on public.identifications;
create policy "delete own identifications" on public.identifications
  for delete to authenticated using (member_id = (select auth.uid()) or public.is_admin());

-- =====================================================================
-- 0010_remove_members.sql
-- =====================================================================
-- 0010: remove a member but keep their work (26 Nov 2026)
--
-- Until now, deleting someone's login deleted their profile and, with it, everything they added.
-- From now on the profile stays when the login is deleted, so their sightings, photos, journal entries and
-- suggestions stay too, shown as "Name (former member)". The admin removes people from the Admin page.
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live. Safe to run more than once.

alter table public.profiles drop constraint if exists profiles_id_fkey;
alter table public.profiles add column if not exists removed_at timestamptz;

-- =====================================================================
-- 0011_review_and_verify.sql
-- =====================================================================
-- 0011: four naming states, researcher review and Verify (26 Nov 2026)
--
-- States of a sighting's name (column observations.id_status):
--   needs_id        no name yet
--   suggested       "Named": named, but the namer isn't sure; waits for a researcher
--   self_confirmed  "Self-confirmed": the owner is sure (common species)
--   verified        "Verified": checked by a researcher or the admin (who and when are recorded)
-- Rules: only researchers/admins (is_reviewer) can set "verified"; they can also change the name and state of
-- anyone's sighting through review_observation(); "self_confirmed" is for the owner's own sightings.
-- Existing named sightings stay "Named". Run this in Supabase -> SQL Editor BEFORE the app update goes live.

-- 1. States become plain text with a fixed list (so the new value can be used straight away).
alter table public.observations alter column id_status drop default;
alter table public.observations alter column id_status type text using id_status::text;
alter table public.observations drop constraint if exists observations_id_status_check;
alter table public.observations
  add constraint observations_id_status_check check (id_status in ('needs_id', 'suggested', 'self_confirmed', 'verified'));
alter table public.observations alter column id_status set default 'needs_id';
drop type if exists public.id_status;

-- 2. Who verified, and when.
alter table public.observations add column if not exists verified_by uuid references public.profiles (id) on delete set null;
alter table public.observations add column if not exists verified_at timestamptz;

-- 3. Guard: only reviewers can make (or keep, after a name change) a sighting "verified".
create or replace function public.guard_verification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.id_status = 'verified' then
    if tg_op = 'INSERT' or old.id_status <> 'verified' or new.species_id is distinct from old.species_id then
      -- auth.uid() is null for the app's admin key and the SQL Editor: allowed (trusted).
      if (select auth.uid()) is not null and not public.is_reviewer() then
        raise exception 'Only researchers can verify a sighting';
      end if;
      new.verified_by := (select auth.uid());
      new.verified_at := now();
    end if;
  else
    new.verified_by := null;
    new.verified_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_verification on public.observations;
create trigger guard_verification
  before insert or update on public.observations
  for each row execute function public.guard_verification();

-- 4. Researchers and admins: change the name and state of anyone's sighting (and nothing else).
--    p_species_id null = keep the current name. Returns false if not allowed or not found.
create or replace function public.review_observation(p_id uuid, p_status text, p_species_id bigint default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_reviewer() then
    return false;
  end if;
  if p_status not in ('needs_id', 'suggested', 'self_confirmed', 'verified') then
    raise exception 'Unknown state %', p_status;
  end if;
  update public.observations
     set species_id = coalesce(p_species_id, species_id),
         species_guess = case when p_species_id is null then species_guess else null end,
         id_status = p_status
   where id = p_id;
  return found;
end;
$$;

revoke execute on function public.review_observation(uuid, text, bigint) from public, anon;
grant execute on function public.review_observation(uuid, text, bigint) to authenticated;

-- =====================================================================
-- 0012_creative_adda.sql
-- =====================================================================
-- 0012: Creative Adda (27 Nov 2026)
--
-- Creations: paintings, written and audio stories and poems, and anything else the team makes, inspired by
-- one or more sightings (anyone's) or by Kanha in general. Shared with the whole team as soon as posted;
-- the author can edit or delete, the admin can delete. "This moved me" is the appreciation.
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live. Safe to run more than once.

create table if not exists public.creations (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('painting', 'story', 'poem', 'audio_story', 'audio_poem', 'other')),
  title text not null check (char_length(title) between 1 and 200),
  text_body text check (char_length(text_body) <= 100000),   -- written stories and poems (line breaks kept)
  moved_note text check (char_length(moved_note) <= 1000),   -- "What moved me"
  link_url text check (link_url ~ '^https?://'),              -- optional, e.g. a song or video elsewhere
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists creations_created_idx on public.creations (created_at desc);
create index if not exists creations_author_idx on public.creations (author_id);

-- Photos of a painting, or the recording of an audio story/poem (rows in public.media), in order.
create table if not exists public.creation_media (
  creation_id uuid not null references public.creations (id) on delete cascade,
  media_id uuid not null references public.media (id) on delete cascade,
  position int not null default 0,
  primary key (creation_id, media_id)
);
create index if not exists creation_media_media_idx on public.creation_media (media_id);

-- The sightings a creation was inspired by. None = "Inspired by Kanha".
create table if not exists public.creation_links (
  creation_id uuid not null references public.creations (id) on delete cascade,
  observation_id uuid not null references public.observations (id) on delete cascade,
  primary key (creation_id, observation_id)
);
create index if not exists creation_links_observation_idx on public.creation_links (observation_id);

-- "This moved me": one per person per creation.
create table if not exists public.creation_reactions (
  creation_id uuid not null references public.creations (id) on delete cascade,
  member_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (creation_id, member_id)
);

alter table public.creations enable row level security;
alter table public.creation_media enable row level security;
alter table public.creation_links enable row level security;
alter table public.creation_reactions enable row level security;

-- Creations: the whole team reads; you add and edit your own; you or the admin delete.
drop policy if exists "members read creations" on public.creations;
create policy "members read creations" on public.creations for select to authenticated using (public.is_member());
drop policy if exists "add own creations" on public.creations;
create policy "add own creations" on public.creations
  for insert to authenticated with check (author_id = (select auth.uid()) and public.is_member());
drop policy if exists "edit own creations" on public.creations;
create policy "edit own creations" on public.creations
  for update to authenticated using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
drop policy if exists "delete own creations" on public.creations;
create policy "delete own creations" on public.creations
  for delete to authenticated using (author_id = (select auth.uid()) or public.is_admin());

-- Media and links of a creation: the team reads; only the author attaches or detaches (their own media).
drop policy if exists "members read creation media" on public.creation_media;
create policy "members read creation media" on public.creation_media for select to authenticated using (public.is_member());
drop policy if exists "author manages creation media" on public.creation_media;
create policy "author manages creation media" on public.creation_media
  for all to authenticated
  using (exists (select 1 from public.creations c where c.id = creation_id and c.author_id = (select auth.uid())))
  with check (
    exists (select 1 from public.creations c where c.id = creation_id and c.author_id = (select auth.uid()))
    and public.owns_media(media_id)
  );

drop policy if exists "members read creation links" on public.creation_links;
create policy "members read creation links" on public.creation_links for select to authenticated using (public.is_member());
drop policy if exists "author manages creation links" on public.creation_links;
create policy "author manages creation links" on public.creation_links
  for all to authenticated
  using (exists (select 1 from public.creations c where c.id = creation_id and c.author_id = (select auth.uid())))
  with check (exists (select 1 from public.creations c where c.id = creation_id and c.author_id = (select auth.uid())));

-- Reactions: the team reads; you add or remove your own.
drop policy if exists "members read reactions" on public.creation_reactions;
create policy "members read reactions" on public.creation_reactions for select to authenticated using (public.is_member());
drop policy if exists "add own reaction" on public.creation_reactions;
create policy "add own reaction" on public.creation_reactions
  for insert to authenticated with check (member_id = (select auth.uid()) and public.is_member());
drop policy if exists "remove own reaction" on public.creation_reactions;
create policy "remove own reaction" on public.creation_reactions
  for delete to authenticated using (member_id = (select auth.uid()));

-- Photos and recordings of creations are visible to the whole team.
drop policy if exists "read visible media" on public.media;
create policy "read visible media" on public.media
  for select to authenticated using (
    owner_id = (select auth.uid())
    or public.is_admin()
    or exists (select 1 from public.observation_media om where om.media_id = media.id)
    or exists (select 1 from public.creation_media cm where cm.media_id = media.id)
    or exists (
      select 1 from public.links l
      join public.journal_entries j on j.id = l.from_entry_id
      where l.to_media_id = media.id and j.is_shared
    )
  );

-- Newer Supabase projects don't open new tables to signed-in users automatically (see 0002).
grant select, insert, update, delete on
  public.creations, public.creation_media, public.creation_links, public.creation_reactions
to authenticated;
grant all on public.creations, public.creation_media, public.creation_links, public.creation_reactions to service_role;
revoke all on public.creations, public.creation_media, public.creation_links, public.creation_reactions from anon;

-- =====================================================================
-- 0013_curiosity.sql
-- =====================================================================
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

-- =====================================================================
-- 0014_kinds_and_reports.sql
-- =====================================================================
-- 0014: "What is it?" kinds, and reports / moderation (30 Nov 2026)
--
-- 1. Every sighting gets a kind (mammals, birds, … the Home tabs). It is filled in from the species when one is
--    picked or matched, and the person can change it. Sightings without a species keep the kind they choose.
-- 2. Reports: anyone on the team can report a sighting, creation, question or exploration. When 3 different
--    people have reported the same item it is hidden (only its author and the admin still see it) until the
--    admin deletes it or dismisses the reports.
-- 3. Photos flagged by the on-device check are held: only their owner and the admin see them until the admin
--    releases or deletes them.
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live. Safe to run more than once.

-- 1. Kinds ------------------------------------------------------------------------------------------------
alter table public.observations add column if not exists kind text
  check (kind in ('mammals', 'birds', 'reptiles', 'amphibians', 'insects', 'arachnids', 'fungi', 'plants', 'others'));

-- The species group (GBIF/iNaturalist class or kingdom) -> kind. Keep in step with src/lib/categories.ts.
create or replace function public.kind_for_group(g text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when g = 'Mammalia' then 'mammals'
    when g = 'Aves' then 'birds'
    when g in ('Reptilia', 'Squamata', 'Testudines', 'Crocodylia', 'Sauria') then 'reptiles'
    when g = 'Amphibia' then 'amphibians'
    when g = 'Insecta' then 'insects'
    when g = 'Arachnida' then 'arachnids'
    when g in ('Fungi', 'Agaricomycetes', 'Sordariomycetes', 'Leotiomycetes', 'Pezizomycetes', 'Dothideomycetes',
               'Lecanoromycetes', 'Eurotiomycetes', 'Tremellomycetes', 'Dacrymycetes', 'Pucciniomycetes',
               'Ustilaginomycetes', 'Exobasidiomycetes', 'Arthoniomycetes', 'Lichinomycetes', 'Geoglossomycetes',
               'Saccharomycetes') then 'fungi'
    when g in ('Plantae', 'Magnoliopsida', 'Liliopsida', 'Polypodiopsida', 'Pinopsida', 'Cycadopsida', 'Gnetopsida',
               'Ginkgoopsida', 'Lycopodiopsida', 'Equisetopsida', 'Bryopsida', 'Sphagnopsida', 'Polytrichopsida',
               'Andreaeopsida', 'Marchantiopsida', 'Jungermanniopsida', 'Anthocerotopsida') then 'plants'
    else 'others'
  end;
$$;

-- When the species changes and the kind wasn't chosen in the same save, the kind follows the species.
create or replace function public.observation_kind()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.species_id is not null
     and ((tg_op = 'INSERT' and new.kind is null)
          or (tg_op = 'UPDATE' and new.species_id is distinct from old.species_id and new.kind is not distinct from old.kind)) then
    select public.kind_for_group(s.group_name) into new.kind from public.species s where s.id = new.species_id;
  end if;
  return new;
end;
$$;
drop trigger if exists observation_kind on public.observations;
create trigger observation_kind before insert or update on public.observations
  for each row execute function public.observation_kind();

-- Fill in kinds for sightings that already have a species.
update public.observations o
   set kind = public.kind_for_group(s.group_name)
  from public.species s
 where s.id = o.species_id and o.kind is null;

-- 2. Hidden items ------------------------------------------------------------------------------------------
alter table public.observations add column if not exists hidden_at timestamptz;
alter table public.creations add column if not exists hidden_at timestamptz;
alter table public.questions add column if not exists hidden_at timestamptz;
alter table public.explorations add column if not exists hidden_at timestamptz;

drop policy if exists "members read observations" on public.observations;
create policy "members read observations" on public.observations for select to authenticated using (
  public.is_member() and (hidden_at is null or observer_id = (select auth.uid()) or public.is_admin())
);
drop policy if exists "members read creations" on public.creations;
create policy "members read creations" on public.creations for select to authenticated using (
  public.is_member() and (hidden_at is null or author_id = (select auth.uid()) or public.is_admin())
);
drop policy if exists "members read questions" on public.questions;
create policy "members read questions" on public.questions for select to authenticated using (
  public.is_member() and (hidden_at is null or asker_id = (select auth.uid()) or public.is_admin())
);
drop policy if exists "members read explorations" on public.explorations;
create policy "members read explorations" on public.explorations for select to authenticated using (
  public.is_member() and (hidden_at is null or author_id = (select auth.uid()) or public.is_admin())
);

-- 3. Flagged photos ------------------------------------------------------------------------------------------
alter table public.media add column if not exists flagged_at timestamptz;

-- Only the admin can release a held photo; an owner editing their own photo can't clear the flag.
create or replace function public.keep_media_flag() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.flagged_at is not null and new.flagged_at is null
     and (select auth.uid()) is not null and not public.is_admin() then
    new.flagged_at := old.flagged_at;
  end if;
  return new;
end $$;
drop trigger if exists keep_media_flag on public.media;
create trigger keep_media_flag before update on public.media
  for each row execute function public.keep_media_flag();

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
        where l.to_media_id = media.id and j.is_shared
      )
    )
  );

-- 4. Reports -------------------------------------------------------------------------------------------------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('observation', 'creation', 'question', 'exploration')),
  target_id uuid not null,
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  reason text not null check (reason in ('offensive', 'not_real', 'spam', 'other')),
  note text check (char_length(note) <= 1000),
  status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null,
  unique (target_type, target_id, reporter_id)
);
create index if not exists reports_open_idx on public.reports (status, created_at desc);

alter table public.reports enable row level security;
drop policy if exists "report items" on public.reports;
create policy "report items" on public.reports
  for insert to authenticated with check (reporter_id = (select auth.uid()) and public.is_member());
-- The admin sees all reports; others only their own (so the app can say "You've reported this").
drop policy if exists "read reports" on public.reports;
create policy "read reports" on public.reports
  for select to authenticated using (reporter_id = (select auth.uid()) or public.is_admin());

-- Three different people reporting the same item hides it until the admin decides.
create or replace function public.hide_after_reports()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
begin
  select count(distinct reporter_id) into n
    from public.reports
   where target_type = new.target_type and target_id = new.target_id and status = 'open';
  if n >= 3 then
    if new.target_type = 'observation' then
      update public.observations set hidden_at = now() where id = new.target_id and hidden_at is null;
    elsif new.target_type = 'creation' then
      update public.creations set hidden_at = now() where id = new.target_id and hidden_at is null;
    elsif new.target_type = 'question' then
      update public.questions set hidden_at = now() where id = new.target_id and hidden_at is null;
    elsif new.target_type = 'exploration' then
      update public.explorations set hidden_at = now() where id = new.target_id and hidden_at is null;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists hide_after_reports on public.reports;
create trigger hide_after_reports after insert on public.reports
  for each row execute function public.hide_after_reports();

grant select, insert on public.reports to authenticated;
grant all on public.reports to service_role;
revoke all on public.reports from anon;
-- Askers may still edit only their question's text (0013); hidden_at is changed only by the trigger and the admin.

-- =====================================================================
-- 0015_explorations_only.sql
-- =====================================================================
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

-- =====================================================================
-- 0016_admin_edits.sql
-- =====================================================================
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

-- =====================================================================
-- 0017_butterflies.sql
-- =====================================================================
-- A "Butterflies & moths" kind and tab, apart from other insects. Species of the order Lepidoptera are stored
-- with group_name 'Lepidoptera'. Species already in the app are sorted once by the admin (Admin page ->
-- "Sort butterflies & moths"), which asks GBIF each insect's order.
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live. Safe to run more than once.

alter table public.observations drop constraint if exists observations_kind_check;
alter table public.observations add constraint observations_kind_check
  check (kind in ('mammals', 'birds', 'reptiles', 'amphibians', 'insects', 'butterflies', 'arachnids', 'fungi', 'plants', 'others'));

-- Keep in step with src/lib/categories.ts.
create or replace function public.kind_for_group(g text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when g = 'Mammalia' then 'mammals'
    when g = 'Aves' then 'birds'
    when g in ('Reptilia', 'Squamata', 'Testudines', 'Crocodylia', 'Sauria') then 'reptiles'
    when g = 'Amphibia' then 'amphibians'
    when g = 'Insecta' then 'insects'
    when g = 'Lepidoptera' then 'butterflies'
    when g = 'Arachnida' then 'arachnids'
    when g in ('Fungi', 'Agaricomycetes', 'Sordariomycetes', 'Leotiomycetes', 'Pezizomycetes', 'Dothideomycetes',
               'Lecanoromycetes', 'Eurotiomycetes', 'Tremellomycetes', 'Dacrymycetes', 'Pucciniomycetes',
               'Ustilaginomycetes', 'Exobasidiomycetes', 'Arthoniomycetes', 'Lichinomycetes', 'Geoglossomycetes',
               'Saccharomycetes') then 'fungi'
    when g in ('Plantae', 'Magnoliopsida', 'Liliopsida', 'Polypodiopsida', 'Pinopsida', 'Cycadopsida', 'Gnetopsida',
               'Ginkgoopsida', 'Lycopodiopsida', 'Equisetopsida', 'Bryopsida', 'Sphagnopsida', 'Polytrichopsida',
               'Andreaeopsida', 'Marchantiopsida', 'Jungermanniopsida', 'Anthocerotopsida') then 'plants'
    else 'others'
  end;
$$;

-- Sightings of species already known to be butterflies or moths.
update public.observations o set kind = 'butterflies'
  from public.species s
 where s.id = o.species_id and s.group_name = 'Lepidoptera' and o.kind = 'insects';

-- =====================================================================
-- 0018_translations.sql
-- =====================================================================
-- Creative Adda: a story or poem can carry a translation in a second language (e.g. Hindi and English).
-- The page switches between the two versions; search finds words from either.
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live. Safe to run more than once.

alter table public.creations add column if not exists text_lang text;          -- the language it was written in
alter table public.creations add column if not exists translation text;         -- the other version
alter table public.creations add column if not exists translation_lang text;
alter table public.creations add column if not exists translation_title text;   -- optional title in that language

-- =====================================================================
-- 0019_trees_medicinal.sql
-- =====================================================================
-- "Plants" becomes "Plants & grasses" (same key), a "Trees" kind is added (chosen by hand: trees aren't a class),
-- and any plant or tree sighting can be marked as having medicinal value (shown with a leaf mark).
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live. Safe to run more than once.

alter table public.observations drop constraint if exists observations_kind_check;
alter table public.observations add constraint observations_kind_check
  check (kind in ('mammals', 'birds', 'reptiles', 'amphibians', 'insects', 'butterflies', 'arachnids', 'fungi', 'plants', 'trees', 'others'));

alter table public.observations add column if not exists medicinal boolean not null default false;

-- When a sighting's species changes, its kind follows the new species, but a tree stays a tree if the new
-- species is still a plant (trees are chosen by hand). The medicinal mark only applies to plants and trees.
create or replace function public.observation_kind()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  k text;
begin
  if new.species_id is not null
     and ((tg_op = 'INSERT' and new.kind is null)
          or (tg_op = 'UPDATE' and new.species_id is distinct from old.species_id and new.kind is not distinct from old.kind)) then
    select public.kind_for_group(s.group_name) into k from public.species s where s.id = new.species_id;
    if not (coalesce(new.kind, '') = 'trees' and k = 'plants') then
      new.kind := k;
    end if;
  end if;
  if new.kind is distinct from 'plants' and new.kind is distinct from 'trees' then
    new.medicinal := false;
  end if;
  return new;
end;
$$;

-- =====================================================================
-- 0020_curiosity_topics_dates.sql
-- =====================================================================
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

-- =====================================================================
-- 0021_thumbnails.sql
-- =====================================================================
-- Small previews of photos (about 480 px) for cards and lists, so pages load fast on phones.
-- New photos get one when uploaded; older ones are made by the admin (Admin page -> "Make photo previews").
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live. Safe to run more than once.

alter table public.media add column if not exists thumb_key text;

-- =====================================================================
-- 0022_family_trees.sql
-- =====================================================================
-- Names at any level, with the family tree: a sighting can be named to a family ("jewel beetles"), subfamily, tribe,
-- genus or species, and every name keeps its tree (order, family, subfamily, genus), taken from iNaturalist.
-- Older names get their tree from the admin (Admin page -> "Fill in family trees").
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live, in the real project AND the test
-- project. Safe to run more than once.

-- iNaturalist's number for the name. Subfamilies and tribes often have no GBIF number, so a name needs one or the other.
alter table public.species add column if not exists inat_id bigint;
create unique index if not exists species_inat_id_key on public.species (inat_id);

-- How far the name goes: species, genus, tribe, subfamily or family.
alter table public.species add column if not exists rank text not null default 'species';

-- The tree from class down, as [{ "rank": "family", "name": "Nymphalidae", "common": "Brush-footed Butterflies" }, …].
alter table public.species add column if not exists lineage jsonb not null default '[]'::jsonb;
alter table public.species add column if not exists order_name text;
alter table public.species add column if not exists family text;
alter table public.species add column if not exists subfamily text;
alter table public.species add column if not exists genus text;
-- Every name in the tree, scientific and common, in one line, so Explore can find "Nymphalidae" or "milkweed".
alter table public.species add column if not exists lineage_names text;
-- When the tree was filled in (empty = still to do).
alter table public.species add column if not exists classified_at timestamptz;

create index if not exists species_family_idx on public.species (family);

-- =====================================================================
-- 0023_heard_only.sql
-- =====================================================================
-- Calls and "heard only": a sighting can carry recordings of calls and sounds (media of type 'audio', which the
-- media table already allows), and can be marked as heard but not seen.
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live, in the real project AND the test
-- project. Safe to run more than once.

alter table public.observations add column if not exists heard_only boolean not null default false;

-- =====================================================================
-- 0024_plant_details.sql
-- =====================================================================
-- Details for plants, grasses and trees: flowering and fruiting, condition, height, girth and visitors.
-- (Growth stage, habitat and weather use the existing life_stage, habitat and weather columns.)
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live, in the real project AND the test
-- project. Safe to run more than once.

alter table public.observations add column if not exists phenology text[] not null default '{}'; -- in flower, in fruit…
alter table public.observations add column if not exists condition text[] not null default '{}'; -- browsed, lopped…
alter table public.observations add column if not exists height_m numeric(6, 1) check (height_m is null or (height_m > 0 and height_m <= 150));
alter table public.observations add column if not exists girth_cm numeric(7, 1) check (girth_cm is null or (girth_cm > 0 and girth_cm <= 3000));
alter table public.observations add column if not exists visitors text;

-- =====================================================================
-- 0025_fungus_details.sql
-- =====================================================================
-- Details for fungi: what it grows on, its growth form, cap width and height, host tree, and texture and smell.
-- (Growth stage, habitat and weather use the existing life_stage, habitat and weather columns.)
-- Run this in Supabase -> SQL Editor BEFORE the matching app update goes live, in the real project AND the test
-- project. Safe to run more than once.

alter table public.observations add column if not exists substrate text[] not null default '{}'; -- dead wood, soil…
alter table public.observations add column if not exists growth_form text; -- cluster, bracket / shelf…
alter table public.observations add column if not exists cap_cm numeric(6, 1) check (cap_cm is null or (cap_cm > 0 and cap_cm <= 300));
alter table public.observations add column if not exists height_cm numeric(6, 1) check (height_cm is null or (height_cm > 0 and height_cm <= 300));
alter table public.observations add column if not exists host text; -- the tree it grows on
alter table public.observations add column if not exists texture text; -- hard and woody, slimy; smell

-- =====================================================================
-- 0026_season.sql
-- =====================================================================
-- Season of a sighting. Empty means "work it out from the date" (Winter Dec–Feb, Summer Mar–May,
-- Monsoon Jun–Sep, Post-monsoon Oct–Nov); it's only stored when someone changes it. Safe to run again.
alter table public.observations add column if not exists season text;

alter table public.observations drop constraint if exists observations_season_len;
alter table public.observations add constraint observations_season_len check (season is null or char_length(season) <= 50);

-- =====================================================================
-- 0027_answer_media.sql
-- =====================================================================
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

-- =====================================================================
-- 0028_answer_sighting_captions.sql
-- =====================================================================
-- "What does it show?" for each sighting attached to a Curiosity answer, and the order they were added.
-- Older links have no caption yet (shown without one until the answer is edited). Safe to run again.
alter table public.exploration_links add column if not exists caption text;
alter table public.exploration_links add column if not exists position int not null default 0;

alter table public.exploration_links drop constraint if exists exploration_links_caption_len;
alter table public.exploration_links add constraint exploration_links_caption_len
  check (caption is null or char_length(btrim(caption)) between 1 and 300);

-- The table already gives signed-in users access (0013); repeated here so this file stands on its own.
grant select, insert, update, delete on public.exploration_links to authenticated;
grant all on public.exploration_links to service_role;

-- =====================================================================
-- 0029_answer_without_words.sql
-- =====================================================================
-- A Curiosity answer can be only evidence (photos, videos, sound or sightings, each saying what it shows) when nobody
-- knows the answer yet: the written part may then be empty. Safe to run again.
alter table public.explorations drop constraint if exists explorations_body_check;
alter table public.explorations drop constraint if exists explorations_body_len;
alter table public.explorations add constraint explorations_body_len check (char_length(body) <= 20000);

-- =====================================================================
-- 0030_notes_to_journal.sql
-- =====================================================================
-- Notes on a sighting become journal entries.
--
-- The app no longer has a Notes box: what someone saw is written as a journal entry, which anyone on the team can
-- add to any sighting. This copies each sighting's notes into a journal entry by the person who saw it, linked to
-- that sighting and shared with the team, so nothing written so far is lost.
--
-- observations.notes is kept as it was (nothing is deleted), only no longer shown or edited.
-- Safe to run again: each sighting's notes are copied once (journal_entries.from_notes_of remembers which).

alter table public.journal_entries
  add column if not exists from_notes_of uuid references public.observations (id) on delete set null;

create unique index if not exists journal_entries_from_notes_of_idx
  on public.journal_entries (from_notes_of) where from_notes_of is not null;

insert into public.journal_entries
  (owner_id, title, body, body_text, entry_date, place_name, is_shared, created_at, from_notes_of)
select
  o.observer_id,
  -- The sighting's name, as the app shows it: the name given, else the species, else "Unknown species".
  coalesce(
    nullif(btrim(regexp_replace(coalesce(o.species_guess, ''), '\?+$', '')), ''),
    s.common_name,
    s.scientific_name,
    'Unknown species'
  ),
  -- One paragraph per line of the notes, in the editor's format.
  jsonb_build_object(
    'type', 'doc',
    'content', coalesce(
      (
        select jsonb_agg(
                 jsonb_build_object(
                   'type', 'paragraph',
                   'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', btrim(t.line)))
                 )
                 order by t.n
               )
        from regexp_split_to_table(o.notes, E'\r?\n') with ordinality as t (line, n)
        where btrim(t.line) <> ''
      ),
      '[{"type": "paragraph"}]'::jsonb
    )
  ),
  btrim(o.notes),
  (o.observed_at at time zone 'Asia/Kolkata')::date,
  o.place_name,
  true,
  o.created_at,
  o.id
from public.observations o
left join public.species s on s.id = o.species_id
where btrim(coalesce(o.notes, '')) <> ''
  and not exists (select 1 from public.journal_entries j where j.from_notes_of = o.id);

-- Link each copied entry to its sighting (once).
insert into public.links (from_entry_id, to_observation_id)
select j.id, j.from_notes_of
from public.journal_entries j
where j.from_notes_of is not null
  and not exists (
    select 1 from public.links l where l.from_entry_id = j.id and l.to_observation_id = j.from_notes_of
  );

-- =====================================================================
-- 0031_creation_note_and_sources.sql
-- =====================================================================
-- A note for readers and the sources behind a Creative Adda piece.
--
-- A story can draw on research. The author can add a note for readers (a scientific disclaimer: what is real and
-- what is imagined) and the sources they read, one per line; links in the sources can be tapped.
-- Both optional. Safe to run again.

alter table public.creations add column if not exists reader_note text;
alter table public.creations add column if not exists sources text;

alter table public.creations drop constraint if exists creations_reader_note_len;
alter table public.creations add constraint creations_reader_note_len check (char_length(reader_note) <= 3000);
alter table public.creations drop constraint if exists creations_sources_len;
alter table public.creations add constraint creations_sources_len check (char_length(sources) <= 20000);

-- =====================================================================
-- 0032_recording_in_two_languages.sql
-- =====================================================================
-- An audio story or poem in two languages.
--
-- Authors record the same piece in Hindi and in English. Each recording on a creation now says which version it is:
-- the original (in the creation's own language, text_lang) or the translation (in translation_lang, titled
-- translation_title). Everything already there is the original. Safe to run again.

alter table public.creation_media add column if not exists version text not null default 'original';

alter table public.creation_media drop constraint if exists creation_media_version_check;
alter table public.creation_media add constraint creation_media_version_check check (version in ('original', 'translation'));

-- =====================================================================
-- 0033_photo_captions_and_dates.sql
-- =====================================================================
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
