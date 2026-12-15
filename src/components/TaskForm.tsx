import { CalendarDays, ChevronLeft, ChevronRight, Clock, Plus, Trash2, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { addDays, isoDate, longDate, MONTHS, parseIso, shortDate, weekdayOf, weekStart } from '../lib/dates'
import { SubjectIcon } from '../lib/icons'
import { KINDS, upcomingClasses } from '../lib/tasks'
import { formatTime } from '../lib/time'
import type { ClassSession, NewRow, Subject, Task, TaskKind } from '../lib/types'
import { useIsMobile } from '../lib/useMediaQuery'
import { TimeField } from './TimeWheel'
import { Button, ErrorNote, Field, Input, Segmented, Sheet, SheetActions } from './ui'

export type TaskValues = Omit<NewRow<'tasks'>, 'done_at'>

const sameTime = (a: string | null, b: string | null) => (a ?? '').slice(0, 5) === (b ?? '').slice(0, 5)

/* ─── Calendario pequeño (para "Otra fecha") ─────────────── */

function MiniCalendar({ value, onChange, today, classDays }: { value: string | null; onChange: (d: string) => void; today: string; classDays: number[] }) {
  const [month, setMonth] = useState(() => (value ?? today).slice(0, 7) + '-01')
  const [seen, setSeen] = useState(value)
  if (value !== seen) {
    setSeen(value)
    if (value && value.slice(0, 7) !== month.slice(0, 7)) setMonth(value.slice(0, 7) + '-01')
  }
  const first = parseIso(month)
  const start = weekStart(month)
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i))
  const weeks = days[35].slice(0, 7) === month.slice(0, 7) ? 6 : 5
  const shift = (n: number) => {
    const d = new Date(first.getFullYear(), first.getMonth() + n, 1)
    setMonth(isoDate(d))
  }

  return (
    <div className="rounded-xl border border-line bg-surface p-3" data-vaul-no-drag>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" onClick={() => shift(-1)} className="pressable flex size-9 items-center justify-center rounded-md text-muted hover:bg-sunken" aria-label="Mes anterior">
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <span className="text-[14px] font-semibold text-ink first-letter:uppercase">
          {MONTHS[first.getMonth()]} {first.getFullYear()}
        </span>
        <button type="button" onClick={() => shift(1)} className="pressable flex size-9 items-center justify-center rounded-md text-muted hover:bg-sunken" aria-label="Mes siguiente">
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-faint">
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => (
          <span key={d} className="py-1">
            {d}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-0.5">
        {days.slice(0, weeks * 7).map((d) => {
          const inMonth = d.slice(0, 7) === month.slice(0, 7)
          const selected = d === value
          const isToday = d === today
          const hasClass = classDays.includes(weekdayOf(d)) && d >= today
          return (
            <button
              key={d}
              type="button"
              onClick={() => onChange(d)}
              aria-label={shortDate(d)}
              aria-pressed={selected}
              className={`tabular relative mx-auto flex size-9 flex-col items-center justify-center rounded-full text-[14px] select-none ${
                selected
                  ? 'bg-brand font-semibold text-white'
                  : hasClass && inMonth
                    ? 'bg-mint-soft font-semibold text-brand hover:bg-mint/25'
                    : `${isToday ? 'font-bold text-brand' : inMonth ? (d < today ? 'text-faint' : 'text-ink') : 'text-line-strong'} hover:bg-sunken`
              } ${isToday && !selected ? 'ring-[1.5px] ring-mint ring-inset' : ''}`}
            >
              {Number(d.slice(8))}

            </button>
          )
        })}
      </div>
      {classDays.length > 0 && (
        <p className="mt-2 flex items-center gap-2 text-[11.5px] text-muted">
          <span className="size-3 shrink-0 rounded-full bg-mint-soft ring-1 ring-mint/50 ring-inset" aria-hidden />
          Días con clase: al tocar uno, queda la hora de la clase
        </p>
      )}
    </div>
  )
}

/* ─── Formulario ─────────────────────────────────────────── */

export function TaskForm({
  open,
  task,
  defaults,
  subjects,
  sessions,
  now,
  onClose,
  onSave,
  onDelete,
}: {
  open: boolean
  task: Task | null
  defaults?: { subjectId?: string; date?: string; title?: string }
  subjects: Subject[]
  sessions: ClassSession[]
  now: Date
  onClose: () => void
  onSave: (values: TaskValues) => Promise<void>
  onDelete: (task: Task) => void
}) {
  const mobile = useIsMobile()
  const today = isoDate(now)
  const [title, setTitle] = useState('')
  const [subjectId, setSubjectId] = useState<string | null>(null)
  const [kind, setKind] = useState<TaskKind>('tarea')
  const [date, setDate] = useState<string | null>(null)
  const [time, setTime] = useState<string | null>(null)
  const [timeOpen, setTimeOpen] = useState(false)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // El pendiente que se muestra; se conserva mientras la hoja se cierra
  const [shown, setShown] = useState<Task | null>(task)

  // Al abrir, se llenan los campos (con el pendiente a editar, o en blanco)
  const openKey = open ? `${task?.id ?? 'new'}|${defaults?.subjectId ?? ''}|${defaults?.date ?? ''}|${defaults?.title ?? ''}` : null
  const [lastKey, setLastKey] = useState<string | null>(null)
  if (openKey !== lastKey) {
    setLastKey(openKey)
    if (open) {
      setShown(task)
      setTitle(task?.title ?? defaults?.title?.slice(0, 120) ?? '')
      setSubjectId(task?.subject_id ?? defaults?.subjectId ?? (subjects.length === 1 ? subjects[0].id : null))
      setKind(task?.kind ?? 'tarea')
      setDate(task?.due_date ?? defaults?.date ?? null)
      setTime(task?.due_time?.slice(0, 5) ?? null)
      setTimeOpen(false)
      setTried(false)
      setBusy(false)
      setError(null)
    }
  }

  const subjectSessions = sessions.filter((s) => s.subject_id === subjectId)
  const next = subjectId ? upcomingClasses(subjectSessions, now, 1)[0] : undefined
  const classDays = [...new Set(subjectSessions.map((s) => s.weekday))]
  /** Hora de inicio de la (primera) clase de esa materia ese día */
  const classOn = (d: string) =>
    subjectSessions
      .filter((s) => s.weekday === weekdayOf(d))
      .map((s) => s.start_time.slice(0, 5))
      .sort()[0] ?? null

  // Un día con clase queda a la hora de la clase; otro día, sin hora (se puede agregar)
  const pickDate = (d: string) => {
    setDate(d)
    setTime(classOn(d))
    setTimeOpen(false)
  }

  const missing = !title.trim() ? 'Ponle un nombre al pendiente' : !subjectId ? 'Escoge la materia' : !date ? 'Escoge para cuándo es' : null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (missing || !subjectId || !date) return
    setBusy(true)
    setError(null)
    try {
      await onSave({ subject_id: subjectId, title: title.trim().slice(0, 120), kind, due_date: date, due_time: time })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={shown ? 'Editar pendiente' : 'Nuevo pendiente'}>
      <form onSubmit={submit} noValidate>
        <Field label="Nombre">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ej. Taller 3, Parcial 1"
            maxLength={120}
            autoFocus={!mobile}
            enterKeyHint="done"
            aria-invalid={tried && !title.trim()}
          />
        </Field>

        {/* Materia */}
        <div className="mt-5">
          <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Materia</span>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Materia">
            {subjects.map((s) => {
              const on = s.id === subjectId
              return (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => {
                    if (s.id === subjectId) return
                    setSubjectId(s.id)
                    // La fecha escogida con las clases de otra materia ya no aplica
                    if (!task && !defaults?.date) {
                      setDate(null)
                      setTime(null)
                    }
                  }}
                  className={`pressable flex h-9 max-w-full items-center gap-2 rounded-full pr-3.5 pl-1.5 text-[13.5px] font-medium ring-1 ring-inset ${
                    on ? 'bg-brand text-white ring-brand' : 'bg-surface text-ink-2 ring-line hover:ring-line-strong'
                  }`}
                >
                  <SubjectIcon subject={s} size="sm" className="!size-6 !rounded-full" />
                  <span className="truncate">{s.name}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Tipo */}
        <div className="mt-5">
          <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Tipo</span>
          <div className="grid">
            <Segmented label="Tipo" value={kind} onChange={setKind} options={KINDS} />
          </div>
        </div>

        {/* Para cuándo */}
        <div className="mt-5">
          <span className="mb-1.5 block text-[13px] font-medium text-ink-2">¿Para cuándo?</span>
          {!subjectId ? (
            <p className="rounded-lg bg-bg px-3.5 py-3 text-[13px] text-muted">Escoge la materia y te muestro el calendario con sus clases.</p>
          ) : (
            <>
              {next && (
                <button
                  type="button"
                  onClick={() => pickDate(next.date)}
                  aria-pressed={date === next.date && sameTime(time, next.start)}
                  className={`pressable mb-2 inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold ring-1 ring-inset ${
                    date === next.date && sameTime(time, next.start) ? 'bg-mint-soft text-brand ring-mint' : 'bg-surface text-ink-2 ring-line hover:ring-line-strong'
                  }`}
                >
                  <CalendarDays className="size-3.5" aria-hidden />
                  Próxima clase · <span className="tabular font-medium">{shortDate(next.date)}</span>
                </button>
              )}
              <MiniCalendar value={date} onChange={pickDate} today={today} classDays={classDays} />
              {date && (
                <p className="mt-2 px-1 text-[13px] text-muted">
                  <b className="font-semibold text-ink">{longDate(date)}</b>
                  {classOn(date) ? ` · clase a las ${formatTime(classOn(date)!)}` : ''}
                </p>
              )}
            </>
          )}
        </div>

        {/* Hora (opcional) */}
        {date && (
          <div className="animate-enter mt-4">
            {time ? (
              <div className="rounded-xl border border-line bg-bg/70 p-3">
                <TimeField label="Hora" value={time} onChange={setTime} open={timeOpen} onToggle={() => setTimeOpen((o) => !o)} />
                <button
                  type="button"
                  onClick={() => {
                    setTime(null)
                    setTimeOpen(false)
                  }}
                  className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-medium text-muted hover:text-ink"
                >
                  <X className="size-3.5" aria-hidden />
                  Sin hora
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setTime('23:59')
                  setTimeOpen(true)
                }}
                className="pressable inline-flex h-10 items-center gap-2 rounded-md px-1 text-[14px] font-medium text-mint-ink hover:text-brand"
              >
                <Plus className="size-4" aria-hidden />
                <Clock className="size-4" aria-hidden />
                Agregar hora
              </button>
            )}
          </div>
        )}

        <div className="mt-5 space-y-2">
          {tried && missing && <ErrorNote message={missing} />}
          <ErrorNote message={error} />
        </div>

        <SheetActions
          start={
            shown && (
              <Button type="button" variant="danger-ghost" icon={Trash2} onClick={() => onDelete(shown)}>
                Eliminar
              </Button>
            )
          }
        >
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={busy}>
            Guardar
          </Button>
        </SheetActions>
      </form>
    </Sheet>
  )
}
