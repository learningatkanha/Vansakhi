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
