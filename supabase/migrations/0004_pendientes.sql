-- App Campus · Pendientes (exámenes, quizzes y tareas)
-- Pega este archivo en Supabase → SQL Editor → Run.
-- Cada pendiente pertenece a una materia. Si se borra la materia,
-- se borran sus pendientes. Lo marcado como hecho lo borra la app
-- un día después.

create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id  uuid not null references public.subjects (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 120),
  kind        text not null default 'tarea' check (kind in ('examen', 'quiz', 'tarea')),
  due_date    date not null,
  due_time    time,
  done_at     timestamptz,
  created_at  timestamptz not null default now()
);

create index if not exists tasks_user_due_idx on public.tasks (user_id, due_date);
create index if not exists tasks_subject_idx on public.tasks (subject_id);

-- ─── Seguridad (RLS): cada estudiante solo ve SUS pendientes ───
alter table public.tasks enable row level security;

drop policy if exists "tasks: solo el dueño" on public.tasks;
create policy "tasks: solo el dueño" on public.tasks
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.subjects m
                where m.id = subject_id and m.user_id = (select auth.uid()))
  );

grant select, insert, update, delete on public.tasks to authenticated;
revoke all on public.tasks from anon;
