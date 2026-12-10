-- Vision Board 2027 — schema from docs/vision-board-spec.md §4–5
create table public.boards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  title text not null default 'Mi 2027',
  coach_transcript jsonb not null default '[]',
  head_version_id uuid,
  created_at timestamptz not null default now()
);

create table public.board_versions (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards(id) on delete cascade,
  parent_id uuid references public.board_versions(id),
  n int not null,
  op text not null check (op in ('create','regenerate','swap_photo','edit_affirmation','lock','restyle','add_idea','remove_idea','nova')),
  label text not null,
  modifiers text[] not null default '{}',
  layout jsonb not null,
  status text not null default 'pending' check (status in ('pending','done','error')),
  error text,
  created_at timestamptz not null default now(),
  unique (board_id, n)
);

create index board_versions_board_id_idx on public.board_versions (board_id, n desc);
create index boards_user_id_idx on public.boards (user_id);

alter table public.boards add constraint boards_head_fk
  foreign key (head_version_id) references public.board_versions(id) on delete set null;

alter table public.boards enable row level security;
alter table public.board_versions enable row level security;

create policy "boards read" on public.boards for select using (true);
create policy "versions read" on public.board_versions for select using (true);
create policy "boards insert own" on public.boards for insert to authenticated
  with check ((select auth.uid()) = user_id);
-- board_versions and boards.head_version_id are written only by Edge Functions (service role).

alter publication supabase_realtime add table public.boards, public.board_versions;

-- Storage: public bucket for generated images; only Edge Functions (service role) upload.
insert into storage.buckets (id, name, public)
values ('visions', 'visions', true)
on conflict (id) do nothing;
