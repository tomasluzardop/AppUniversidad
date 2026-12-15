import { supabase } from './supabase'
import type { NewRow, Table, TableTypes } from './types'

/**
 * Capa de datos. La app habla siempre con `db`, sin saber si detrás
 * está Supabase (en la nube) o el modo demo (guardado en este navegador).
 */
export interface Db {
  list<T extends Table>(table: T, match?: Partial<TableTypes[T]>): Promise<TableTypes[T][]>
  insert<T extends Table>(table: T, values: NewRow<T>): Promise<TableTypes[T]>
  update<T extends Table>(table: T, id: string, values: Partial<NewRow<T>>): Promise<TableTypes[T]>
  remove(table: Table, id: string): Promise<void>
}

// ─── Supabase ────────────────────────────────────────────────

/**
 * Si la base de datos todavía no tiene una columna nueva (p. ej. falta correr
 * una migración), se guarda sin ese campo en vez de fallar todo.
 */
async function withoutMissingColumns<R>(
  values: object,
  run: (v: object) => PromiseLike<{ data: R | null; error: { code?: string; message: string } | null }>,
): Promise<never> {
  let v: Record<string, unknown> = { ...values }
  for (let tries = 0; tries < 3; tries++) {
    const { data, error } = await run(v)
    if (!error) return data as never
    const missing = error.code === 'PGRST204' && /'(\w+)' column/.exec(error.message)?.[1]
    if (!missing || !(missing in v)) throw new Error(error.message)
    const { [missing]: _, ...rest } = v
    v = rest
  }
  throw new Error('No se pudo guardar.')
}
function supabaseDb(): Db {
  const sb = supabase!
  return {
    async list(table, match) {
      let q = sb.from(table).select('*')
      for (const [k, v] of Object.entries(match ?? {})) q = q.eq(k, v as never)
      const { data, error } = await q
      if (error) throw new Error(error.message)
      return data as never
    },
    async insert(table, values) {
      return withoutMissingColumns(values, async (v) => sb.from(table).insert(v as never).select().single())
    },
    async update(table, id, values) {
      return withoutMissingColumns(values, async (v) => sb.from(table).update(v as never).eq('id', id).select().single())
    },
    async remove(table, id) {
      const { error } = await sb.from(table).delete().eq('id', id)
      if (error) throw new Error(error.message)
    },
  }
}

// ─── Modo demo (localStorage) ────────────────────────────────
type AnyRow = { id: string } & Record<string, unknown>

// Borrado en cascada, igual que en la base de datos real
const children: Partial<Record<Table, { table: Table; fk: string }[]>> = {
  semesters: [{ table: 'subjects', fk: 'semester_id' }],
  subjects: [
    { table: 'class_sessions', fk: 'subject_id' },
    { table: 'tasks', fk: 'subject_id' },
    { table: 'pages', fk: 'subject_id' },
  ],
}

function read(table: Table): AnyRow[] {
  try {
    return JSON.parse(localStorage.getItem(`demo:${table}`) ?? '[]')
  } catch {
    return []
  }
}
function write(table: Table, rows: AnyRow[]) {
  localStorage.setItem(`demo:${table}`, JSON.stringify(rows))
}
function newId() {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

function localDb(): Db {
  const removeCascade = (table: Table, id: string) => {
    for (const child of children[table] ?? []) {
      for (const r of read(child.table).filter((r) => r[child.fk] === id)) removeCascade(child.table, r.id)
    }
    write(table, read(table).filter((r) => r.id !== id))
  }
  return {
    async list(table, match) {
      const entries = Object.entries(match ?? {})
      return read(table).filter((r) => entries.every(([k, v]) => r[k] === v)) as never
    },
    async insert(table, values) {
      const row: AnyRow = { ...values, id: newId(), user_id: 'demo', created_at: new Date().toISOString() }
      write(table, [...read(table), row])
      return row as never
    },
    async update(table, id, values) {
      const rows = read(table)
      const i = rows.findIndex((r) => r.id === id)
      if (i < 0) throw new Error('No se encontró el registro')
      rows[i] = { ...rows[i], ...values }
      write(table, rows)
      return rows[i] as never
    },
    async remove(table, id) {
      removeCascade(table, id)
    },
  }
}

export const db: Db = supabase ? supabaseDb() : localDb()
