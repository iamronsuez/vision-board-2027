-- Photo library: our own searchable bank of images (real photos + FLUX generations).
-- Every image gets characteristics (caption, area, tags, mood, colors, style) written by Claude
-- vision and a gte-small embedding (384 dims, computed in the Edge runtime) so `iterate` can
-- find a fitting photo here (~100 ms, no quota) before asking external APIs.

create extension if not exists vector with schema extensions;

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'photo' check (kind in ('photo', 'generated')),
  url text not null unique,                 -- what the UI shows (our Storage, or hotlink when the license requires it)
  storage_path text,                        -- bucket/path when we host the file
  source text not null check (source in ('flux', 'pexels', 'unsplash', 'wikimedia', 'openverse', 'upload')),
  source_url text,
  credit text,
  credit_url text,
  license text,
  width int,
  height int,
  query text,                               -- search/prompt that brought it in
  caption text,                             -- one sentence, English
  area text,                                -- one of the vision-board areas (Spanish)
  tags text[] not null default '{}',
  mood text,
  colors text[] not null default '{}',
  style text[] not null default '{}',
  embedding extensions.vector(384),
  status text not null default 'pending' check (status in ('pending', 'ready', 'error')),
  error text,
  uses int not null default 0,
  created_at timestamptz not null default now()
);

-- Text used for keyword search (wrapper so the generated column is immutable).
create or replace function public.photo_search_text(caption text, tags text[], area text, mood text, query text)
returns text language sql immutable as $$
  select coalesce(caption, '') || ' ' || coalesce(array_to_string(tags, ' '), '') || ' ' ||
         coalesce(area, '') || ' ' || coalesce(mood, '') || ' ' || coalesce(query, '')
$$;

alter table public.photos
  add column fts tsvector generated always as
    (to_tsvector('english', public.photo_search_text(caption, tags, area, mood, query))) stored;

create index photos_embedding_idx on public.photos using hnsw (embedding extensions.vector_cosine_ops);
create index photos_fts_idx on public.photos using gin (fts);
create index photos_kind_status_idx on public.photos (kind, status);

alter table public.photos enable row level security;
-- Anyone can browse the finished library; only the service role (Edge Functions) writes.
create policy "photos are public" on public.photos for select to anon, authenticated using (status = 'ready');

-- Hybrid search: cosine similarity on the embedding, plus a small bonus for keyword matches.
create or replace function public.match_photos(
  query_embedding extensions.vector(384),
  query_text text,
  match_kind text default 'photo',
  match_count int default 5,
  min_similarity float default 0.0,
  exclude_urls text[] default '{}'
)
returns table (
  id uuid, url text, source text, source_url text, credit text, credit_url text, license text,
  caption text, area text, tags text[], similarity float, score float
)
language sql stable
set search_path = public, extensions
as $$
  select p.id, p.url, p.source, p.source_url, p.credit, p.credit_url, p.license,
         p.caption, p.area, p.tags,
         1 - (p.embedding <=> query_embedding) as similarity,
         (1 - (p.embedding <=> query_embedding))
           + 0.05 * ts_rank(p.fts, websearch_to_tsquery('english', coalesce(query_text, ''))) as score
  from public.photos p
  where p.status = 'ready'
    and p.kind = match_kind
    and p.embedding is not null
    and not (p.url = any(exclude_urls))
    and 1 - (p.embedding <=> query_embedding) >= min_similarity
  order by score desc
  limit match_count
$$;

revoke execute on function public.match_photos from public, anon, authenticated;
grant execute on function public.match_photos to service_role;

insert into storage.buckets (id, name, public)
values ('photos', 'photos', true)
on conflict (id) do nothing;
