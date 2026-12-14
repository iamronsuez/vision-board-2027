-- Events: a shared wall of vision boards, joined through a link / QR (/e/<slug>).
-- Boards outside an event are private to their owner; boards inside one are visible to everyone.

create table public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  name text not null check (char_length(name) between 1 and 80),
  description text check (char_length(description) <= 280),
  -- Null only for the original Builder Day room (created before events existed).
  owner_id uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index events_owner_id_idx on public.events (owner_id);

alter table public.events enable row level security;

-- Anyone with the link can see an event (the slug is the link).
create policy "events read" on public.events for select using (true);

-- Only signed-in (non-anonymous, i.e. Google) users create events, as themselves.
create policy "events insert own" on public.events for insert to authenticated
  with check (
    (select auth.uid()) = owner_id
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
  );

create policy "events update own" on public.events for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "events delete own" on public.events for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- A board belongs to at most one event; deleting the event makes its boards private again.
alter table public.boards add column event_id uuid references public.events(id) on delete set null;
create index boards_event_id_idx on public.boards (event_id, created_at desc);

-- Privacy: event boards are public, the rest only for their owner.
drop policy "boards read" on public.boards;
create policy "boards read" on public.boards for select
  using (event_id is not null or (select auth.uid()) = user_id);

drop policy "versions read" on public.board_versions;
create policy "versions read" on public.board_versions for select
  using (exists (select 1 from public.boards b where b.id = board_id));

drop policy "boards insert own" on public.boards;
create policy "boards insert own" on public.boards for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (event_id is null or exists (select 1 from public.events e where e.id = event_id))
  );

-- Every board made so far was made in the Builder Day room: it becomes the first event,
-- so its wall keeps working at /e/builder-day-santiago (and /wall redirects there).
insert into public.events (slug, name, description)
values ('builder-day-santiago', 'Santiago sueña 2027', 'Supabase Builder Day · Santiago');

update public.boards set event_id = (select id from public.events where slug = 'builder-day-santiago');

alter publication supabase_realtime add table public.events;
