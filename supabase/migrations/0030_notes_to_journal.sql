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
