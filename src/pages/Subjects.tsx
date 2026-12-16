import { BookOpen, Clock, GraduationCap, ListChecks, MapPin, Plus, User } from 'lucide-react'
import { KindBadge } from '../components/TaskRow'
import { isoDate, relativeDay } from '../lib/dates'
import { byDue, useTasks } from '../lib/tasks'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { SubjectForm } from '../components/SubjectForm'
import { Button, EmptyState, ErrorNote, Sheet, Skeleton, Toolbar } from '../components/ui'
import { db } from '../lib/db'
import { SubjectIcon } from '../lib/icons'
import { dayLabel, formatDays, formatDuration, groupByTime, nextSession, weeklyMinutes } from '../lib/schedule'
import { useSemesters } from '../lib/semester'
import { formatRange, formatTime } from '../lib/time'
import type { ClassSession, Subject, Task } from '../lib/types'
import { useNow } from '../lib/useNow'
import { useSemesterData } from '../lib/useSemesterData'

export function Subjects() {
  const { active, loading: loadingSem } = useSemesters()
  const { subjects, sessions, loading, error, reload } = useSemesterData(active?.id)
  const [editing, setEditing] = useState<Subject | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Subject | null>(null)
  const [params, setParams] = useSearchParams()
  const now = useNow()
  const { tasks } = useTasks(subjects.map((s) => s.id))
  const navigate = useNavigate()

  // Abrir una materia directamente (p. ej. desde el horario: ?editar=ID)
  const editId = params.get('editar')
  useEffect(() => {
    if (!editId || loading) return
    const s = subjects.find((x) => x.id === editId)
    if (s) setEditing(s)
    setParams({}, { replace: true })
  }, [editId, loading, subjects, setParams])

  if (loadingSem || loading) {
    return (
      <>
        <Toolbar />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[212px] rounded-xl" />
          ))}
        </div>
      </>
    )
  }

  if (!active) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="Primero, un semestre"
        text="Tus materias viven dentro de un semestre. Así, al empezar uno nuevo, arrancas de cero sin perder nada."
        action={
          <Link to="/planner/semestre">
            <Button>Crear semestre</Button>
          </Link>
        }
      />
    )
  }

  const totalCredits = subjects.reduce((n, s) => n + (s.credits ?? 0), 0)

  return (
    <>
      <Toolbar
        action={
          subjects.length > 0 && (
            <Button icon={Plus} onClick={() => setEditing('new')}>
              <span className="hidden sm:inline">Nueva materia</span>
              <span className="sm:hidden">Nueva</span>
            </Button>
          )
        }
      >
        {subjects.length > 0 && (
          <>
            <b className="font-semibold text-ink">{subjects.length}</b> {subjects.length === 1 ? 'materia' : 'materias'}
            {totalCredits > 0 && (
              <>
                {' · '}
                <b className="font-semibold text-ink">{totalCredits}</b> créditos
              </>
            )}
          </>
        )}
      </Toolbar>
      <ErrorNote message={error} />

      {subjects.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Agrega tu primera materia"
          text="Ponle nombre, un ícono y los días en que la ves. Tu horario se arma solo."
          action={
            <Button icon={Plus} onClick={() => setEditing('new')}>
              Agregar materia
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {subjects.map((s, idx) => (
            <SubjectCard key={s.id} subject={s} sessions={sessions.filter((c) => c.subject_id === s.id)} tasks={tasks.filter((t) => t.subject_id === s.id && !t.done_at)} now={now} index={idx} onOpen={() => setEditing(s)} onAddTask={() => navigate(`/pendientes?nuevo=${s.id}`)} />
          ))}
        </div>
      )}

      <SubjectForm
        open={editing !== null}
        subject={editing === 'new' ? null : editing}
        semesterId={active.id}
        subjects={subjects}
        sessions={sessions}
        onClose={() => setEditing(null)}
        onSaved={reload}
        onDelete={(s) => {
          setEditing(null)
          setDeleting(s)
        }}
      />

      <Sheet
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="¿Eliminar materia?"
        description={deleting ? `${deleting.name} y su horario se borrarán. No se puede deshacer.` : undefined}
      >
        {deleting && (
          <DeleteSubject
            subject={deleting}
            onCancel={() => setDeleting(null)}
            onDone={async () => {
              setDeleting(null)
              toast.success('Materia eliminada')
              await reload()
            }}
          />
        )}
      </Sheet>
    </>
  )
}

function SubjectCard({
  subject: s,
  sessions,
  tasks,
  now,
  index,
  onOpen,
  onAddTask,
}: {
  subject: Subject
  sessions: ClassSession[]
  tasks: Task[]
  now: Date
  index: number
  onOpen: () => void
  onAddTask: () => void
}) {
  const groups = groupByTime(sessions)
  const nextTask = [...tasks].sort(byDue)[0]
  const today = isoDate(now)
  const next = nextSession(sessions, now)
  const weekly = weeklyMinutes(sessions)

  return (
    <article
      className="pressable animate-enter relative flex flex-col overflow-hidden rounded-xl border border-line bg-surface text-left shadow-xs hover:border-line-strong hover:shadow-sm"
      style={{
        animationDelay: `${Math.min(index, 8) * 35}ms`,
        backgroundImage: `linear-gradient(180deg, color-mix(in srgb, ${s.color} 7%, var(--color-surface)) 0, var(--color-surface) 96px)`,
      }}
    >
      {/* Toda la tarjeta abre la materia */}
      <button onClick={onOpen} className="absolute inset-0 z-0 rounded-xl" aria-label={`Editar ${s.name}`} />
      <div className="pointer-events-none relative w-full flex-1 p-4 md:p-5">
        <div className="flex items-start justify-between gap-3">
          <SubjectIcon subject={s} size="lg" />
          {s.credits != null && (
            <span className="tabular rounded-full border border-line bg-surface/80 px-2.5 py-1 text-xs font-semibold text-ink-2">
              {s.credits} {s.credits === 1 ? 'crédito' : 'créditos'}
            </span>
          )}
        </div>

        <h3 className="mt-3.5 line-clamp-2 text-[16px] leading-snug font-semibold tracking-[-0.01em] text-ink">{s.name}</h3>
        {(s.professor || s.room) && (
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-muted">
            {s.professor && (
              <span className="inline-flex min-w-0 items-center gap-1">
                <User className="size-3 shrink-0" aria-hidden />
                <span className="truncate">{s.professor}</span>
              </span>
            )}
            {s.room && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3 shrink-0" aria-hidden />
                {s.room}
              </span>
            )}
          </p>
        )}

        <div className="mt-4 space-y-1.5">
          {groups.length === 0 ? (
            <p className="text-[13px] text-faint">Sin horario todavía</p>
          ) : (
            groups.map((g) => (
              <div key={`${g.start}${g.days.join()}`} className="flex items-center justify-between gap-3 text-[13px]">
                <span className="font-medium text-ink-2">{formatDays(g.days)}</span>
                <span className="tabular text-muted">
                  {formatRange(g.start, g.end)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Pendientes de la materia */}
      <div className="relative flex w-full items-center gap-2 border-t border-line py-1.5 pr-1.5 pl-4 text-[13px] md:pl-5">
        <span className="pointer-events-none flex min-w-0 flex-1 items-center gap-2">
          {nextTask ? (
            <>
              <KindBadge kind={nextTask.kind} className="!h-5 !px-2 !text-[11px]" />
              <span className="min-w-0 truncate text-ink-2">
                <b className="font-semibold text-ink">{nextTask.title}</b> · {relativeDay(nextTask.due_date, today).toLowerCase()}
                {tasks.length > 1 && <span className="text-faint"> +{tasks.length - 1}</span>}
              </span>
            </>
          ) : (
            <span className="flex items-center gap-1.5 text-faint">
              <ListChecks className="size-3.5" aria-hidden />
              Sin pendientes
            </span>
          )}
        </span>
        <button onClick={onAddTask} className="pressable relative z-10 inline-flex h-8 shrink-0 items-center gap-1 rounded-md px-2.5 text-[12.5px] font-semibold text-mint-ink hover:bg-mint-soft">
          <Plus className="size-3.5" aria-hidden />
          Pendiente
        </button>
      </div>

      {next && (
        <div className="pointer-events-none relative flex w-full items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] md:px-5">
          <span className="flex min-w-0 items-center gap-2">
            <span className={`size-1.5 shrink-0 rounded-full ${next.live ? 'animate-shimmer' : ''}`} style={{ background: s.color }} />
            <span className="truncate text-ink-2">
              {next.live ? (
                <b className="font-semibold text-ink">En clase ahora</b>
              ) : (
                <>
                  Próxima: <b className="font-semibold text-ink">{dayLabel(next.offset, next.session.weekday)}</b> {formatTime(next.session.start_time)}
                </>
              )}
            </span>
          </span>
          <span className="tabular flex shrink-0 items-center gap-1 text-faint">
            <Clock className="size-3" aria-hidden />
            {formatDuration(weekly)}/sem
          </span>
        </div>
      )}
    </article>
  )
}

function DeleteSubject({ subject, onCancel, onDone }: { subject: Subject; onCancel: () => void; onDone: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <>
      <ErrorNote message={error} />
      <div className="mt-2 flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
        <Button
          variant="danger"
          loading={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await db.remove('subjects', subject.id)
              await onDone()
            } catch (e) {
              setError((e as Error).message)
              setBusy(false)
            }
          }}
        >
          Eliminar
        </Button>
      </div>
    </>
  )
}
