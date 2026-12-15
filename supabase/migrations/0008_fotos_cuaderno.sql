-- App Campus · Fotos del cuaderno
-- Pega este archivo en Supabase → SQL Editor → Run.
-- Crea un espacio privado para las fotos de tus apuntes: cada estudiante
-- solo puede ver y subir fotos dentro de su propia carpeta.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cuaderno', 'cuaderno', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

drop policy if exists "cuaderno: ver mis fotos" on storage.objects;
create policy "cuaderno: ver mis fotos" on storage.objects
  for select to authenticated
  using (bucket_id = 'cuaderno' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "cuaderno: subir mis fotos" on storage.objects;
create policy "cuaderno: subir mis fotos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'cuaderno' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "cuaderno: borrar mis fotos" on storage.objects;
create policy "cuaderno: borrar mis fotos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'cuaderno' and (storage.foldername(name))[1] = (select auth.uid())::text);
