import { ArrowRight, BookOpen, CalendarCheck, GraduationCap, ListChecks, MapPin } from 'lucide-react'
import { toast } from 'sonner'
import { TaskRow } from '../components/TaskRow'
import { addDays, isoDate } from '../lib/dates'
import { byDue, useTasks } from '../lib/tasks'
import { Link } from 'react-router-dom'
import { ClassList, joinSessions, roomOf, type ClassItem } from '../components/ClassList'
import { Button, Card, EmptyState, ErrorNote, SectionTitle, Skeleton } from '../components/ui'
import { useAuth } from '../lib/auth'
import { SubjectIcon } from '../lib/icons'
import { useSemesters } from '../lib/semester'
import { formatRange, formatTime, longToday, nowMinutes, todayWeekday, toMinutes, WEEKDAYS } from '../lib/time'
import type { ClassSession, Subject, Task } from '../lib/types'
import { useNow } from '../lib/useNow'
import { useSemesterData } from '../lib/useSemesterData'

function greeting(h: number) {
  if (h < 12) return 'Buenos días'
  if (h < 19) return 'Buenas tardes'
  return 'Buenas noches'
}

function inMinutes(m: number) {
  if (m < 60) return `en ${m} min`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r ? `en ${h} h ${r} min` : `en ${h} h`
}

/** Clase en curso, siguiente de hoy, o la próxima de los días que vienen */
function findFocus(sessions: ClassSession[], subjects: Subject[], now: Date) {
  const today = todayWeekday(now)
  const mins = nowMinutes(now)
  const todays = joinSessions(sessions.filter((s) => s.weekday === today), subjects)
  const current = todays.find((i) => mins >= toMinutes(i.session.start_time) && mins < toMinutes(i.session.end_time))
  if (current) return { kind: 'now' as const, item: current }
  const next = todays.find((i) => toMinutes(i.session.start_time) > mins)
  if (next) return { kind: 'next' as const, item: next }
  for (let d = 1; d <= 7; d++) {
    const wd = ((today - 1 + d) % 7) + 1
    const first = joinSessions(sessions.filter((s) => s.weekday === wd), subjects)[0]
    if (first) return { kind: 'later' as const, item: first, weekday: wd, tomorrow: d === 1 }
  }
  return null
}

function Hero({ focus, now, stats }: { focus: ReturnType<typeof findFocus>; now: Date; stats: { label: string; value: number }[] }) {
  const mins = nowMinutes(now)
  let eyebrow = 'Tu semana'
  let title = 'Sin clases programadas'
  let meta: string | null = null
  let item: ClassItem | null = null
  let progress: number | null = null

  if (focus) {
    item = focus.item
    const s = toMinutes(item.session.start_time)
    const e = toMinutes(item.session.end_time)
    title = item.subject.name
    if (focus.kind === 'now') {
      eyebrow = 'Ahora'
      meta = `Termina a las ${formatTime(item.session.end_time)}`
      progress = (mins - s) / (e - s)
    } else if (focus.kind === 'next') {
      eyebrow = `Siguiente · ${inMinutes(s - mins)}`
      meta = formatRange(item.session.start_time, item.session.end_time)
    } else {
      eyebrow = `Próxima clase · ${focus.tomorrow ? 'mañana' : WEEKDAYS[focus.weekday - 1].toLowerCase()}`
      meta = formatRange(item.session.start_time, item.session.end_time)
    }
  }
  const room = item ? roomOf(item) : null

  return (
    <section className="animate-enter relative overflow-hidden rounded-2xl bg-brand p-6 text-white shadow-md md:p-8">
      <div className="relative z-10 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[13px] font-medium text-white/70">
            {focus?.kind === 'now' && (
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-mint opacity-60 motion-reduce:hidden" />
                <span className="relative inline-flex size-2 rounded-full bg-mint" />
              </span>
            )}
            {eyebrow}
          </p>
          <h2 className="mt-2 line-clamp-3 text-[26px] leading-tight font-semibold tracking-[-0.025em] [overflow-wrap:anywhere] md:text-[32px]">{title}</h2>
          {(meta || room) && (
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/70">
              {meta && <span className="tabular">{meta}</span>}
              {room && (
                <span className="inline-flex min-w-0 items-center gap-1">
                  <MapPin className="size-3.5 shrink-0" aria-hidden />
                  <span className="truncate">{room}</span>
                </span>
              )}
            </p>
          )}
          {progress !== null && (
            <div className="mt-5 h-1 w-full max-w-xs overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Progreso de la clase">
              <div className="h-full rounded-full bg-mint transition-[width] duration-500" style={{ width: `${Math.max(4, progress * 100)}%` }} />
            </div>
          )}
        </div>

        <dl className="flex shrink-0 divide-x divide-white/15">
          {stats.map((s) => (
            <div key={s.label} className="px-5 first:pl-0 last:pr-0 md:px-6">
              <dt className="text-xs text-white/60">{s.label}</dt>
              <dd className="tabular mt-1 text-2xl font-semibold tracking-[-0.02em]">{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {/* Eco del arco del logo */}
      <svg className="pointer-events-none absolute -top-16 -right-10 size-64 text-white/[0.04]" viewBox="0 0 100 100" aria-hidden>
        <path d="M10 100V50a40 40 0 0 1 80 0v50" fill="none" stroke="currentColor" strokeWidth="12" />
      </svg>
    </section>
  )
}

export function Today() {
  const { name } = useAuth()
  const { active, loading: loadingSem } = useSemesters()
  const { subjects, sessions, loading, error } = useSemesterData(active?.id)
  const { tasks, setDone } = useTasks(subjects.map((s) => s.id))
  const now = useNow()

  const firstName = name?.split(' ')[0]
  const header = (
    <header className="mb-6 md:mb-8">
      <p className="text-sm font-medium text-muted">{longToday(now)}</p>
      <h1 className="mt-1 text-[28px] leading-tight font-semibold tracking-[-0.025em] md:text-[34px]">
        {greeting(now.getHours())}
        {firstName ? `, ${firstName}` : ''}
      </h1>
    </header>
  )

  if (loadingSem || loading) {
    return (
      <>
        {header}
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="mt-8 h-5 w-32" />
        <Skeleton className="mt-3 h-48 rounded-xl" />
      </>
    )
  }

  if (!active) {
    return (
      <>
        {header}
        <EmptyState
          icon={GraduationCap}
          title="Empieza por tu semestre"
          text="Crea un semestre y agrégale tus materias. Puedes probar con el que acabas de terminar."
          action={
            <Link to="/planner/semestre">
              <Button>Crear semestre</Button>
            </Link>
          }
        />
      </>
    )
  }

  if (subjects.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={BookOpen}
          title="Agrega tus materias"
          text={`Con tus materias y sus horarios, Campus arma tu semana sola.`}
          action={
            <Link to="/planner/materias">
              <Button>Agregar materias</Button>
            </Link>
          }
        />
      </>
    )
  }

  const today = joinSessions(sessions.filter((c) => c.weekday === todayWeekday(now)), subjects)
  const credits = subjects.reduce((n, s) => n + (s.credits ?? 0), 0)
  const stats = [
    { label: 'Clases hoy', value: today.length },
    { label: 'Materias', value: subjects.length },
    ...(credits ? [{ label: 'Créditos', value: credits }] : []),
  ]

  return (
    <>
      {header}
      <ErrorNote message={error} />
      <Hero focus={findFocus(sessions, subjects, now)} now={now} stats={stats} />

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 md:mt-10 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section>
          <SectionTitle
            action={
              <Link to="/planner/horario" className="group inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-brand">
                Ver semana
                <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
              </Link>
            }
          >
            Clases de hoy
          </SectionTitle>
          {today.length === 0 ? (
            <Card className="flex items-center gap-3 px-5 py-6 text-sm text-muted">
              <CalendarCheck className="size-5 text-mint" strokeWidth={1.75} aria-hidden />
              Hoy no tienes clases. Disfruta el día.
            </Card>
          ) : (
            <ClassList items={today} now={now} />
          )}
        </section>

        <div className="space-y-8">
        <section>
          <SectionTitle
            action={
              <Link to="/pendientes" className="group inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-brand">
                Ver todos
                <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
              </Link>
            }
          >
            Pendientes
          </SectionTitle>
          <UpcomingTasks tasks={tasks} subjects={subjects} today={isoDate(now)} onToggle={(t, d) => {
            setDone(t, d)
            if (d) toast('Hecho', { description: t.title, action: { label: 'Deshacer', onClick: () => setDone(t, false) } })
          }} />
        </section>

        <section>
          <SectionTitle
            action={
              <Link to="/planner/materias" className="text-[13px] font-medium text-muted hover:text-brand">
                Ver todas
              </Link>
            }
          >
            Materias
          </SectionTitle>
          <Card className="divide-y divide-line overflow-hidden">
            {subjects.slice(0, 6).map((s) => (
              <div key={s.id} className="flex items-center gap-3 px-4 py-2.5">
                <SubjectIcon subject={s} size="sm" />
                <span className="min-w-0 flex-1 truncate text-sm text-ink">{s.name}</span>
                {s.credits != null && <span className="tabular text-xs text-muted">{s.credits} cr</span>}
              </div>
            ))}
          </Card>
        </section>
        </div>
      </div>
    </>
  )
}

/** Lo atrasado y lo de los próximos 7 días */
function UpcomingTasks({ tasks, subjects, today, onToggle }: { tasks: Task[]; subjects: Subject[]; today: string; onToggle: (t: Task, done: boolean) => void }) {
  const byId = new Map(subjects.map((s) => [s.id, s]))
  const limit = addDays(today, 7)
  const open = tasks.filter((t) => !t.done_at && t.due_date <= limit).sort(byDue)
  const more = tasks.filter((t) => !t.done_at).length - Math.min(open.length, 5)
  if (open.length === 0) {
    return (
      <Link to="/pendientes" className="pressable block">
        <Card className="flex items-center gap-3 px-5 py-5 text-sm text-muted hover:border-line-strong">
          <ListChecks className="size-5 text-mint" strokeWidth={1.75} aria-hidden />
          Nada pendiente esta semana.
        </Card>
      </Link>
    )
  }
  return (
    <Card className="divide-y divide-line overflow-hidden">
      {open.slice(0, 5).map((t) => (
        <TaskRow key={t.id} task={t} subject={byId.get(t.subject_id)} today={today} compact onToggle={(d) => onToggle(t, d)} />
      ))}
      {more > 0 && (
        <Link to="/pendientes" className="block px-4 py-2.5 text-[13px] font-medium text-muted hover:text-brand">
          {more} más
        </Link>
      )}
    </Card>
  )
}
