-- An audio story or poem in two languages.
--
-- Authors record the same piece in Hindi and in English. Each recording on a creation now says which version it is:
-- the original (in the creation's own language, text_lang) or the translation (in translation_lang, titled
-- translation_title). Everything already there is the original. Safe to run again.

alter table public.creation_media add column if not exists version text not null default 'original';

alter table public.creation_media drop constraint if exists creation_media_version_check;
alter table public.creation_media add constraint creation_media_version_check check (version in ('original', 'translation'));
