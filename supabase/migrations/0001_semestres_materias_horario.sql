-- App Universidad · Entrega 1: semestres, materias y horario
-- Pega este archivo completo en Supabase → SQL Editor → Run.
-- Seguridad: cada tabla tiene Row Level Security (RLS), así cada
-- estudiante solo puede ver y cambiar SUS propios datos.

-- ─── Semestres ───────────────────────────────────────────────
create table if not exists public.semesters (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  start_date  date,
  end_date    date,
  is_current  boolean not null default false,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);

-- Solo un semestre "actual" por estudiante
create unique index if not exists semesters_one_current_per_user
  on public.semesters (user_id) where is_current;

-- ─── Materias ────────────────────────────────────────────────
create table if not exists public.subjects (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  semester_id uuid not null references public.semesters (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  color       text not null default '#6366f1' check (color ~ '^#[0-9a-fA-F]{6}$'),
  professor   text,
  room        text,
  credits     smallint check (credits is null or credits between 0 and 30),
  created_at  timestamptz not null default now()
);

create index if not exists subjects_semester_idx on public.subjects (semester_id);

-- ─── Bloques de clase (horario) ──────────────────────────────
-- weekday: 1 = lunes … 7 = domingo
create table if not exists public.class_sessions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id  uuid not null references public.subjects (id) on delete cascade,
  weekday     smallint not null check (weekday between 1 and 7),
  start_time  time not null,
  end_time    time not null,
  room        text,
  created_at  timestamptz not null default now(),
  check (end_time > start_time)
);

create index if not exists class_sessions_subject_idx on public.class_sessions (subject_id);

-- ─── Seguridad (RLS) ─────────────────────────────────────────
alter table public.semesters      enable row level security;
alter table public.subjects       enable row level security;
alter table public.class_sessions enable row level security;

drop policy if exists "semesters: solo el dueño" on public.semesters;
create policy "semesters: solo el dueño" on public.semesters
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "subjects: solo el dueño" on public.subjects;
create policy "subjects: solo el dueño" on public.subjects
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.semesters s
                where s.id = semester_id and s.user_id = (select auth.uid()))
  );

drop policy if exists "class_sessions: solo el dueño" on public.class_sessions;
create policy "class_sessions: solo el dueño" on public.class_sessions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.subjects m
                where m.id = subject_id and m.user_id = (select auth.uid()))
  );
