-- App Campus · Recordatorios (notificaciones en el celular y el computador)
-- Pega este archivo en Supabase → SQL Editor → Run.

-- ─── Dispositivos que reciben notificaciones ─────────────────
-- Cada celular o computador donde activas las notificaciones.
create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  created_at  timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- ─── Qué avisos quiere cada estudiante ───────────────────────
create table if not exists public.notification_settings (
  user_id             uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  weekly_enabled      boolean not null default true,
  weekly_time         time    not null default '19:00',
  day_before_enabled  boolean not null default true,
  day_before_time     time    not null default '19:00',
  class_enabled       boolean not null default false,
  class_minutes       smallint not null default 15 check (class_minutes between 5 and 60),
  timezone            text    not null default 'America/Bogota',
  updated_at          timestamptz not null default now()
);

-- ─── Avisos ya enviados (para no repetirlos) ─────────────────
-- Solo la función de recordatorios escribe aquí.
create table if not exists public.notification_log (
  user_id  uuid not null references auth.users (id) on delete cascade,
  key      text not null,
  sent_at  timestamptz not null default now(),
  primary key (user_id, key)
);

-- ─── Seguridad (RLS) ─────────────────────────────────────────
alter table public.push_subscriptions    enable row level security;
alter table public.notification_settings enable row level security;
alter table public.notification_log      enable row level security;

drop policy if exists "push_subscriptions: solo el dueño" on public.push_subscriptions;
create policy "push_subscriptions: solo el dueño" on public.push_subscriptions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "notification_settings: solo el dueño" on public.notification_settings;
create policy "notification_settings: solo el dueño" on public.notification_settings
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.push_subscriptions    to authenticated;
grant select, insert, update, delete on public.notification_settings to authenticated;
revoke all on public.push_subscriptions    from anon;
revoke all on public.notification_settings from anon;
revoke all on public.notification_log      from anon, authenticated;

-- La función de recordatorios lee con el rol de servicio
grant select, insert, update, delete on public.push_subscriptions, public.notification_settings, public.notification_log to service_role;
grant select on public.tasks, public.semesters, public.subjects, public.class_sessions to service_role;

-- ─── Revisión automática cada 5 minutos ──────────────────────
-- Esta parte la corre aparte (con el secreto real) siguiendo las
-- instrucciones; aquí queda como referencia, sin el secreto.
--
-- create extension if not exists pg_cron;
-- create extension if not exists pg_net with schema extensions;
-- select cron.schedule(
--   'recordatorios-cada-5-min',
--   '*/5 * * * *',
--   $$ select net.http_post(
--        url := 'https://<proyecto>.supabase.co/functions/v1/Recordatorios',
--        headers := '{"Content-Type": "application/json", "x-cron-secret": "<SECRETO>"}'::jsonb,
--        body := '{"action": "scan"}'::jsonb
--      ) $$
-- );
