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
