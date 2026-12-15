import { Archive, ArchiveRestore, CalendarRange, GraduationCap, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button, Card, EmptyState, ErrorNote, Field, IconButton, Input, SectionTitle, Sheet, SheetActions, Skeleton, Toolbar } from '../components/ui'
import { useSemesters } from '../lib/semester'
import { formatDate } from '../lib/time'
import type { Semester } from '../lib/types'

function suggestName(d = new Date()) {
  // Diciembre → ya se piensa en el semestre de enero
  const y = d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear()
  const half = d.getMonth() === 11 || d.getMonth() < 6 ? 1 : 2
  return `${y}-${half}`
}

function dateRange(s: Semester) {
  if (!s.start_date && !s.end_date) return null
  return `${formatDate(s.start_date) || '—'} – ${formatDate(s.end_date) || '—'}`
}

export function Semesters() {
  const { semesters, current, loading, error, archive, setCurrent, remove, viewArchived } = useSemesters()
  const navigate = useNavigate()
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Semester | null>(null)
  const [deleting, setDeleting] = useState<Semester | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const archived = semesters.filter((s) => !s.is_current)

  const run = async (id: string, fn: () => Promise<void>, done: string) => {
    setBusyId(id)
    setActionError(null)
    try {
      await fn()
      toast.success(done)
    } catch (e) {
      setActionError((e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  const openNew = () => {
    setEditing(null)
    setFormOpen(true)
  }

  if (loading) {
    return (
      <>
        <Toolbar />
        <Skeleton className="h-40 rounded-xl" />
      </>
    )
  }

  const currentRange = current ? dateRange(current) : null

  return (
    <>
      <Toolbar
        action={
          semesters.length > 0 && (
            <Button icon={Plus} onClick={openNew}>
              <span className="hidden sm:inline">Nuevo semestre</span>
              <span className="sm:hidden">Nuevo</span>
            </Button>
          )
        }
      >
        {semesters.length > 0 && (
          <>
            <b className="font-semibold text-ink">{semesters.length}</b> {semesters.length === 1 ? 'semestre' : 'semestres'}
            {archived.length > 0 && ` · ${archived.length} ${archived.length === 1 ? 'archivado' : 'archivados'}`}
          </>
        )}
      </Toolbar>
      <div className="mb-4 empty:hidden">
        <ErrorNote message={error ?? actionError} />
      </div>

      {semesters.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Crea tu primer semestre"
          text="Empieza con el que acabas de terminar para probar Campus. Cuando arranque el siguiente, este quedará archivado."
          action={
            <Button icon={Plus} onClick={openNew}>
              Crear semestre
            </Button>
          }
        />
      ) : (
        <div className="space-y-10">
          <section>
            <SectionTitle>Actual</SectionTitle>
            {current ? (
              <Card className="animate-enter overflow-hidden">
                <div className="flex items-start justify-between gap-3 p-5 md:p-6">
                  <div className="flex min-w-0 items-start gap-4">
                    <div className="hidden size-11 shrink-0 items-center justify-center rounded-lg bg-brand text-white sm:flex">
                      <GraduationCap className="size-5" strokeWidth={1.75} aria-hidden />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-xl font-semibold tracking-[-0.02em]">{current.name}</h3>
                      <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted">
                        <CalendarRange className="size-3.5" aria-hidden />
                        {currentRange ?? 'Sin fechas'}
                      </p>
                    </div>
                  </div>
                  <div className="-mt-1 -mr-2 flex shrink-0 gap-0.5">
                    <IconButton icon={Pencil} label="Editar semestre" onClick={() => { setEditing(current); setFormOpen(true) }} />
                    <IconButton
                      icon={Archive}
                      label="Archivar semestre"
                      disabled={busyId === current.id}
                      onClick={() => run(current.id, () => archive(current.id), `${current.name} archivado`)}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-bg/60 px-5 py-3.5 md:px-6">
                  <p className="text-[13px] text-muted">¿Terminó? Empieza uno nuevo y este queda archivado, sin perder nada.</p>
                  <Button variant="secondary" size="sm" onClick={openNew}>
                    Empezar nuevo semestre
                  </Button>
                </div>
              </Card>
            ) : (
              <Card className="px-5 py-6 text-sm text-muted">No tienes un semestre actual. Crea uno nuevo o reactiva uno archivado.</Card>
            )}
          </section>

          {archived.length > 0 && (
            <section>
              <SectionTitle>Archivados</SectionTitle>
              <Card className="divide-y divide-line">
                {archived.map((s, idx) => {
                  const range = dateRange(s)
                  return (
                    <div key={s.id} className="animate-enter flex items-center gap-3 px-4 py-3 md:px-5" style={{ animationDelay: `${idx * 35}ms` }}>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-medium">{s.name}</p>
                        {range && <p className="truncate text-[13px] text-muted">{range}</p>}
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          viewArchived(s.id)
                          navigate('/planner/materias')
                        }}
                      >
                        Abrir
                      </Button>
                      <IconButton
                        icon={ArchiveRestore}
                        label="Hacer semestre actual"
                        disabled={busyId === s.id}
                        onClick={() => run(s.id, () => setCurrent(s.id), `${s.name} es tu semestre actual`)}
                      />
                      <IconButton icon={Trash2} label="Eliminar semestre" onClick={() => setDeleting(s)} className="hover:!bg-danger-soft hover:!text-danger" />
                    </div>
                  )
                })}
              </Card>
            </section>
          )}
        </div>
      )}

      <SemesterForm open={formOpen} editing={editing} onClose={() => setFormOpen(false)} />
      <DeleteSemester
        semester={deleting}
        onClose={() => setDeleting(null)}
        onConfirm={async (s) => {
          await remove(s.id)
          toast.success(`${s.name} eliminado`)
        }}
      />
    </>
  )
}

function SemesterForm({ open, editing, onClose }: { open: boolean; editing: Semester | null; onClose: () => void }) {
  const { current, create, rename } = useSemesters()
  const [name, setName] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [makeCurrent, setMakeCurrent] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastKey, setLastKey] = useState<string | null>(null)

  // Rellenar el formulario cada vez que se abre
  const key = open ? editing?.id ?? 'new' : null
  if (key !== lastKey) {
    setLastKey(key)
    if (open) {
      setName(editing?.name ?? suggestName())
      setStart(editing?.start_date ?? '')
      setEnd(editing?.end_date ?? '')
      setMakeCurrent(true)
      setError(null)
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (start && end && end < start) {
      setError('La fecha de fin debe ser después de la de inicio.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const input = { name: name.trim(), start_date: start || null, end_date: end || null }
      if (editing) {
        await rename(editing.id, input)
        toast.success('Cambios guardados')
      } else {
        await create(input, makeCurrent)
        toast.success(`Semestre ${input.name} creado`, {
          description: makeCurrent && current ? `${current.name} quedó archivado.` : undefined,
        })
      }
      onClose()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={editing ? 'Editar semestre' : 'Nuevo semestre'}>
      <form onSubmit={submit} className="space-y-5">
        <Field label="Nombre">
          <Input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. 2027-1" />
        </Field>
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
          <Field label="Inicio">
            <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Fin">
            <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
        {!editing && (
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line bg-bg p-3.5 text-sm transition-colors hover:border-line-strong">
            <input type="checkbox" className="mt-0.5 size-4 accent-[#20483F]" checked={makeCurrent} onChange={(e) => setMakeCurrent(e.target.checked)} />
            <span>
              <span className="font-medium text-ink">Usarlo como semestre actual</span>
              {current && makeCurrent && <span className="mt-0.5 block text-[13px] text-muted">{current.name} quedará archivado, con todas sus materias.</span>}
            </span>
          </label>
        )}
        <ErrorNote message={error} />
        <SheetActions>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={busy} disabled={!name.trim()}>
            {editing ? 'Guardar' : 'Crear semestre'}
          </Button>
        </SheetActions>
      </form>
    </Sheet>
  )
}

function DeleteSemester({ semester, onClose, onConfirm }: { semester: Semester | null; onClose: () => void; onConfirm: (s: Semester) => Promise<void> }) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const close = () => {
    setTyped('')
    setError(null)
    onClose()
  }

  const confirm = async () => {
    if (!semester) return
    setBusy(true)
    try {
      await onConfirm(semester)
      close()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={!!semester}
      onClose={close}
      title="¿Eliminar semestre?"
      description={semester ? `Se borrarán para siempre ${semester.name}, sus materias y su horario.` : undefined}
    >
      {semester && (
        <div className="space-y-5">
          <Field label={`Escribe "${semester.name}" para confirmar`}>
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </Field>
          <ErrorNote message={error} />
          <SheetActions>
            <Button variant="ghost" onClick={close}>
              Cancelar
            </Button>
            <Button variant="danger" loading={busy} disabled={typed.trim() !== semester.name} onClick={confirm}>
              Eliminar para siempre
            </Button>
          </SheetActions>
        </div>
      )}
    </Sheet>
  )
}
