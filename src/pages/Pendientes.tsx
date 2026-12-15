import { BookOpen, CalendarCheck, ChevronLeft, ChevronRight, GraduationCap, ListChecks, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { TaskForm, type TaskValues } from '../components/TaskForm'
import { TaskRow } from '../components/TaskRow'
import { Button, Card, EmptyState, ErrorNote, Segmented, Sheet, Skeleton, Toolbar } from '../components/ui'
import { addDays, isoDate, longDate, parseIso, weekRange, weekStart } from '../lib/dates'
import { useSemesters } from '../lib/semester'
import { byDue, groupTasks, useTasks, weekSummary } from '../lib/tasks'
import type { Subject, Task } from '../lib/types'
import { useNow } from '../lib/useNow'
import { useSemesterData } from '../lib/useSemesterData'

type View = 'lista' | 'semana'
type Editing = { task: Task | null; subjectId?: string; date?: string } | null

export function Pendientes() {
  const { active, loading: loadingSem } = useSemesters()
  const { subjects, sessions, loading } = useSemesterData(active?.id)
  const { tasks, loading: loadingTasks, error, add, update, remove, setDone } = useTasks(subjects.map((s) => s.id))
  const now = useNow()
  const today = isoDate(now)
  const [view, setView] = useState<View>(() => (sessionStorage.getItem('pendientes:vista') as View) || 'lista')
  const [editing, setEditing] = useState<Editing>(null)
  const [deleting, setDeleting] = useState<Task | null>(null)
  const [params, setParams] = useSearchParams()
  const byId = new Map(subjects.map((s) => [s.id, s]))

  const changeView = (v: View) => {
    setView(v)
    sessionStorage.setItem('pendientes:vista', v)
  }

  // Agregar directo desde una materia: /pendientes?nuevo=ID
  const nuevo = params.get('nuevo')
  useEffect(() => {
    if (nuevo === null || loading) return
    setEditing({ task: null, subjectId: nuevo || undefined })
    setParams({}, { replace: true })
  }, [nuevo, loading, setParams])

  const toggle = (t: Task, done: boolean) => {
    setDone(t, done)
    if (done) toast('Hecho', { description: t.title, action: { label: 'Deshacer', onClick: () => setDone(t, false) } })
  }

  const save = async (v: TaskValues) => {
    if (editing?.task) await update(editing.task.id, v)
    else await add(v)
    toast.success(editing?.task ? 'Pendiente actualizado' : 'Pendiente agregado')
    setEditing(null)
  }

  const header = (
    <header className="mb-5 md:mb-7">
      <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.025em] text-ink md:text-[32px]">Pendientes</h1>
    </header>
  )

  if (loadingSem || loading || (loadingTasks && subjects.length > 0)) {
    return (
      <>
        {header}
        <Skeleton className="h-10 w-56" />
        <Skeleton className="mt-5 h-64 rounded-xl" />
      </>
    )
  }

  if (!active || subjects.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={active ? BookOpen : GraduationCap}
          title={active ? 'Primero, tus materias' : 'Primero, un semestre'}
          text="Cada pendiente va con su materia. Agrégalas y aquí anotas tus exámenes, quizzes y tareas."
          action={
            <Link to={active ? '/planner/materias' : '/planner/semestre'}>
              <Button>{active ? 'Agregar materias' : 'Crear semestre'}</Button>
            </Link>
          }
        />
      </>
    )
  }

  const summary = weekSummary(tasks, today)
  const rowProps = (t: Task) => ({
    task: t,
    subject: byId.get(t.subject_id),
    today,
    onToggle: (d: boolean) => toggle(t, d),
    onOpen: () => setEditing({ task: t }),
  })

  return (
    <>
      <header className="mb-5 md:mb-7">
        <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.025em] text-ink md:text-[32px]">Pendientes</h1>
        <p className="mt-1 text-sm text-muted">{summary ? `Esta semana: ${summary}` : 'Nada pendiente esta semana'}</p>
      </header>

      <Toolbar
        action={
          <div className="hidden lg:block">
            <Button icon={Plus} onClick={() => setEditing({ task: null })}>
              Nuevo pendiente
            </Button>
          </div>
        }
      >
        <Segmented
          label="Vista"
          value={view}
          onChange={changeView}
          options={[
            { value: 'lista', label: 'Lista' },
            { value: 'semana', label: 'Calendario' },
          ]}
        />
      </Toolbar>
      <ErrorNote message={error} />

      <div key={view} className={view === 'semana' ? 'animate-slide-left' : 'animate-slide-right'}>
        {view === 'lista' ? (
          <ListView tasks={tasks} today={today} rowProps={rowProps} onNew={() => setEditing({ task: null })} />
        ) : (
          <WeekView tasks={tasks} subjects={byId} today={today} rowProps={rowProps} onNew={(date) => setEditing({ task: null, date })} />
        )}
      </div>

      {/* Botón para agregar (celular). Va directo en <body> para quedar fijo sobre la barra inferior */}
      {createPortal(
      <button
        onClick={() => setEditing({ task: null })}
        aria-label="Nuevo pendiente"
        className="pressable animate-pop fixed right-4 z-30 flex size-14 items-center justify-center rounded-full bg-brand text-white shadow-lg lg:hidden"
        style={{ bottom: 'calc(env(safe-area-inset-bottom) + 74px)' }}
      >
        <Plus className="size-6" strokeWidth={2.4} aria-hidden />
      </button>,
        document.body,
      )}

      <TaskForm
        open={editing !== null}
        task={editing?.task ?? null}
        defaults={editing ? { subjectId: editing.subjectId, date: editing.date } : undefined}
        subjects={subjects}
        sessions={sessions}
        now={now}
        onClose={() => setEditing(null)}
        onSave={save}
        onDelete={(t) => {
          setEditing(null)
          setDeleting(t)
        }}
      />

      <Sheet open={!!deleting} onClose={() => setDeleting(null)} title="¿Eliminar pendiente?" description={deleting ? `${deleting.title} se borrará.` : undefined}>
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleting(null)}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (deleting) remove(deleting.id)
              setDeleting(null)
              toast.success('Pendiente eliminado')
            }}
          >
            Eliminar
          </Button>
        </div>
      </Sheet>
    </>
  )
}

type RowProps = (t: Task) => ComponentProps<typeof TaskRow>

/* ─── Lista ──────────────────────────────────────────────── */

function ListView({ tasks, today, rowProps, onNew }: { tasks: Task[]; today: string; rowProps: RowProps; onNew: () => void }) {
  const { groups, done } = groupTasks(tasks, today)

  if (groups.length === 0 && done.length === 0) {
    return (
      <EmptyState
        icon={ListChecks}
        title="Nada pendiente"
        text="Cuando el profesor diga “el jueves hay quiz”, anótalo aquí en segundos."
        action={
          <Button icon={Plus} onClick={onNew}>
            Agregar pendiente
          </Button>
        }
      />
    )
  }

  return (
    <div className="space-y-6">
      {groups.length === 0 && (
        <Card className="flex items-center gap-3 px-5 py-6 text-sm text-muted">
          <CalendarCheck className="size-5 text-mint" strokeWidth={1.75} aria-hidden />
          Estás al día. No tienes nada pendiente.
        </Card>
      )}
      {groups.map((g, gi) => (
        <section key={g.key} className="animate-enter" style={{ animationDelay: `${gi * 40}ms` }}>
          <h2 className={`mb-2 flex items-center gap-2 px-1 text-[13px] font-semibold ${g.key === 'late' ? 'text-danger' : 'text-ink-2'}`}>
            {g.label}
            <span className={`tabular rounded-full px-1.5 text-[11.5px] ${g.key === 'late' ? 'bg-danger-soft' : 'bg-sunken text-muted'}`}>{g.items.length}</span>
          </h2>
          <Card className="divide-y divide-line overflow-hidden">
            {g.items.map((t) => (
              <TaskRow key={t.id} {...rowProps(t)} showDate={g.key !== 'today' && g.key !== 'tomorrow'} />
            ))}
          </Card>
        </section>
      ))}

      {done.length > 0 && (
        <section>
          <h2 className="mb-2 px-1 text-[13px] font-semibold text-muted">Hechos</h2>
          <Card className="divide-y divide-line overflow-hidden bg-surface/60">
            {done.map((t) => (
              <TaskRow key={t.id} {...rowProps(t)} />
            ))}
          </Card>
          <p className="mt-2 px-1 text-xs text-faint">Lo que marcas como hecho se borra solo al día siguiente.</p>
        </section>
      )}
    </div>
  )
}

/* ─── Semana ─────────────────────────────────────────────── */

const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

function WeekView({
  tasks,
  subjects,
  today,
  rowProps,
  onNew,
}: {
  tasks: Task[]
  subjects: Map<string, Subject>
  today: string
  rowProps: RowProps
  onNew: (date: string) => void
}) {
  const thisWeek = weekStart(today)
  const [monday, setMonday] = useState(thisWeek)
  const [selected, setSelected] = useState(today)
  const [dir, setDir] = useState(0)
  const touch = useRef<{ x: number; y: number } | null>(null)

  const go = (n: number) => {
    const m = addDays(monday, n * 7)
    setDir(n)
    setMonday(m)
    setSelected(m === thisWeek ? today : m)
  }

  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const dayTasks = tasks.filter((t) => t.due_date === selected).sort((a, b) => Number(!!a.done_at) - Number(!!b.done_at) || byDue(a, b))
  const late = tasks.filter((t) => !t.done_at && t.due_date < today).length

  return (
    <>
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-line px-2 py-1.5">
          <button onClick={() => go(-1)} className="pressable flex size-10 items-center justify-center rounded-md text-muted hover:bg-sunken" aria-label="Semana anterior">
            <ChevronLeft className="size-[18px]" aria-hidden />
          </button>
          <div className="flex min-w-0 items-center gap-2">
            <span className="tabular truncate text-[14px] font-semibold text-ink">{monday === thisWeek ? 'Esta semana' : weekRange(monday)}</span>
            {monday === thisWeek ? (
              <span className="tabular hidden text-[13px] text-muted sm:inline">{weekRange(monday)}</span>
            ) : (
              <button
                onClick={() => {
                  setDir(monday > thisWeek ? -1 : 1)
                  setMonday(thisWeek)
                  setSelected(today)
                }}
                className="pressable rounded-full bg-mint-soft px-2.5 py-1 text-[12px] font-semibold text-brand"
              >
                Hoy
              </button>
            )}
          </div>
          <button onClick={() => go(1)} className="pressable flex size-10 items-center justify-center rounded-md text-muted hover:bg-sunken" aria-label="Semana siguiente">
            <ChevronRight className="size-[18px]" aria-hidden />
          </button>
        </div>

        {/* Los 7 días: se desliza con el dedo para cambiar de semana */}
        <div
          key={monday}
          className={`grid grid-cols-7 px-1 py-2 ${dir > 0 ? 'animate-slide-left' : dir < 0 ? 'animate-slide-right' : ''}`}
          onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
          onTouchEnd={(e) => {
            const s = touch.current
            touch.current = null
            if (!s) return
            const dx = e.changedTouches[0].clientX - s.x
            const dy = e.changedTouches[0].clientY - s.y
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1)
          }}
        >
          {days.map((d, i) => {
            const items = tasks.filter((t) => t.due_date === d && !t.done_at).sort(byDue)
            const isSel = d === selected
            const isToday = d === today
            return (
              <button
                key={d}
                onClick={() => setSelected(d)}
                aria-pressed={isSel}
                aria-label={`${longDate(d)}: ${items.length} pendientes`}
                className="pressable flex flex-col items-center gap-1 rounded-[12px] py-1.5 select-none"
              >
                <span className={`text-[11px] font-semibold ${isToday ? 'text-brand' : 'text-faint'}`}>{LETTERS[i]}</span>
                <span
                  className={`tabular flex size-9 items-center justify-center rounded-full text-[15px] font-semibold transition-colors duration-150 ${
                    isSel ? 'bg-brand text-white' : isToday ? 'text-brand ring-[1.5px] ring-mint ring-inset' : d < today ? 'text-faint' : 'text-ink'
                  }`}
                >
                  {parseIso(d).getDate()}
                </span>
                <span className="flex h-2.5 items-center gap-[3px]" aria-hidden>
                  {items.slice(0, 4).map((t) => {
                    const c = subjects.get(t.subject_id)?.color ?? '#9aaba3'
                    return t.kind === 'examen' ? (
                      <span key={t.id} className="size-[9px] rounded-full" style={{ boxShadow: `inset 0 0 0 2px ${c}` }} />
                    ) : (
                      <span key={t.id} className="size-1.5 rounded-full" style={{ background: c }} />
                    )
                  })}
                </span>
              </button>
            )
          })}
        </div>
      </Card>

      <section key={selected} className="animate-enter mt-6">
        <div className="mb-2 flex items-center justify-between gap-3 px-1">
          <h2 className="text-[15px] font-semibold text-ink">{selected === today ? 'Hoy' : longDate(selected)}</h2>
          <button onClick={() => onNew(selected)} className="pressable inline-flex items-center gap-1 text-[13px] font-semibold text-mint-ink hover:text-brand">
            <Plus className="size-3.5" aria-hidden />
            Agregar
          </button>
        </div>
        {selected === today && late > 0 && (
          <p className="mb-2 px-1 text-[13px] text-danger">
            Tienes {late} {late === 1 ? 'pendiente atrasado' : 'pendientes atrasados'}; los ves en la Lista.
          </p>
        )}
        {dayTasks.length === 0 ? (
          <Card className="flex items-center gap-3 px-5 py-5 text-sm text-muted">
            <CalendarCheck className="size-5 text-mint" strokeWidth={1.75} aria-hidden />
            Nada para este día.
          </Card>
        ) : (
          <Card className="divide-y divide-line overflow-hidden">
            {dayTasks.map((t) => (
              <TaskRow key={t.id} {...rowProps(t)} showDate={false} />
            ))}
          </Card>
        )}
      </section>
    </>
  )
}
