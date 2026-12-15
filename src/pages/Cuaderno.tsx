import { BookOpen, ChevronRight, NotebookPen, Pin, Plus, Search, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, Card, EmptyState, ErrorNote, PageHeader, SectionTitle, Skeleton } from '../components/ui'
import { ago } from '../lib/dates'
import { SubjectIcon } from '../lib/icons'
import { createPage, flushDrafts, searchPages, usePages, type PageMeta } from '../lib/pages'
import { nextSession } from '../lib/schedule'
import { useSemesters } from '../lib/semester'
import type { Subject } from '../lib/types'
import { useNow } from '../lib/useNow'
import { useSemesterData } from '../lib/useSemesterData'

export function Cuaderno() {
  const { active, loading: loadingSem } = useSemesters()
  const { subjects, sessions, loading: loadingSubjects, error: subjectsError } = useSemesterData(active?.id)
  const subjectIds = useMemo(() => subjects.map((s) => s.id), [subjects])
  const { pages, loading: loadingPages, error } = usePages(subjectIds)
  const navigate = useNavigate()
  const now = useNow()
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState<string | null>(null)
  const [createError, setCreateError] = useState<string | null>(null)

  useEffect(() => {
    flushDrafts()
  }, [])

  const subjectOf = (id: string) => subjects.find((s) => s.id === id)
  const live = useMemo(() => {
    const n = nextSession(sessions, now)
    return n?.live ? subjects.find((s) => s.id === n.session.subject_id) ?? null : null
  }, [sessions, subjects, now])
  const recent = pages[0]

  const newPage = async (subject: Subject) => {
    setCreating(subject.id)
    setCreateError(null)
    try {
      const p = await createPage(subject.id)
      navigate(`/cuaderno/${subject.id}/${p.id}`)
    } catch (e) {
      setCreateError((e as Error).message)
      setCreating(null)
    }
  }

  const loading = loadingSem || loadingSubjects || (subjects.length > 0 && loadingPages)

  return (
    <div>
      <PageHeader title="Cuaderno" subtitle="Tus apuntes, organizados por materia" />

      {!loading && subjects.length > 0 && <SearchBox value={query} onChange={setQuery} />}
      <ErrorNote message={subjectsError ?? error ?? createError} />

      {query.trim() ? (
        <SearchResults query={query} subjectIds={subjectIds} subjectOf={subjectOf} />
      ) : loading ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-36 rounded-xl" />
          ))}
        </div>
      ) : !subjects.length ? (
        <EmptyState
          icon={NotebookPen}
          title="Primero agrega tus materias"
          text="Cada materia tiene su propio cuaderno. Agrégalas en el Planner y vuelve aquí para tomar apuntes."
          action={
            <Link to="/planner/materias">
              <Button icon={Plus}>Agregar materias</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-8">
          {(live || recent) && (
            <div className={`grid gap-3 ${live && recent ? 'md:grid-cols-2' : ''}`}>
              {live && (
                <div className="animate-enter flex items-center gap-3.5 rounded-xl bg-brand p-4 text-white shadow-sm">
                  <SubjectIcon subject={live} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-[12px] font-medium text-white/70">
                      <span className="size-1.5 animate-pulse rounded-full bg-mint" /> Estás en clase
                    </p>
                    <p className="truncate font-semibold">{live.name}</p>
                  </div>
                  <Button variant="secondary" size="sm" icon={Plus} loading={creating === live.id} onClick={() => newPage(live)}>
                    Nueva página
                  </Button>
                </div>
              )}
              {recent && subjectOf(recent.subject_id) && (
                <Link to={`/cuaderno/${recent.subject_id}/${recent.id}`} className="pressable block">
                  <Card className="flex h-full items-center gap-3.5 p-4 hover:border-line-strong">
                    <SubjectIcon subject={subjectOf(recent.subject_id)!} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-medium text-muted">Seguir escribiendo · {ago(recent.updated_at, now)}</p>
                      <p className="truncate font-semibold text-ink">{recent.title || 'Sin título'}</p>
                      {recent.preview && <p className="truncate text-[13px] text-muted">{recent.preview}</p>}
                    </div>
                    <ChevronRight className="size-5 shrink-0 text-faint" aria-hidden />
                  </Card>
                </Link>
              )}
            </div>
          )}

          <section>
            <SectionTitle>Tus cuadernos</SectionTitle>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {subjects.map((s, i) => (
                <Notebook key={s.id} subject={s} pages={pages.filter((p) => p.subject_id === s.id)} index={i} />
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative mb-6">
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-faint" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Buscar en tus apuntes"
        aria-label="Buscar en tus apuntes"
        className="h-11 w-full rounded-lg border border-line bg-surface pr-10 pl-10 text-[15px] shadow-xs outline-none placeholder:text-faint focus:border-mint focus:ring-4 focus:ring-mint/15"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-sunken"
          aria-label="Borrar búsqueda"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  )
}

function SearchResults({ query, subjectIds, subjectOf }: { query: string; subjectIds: string[]; subjectOf: (id: string) => Subject | undefined }) {
  const [results, setResults] = useState<Awaited<ReturnType<typeof searchPages>> | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    const t = setTimeout(() => {
      searchPages(query, subjectIds)
        .then((r) => alive && (setResults(r), setError(null)))
        .catch((e) => alive && setError((e as Error).message))
    }, 220)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [query, subjectIds])

  if (error) return <ErrorNote message={error} />
  if (!results) return <Skeleton className="h-40 rounded-xl" />
  if (!results.length) return <p className="py-10 text-center text-sm text-muted">No encontramos "{query.trim()}" en tus apuntes.</p>
  return (
    <Card className="divide-y divide-line overflow-hidden">
      {results.map((p) => {
        const s = subjectOf(p.subject_id)
        return (
          <Link key={p.id} to={`/cuaderno/${p.subject_id}/${p.id}`} className="flex items-start gap-3 px-4 py-3 hover:bg-bg">
            {s && <SubjectIcon subject={s} size="sm" className="mt-0.5" />}
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-ink">{p.title || 'Sin título'}</p>
              <p className="truncate text-[12px] font-medium" style={{ color: s?.color }}>
                {s?.name}
              </p>
              {p.snippet && <p className="mt-0.5 line-clamp-2 text-[13px] text-muted">{p.snippet}</p>}
            </div>
          </Link>
        )
      })}
    </Card>
  )
}

function Notebook({ subject, pages, index }: { subject: Subject; pages: PageMeta[]; index: number }) {
  const last = pages[0]
  const pinned = pages.filter((p) => p.pinned).length
  return (
    <Link
      to={`/cuaderno/${subject.id}`}
      className="pressable animate-enter group relative flex min-h-36 flex-col overflow-hidden rounded-xl border border-line bg-surface p-4 pl-5 shadow-xs hover:border-line-strong hover:shadow-sm"
      style={{ animationDelay: `${Math.min(index, 8) * 30}ms` }}
    >
      {/* Lomo del cuaderno, del color de la materia */}
      <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: subject.color }} aria-hidden />
      <SubjectIcon subject={subject} size="sm" />
      <p className="mt-3 line-clamp-2 text-[15px] leading-snug font-semibold text-ink">{subject.name}</p>
      <p className="mt-auto flex items-center gap-1.5 pt-2 text-[12px] text-muted">
        {pages.length ? (
          <>
            <BookOpen className="size-3.5" aria-hidden />
            {pages.length} {pages.length === 1 ? 'página' : 'páginas'}
            {pinned > 0 && <Pin className="size-3" aria-label="Con páginas fijadas" />}
            <span className="text-faint">· {ago(last.updated_at)}</span>
          </>
        ) : (
          <span className="text-faint">Vacío</span>
        )}
      </p>
    </Link>
  )
}
