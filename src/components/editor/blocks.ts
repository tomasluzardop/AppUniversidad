import { Extension, Node, mergeAttributes, type Editor, type Range } from '@tiptap/react'
import { PluginKey } from '@tiptap/pm/state'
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

export function filterBlocks(query: string, list: BlockType[] = BLOCKS) {
  const q = norm(query.trim())
  if (!q) return list
  // Primero los que empiezan con lo escrito (p. ej. "pend" → Pendiente antes que Checklist)
  const rank = (b: BlockType) => (norm(b.label).startsWith(q) ? 0 : 1)
  return list.filter((b) => norm(`${b.label} ${b.keywords}`).includes(q)).sort((x, y) => rank(x) - rank(y))
}

/** Bloque en el que está el cursor (para mostrarlo marcado en los menús) */
export const activeBlock = (editor: Editor) => [...BLOCKS].reverse().find((b) => b.isActive?.(editor))

/* ─── Menús que se abren escribiendo ("/" bloques, "@" páginas) ─── */

/** Opción de un menú flotante */
export interface MenuEntry {
  key: string
  label: string
  hint?: string
  icon?: LucideIcon
  /** Punto de color en vez de ícono (p. ej. la materia de una página) */
  color?: string
}

export interface MenuState {
  title: string
  empty: string
  items: MenuEntry[]
  index: number
  rect: DOMRect | null
  pick: (i: number) => void
}

type Listener = () => void
/** Estado de un menú flotante compartido entre el editor y su ventanita en React */
export function createMenuStore() {
  let state: MenuState | null = null
  const listeners = new Set<Listener>()
  const set = (s: MenuState | null) => {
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
export type MenuStore = ReturnType<typeof createMenuStore>

/** Crea un menú que se abre al escribir `char` (con flechas, Enter y Esc) */
function typedMenu<T extends MenuEntry>(opts: {
  name: string
  char: string
  title: string
  empty: string
  store: MenuStore
  items: (query: string) => T[]
  command: (editor: Editor, range: Range, item: T) => void
}) {
  const { store } = opts
  return Extension.create({
    name: opts.name,
    addProseMirrorPlugins() {
      const editor = this.editor
      let current: SuggestionProps<T, T> | null = null
      const publish = () => {
        if (!current) return store.set(null)
        const p = current
        store.set({
          title: opts.title,
          empty: opts.empty,
          items: p.items,
          index: 0,
          rect: p.clientRect?.() ?? null,
          pick: (i) => p.items[i] && p.command(p.items[i]),
        })
      }
      return [
        Suggestion<T, T>({
          editor,
          pluginKey: new PluginKey(opts.name),
          char: opts.char,
          startOfLine: false,
          allowSpaces: opts.char === '@',
          items: ({ query }) => opts.items(query),
          command: ({ editor: e, range, props }) => opts.command(e, range, props),
          render: () => ({
            onStart: (p) => {
              current = p
              publish()
            },
            onUpdate: (p) => {
              current = p
              publish()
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
                s.pick(s.index)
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

/** Menú "/" con todos los bloques */
export function slashCommand(store: MenuStore, blocks: () => BlockType[]) {
  return typedMenu<BlockType>({
    name: 'slashCommand',
    char: '/',
    title: 'Bloques',
    empty: 'No hay bloques con ese nombre',
    store,
    items: (q) => filterBlocks(q, blocks()),
    command: (e, range, b) => {
      e.chain().focus().deleteRange(range).run()
      b.apply(e)
    },
  })
}

/* ─── Enlace a otra página ("@") ─────────────────────────── */

export interface LinkablePage {
  id: string
  subjectId: string
  title: string
  subjectName: string
  color: string
}

export const PageLink = Node.create({
  name: 'pageLink',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({
    id: { default: null },
    subjectId: { default: null },
    title: { default: '' },
  }),
  parseHTML: () => [{ tag: 'a[data-page-link]' }],
  renderHTML: ({ node }) => [
    'a',
    { 'data-page-link': node.attrs.id, 'data-subject': node.attrs.subjectId, class: 'page-link', href: `/cuaderno/${node.attrs.subjectId}/${node.attrs.id}` },
    node.attrs.title || 'Sin título',
  ],
  renderText: ({ node }) => node.attrs.title || 'Sin título',
})

export function pageLinkMenu(store: MenuStore, pages: () => LinkablePage[]) {
  return typedMenu<MenuEntry & { page: LinkablePage }>({
    name: 'pageLinkMenu',
    char: '@',
    title: 'Enlazar una página',
    empty: 'No hay páginas con ese nombre',
    store,
    items: (q) => {
      const query = norm(q.trim())
      return pages()
        .filter((p) => !query || norm(`${p.title} ${p.subjectName}`).includes(query))
        .slice(0, 8)
        .map((p) => ({ key: p.id, label: p.title || 'Sin título', hint: p.subjectName, color: p.color, page: p }))
    },
    command: (e, range, item) => {
      e.chain()
        .focus()
        .insertContentAt(range, [
          { type: 'pageLink', attrs: { id: item.page.id, subjectId: item.page.subjectId, title: item.page.title } },
          { type: 'text', text: ' ' },
        ])
        .run()
    },
  })
}
