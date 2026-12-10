-- Starter schema: rename/extend `items` to your domain once the idea is set.
create table public.items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 280),
  data        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index items_user_id_idx on public.items (user_id);

alter table public.items enable row level security;

create policy "items: owner can read"   on public.items for select to authenticated using ((select auth.uid()) = user_id);
create policy "items: owner can insert" on public.items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "items: owner can update" on public.items for update to authenticated using ((select auth.uid()) = user_id);
create policy "items: owner can delete" on public.items for delete to authenticated using ((select auth.uid()) = user_id);

-- Realtime: subscribe with supabase.channel(...).on('postgres_changes', { table: 'items' }, ...)
alter publication supabase_realtime add table public.items;
