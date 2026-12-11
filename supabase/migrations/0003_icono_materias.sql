-- Campus · ícono por materia
-- Guarda el nombre del ícono que el estudiante escoge (p. ej. 'calculator').
-- Si una materia no tiene ícono, la app muestra uno por defecto.

alter table public.subjects
  add column if not exists icon text check (icon is null or char_length(icon) <= 40);
