-- App Campus · Cuaderno (páginas de apuntes de cada materia)
-- Pega este archivo en Supabase → SQL Editor → Run.

create table if not exists public.pages (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id  uuid not null references public.subjects (id) on delete cascade,
  kind        text not null default 'texto' check (kind in ('texto', 'lapiz')),
  title       text not null default '' check (char_length(title) <= 200),
  content     jsonb,
  -- Texto plano de la página: para buscar y para la vista previa
  text        text not null default '',
  preview     text not null default '',
  pinned      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists pages_user_subject_idx on public.pages (user_id, subject_id, updated_at desc);

alter table public.pages enable row level security;

drop policy if exists "pages: solo el dueño" on public.pages;
create policy "pages: solo el dueño" on public.pages
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.subjects m
                where m.id = subject_id and m.user_id = (select auth.uid()))
  );

grant select, insert, update, delete on public.pages to authenticated;
revoke all on public.pages from anon;
