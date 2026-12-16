import DragHandle from '@tiptap/extension-drag-handle-react'
import Details, { DetailsContent, DetailsSummary } from '@tiptap/extension-details'
import Highlight from '@tiptap/extension-highlight'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import Mathematics from '@tiptap/extension-mathematics'
import { TableKit } from '@tiptap/extension-table'
import { Placeholder } from '@tiptap/extensions'
import type { Node as PMNode } from '@tiptap/pm/model'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import { EditorContent, useEditor, useEditorState, type Editor, type JSONContent } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import StarterKit from '@tiptap/starter-kit'
import 'katex/dist/katex.min.css'
import {
  Bold,
  CalendarPlus,
  Check,
  Code,
  Copy,
  GripVertical,
  Highlighter,
  ImagePlus,
  Italic,
  KeyboardOff,
  Link,
  ListChecks,
  PenLine,
  ListIndentDecrease,
  ListIndentIncrease,
  List as ListIcon,
  Plus,
  Sigma,
  Strikethrough,
  Table2,
  Trash2,
  Underline,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import {
  activeBlock,
  BLOCKS,
  Callout,
  createMenuStore,
  PageLink,
  pageLinkMenu,
  slashCommand,
  type BlockType,
  type LinkablePage,
  type MenuStore,
} from './blocks'
import { Drawing, openOnMount } from './Drawing'
import { insertImages, NoteImage, pickImages } from './ImageNode'
import { MathDialog, type MathEdit } from './MathDialog'

const coarse = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

export const HIGHLIGHTS = [
  { name: 'Amarillo', color: '#FCE7A6' },
  { name: 'Verde', color: '#C9EBD9' },
  { name: 'Azul', color: '#CFE3F7' },
  { name: 'Rosado', color: '#F6D3E3' },
  { name: 'Naranja', color: '#F9D9BC' },
]

/** Hoja de apuntes con bloques, al estilo Notion */
export function NoteEditor({
  initial,
  accent,
  pageId,
  pages,
  onChange,
  onReady,
  onMakeTask,
}: {
  initial: JSONContent | null
  /** Color de la materia (resaltador y detalles) */
  accent: string
  /** Página que se está editando (para guardar sus fotos) */
  pageId: string
  /** Páginas que se pueden enlazar con "@" */
  pages: LinkablePage[]
  onChange: (json: JSONContent, text: string) => void
  onReady?: (editor: Editor) => void
  /** Convertir un texto en Pendiente de la materia */
  onMakeTask?: (text: string) => void
}) {
  const slash = useMemo(() => createMenuStore(), [])
  const linkMenu = useMemo(() => createMenuStore(), [])
  const navigate = useNavigate()
  const [math, setMath] = useState<MathEdit | null>(null)
  const ed = useRef<Editor | null>(null)
  const live = useRef({ onChange, onMakeTask, pageId, pages, navigate })
  useLayoutEffect(() => {
    live.current = { onChange, onMakeTask, pageId, pages: pages.filter((p) => p.id !== pageId), navigate }
  })

  /** Bloques que necesitan algo de la página (fotos, fórmulas, pendientes…) */
  const extra = useMemo<BlockType[]>(
    () => [
      {
        key: 'foto',
        label: 'Foto',
        hint: 'Del tablero, de la galería o una captura',
        icon: ImagePlus,
        keywords: 'foto imagen camara tablero galeria captura',
        apply: (e) => pickImages(e, live.current.pageId),
      },
      {
        key: 'tabla',
        label: 'Tabla',
        hint: 'Filas y columnas',
        icon: Table2,
        keywords: 'tabla filas columnas cuadro',
        apply: (e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
      },
      {
        key: 'formula',
        label: 'Fórmula',
        hint: 'Matemáticas bien escritas',
        icon: Sigma,
        keywords: 'formula ecuacion matematicas latex math',
        apply: () => setMath({ kind: 'block', pos: null, latex: '' }),
      },
      {
        key: 'dibujo',
        label: 'Dibujo',
        hint: 'Una gráfica o esquema rápido',
        icon: PenLine,
        keywords: 'dibujo grafica esquema diagrama dibujar',
        apply: (e) => {
          const uid = crypto.randomUUID()
          openOnMount.add(uid)
          e.chain().focus().insertContent({ type: 'drawing', attrs: { uid } }).run()
        },
      },
      {
        key: 'pendiente',
        label: 'Pendiente',
        hint: 'Convierte esta línea en un pendiente',
        icon: CalendarPlus,
        keywords: 'pendiente tarea entrega recordatorio',
        apply: (e) => live.current.onMakeTask?.(e.state.selection.$from.parent.textContent.trim()),
      },
    ],
    [],
  )
  const allBlocks = useMemo(() => [...BLOCKS, ...extra], [extra])
  const touch = useMemo(() => coarse(), [])
  /** Mientras está abierto el menú de un bloque, no se muestra la barra de formato */
  const blockMenuOpen = useRef(false)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: false, autolink: true, defaultProtocol: 'https' },
        dropcursor: { color: accent, width: 2 },
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Highlight.configure({ multicolor: true }),
      Details.configure({ persist: true, openWithoutDelay: true, HTMLAttributes: { class: 'details' } }),
      DetailsSummary,
      DetailsContent,
      Callout,
      TableKit.configure({ table: { resizable: false, HTMLAttributes: { class: 'tabla' } } }),
      Mathematics.configure({
        katexOptions: { throwOnError: false },
        blockOptions: { onClick: (node, pos) => setMath({ kind: 'block', pos, latex: node.attrs.latex }) },
        inlineOptions: { onClick: (node, pos) => setMath({ kind: 'inline', pos, latex: node.attrs.latex }) },
      }),
      NoteImage,
      Drawing,
      PageLink,
      Placeholder.configure({
        includeChildren: true,
        placeholder: ({ node }) => {
          if (node.type.name === 'heading') return `Título ${node.attrs.level}`
          if (node.type.name === 'detailsSummary') return 'Título del desplegable'
          return touch ? 'Escribe, o toca + para agregar un bloque' : 'Escribe, o presiona "/" para ver los bloques'
        },
      }),
      slashCommand(slash, () => allBlocks),
      pageLinkMenu(linkMenu, () => live.current.pages),
    ],
    content: initial ?? '',
    editorProps: {
      attributes: { class: 'cuaderno-editor', spellcheck: 'true', autocapitalize: 'sentences' },
      // Pegar o soltar fotos
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? [])
        return !!ed.current && files.length > 0 && insertImages(ed.current, files, live.current.pageId)
      },
      handleDrop: (view, event, _slice, moved) => {
        if (moved || !ed.current) return false
        const files = Array.from(event.dataTransfer?.files ?? [])
        if (!files.some((f) => f.type.startsWith('image/'))) return false
        event.preventDefault()
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos
        return insertImages(ed.current, files, live.current.pageId, at)
      },
      // Abrir una página enlazada
      handleDOMEvents: {
        click: (_view, event) => {
          const a = (event.target as HTMLElement).closest('a[data-page-link]')
          if (!a) return false
          event.preventDefault()
          live.current.navigate(a.getAttribute('href') ?? '/cuaderno')
          return true
        },
      },
    },
    onUpdate: ({ editor: e }) => live.current.onChange(e.getJSON(), e.getText({ blockSeparator: '\n' })),
    immediatelyRender: true,
  })

  useEffect(() => {
    ed.current = editor
    if (editor) onReady?.(editor)
  }, [editor, onReady])

  if (!editor) return null
  return (
    <div className="relative" style={{ ['--accent' as string]: accent }}>
      {!touch && <BlockHandle editor={editor} menuOpen={blockMenuOpen} onMakeTask={onMakeTask} />}
      <EditorContent editor={editor} />
      <TypedMenu store={slash} />
      <TypedMenu store={linkMenu} />
      <TableBar editor={editor} />
      {!touch && <SelectionBar editor={editor} accent={accent} hidden={blockMenuOpen} onMakeTask={onMakeTask} />}
      {touch && <KeyboardBar editor={editor} accent={accent} blocks={allBlocks} />}
      <MathDialog
        edit={math}
        onClose={() => setMath(null)}
        onSave={(latex, kind) => {
          const c = editor.chain().focus()
          if (math?.pos == null) (kind === 'block' ? c.insertBlockMath({ latex }) : c.insertInlineMath({ latex })).run()
          else if (math.kind === 'block') c.updateBlockMath({ latex, pos: math.pos }).run()
          else c.updateInlineMath({ latex, pos: math.pos }).run()
          setMath(null)
        }}
        onDelete={() => {
          if (math?.pos == null) return
          const c = editor.chain().focus()
          ;(math.kind === 'block' ? c.deleteBlockMath({ pos: math.pos }) : c.deleteInlineMath({ pos: math.pos })).run()
          setMath(null)
        }}
      />
    </div>
  )
}

/* ─── Agarradera a la izquierda de cada bloque (+ y ⋮⋮) ───── */

function BlockHandle({ editor, menuOpen, onMakeTask }: { editor: Editor; menuOpen: { current: boolean }; onMakeTask?: (text: string) => void }) {
  const target = useRef<{ node: PMNode | null; pos: number }>({ node: null, pos: -1 })
  const [menu, setMenu] = useState<{ rect: DOMRect; node: PMNode } | null>(null)

  const selectBlock = () => {
    const { node, pos } = target.current
    if (!node) return false
    editor
      .chain()
      .focus()
      .command(({ tr }) => {
        if (node.isAtom || node.type.name === 'table') {
          tr.setSelection(NodeSelection.create(tr.doc, pos))
          return true
        }
        const from = tr.doc.resolve(Math.min(pos + 1, tr.doc.content.size))
        const to = tr.doc.resolve(Math.min(pos + node.nodeSize - 1, tr.doc.content.size))
        tr.setSelection(TextSelection.between(from, to))
        return true
      })
      .run()
    return true
  }

  const addBelow = () => {
    const { node, pos } = target.current
    if (!node) return
    if (node.type.name === 'paragraph' && node.content.size === 0) {
      editor.chain().focus().setTextSelection(pos + 1).insertContent('/').run()
      return
    }
    const at = pos + node.nodeSize
    editor
      .chain()
      .focus()
      .insertContentAt(at, { type: 'paragraph', content: [{ type: 'text', text: '/' }] })
      .setTextSelection(at + 2)
      .run()
  }

  return (
    <>
      <DragHandle
        editor={editor}
        onNodeChange={({ node, pos }) => {
          target.current = { node, pos }
        }}
      >
        <div className="flex items-center gap-0.5 pr-1.5 text-faint">
          <button
            type="button"
            onClick={addBelow}
            className="flex size-6 items-center justify-center rounded-[6px] hover:bg-sunken hover:text-ink-2"
            aria-label="Agregar un bloque debajo"
            title="Agregar un bloque debajo"
          >
            <Plus className="size-4" strokeWidth={2} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              menuOpen.current = true
              const node = target.current.node
              if (node && selectBlock()) setMenu({ rect: r, node })
              else menuOpen.current = false
            }}
            className="flex h-6 w-5 cursor-grab items-center justify-center rounded-[6px] hover:bg-sunken hover:text-ink-2 active:cursor-grabbing"
            aria-label="Opciones del bloque (arrastra para mover)"
            title="Arrastra para mover · clic para opciones"
          >
            <GripVertical className="size-4" strokeWidth={2} />
          </button>
        </div>
      </DragHandle>
      {menu && (
        <Popover
          anchor={menu.rect}
          onClose={() => {
            menuOpen.current = false
            setMenu(null)
          }}
          align="left"
        >
          <BlockOptions
            editor={editor}
            convertible={!menu.node.isAtom && menu.node.type.name !== 'table'}
            onMakeTask={onMakeTask && menu.node.textContent.trim() ? () => onMakeTask(menu.node.textContent.trim()) : undefined}
            onDone={() => {
              menuOpen.current = false
              setMenu(null)
            }}
            onDuplicate={() => {
              const { node, pos } = target.current
              if (node) editor.chain().focus().insertContentAt(pos + node.nodeSize, node.toJSON()).run()
            }}
            onDelete={() => {
              const { node, pos } = target.current
              if (node) editor.chain().focus().deleteRange({ from: pos, to: pos + node.nodeSize }).run()
            }}
          />
        </Popover>
      )}
    </>
  )
}

function BlockOptions({
  editor,
  convertible,
  onDone,
  onDuplicate,
  onDelete,
  onMakeTask,
}: {
  editor: Editor
  convertible: boolean
  onDone: () => void
  onDuplicate: () => void
  onDelete: () => void
  onMakeTask?: () => void
}) {
  const current = activeBlock(editor)?.key
  return (
    <div className="w-60">
      {convertible && (
        <>
      <p className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-wide text-faint uppercase">Convertir en</p>
      <div className="max-h-[300px] overflow-y-auto">
        {BLOCKS.filter((b) => b.key !== 'separador').map((b) => (
          <MenuItem
            key={b.key}
            icon={b.icon}
            label={b.label}
            active={b.key === current}
            onClick={() => {
              b.apply(editor)
              onDone()
            }}
          />
        ))}
      </div>
      <div className="my-1 h-px bg-line" />
        </>
      )}
      {onMakeTask && (
        <MenuItem
          icon={CalendarPlus}
          label="Crear pendiente"
          onClick={() => {
            onMakeTask()
            onDone()
          }}
        />
      )}
      <MenuItem
        icon={Copy}
        label="Duplicar"
        onClick={() => {
          onDuplicate()
          onDone()
        }}
      />
      <MenuItem
        icon={Trash2}
        label="Eliminar"
        danger
        onClick={() => {
          onDelete()
          onDone()
        }}
      />
    </div>
  )
}

function MenuItem({
  icon: Icon,
  color,
  label,
  hint,
  active,
  danger,
  selected,
  onClick,
}: {
  icon?: LucideIcon
  color?: string
  label: string
  hint?: string
  active?: boolean
  danger?: boolean
  selected?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[14px] ${
        selected ? 'bg-sunken' : 'hover:bg-sunken'
      } ${danger ? 'text-danger' : 'text-ink'}`}
    >
      <span className={`flex size-7 shrink-0 items-center justify-center rounded-[7px] border ${danger ? 'border-danger/20' : 'border-line bg-surface'}`}>
        {Icon ? <Icon className="size-4" strokeWidth={1.9} aria-hidden /> : <span className="size-2.5 rounded-full" style={{ background: color }} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{label}</span>
        {hint && <span className="block truncate text-[12px] text-muted">{hint}</span>}
      </span>
      {active && <Check className="size-4 text-mint" strokeWidth={2.4} aria-hidden />}
    </button>
  )
}

/** Ventanita flotante junto a un punto de la pantalla */
function Popover({ anchor, onClose, align = 'left', children }: { anchor: DOMRect; onClose: () => void; align?: 'left' | 'caret'; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number; maxH: number } | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const vv = window.visualViewport
    const vh = vv ? vv.height + vv.offsetTop : window.innerHeight
    const vTop = vv ? vv.offsetTop : 0
    const h = el.scrollHeight
    const w = el.offsetWidth
    // Espacio visible arriba y abajo del cursor (sin contar el teclado del celular)
    const below = vh - anchor.bottom - 14
    const above = anchor.top - vTop - 14
    const down = h <= below || below >= above
    const maxH = Math.max(120, down ? below : above)
    const shown = Math.min(h, maxH)
    const top = down ? anchor.bottom + 6 : anchor.top - shown - 6
    let left = align === 'left' ? anchor.left : anchor.left - 4
    left = Math.max(8, Math.min(left, window.innerWidth - w - 8))
    setPos({ top: Math.max(vTop + 8, top), left, maxH })
  }, [anchor, align])

  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('keydown', key)
    }
  }, [onClose])

  return createPortal(
    <div
      ref={ref}
      className="animate-pop fixed z-[60] overflow-y-auto overscroll-contain rounded-lg border border-line bg-surface p-1 shadow-lg"
      style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, maxHeight: pos?.maxH, transformOrigin: 'top left' }}
    >
      {children}
    </div>,
    document.body,
  )
}

/* ─── Menús al escribir ("/" bloques, "@" páginas) ─────── */

function TypedMenu({ store }: { store: MenuStore }) {
  const state = useSyncExternalStore(store.subscribe, store.get)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    list.current?.querySelector('[data-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [state?.index])
  if (!state?.rect) return null
  return (
    <Popover anchor={state.rect} onClose={() => store.set(null)} align="caret">
      <div ref={list} className="max-h-[320px] w-64 overflow-y-auto">
        {state.items.length ? (
          <>
            <p className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-wide text-faint uppercase">{state.title}</p>
            {state.items.map((b, i) => (
              <div key={b.key} data-selected={i === state.index}>
                <MenuItem icon={b.icon} color={b.color} label={b.label} hint={b.hint} selected={i === state.index} onClick={() => state.pick(i)} />
              </div>
            ))}
          </>
        ) : (
          <p className="px-3 py-2.5 text-sm text-muted">{state.empty}</p>
        )}
      </div>
    </Popover>
  )
}

/* ─── Barra de una tabla ──────────────────────────────────── */

function TableBar({ editor }: { editor: Editor }) {
  const tableDom = () => {
    const { $from } = editor.state.selection
    for (let d = $from.depth; d > 0; d--) {
      if ($from.node(d).type.name === 'table') {
        const dom = editor.view.nodeDOM($from.before(d)) as HTMLElement | null
        return dom
      }
    }
    return null
  }
  const act = (fn: () => void) => () => fn()
  return (
    <BubbleMenu
      editor={editor}
      pluginKey="tablaMenu"
      options={{ placement: 'top-start', offset: 6 }}
      getReferencedVirtualElement={() => {
        const el = tableDom()
        return el ? { getBoundingClientRect: () => el.getBoundingClientRect() } : null
      }}
      shouldShow={({ editor: e, state }) => e.isEditable && e.isActive('table') && (state.selection.empty || '$anchorCell' in state.selection)}
      className="animate-pop z-40 flex items-center gap-0.5 rounded-lg border border-line bg-surface p-1 text-[13px] font-medium text-ink-2 shadow-md"
    >
      <TableBtn onClick={act(() => editor.chain().focus().addRowAfter().run())}>+ Fila</TableBtn>
      <TableBtn onClick={act(() => editor.chain().focus().addColumnAfter().run())}>+ Columna</TableBtn>
      <span className="mx-0.5 h-4 w-px bg-line" />
      <TableBtn onClick={act(() => editor.chain().focus().deleteRow().run())}>− Fila</TableBtn>
      <TableBtn onClick={act(() => editor.chain().focus().deleteColumn().run())}>− Columna</TableBtn>
      <span className="mx-0.5 h-4 w-px bg-line" />
      <button
        type="button"
        title="Eliminar tabla"
        aria-label="Eliminar tabla"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => editor.chain().focus().deleteTable().run()}
        className="flex size-8 items-center justify-center rounded-md text-danger hover:bg-danger-soft"
      >
        <Trash2 className="size-4" />
      </button>
    </BubbleMenu>
  )
}

function TableBtn({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onClick} className="h-8 rounded-md px-2.5 whitespace-nowrap hover:bg-sunken hover:text-ink">
      {children}
    </button>
  )
}

/* ─── Barra al seleccionar texto (computador) ─────────────── */

function SelectionBar({ editor, accent, hidden, onMakeTask }: { editor: Editor; accent: string; hidden: { current: boolean }; onMakeTask?: (text: string) => void }) {
  const [mode, setMode] = useState<'main' | 'color' | 'link'>('main')
  const [url, setUrl] = useState('')
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      code: e.isActive('code'),
      link: e.isActive('link'),
      highlight: e.isActive('highlight'),
    }),
  })

  const subjectHighlight = `color-mix(in srgb, ${accent} 30%, white)`
  return (
    <BubbleMenu
      editor={editor}
      options={{ placement: 'top', offset: 8 }}
      pluginKey="seleccionMenu"
      shouldShow={({ editor: e, state }) => !hidden.current && !state.selection.empty && state.selection instanceof TextSelection && !e.isActive('codeBlock')}
      className="animate-pop z-50 flex items-center gap-0.5 rounded-lg border border-line bg-surface p-1 shadow-lg"
    >
      {mode === 'main' && (
        <>
          <BarButton icon={Bold} label="Negrita (Cmd+B)" on={s.bold} onClick={() => editor.chain().focus().toggleBold().run()} />
          <BarButton icon={Italic} label="Cursiva (Cmd+I)" on={s.italic} onClick={() => editor.chain().focus().toggleItalic().run()} />
          <BarButton icon={Underline} label="Subrayado (Cmd+U)" on={s.underline} onClick={() => editor.chain().focus().toggleUnderline().run()} />
          <BarButton icon={Strikethrough} label="Tachado" on={s.strike} onClick={() => editor.chain().focus().toggleStrike().run()} />
          <BarButton icon={Code} label="Código" on={s.code} onClick={() => editor.chain().focus().toggleCode().run()} />
          <span className="mx-0.5 h-5 w-px bg-line" />
          <BarButton
            icon={Link}
            label="Enlace (Cmd+K)"
            on={s.link}
            onClick={() => {
              setUrl(editor.getAttributes('link').href ?? '')
              setMode('link')
            }}
          />
          <BarButton icon={Highlighter} label="Resaltar" on={s.highlight} onClick={() => setMode('color')} />
          {onMakeTask && (
            <>
              <span className="mx-0.5 h-5 w-px bg-line" />
              <BarButton
                icon={CalendarPlus}
                label="Crear pendiente con este texto"
                onClick={() => {
                  const { from, to } = editor.state.selection
                  onMakeTask(editor.state.doc.textBetween(from, to, ' ').trim())
                }}
              />
            </>
          )}
        </>
      )}
      {mode === 'color' && (
        <div className="flex items-center gap-1 px-1">
          {[{ name: 'Color de la materia', color: subjectHighlight }, ...HIGHLIGHTS].map((h) => (
            <button
              key={h.name}
              type="button"
              title={h.name}
              aria-label={h.name}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                editor.chain().focus().setHighlight({ color: h.color }).run()
                setMode('main')
              }}
              className="size-6 rounded-full ring-1 ring-black/10 transition-transform hover:scale-110"
              style={{ background: h.color }}
            />
          ))}
          <BarButton
            icon={X}
            label="Quitar resaltado"
            onClick={() => {
              editor.chain().focus().unsetHighlight().run()
              setMode('main')
            }}
          />
        </div>
      )}
      {mode === 'link' && (
        <form
          className="flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault()
            const href = url.trim()
            if (href) editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
            else editor.chain().focus().extendMarkRange('link').unsetLink().run()
            setMode('main')
          }}
        >
          <input
            autoFocus
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setMode('main')}
            placeholder="Pega el enlace"
            className="h-8 w-56 rounded-md bg-bg px-2.5 text-sm outline-none"
          />
          <BarButton icon={Check} label="Guardar enlace" type="submit" />
        </form>
      )}
    </BubbleMenu>
  )
}

function BarButton({ icon: Icon, label, on, onClick, type = 'button' }: { icon: LucideIcon; label: string; on?: boolean; onClick?: () => void; type?: 'button' | 'submit' }) {
  return (
    <button
      type={type}
      title={label}
      aria-label={label}
      aria-pressed={on}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`flex size-8 items-center justify-center rounded-md ${on ? 'bg-mint-soft text-brand' : 'text-ink-2 hover:bg-sunken hover:text-ink'}`}
    >
      <Icon className="size-[17px]" strokeWidth={2} />
    </button>
  )
}

/* ─── Barra encima del teclado (celular y tablet) ─────────── */

function useKeyboardOffset() {
  const [offset, setOffset] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => setOffset(Math.max(0, window.innerHeight - vv.height - vv.offsetTop))
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])
  return offset
}

/** Bloques que se muestran en el celular (los más útiles; el resto sigue con "/") */
const PHONE_BLOCKS: [key: string, short: string][] = [
  ['h1', 'Título'],
  ['h2', 'Subtítulo'],
  ['lista', 'Lista'],
  ['checklist', 'Checklist'],
  ['numerada', 'Numerada'],
  ['recuadro', 'Recuadro'],
  ['separador', 'Separador'],
  ['pendiente', 'Pendiente'],
  ['foto', 'Foto'],
  ['tabla', 'Tabla'],
  ['formula', 'Fórmula'],
  ['dibujo', 'Dibujo'],
]

function KeyboardBar({ editor, accent, blocks }: { editor: Editor; accent: string; blocks: BlockType[] }) {
  const [focused, setFocused] = useState(false)
  const [picker, setPicker] = useState(false)
  const offset = useKeyboardOffset()
  const bar = useRef<HTMLDivElement>(null)
  // Que la línea donde escribes nunca quede tapada por la barra (ni por el panel de bloques)
  useEffect(() => {
    if (!focused) return
    const id = requestAnimationFrame(() => {
      const top = bar.current?.getBoundingClientRect().top
      if (top == null) return
      try {
        const caret = editor.view.coordsAtPos(editor.state.selection.head)
        const hidden = caret.bottom + 16 - top
        if (hidden > 0) window.scrollBy({ top: hidden, behavior: 'smooth' })
      } catch {
        /* el cursor no está en pantalla */
      }
    })
    return () => cancelAnimationFrame(id)
  }, [picker, focused, offset, editor])
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      highlight: e.isActive('highlight'),
      task: e.isActive('taskList'),
      bullet: e.isActive('bulletList'),
      inList: e.isActive('listItem') || e.isActive('taskItem'),
    }),
  })

  useEffect(() => {
    let t: number | undefined
    const on = () => {
      clearTimeout(t)
      setFocused(true)
    }
    const off = () => {
      t = window.setTimeout(() => {
        setFocused(false)
        setPicker(false)
      }, 150)
    }
    editor.on('focus', on)
    editor.on('blur', off)
    return () => {
      clearTimeout(t)
      editor.off('focus', on)
      editor.off('blur', off)
    }
  }, [editor])

  const listItem = editor.isActive('taskItem') ? 'taskItem' : 'listItem'
  /** Agrega un bloque: si la línea está vacía la convierte; si no, crea uno debajo */
  const addBlock = (b: BlockType) => {
    const { $from } = editor.state.selection
    const empty = $from.parent.type.name === 'paragraph' && $from.parent.content.size === 0 && $from.depth === 1
    // Estos no cambian la línea: abren algo o se insertan ahí mismo
    if (['foto', 'formula', 'pendiente', 'dibujo', 'tabla'].includes(b.key)) return b.apply(editor)
    if (!empty) {
      const at = $from.after(1)
      editor.chain().focus().insertContentAt(at, { type: 'paragraph' }).setTextSelection(at + 1).run()
    }
    b.apply(editor)
  }

  return (
    <>
      {focused &&
        createPortal(
          <div
            ref={bar}
            className="fixed inset-x-0 z-40 border-t border-line bg-surface/95 backdrop-blur-xl"
            style={{ bottom: offset, paddingBottom: offset ? 0 : 'env(safe-area-inset-bottom)' }}
          >
            {picker && (
              <div className="animate-fade grid max-h-[40dvh] grid-cols-4 gap-1 overflow-y-auto border-b border-line px-2 pt-2 pb-2">
                {PHONE_BLOCKS.map(([key, short]) => {
                  const b = blocks.find((x) => x.key === key)
                  if (!b) return null
                  const Icon = b.icon
                  return (
                    <button
                      key={key}
                      type="button"
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setPicker(false)
                        addBlock(b)
                      }}
                      className="flex h-[58px] flex-col items-center justify-center gap-1 rounded-[12px] bg-bg text-ink-2 active:bg-sunken"
                    >
                      <Icon className="size-[19px]" strokeWidth={1.9} aria-hidden />
                      <span className="text-[11.5px] leading-none font-medium">{short}</span>
                    </button>
                  )
                })}
              </div>
            )}
            <div className="flex items-center gap-0.5 overflow-x-auto px-1.5 py-1 [scrollbar-width:none]">
              <KeyButton icon={picker ? X : Plus} label={picker ? 'Cerrar bloques' : 'Agregar bloque'} strong onClick={() => setPicker((p) => !p)} />
              <span className="mx-0.5 h-6 w-px shrink-0 bg-line" />
              <KeyButton icon={ListChecks} label="Checklist" on={s.task} onClick={() => editor.chain().focus().toggleTaskList().run()} />
              <KeyButton icon={ListIcon} label="Lista" on={s.bullet} onClick={() => editor.chain().focus().toggleBulletList().run()} />
              <KeyButton icon={Bold} label="Negrita" on={s.bold} onClick={() => editor.chain().focus().toggleBold().run()} />
              <KeyButton
                icon={Highlighter}
                label="Resaltar"
                on={s.highlight}
                onClick={() =>
                  s.highlight
                    ? editor.chain().focus().unsetHighlight().run()
                    : editor.chain().focus().setHighlight({ color: `color-mix(in srgb, ${accent} 30%, white)` }).run()
                }
              />
              <KeyButton icon={ListIndentDecrease} label="Menos sangría" disabled={!s.inList} onClick={() => editor.chain().focus().liftListItem(listItem).run()} />
              <KeyButton icon={ListIndentIncrease} label="Más sangría" disabled={!s.inList} onClick={() => editor.chain().focus().sinkListItem(listItem).run()} />
              <KeyButton icon={Undo2} label="Deshacer" onClick={() => editor.chain().focus().undo().run()} />
              <span className="flex-1" />
              <KeyButton icon={KeyboardOff} label="Ocultar teclado" onClick={() => editor.commands.blur()} />
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

function KeyButton({ icon: Icon, label, on, strong, disabled, onClick }: { icon: LucideIcon; label: string; on?: boolean; strong?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      disabled={disabled}
      onPointerDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`flex h-10 w-[34px] shrink-0 items-center justify-center rounded-[10px] disabled:opacity-30 ${
        strong ? 'bg-brand text-white' : on ? 'bg-mint-soft text-brand' : 'text-ink-2 active:bg-sunken'
      }`}
    >
      <Icon className="size-[19px]" strokeWidth={2} />
    </button>
  )
}
