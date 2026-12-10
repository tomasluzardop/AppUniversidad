-- App Campus · Permisos para estudiantes con sesión iniciada
-- Pega este archivo en Supabase → SQL Editor → Run.
-- Solo los usuarios con sesión iniciada pueden usar las tablas, y las
-- políticas de seguridad (RLS) siguen limitando a cada uno a SUS datos.
-- Los visitantes sin sesión (anon) no tienen ningún acceso.

grant usage on schema public to authenticated;

grant select, insert, update, delete on public.semesters      to authenticated;
grant select, insert, update, delete on public.subjects       to authenticated;
grant select, insert, update, delete on public.class_sessions to authenticated;

revoke all on public.semesters      from anon;
revoke all on public.subjects       from anon;
revoke all on public.class_sessions from anon;
