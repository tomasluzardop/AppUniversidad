import { Extension, Node, mergeAttributes, type Editor, type Range } from '@tiptap/react'
import Suggestion, { type SuggestionKeyDownProps, type SuggestionProps } from '@tiptap/suggestion'
import {
  Heading1,
  Heading2,
  Heading3,
  List,
  ListChecks,
  ListCollapse,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  SquareCode,
  StickyNote,
  type LucideIcon,
} from 'lucide-react'

/* ─── Recuadro (callout) ──────────────────────────────────── */

export const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,
  parseHTML: () => [{ tag: 'div[data-callout]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-callout': '' }), 0],
})

/* ─── Tipos de bloque ─────────────────────────────────────── */

export interface BlockType {
  key: string
  label: string
  hint: string
  icon: LucideIcon
  /** Atajo escribiendo, para mostrarlo en el menú */
  shortcut?: string
  keywords: string
  /** Convierte el bloque donde está el cursor */
  apply: (editor: Editor) => void
  isActive?: (editor: Editor) => boolean
}

export const BLOCKS: BlockType[] = [
  {
    key: 'texto',
    label: 'Texto',
    hint: 'Un párrafo normal',
    icon: Pilcrow,
    keywords: 'texto parrafo normal',
    apply: (e) => e.chain().focus().clearNodes().run(),
    isActive: (e) => e.isActive('paragraph') && !e.isActive('bulletList') && !e.isActive('orderedList') && !e.isActive('taskList') && !e.isActive('blockquote') && !e.isActive('callout'),
  },
  {
    key: 'h1',
    label: 'Título 1',
    hint: 'Título grande de sección',
    icon: Heading1,
    shortcut: '#',
    keywords: 'titulo 1 h1 encabezado grande',
    apply: (e) => e.chain().focus().clearNodes().setHeading({ level: 1 }).run(),
    isActive: (e) => e.isActive('heading', { level: 1 }),
  },
  {
    key: 'h2',
    label: 'Título 2',
    hint: 'Título mediano',
    icon: Heading2,
    shortcut: '##',
    keywords: 'titulo 2 h2 subtitulo encabezado',
    apply: (e) => e.chain().focus().clearNodes().setHeading({ level: 2 }).run(),
    isActive: (e) => e.isActive('heading', { level: 2 }),
  },
  {
    key: 'h3',
    label: 'Título 3',
    hint: 'Título pequeño',
    icon: Heading3,
    shortcut: '###',
    keywords: 'titulo 3 h3 encabezado',
    apply: (e) => e.chain().focus().clearNodes().setHeading({ level: 3 }).run(),
    isActive: (e) => e.isActive('heading', { level: 3 }),
  },
  {
    key: 'lista',
    label: 'Lista',
    hint: 'Lista con viñetas',
    icon: List,
    shortcut: '-',
    keywords: 'lista viñetas puntos bullet',
    apply: (e) => e.chain().focus().clearNodes().toggleBulletList().run(),
    isActive: (e) => e.isActive('bulletList'),
  },
  {
    key: 'numerada',
    label: 'Lista numerada',
    hint: 'Pasos o puntos en orden',
    icon: ListOrdered,
    shortcut: '1.',
    keywords: 'lista numerada numeros orden pasos',
    apply: (e) => e.chain().focus().clearNodes().toggleOrderedList().run(),
    isActive: (e) => e.isActive('orderedList'),
  },
  {
    key: 'checklist',
    label: 'Checklist',
    hint: 'Cosas por hacer con chulito',
    icon: ListChecks,
    shortcut: '[]',
    keywords: 'checklist tareas chulito pendientes casillas to do',
    apply: (e) => e.chain().focus().clearNodes().toggleTaskList().run(),
    isActive: (e) => e.isActive('taskList'),
  },
  {
    key: 'desplegable',
    label: 'Desplegable',
    hint: 'Esconde contenido bajo un título',
    icon: ListCollapse,
    keywords: 'desplegable toggle esconder abrir cerrar',
    // Se crea abierto, con el texto de la línea como título (igual que en Notion)
    apply: (e) => {
      const { $from } = e.state.selection
      const start = $from.before($from.depth)
      const end = $from.after($from.depth)
      const text = $from.parent.textContent
      e.chain()
        .focus()
        .insertContentAt(
          { from: start, to: end },
          {
            type: 'details',
            attrs: { open: true },
            content: [
              { type: 'detailsSummary', content: text ? [{ type: 'text', text }] : [] },
              { type: 'detailsContent', content: [{ type: 'paragraph' }] },
            ],
          },
        )
        .setTextSelection(start + 2 + text.length)
        .run()
    },
    isActive: (e) => e.isActive('details'),
  },
  {
    key: 'cita',
    label: 'Cita',
    hint: 'Una frase o definición destacada',
    icon: Quote,
    shortcut: '>',
    keywords: 'cita frase definicion quote',
    apply: (e) => e.chain().focus().clearNodes().toggleBlockquote().run(),
    isActive: (e) => e.isActive('blockquote'),
  },
  {
    key: 'recuadro',
    label: 'Recuadro',
    hint: 'Una nota importante en un recuadro',
    icon: StickyNote,
    keywords: 'recuadro nota importante callout destacar',
    apply: (e) => e.chain().focus().clearNodes().toggleWrap('callout').run(),
    isActive: (e) => e.isActive('callout'),
  },
  {
    key: 'codigo',
    label: 'Código',
    hint: 'Código de programación',
    icon: SquareCode,
    shortcut: '```',
    keywords: 'codigo programacion code python',
    apply: (e) => e.chain().focus().clearNodes().toggleCodeBlock().run(),
    isActive: (e) => e.isActive('codeBlock'),
  },
  {
    key: 'separador',
    label: 'Separador',
    hint: 'Una línea para dividir',
    icon: Minus,
    shortcut: '---',
    keywords: 'separador linea divisor',
    apply: (e) => e.chain().focus().setHorizontalRule().run(),
  },
]

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function filterBlocks(query: string) {
  const q = norm(query.trim())
  if (!q) return BLOCKS
  return BLOCKS.filter((b) => norm(`${b.label} ${b.keywords}`).includes(q))
}

/** Bloque en el que está el cursor (para mostrarlo marcado en los menús) */
export const activeBlock = (editor: Editor) => [...BLOCKS].reverse().find((b) => b.isActive?.(editor))

/* ─── Menú "/" ─────────────────────────────────────────────── */

export interface SlashState {
  items: BlockType[]
  index: number
  rect: DOMRect | null
  pick: (b: BlockType) => void
}

type Listener = () => void
/** Estado del menú "/" compartido entre el editor y su ventanita en React */
export function createSlashStore() {
  let state: SlashState | null = null
  const listeners = new Set<Listener>()
  const set = (s: SlashState | null) => {
    state = s
    listeners.forEach((l) => l())
  }
  return {
    get: () => state,
    set,
    subscribe: (l: Listener) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
  }
}
export type SlashStore = ReturnType<typeof createSlashStore>

export function slashCommand(store: SlashStore) {
  return Extension.create({
    name: 'slashCommand',
    addProseMirrorPlugins() {
      const editor = this.editor
      let current: SuggestionProps<BlockType, BlockType> | null = null
      const publish = (index = 0) => {
        if (!current) return store.set(null)
        const p = current
        store.set({
          items: p.items,
          index: Math.min(index, Math.max(0, p.items.length - 1)),
          rect: p.clientRect?.() ?? null,
          pick: (b) => p.command(b),
        })
      }
      return [
        Suggestion<BlockType, BlockType>({
          editor,
          char: '/',
          startOfLine: false,
          allowSpaces: false,
          items: ({ query }) => filterBlocks(query),
          command: ({ editor: e, range, props }: { editor: Editor; range: Range; props: BlockType }) => {
            e.chain().focus().deleteRange(range).run()
            props.apply(e)
          },
          render: () => ({
            onStart: (p) => {
              current = p
              publish(0)
            },
            onUpdate: (p) => {
              current = p
              publish(0)
            },
            onExit: () => {
              current = null
              store.set(null)
            },
            onKeyDown: ({ event }: SuggestionKeyDownProps) => {
              const s = store.get()
              if (!s || !current) return false
              if (event.key === 'Escape') {
                current = null
                store.set(null)
                return true
              }
              if (!s.items.length) return false
              if (event.key === 'ArrowDown') {
                store.set({ ...s, index: (s.index + 1) % s.items.length })
                return true
              }
              if (event.key === 'ArrowUp') {
                store.set({ ...s, index: (s.index - 1 + s.items.length) % s.items.length })
                return true
              }
              if (event.key === 'Enter' || event.key === 'Tab') {
                s.pick(s.items[s.index])
                return true
              }
              return false
            },
          }),
        }),
      ]
    },
  })
}
