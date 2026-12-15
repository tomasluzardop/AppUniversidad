# Campus

Tu vida universitaria, en un solo lugar: horario, materias, tareas, exámenes, notas de clase y recordatorios. Identidad visual: **Campus Green**.
**App publicada:** https://campus-iota-ten.vercel.app

Se instala en el iPhone y en el computador como una app (PWA), con los datos sincronizados en la nube (Supabase).

## Lo que ya hace (Entrega 1)

- **Login** con correo y contraseña. Cada estudiante ve solo sus datos.
- **Semestres**: crear, marcar como actual, archivar, volver a ver y eliminar.
  "Empezar nuevo semestre" archiva el anterior sin borrar nada.
- **Materias**: nombre, color, profesor(a), salón, créditos y días/horas de clase.
- **Horario**: semana completa en el computador, día por día en el celular.
- **Hoy**: tus clases del día, marcando la que está en curso y la siguiente.
- **Instalable** (PWA) con ícono propio.
- **Modo demo**: sin claves de Supabase, la app funciona igual y guarda los datos solo en el navegador.

## Próximas entregas

1. Tareas, entregas y exámenes
2. Calendario semanal combinado (clases + tareas)
3. Notas de clase por materia
4. Recordatorios en el celular (notificaciones push)

---

## Puesta en marcha

### 1. Supabase (base de datos y login)

1. Crea una cuenta en [supabase.com](https://supabase.com) (puedes entrar con GitHub) y un **proyecto nuevo**.
2. Abre **SQL Editor**, pega el contenido de
   [`supabase/migrations/0001_semestres_materias_horario.sql`](supabase/migrations/0001_semestres_materias_horario.sql) y presiona **Run**.
   Repite, en orden, con [`0002_permisos_usuarios.sql`](supabase/migrations/0002_permisos_usuarios.sql) , [`0003_icono_materias.sql`](supabase/migrations/0003_icono_materias.sql) , [`0004_pendientes.sql`](supabase/migrations/0004_pendientes.sql), [`0005_recordatorios.sql`](supabase/migrations/0005_recordatorios.sql) , [`0006_mismo_dia.sql`](supabase/migrations/0006_mismo_dia.sql) , [`0007_cuaderno.sql`](supabase/migrations/0007_cuaderno.sql) y [`0008_fotos_cuaderno.sql`](supabase/migrations/0008_fotos_cuaderno.sql).
3. En **Project Settings → API Keys** copia la *Project URL* y la *Publishable key*.
4. En **Authentication → URL Configuration** pon como *Site URL* la dirección de Vercel (paso 2).

### 2. Vercel (publicar la app)

1. Crea una cuenta en [vercel.com](https://vercel.com) con GitHub e **importa** este repositorio.
2. En **Environment Variables** agrega `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. **Deploy**. Cada vez que se suben cambios a `main`, Vercel publica la nueva versión sola.

### 3. Instalar en el iPhone

Abre la dirección de Vercel en **Safari** → botón **Compartir** → **Añadir a pantalla de inicio**.

---

## Para desarrollar

```bash
npm install
cp .env.example .env.local   # opcional: sin esto corre en modo demo
npm run dev
```

**Tecnologías:** React + TypeScript (Vite), Tailwind CSS, Supabase, vite-plugin-pwa, Vercel.

Los íconos se generan con `node scripts/make-icons.mjs`.
