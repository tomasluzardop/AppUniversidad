import { ChevronLeft, NotebookPen, Pin, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Button, Card, EmptyState, ErrorNote, Skeleton } from '../components/ui'
import { ago, monthLabel } from '../lib/dates'
import { SubjectIcon } from '../lib/icons'
import { createPage, usePages, type PageMeta } from '../lib/pages'
import { useSemesters } from '../lib/semester'
import { useSemesterData } from '../lib/useSemesterData'

export function CuadernoMateria() {
  const { subjectId = '' } = useParams()
  const { active, loading: loadingSem } = useSemesters()
  const { subjects, loading: loadingSubjects } = useSemesterData(active?.id)
  const subject = subjects.find((s) => s.id === subjectId)
  const ids = useMemo(() => [subjectId], [subjectId])
  const { pages, loading, error } = usePages(ids)
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  if (!loadingSem && !loadingSubjects && !subject) return <Navigate to="/cuaderno" replace />

  const newPage = async () => {
    setCreating(true)
    setCreateError(null)
    try {
      const p = await createPage(subjectId)
      navigate(`/cuaderno/${subjectId}/${p.id}`)
    } catch (e) {
      setCreateError((e as Error).message)
      setCreating(false)
    }
  }

  const pinned = pages.filter((p) => p.pinned)
  const groups: { label: string; pages: PageMeta[] }[] = []
  for (const p of pages.filter((x) => !x.pinned)) {
    const label = monthLabel(p.updated_at)
    const g = groups.find((x) => x.label === label)
    if (g) g.pages.push(p)
    else groups.push({ label, pages: [p] })
  }

  return (
    <div className="mx-auto max-w-[760px]">
      <Link to="/cuaderno" className="-ml-1.5 mb-4 inline-flex items-center gap-0.5 rounded-md px-1.5 py-1 text-sm font-medium text-muted hover:text-ink">
        <ChevronLeft className="size-4" aria-hidden /> Cuaderno
      </Link>

      {!subject ? (
        <Skeleton className="h-16 rounded-xl" />
      ) : (
        <header className="mb-7 flex items-center gap-3.5">
          <SubjectIcon subject={subject} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.02em] text-ink md:text-[28px]">{subject.name}</h1>
            <p className="mt-0.5 text-sm text-muted">
              {loading ? ' ' : pages.length ? `${pages.length} ${pages.length === 1 ? 'página' : 'páginas'}` : 'Cuaderno vacío'}
            </p>
          </div>
          <Button icon={Plus} loading={creating} onClick={newPage} className="max-sm:hidden">
            Nueva página
          </Button>
        </header>
      )}

      <ErrorNote message={error ?? createError} />

      {loading ? (
        <Skeleton className="h-48 rounded-xl" />
      ) : !pages.length ? (
        <EmptyState
          icon={NotebookPen}
          title="Tu cuaderno está vacío"
          text="Crea una página para tus apuntes de clase, un resumen o lo que necesites."
          action={
            <Button icon={Plus} loading={creating} onClick={newPage}>
              Nueva página
            </Button>
          }
        />
      ) : (
        <div className="space-y-7">
          {pinned.length > 0 && <Group label="Fijadas" pages={pinned} subjectId={subjectId} />}
          {groups.map((g) => (
            <Group key={g.label} label={g.label} pages={g.pages} subjectId={subjectId} />
          ))}
        </div>
      )}

      {/* Botón para crear en el celular */}
      {subject &&
        pages.length > 0 &&
        createPortal(
        <div className="fixed right-4 z-30 sm:hidden" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 74px)' }}>
          <button
            onClick={newPage}
            disabled={creating}
            className="pressable flex h-12 items-center gap-2 rounded-full bg-brand pr-5 pl-4 font-semibold text-white shadow-lg"
          >
            <Plus className="size-5" strokeWidth={2.4} aria-hidden /> Página
          </button>
        </div>,
        document.body,
      )}
    </div>
  )
}

function Group({ label, pages, subjectId }: { label: string; pages: PageMeta[]; subjectId: string }) {
  return (
    <section>
      <h2 className="mb-2.5 flex items-center gap-1.5 text-[13px] font-semibold text-ink-2">
        {label === 'Fijadas' && <Pin className="size-3.5" aria-hidden />}
        {label}
      </h2>
      <Card className="divide-y divide-line overflow-hidden">
        {pages.map((p) => (
          <Link key={p.id} to={`/cuaderno/${subjectId}/${p.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-bg">
            <div className="min-w-0 flex-1">
              <p className={`truncate font-medium ${p.title ? 'text-ink' : 'text-faint'}`}>{p.title || 'Sin título'}</p>
              <p className="mt-0.5 truncate text-[13px] text-muted">{p.preview || 'Página vacía'}</p>
            </div>
            <span className="shrink-0 text-[12px] text-faint">{ago(p.updated_at)}</span>
          </Link>
        ))}
      </Card>
    </section>
  )
}
