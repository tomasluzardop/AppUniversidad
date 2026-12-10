import { BookOpen, Check, GraduationCap, MapPin, Plus, Trash2, User, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Button, EmptyState, ErrorNote, Field, IconButton, Input, PageHeader, Select, Sheet, SheetActions, Skeleton } from '../components/ui'
import { nextColor, SUBJECT_COLORS } from '../lib/colors'
import { db } from '../lib/db'
import { useSemesters } from '../lib/semester'
import { formatTime, toMinutes, WEEKDAYS, WEEKDAYS_SHORT } from '../lib/time'
import type { ClassSession, Subject } from '../lib/types'
import { useSemesterData } from '../lib/useSemesterData'

export function Subjects() {
  const { active, loading: loadingSem } = useSemesters()
  const { subjects, sessions, loading, error, reload } = useSemesterData(active?.id)
  const [editing, setEditing] = useState<Subject | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Subject | null>(null)
  const [params, setParams] = useSearchParams()

  // Abrir una materia directamente (p. ej. desde el horario: /materias?editar=ID)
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
        <PageHeader title="Materias" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      </>
    )
  }

  if (!active) {
    return (
      <>
        <PageHeader title="Materias" />
        <EmptyState
          icon={GraduationCap}
          title="Primero, un semestre"
          text="Tus materias viven dentro de un semestre. Así, al empezar uno nuevo, arrancas de cero sin perder nada."
          action={
            <Link to="/semestres">
              <Button>Crear semestre</Button>
            </Link>
          }
        />
      </>
    )
  }

  const totalCredits = subjects.reduce((n, s) => n + (s.credits ?? 0), 0)

  return (
    <>
      <PageHeader
        title="Materias"
        subtitle={
          <>
            {active.name}
            {subjects.length > 0 && ` · ${subjects.length} ${subjects.length === 1 ? 'materia' : 'materias'}`}
            {totalCredits > 0 && ` · ${totalCredits} créditos`}
          </>
        }
        action={
          subjects.length > 0 && (
            <Button icon={Plus} onClick={() => setEditing('new')}>
              <span className="hidden sm:inline">Nueva materia</span>
              <span className="sm:hidden">Nueva</span>
            </Button>
          )
        }
      />
      <ErrorNote message={error} />

      {subjects.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Agrega tu primera materia"
          text="Ponle nombre, un color y los días en que la ves. Tu horario se arma solo."
          action={
            <Button icon={Plus} onClick={() => setEditing('new')}>
              Agregar materia
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {subjects.map((s, idx) => {
            const mine = sessions
              .filter((c) => c.subject_id === s.id)
              .sort((a, b) => a.weekday - b.weekday || toMinutes(a.start_time) - toMinutes(b.start_time))
            return (
              <button
                key={s.id}
                onClick={() => setEditing(s)}
                className="pressable animate-enter group flex flex-col rounded-xl border border-line bg-surface p-5 text-left shadow-xs hover:border-line-strong hover:shadow-sm"
                style={{ animationDelay: `${idx * 35}ms` }}
              >
                <span className="flex items-start gap-3">
                  <span className="mt-[7px] size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] leading-snug font-semibold text-ink">{s.name}</span>
                    {(s.professor || s.room) && (
                      <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-muted">
                        {s.professor && (
                          <span className="inline-flex items-center gap-1">
                            <User className="size-3" aria-hidden />
                            {s.professor}
                          </span>
                        )}
                        {s.room && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3" aria-hidden />
                            {s.room}
                          </span>
                        )}
                      </span>
                    )}
                  </span>
                  {s.credits != null && <span className="tabular shrink-0 text-xs font-medium text-faint">{s.credits} cr</span>}
                </span>
                <span className="mt-4 flex flex-wrap gap-1.5 pl-[22px]">
                  {mine.length === 0 ? (
                    <span className="text-xs text-faint">Sin horario</span>
                  ) : (
                    mine.map((c) => (
                      <span key={c.id} className="tabular rounded-sm bg-sunken px-2 py-1 text-xs font-medium text-ink-2">
                        {WEEKDAYS_SHORT[c.weekday - 1]} {formatTime(c.start_time)}–{formatTime(c.end_time)}
                      </span>
                    ))
                  )}
                </span>
              </button>
            )
          })}
        </div>
      )}

      <SubjectForm
        open={editing !== null}
        subject={editing === 'new' ? null : editing}
        semesterId={active.id}
        existingSessions={editing && editing !== 'new' ? sessions.filter((c) => c.subject_id === editing.id) : []}
        usedColors={subjects.map((s) => s.color)}
        onClose={() => setEditing(null)}
        onSaved={reload}
        onDelete={(s) => {
          setEditing(null)
          setDeleting(s)
        }}
      />

      <Sheet open={!!deleting} onClose={() => setDeleting(null)} title="¿Eliminar materia?" description={deleting ? `${deleting.name} y su horario se borrarán. No se puede deshacer.` : undefined}>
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

function DeleteSubject({ subject, onCancel, onDone }: { subject: Subject; onCancel: () => void; onDone: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <>
      <ErrorNote message={error} />
      <div className="flex justify-end gap-2">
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

interface DraftSession {
  key: string
  id?: string
  weekday: number
  start: string
  end: string
  room: string
  showRoom: boolean
}

let draftCounter = 0
const draftKey = () => `d${++draftCounter}`

function toDraft(c: ClassSession): DraftSession {
  return { key: c.id, id: c.id, weekday: c.weekday, start: c.start_time.slice(0, 5), end: c.end_time.slice(0, 5), room: c.room ?? '', showRoom: !!c.room }
}

function SubjectForm({
  open,
  subject,
  semesterId,
  existingSessions,
  usedColors,
  onClose,
  onSaved,
  onDelete,
}: {
  open: boolean
  subject: Subject | null
  semesterId: string
  existingSessions: ClassSession[]
  usedColors: string[]
  onClose: () => void
  onSaved: () => Promise<void>
  onDelete: (s: Subject) => void
}) {
  const [name, setName] = useState('')
  const [color, setColor] = useState(SUBJECT_COLORS[0])
  const [professor, setProfessor] = useState('')
  const [room, setRoom] = useState('')
  const [credits, setCredits] = useState('')
  const [drafts, setDrafts] = useState<DraftSession[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastKey, setLastKey] = useState<string | null>(null)

  // Rellenar el formulario cada vez que se abre
  const key = open ? subject?.id ?? 'new' : null
  if (key !== lastKey) {
    setLastKey(key)
    if (open) {
      setName(subject?.name ?? '')
      setColor(subject?.color ?? nextColor(usedColors))
      setProfessor(subject?.professor ?? '')
      setRoom(subject?.room ?? '')
      setCredits(subject?.credits != null ? String(subject.credits) : '')
      setDrafts(
        existingSessions
          .slice()
          .sort((a, b) => a.weekday - b.weekday || toMinutes(a.start_time) - toMinutes(b.start_time))
          .map(toDraft),
      )
      setError(null)
    }
  }

  const addDraft = () => {
    const last = drafts[drafts.length - 1]
    setDrafts([
      ...drafts,
      last
        ? { key: draftKey(), weekday: Math.min(last.weekday + 2, 6), start: last.start, end: last.end, room: '', showRoom: false }
        : { key: draftKey(), weekday: 1, start: '07:00', end: '09:00', room: '', showRoom: false },
    ])
  }

  const patchDraft = (k: string, patch: Partial<DraftSession>) => setDrafts(drafts.map((d) => (d.key === k ? { ...d, ...patch } : d)))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const bad = drafts.find((d) => !d.start || !d.end || toMinutes(d.end) <= toMinutes(d.start))
    if (bad) {
      setError(`Revisa el ${WEEKDAYS[bad.weekday - 1].toLowerCase()}: la hora de fin debe ser después de la de inicio.`)
      return
    }
    const creditsNum = credits.trim() === '' ? null : Number(credits)
    if (creditsNum != null && (!Number.isInteger(creditsNum) || creditsNum < 0 || creditsNum > 30)) {
      setError('Los créditos deben ser un número entero entre 0 y 30.')
      return
    }

    setBusy(true)
    setError(null)
    try {
      const values = {
        semester_id: semesterId,
        name: name.trim(),
        color,
        professor: professor.trim() || null,
        room: room.trim() || null,
        credits: creditsNum,
      }
      const saved = subject ? await db.update('subjects', subject.id, values) : await db.insert('subjects', values)

      // Sincronizar los bloques de clase
      const keep = new Set(drafts.filter((d) => d.id).map((d) => d.id))
      for (const old of existingSessions) {
        if (!keep.has(old.id)) await db.remove('class_sessions', old.id)
      }
      for (const d of drafts) {
        const row = { subject_id: saved.id, weekday: d.weekday, start_time: d.start, end_time: d.end, room: d.room.trim() || null }
        if (!d.id) {
          await db.insert('class_sessions', row)
        } else {
          const old = existingSessions.find((o) => o.id === d.id)!
          const changed =
            old.weekday !== d.weekday || old.start_time.slice(0, 5) !== d.start || old.end_time.slice(0, 5) !== d.end || (old.room ?? null) !== row.room
          if (changed) await db.update('class_sessions', d.id, row)
        }
      }
      await onSaved()
      toast.success(subject ? 'Cambios guardados' : 'Materia agregada', { description: values.name })
      onClose()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={subject ? 'Editar materia' : 'Nueva materia'}>
      <form onSubmit={submit} className="space-y-5">
        <Field label="Nombre">
          <Input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Investigación de mercados" />
        </Field>

        <div>
          <span className="mb-2 block text-[13px] font-medium text-ink-2">Color</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Color de la materia">
            {SUBJECT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={color === c}
                aria-label={`Color ${c}`}
                onClick={() => setColor(c)}
                className="pressable relative flex size-8 items-center justify-center rounded-full"
                style={{ background: c, boxShadow: color === c ? `0 0 0 2px var(--color-surface), 0 0 0 4px ${c}` : undefined }}
              >
                {color === c && <Check className="animate-pop size-4 text-white" strokeWidth={3} aria-hidden />}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Profesor(a)">
            <Input value={professor} onChange={(e) => setProfessor(e.target.value)} placeholder="Opcional" />
          </Field>
          <Field label="Salón">
            <Input value={room} onChange={(e) => setRoom(e.target.value)} placeholder="Opcional" />
          </Field>
        </div>
        <Field label="Créditos" className="max-w-[140px]">
          <Input type="number" inputMode="numeric" min={0} max={30} value={credits} onChange={(e) => setCredits(e.target.value)} placeholder="Opcional" />
        </Field>

        <div>
          <span className="mb-2 block text-[13px] font-medium text-ink-2">Horario</span>
          <div className="space-y-2">
            {drafts.map((d) => (
              <div key={d.key} className="animate-enter rounded-lg border border-line bg-bg p-2.5">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
                  <Select value={d.weekday} onChange={(e) => patchDraft(d.key, { weekday: Number(e.target.value) })} aria-label="Día" className="px-2.5">
                    {WEEKDAYS.map((w, i) => (
                      <option key={w} value={i + 1}>
                        {w}
                      </option>
                    ))}
                  </Select>
                  <div className="order-3 col-span-2 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:order-none sm:col-span-2 sm:grid-cols-subgrid">
                    <Input type="time" value={d.start} onChange={(e) => patchDraft(d.key, { start: e.target.value })} aria-label="Hora de inicio" className="tabular px-2.5" />
                    <span className="text-sm text-faint sm:hidden" aria-hidden>
                      –
                    </span>
                    <Input type="time" value={d.end} onChange={(e) => patchDraft(d.key, { end: e.target.value })} aria-label="Hora de fin" className="tabular px-2.5" />
                  </div>
                  <IconButton type="button" icon={X} label="Quitar este día" onClick={() => setDrafts(drafts.filter((x) => x.key !== d.key))} className="size-8 sm:order-none" />
                </div>
                {d.showRoom ? (
                  <Input
                    className="mt-1.5"
                    value={d.room}
                    onChange={(e) => patchDraft(d.key, { room: e.target.value })}
                    placeholder="Salón de este día"
                    aria-label="Salón de este día"
                    autoFocus={!d.room}
                  />
                ) : (
                  <button type="button" onClick={() => patchDraft(d.key, { showRoom: true })} className="mt-1.5 px-1 text-xs font-medium text-muted hover:text-brand">
                    + Salón distinto este día
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={addDraft}
              className="pressable flex h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong text-sm font-medium text-ink-2 hover:border-mint hover:bg-mint-soft/50 hover:text-brand"
            >
              <Plus className="size-4" aria-hidden />
              {drafts.length ? 'Agregar otro día' : 'Agregar día y hora'}
            </button>
          </div>
        </div>

        <ErrorNote message={error} />
        <SheetActions
          start={
            subject && (
              <Button type="button" variant="danger-ghost" icon={Trash2} onClick={() => onDelete(subject)}>
                Eliminar
              </Button>
            )
          }
        >
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={busy} disabled={!name.trim()}>
            Guardar
          </Button>
        </SheetActions>
      </form>
    </Sheet>
  )
}
