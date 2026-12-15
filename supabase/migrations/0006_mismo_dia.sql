-- App Campus · Recordatorio "El mismo día" (hora y media antes de cada pendiente con hora)
-- Pega este archivo en Supabase → SQL Editor → Run.

alter table public.notification_settings
  add column if not exists same_day_enabled boolean not null default true;
