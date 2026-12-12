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
