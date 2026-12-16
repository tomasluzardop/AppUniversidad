import type { Editor, JSONContent } from '@tiptap/react'
import { Check, ChevronLeft, ChevronsLeft, ChevronsRight, CloudOff, Ellipsis, Pin, PinOff, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { NoteEditor } from '../components/editor/NoteEditor'
import { TaskForm, type TaskValues } from '../components/TaskForm'
import { Button, ErrorNote, Sheet, SheetActions, SidePanel, Spinner } from '../components/ui'
import { isoDate, longDate } from '../lib/dates'
import { db } from '../lib/db'
import { useNow } from '../lib/useNow'
import { SubjectIcon } from '../lib/icons'
import {
  clearDraft,
  createPage,
  deletePage,
  flushDrafts,
  getPage,
  pushDraft,
  readDraft,
  setPinned,
  usePages,
  writeDraft,
  type PageDraft,
} from '../lib/pages'
import { useSemesters } from '../lib/semester'
import type { Page } from '../lib/types'
import { usePanel } from '../lib/usePanel'
import { useSemesterData } from '../lib/useSemesterData'

type Status = 'saved' | 'saving' | 'offline' | 'error'

export function CuadernoPagina() {
  const { subjectId = '', pageId = '' } = useParams()
  const { active, loading: loadingSem } = useSemesters()
  const { subjects, sessions, loading: loadingSubjects } = useSemesterData(active?.id)
  const subject = subjects.find((s) => s.id === subjectId)
  const ids = useMemo(() => [subjectId], [subjectId])
  const { pages, setPages } = usePages(ids)
  // Todas las páginas del semestre, para enlazarlas con "@"
  const allIds = useMemo(() => subjects.map((s) => s.id), [subjects])
  const { pages: allPages } = usePages(allIds)
  const linkable = useMemo(() => {
    const byId = new Map(subjects.map((s) => [s.id, s]))
    return allPages
      .filter((p) => byId.has(p.subject_id))
      .map((p) => ({ id: p.id, subjectId: p.subject_id, title: p.title, subjectName: byId.get(p.subject_id)!.name, color: byId.get(p.subject_id)!.color }))
  }, [allPages, subjects])
  /** Texto que se va a volver Pendiente (null = cerrado) */
  const [taskText, setTaskText] = useState<string | null>(null)
  const now = useNow()
  const navigate = useNavigate()

  const [page, setPage] = useState<Page | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [status, setStatus] = useState<Status>('saved')
  const [menu, setMenu] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [creating, setCreating] = useState(false)
  // Lista de páginas a la izquierda (computador): se puede esconder para escribir a pantalla completa
  const [pagesOpen, setPagesOpen] = usePanel('cuaderno:paginas', true)

  const editorRef = useRef<Editor | null>(null)
  /** Cambios que faltan por subir */
  const draft = useRef<PageDraft | null>(null)
  /** Lo último que hay en la página (título + contenido), para no pisar nada al guardar */
  const latest = useRef<PageDraft | null>(null)
  const timer = useRef<number | undefined>(undefined)

  /* ─── Cargar ─── */
  useEffect(() => {
    let alive = true
    setPage(null)
    setLoadError(null)
    ;(async () => {
      const local = readDraft(pageId)
      try {
        const row = await getPage(pageId)
        if (!alive) return
        if (!row) return setLoadError('Esta página ya no existe.')
        // Si en este dispositivo hay cambios más nuevos (p. ej. sin internet), ganan esos
        if (local && local.updated_at > row.updated_at) {
          setPage({ ...row, ...local })
          latest.current = local
          setTitle(local.title)
          pushDraft(pageId, local).catch(() => setStatus(navigator.onLine ? 'error' : 'offline'))
        } else {
          if (local) clearDraft(pageId)
          setPage(row)
          latest.current = toDraft(row)
          setTitle(row.title)
        }
      } catch (e) {
        if (!alive) return
        if (local) {
          // Sin conexión: se abre la copia guardada en este dispositivo
          setPage({ id: pageId, user_id: '', subject_id: subjectId, kind: 'texto', pinned: false, created_at: local.updated_at, ...local })
          latest.current = local
          setTitle(local.title)
          setStatus('offline')
        } else setLoadError((e as Error).message)
      }
    })()
    return () => {
      alive = false
    }
  }, [pageId, subjectId])

  /* ─── Guardar ─── */
  const push = useCallback(async () => {
    clearTimeout(timer.current)
    const d = draft.current
    if (!d) return
    try {
      await pushDraft(pageId, d)
      if (draft.current === d) {
        draft.current = null
        setStatus('saved')
      }
    } catch {
      setStatus(navigator.onLine ? 'error' : 'offline')
    }
  }, [pageId])

  const save = useCallback(
    (patch: Partial<PageDraft>) => {
      const base = latest.current ?? (page ? toDraft(page) : null)
      if (!base) return
      const d = { ...base, ...patch, updated_at: new Date().toISOString() }
      latest.current = d
      draft.current = d
      writeDraft(pageId, d)
      setStatus('saving')
      setPages((list) => list.map((p) => (p.id === pageId ? { ...p, title: d.title, preview: d.preview, updated_at: d.updated_at } : p)))
      clearTimeout(timer.current)
      timer.current = window.setTimeout(push, 900)
    },
    [page, pageId, push, setPages],
  )

  // Al salir de la página, cerrar la app o volver la conexión: subir lo pendiente
  useEffect(() => {
    draft.current = null
    const flush = () => {
      if (document.visibilityState === 'hidden') push()
    }
    const online = () => {
      push()
      flushDrafts()
    }
    document.addEventListener('visibilitychange', flush)
    window.addEventListener('pagehide', push)
    window.addEventListener('online', online)
    return () => {
      push()
      document.removeEventListener('visibilitychange', flush)
      window.removeEventListener('pagehide', push)
      window.removeEventListener('online', online)
    }
  }, [push])

  const onChange = useCallback(
    (content: JSONContent, text: string) => {
      save({ content: content as Record<string, unknown>, text, preview: text.replace(/\s+/g, ' ').trim().slice(0, 160) })
    },
    [save],
  )
  const onReady = useCallback((e: Editor) => {
    editorRef.current = e
  }, [])

  if (!loadingSem && !loadingSubjects && !subject) return <Navigate to="/cuaderno" replace />

  const togglePin = async () => {
    if (!page) return
    const pinned = !page.pinned
    setPage({ ...page, pinned })
    setPages((list) => list.map((p) => (p.id === pageId ? { ...p, pinned } : p)))
    setMenu(false)
    try {
      await setPinned(pageId, pinned)
      toast.success(pinned ? 'Página fijada' : 'Página desfijada')
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  const remove = async () => {
    clearTimeout(timer.current)
    draft.current = null
    try {
      await deletePage(pageId)
      toast('Página eliminada')
      navigate(`/cuaderno/${subjectId}`, { replace: true })
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  const newPage = async () => {
    setCreating(true)
    try {
      await push()
      const p = await createPage(subjectId)
      navigate(`/cuaderno/${subjectId}/${p.id}`)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setCreating(false)
    }
  }

  const created = page?.created_at ? longDate(isoDate(new Date(page.created_at))) : ''

  return (
    <div className="lg:flex lg:min-h-dvh">
      {/* ─── Páginas de la materia (computador) ─── */}
      <SidePanel open={pagesOpen} width={240} className="px-3 pt-6 pb-4">
        <div className="mb-4 flex items-center gap-1">
          <Link to={`/cuaderno/${subjectId}`} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-line/50">
            {subject && <SubjectIcon subject={subject} size="sm" />}
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{subject?.name}</span>
          </Link>
          <button
            onClick={() => setPagesOpen(false)}
            className="flex size-8 shrink-0 items-center justify-center rounded-md text-faint hover:bg-line/50 hover:text-ink"
            aria-label="Esconder páginas"
            title="Esconder páginas"
          >
            <ChevronsLeft className="size-[18px]" strokeWidth={2} aria-hidden />
          </button>
        </div>
        <button
          onClick={newPage}
          disabled={creating}
          className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium text-muted hover:bg-line/50 hover:text-ink"
        >
          {creating ? <Spinner /> : <Plus className="size-4" aria-hidden />} Nueva página
        </button>
        <div className="mx-2 mt-3 mb-2 h-px bg-line" />
        <p className="mb-1 px-2 text-[11px] font-semibold tracking-[0.06em] text-faint uppercase">Páginas · {pages.length}</p>
        <nav className="-mx-1 flex min-h-0 flex-1 flex-col gap-px overflow-y-auto px-1" aria-label="Páginas">
          {[...pages.filter((p) => p.pinned), ...pages.filter((p) => !p.pinned)].map((p) => (
            <Link
              key={p.id}
              to={`/cuaderno/${subjectId}/${p.id}`}
              className={`flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm ${
                p.id === pageId ? 'bg-surface font-medium text-ink shadow-xs ring-1 ring-line' : 'text-ink-2 hover:bg-line/50'
              }`}
            >
              {p.pinned && <Pin className="size-3 shrink-0 text-faint" aria-hidden />}
              <span className={`truncate ${p.title ? '' : 'text-faint'}`}>{p.title || 'Sin título'}</span>
            </Link>
          ))}
        </nav>
      </SidePanel>

      <div className="min-w-0 flex-1 lg:px-10 lg:pt-8 lg:pb-12">
        {/* ─── Barra superior ─── */}
        <div className="pt-safe sticky top-0 z-30 -mx-4 bg-page/85 px-2 backdrop-blur-xl md:-mx-10 md:px-8 lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:backdrop-blur-none">
          <div className="mx-auto flex h-12 max-w-[720px] items-center gap-1">
            <Link
              to={`/cuaderno/${subjectId}`}
              className="flex min-w-0 items-center gap-1 rounded-md py-1 pr-2 pl-1 text-[15px] font-medium text-brand lg:hidden"
            >
              <ChevronLeft className="size-5 shrink-0" aria-hidden />
              <span className="truncate">{subject?.name ?? 'Cuaderno'}</span>
            </Link>
            {!pagesOpen && (
              <button
                onClick={() => setPagesOpen(true)}
                className="animate-fade hidden h-8 items-center gap-1.5 rounded-md pr-2.5 pl-1.5 text-[13px] font-medium text-muted hover:bg-sunken hover:text-ink lg:inline-flex"
                title="Mostrar las páginas de la materia"
              >
                <ChevronsRight className="size-4" strokeWidth={2} aria-hidden />
                {subject && <SubjectIcon subject={subject} size="sm" className="!size-5 !rounded-[6px]" />}
                <span className="max-w-[220px] truncate">{subject?.name ?? 'Páginas'}</span>
              </button>
            )}
            <span className="flex-1" />
            <SaveStatus status={status} />
            <div className="relative">
              <button
                onClick={() => setMenu((m) => !m)}
                className="flex size-9 items-center justify-center rounded-md text-muted hover:bg-sunken hover:text-ink"
                aria-label="Opciones de la página"
                aria-expanded={menu}
              >
                <Ellipsis className="size-5" />
              </button>
              {menu && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMenu(false)} aria-hidden />
                  <div className="animate-pop absolute top-10 right-0 z-50 w-52 rounded-lg border border-line bg-surface p-1 shadow-lg" style={{ transformOrigin: 'top right' }}>
                    <MenuButton icon={page?.pinned ? PinOff : Pin} label={page?.pinned ? 'Desfijar' : 'Fijar arriba'} onClick={togglePin} />
                    <MenuButton icon={Plus} label="Nueva página" onClick={() => (setMenu(false), newPage())} />
                    <div className="my-1 h-px bg-line" />
                    <MenuButton icon={Trash2} label="Eliminar página" danger onClick={() => (setMenu(false), setConfirmDelete(true))} />
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* ─── Hoja ─── */}
        <article className="paper mx-auto max-w-[720px] pt-3 pb-[40vh] lg:pt-6 lg:pb-0 dark:-mx-2 dark:mt-2 dark:min-h-[70vh] dark:rounded-2xl dark:bg-white dark:px-5 dark:pt-6 dark:shadow-lg md:dark:mx-auto md:dark:max-w-[816px] md:dark:px-12 md:dark:pt-10 lg:dark:pb-16">
          <ErrorNote message={loadError} />
          {loadError ? (
            <Link to={`/cuaderno/${subjectId}`}>
              <Button variant="secondary" icon={ChevronLeft}>
                Volver al cuaderno
              </Button>
            </Link>
          ) : !page ? (
            <div className="space-y-4 pt-2">
              <div className="h-9 w-2/3 animate-pulse rounded-md bg-sunken" />
              <div className="h-4 w-1/3 animate-pulse rounded bg-sunken" />
              <div className="h-4 w-full animate-pulse rounded bg-sunken" />
            </div>
          ) : (
            <div key={pageId} className="animate-fade">
              <TitleField
                value={title}
                autoFocus={!page.title && !page.text}
                onChange={(v) => {
                  setTitle(v)
                  save({ title: v })
                }}
                onEnter={() => editorRef.current?.chain().focus('start').run()}
              />
              <p className="mt-1.5 mb-6 flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
                {subject && (
                  <span className="font-medium" style={{ color: subject.color }}>
                    {subject.name}
                  </span>
                )}
                {created && <span>· Creada el {created.charAt(0).toLowerCase() + created.slice(1)}</span>}
                {page.pinned && (
                  <span className="inline-flex items-center gap-1">
                    · <Pin className="size-3" aria-hidden /> Fijada
                  </span>
                )}
              </p>
              <div className="lg:-ml-14 lg:pl-14">
                <NoteEditor
                  initial={page.content as JSONContent | null}
                  accent={subject?.color ?? '#55B99B'}
                  pageId={page.id}
                  pages={linkable}
                  onChange={onChange}
                  onReady={onReady}
                  onMakeTask={setTaskText}
                />
              </div>
            </div>
          )}
        </article>
      </div>

      <TaskForm
        open={taskText !== null}
        task={null}
        defaults={{ subjectId, title: taskText ?? '' }}
        subjects={subjects}
        sessions={sessions}
        now={now}
        onClose={() => setTaskText(null)}
        onSave={async (v: TaskValues) => {
          await db.insert('tasks', { ...v, done_at: null })
          setTaskText(null)
          toast.success('Pendiente creado', { description: v.title, action: { label: 'Ver', onClick: () => navigate('/pendientes') } })
        }}
        onDelete={() => setTaskText(null)}
      />

      <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} title="¿Eliminar esta página?" description="Se borra para siempre, con todo lo que escribiste.">
        <SheetActions>
          <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
            Cancelar
          </Button>
          <Button variant="danger" icon={Trash2} onClick={remove}>
            Eliminar
          </Button>
        </SheetActions>
      </Sheet>
    </div>
  )
}

const toDraft = (p: Page): PageDraft => ({ title: p.title, content: p.content, text: p.text, preview: p.preview, updated_at: p.updated_at })

function SaveStatus({ status }: { status: Status }) {
  const [shown, setShown] = useState(status)
  // "Guardando…" solo aparece si de verdad tarda, para no parpadear al escribir
  useEffect(() => {
    if (status !== 'saving') return setShown(status)
    const t = setTimeout(() => setShown('saving'), 1200)
    return () => clearTimeout(t)
  }, [status])
  const s = status === 'saving' && shown !== 'saving' ? 'saved' : shown
  return (
    <span className={`mr-1 flex items-center gap-1 text-[12px] font-medium ${s === 'offline' || s === 'error' ? 'text-[#9a6b14]' : 'text-faint'}`}>
      {s === 'saved' && <Check className="size-3.5" aria-hidden />}
      {s === 'saving' && <Spinner className="size-3" />}
      {(s === 'offline' || s === 'error') && <CloudOff className="size-3.5" aria-hidden />}
      {s === 'saved' ? 'Guardado' : s === 'saving' ? 'Guardando…' : s === 'offline' ? 'Sin internet · guardado aquí' : 'Guardado aquí · se sube luego'}
    </span>
  )
}

function TitleField({ value, autoFocus, onChange, onEnter }: { value: string; autoFocus: boolean; onChange: (v: string) => void; onEnter: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const fit = useCallback(() => {
    const el = ref.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = `${el.scrollHeight}px`
  }, [])
  useLayoutEffect(fit, [value, fit])
  useEffect(() => {
    // Al cargar la letra o cambiar el ancho, el título puede ocupar otras líneas
    document.fonts?.ready.then(fit)
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [fit])
  useEffect(() => {
    if (autoFocus && !window.matchMedia('(pointer: coarse)').matches) ref.current?.focus()
  }, [autoFocus])
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      maxLength={200}
      placeholder="Sin título"
      aria-label="Título de la página"
      onChange={(e) => onChange(e.target.value.replace(/\n/g, ''))}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          onEnter()
        }
      }}
      className="block w-full resize-none overflow-hidden bg-transparent !text-[28px] leading-tight font-bold tracking-[-0.025em] text-ink outline-none placeholder:text-faint/60 md:!text-[34px]"
    />
  )
}

function MenuButton({ icon: Icon, label, danger, onClick }: { icon: typeof Pin; label: string; danger?: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium ${danger ? 'text-danger hover:bg-danger-soft' : 'text-ink hover:bg-sunken'}`}
    >
      <Icon className="size-4" aria-hidden />
      {label}
    </button>
  )
}

