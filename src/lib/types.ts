export interface Semester {
  id: string
  user_id: string
  name: string
  start_date: string | null
  end_date: string | null
  is_current: boolean
  archived_at: string | null
  created_at: string
}

export interface Subject {
  id: string
  user_id: string
  semester_id: string
  name: string
  color: string
  /** Nombre del ícono (ver lib/icons.ts). null = ícono por defecto */
  icon: string | null
  professor: string | null
  room: string | null
  credits: number | null
  created_at: string
}

/** weekday: 1 = lunes … 7 = domingo. Horas en formato "HH:MM" o "HH:MM:SS". */
export interface ClassSession {
  id: string
  user_id: string
  subject_id: string
  weekday: number
  start_time: string
  end_time: string
  room: string | null
  created_at: string
}

export type TaskKind = 'examen' | 'quiz' | 'tarea'

/** Pendiente: examen, quiz o tarea de una materia */
export interface Task {
  id: string
  user_id: string
  subject_id: string
  title: string
  kind: TaskKind
  /** "YYYY-MM-DD" */
  due_date: string
  /** "HH:MM" o "HH:MM:SS"; null = sin hora */
  due_time: string | null
  /** Cuándo se marcó como hecho; null = pendiente */
  done_at: string | null
  created_at: string
}

/** Página del cuaderno de una materia */
export interface Page {
  id: string
  user_id: string
  subject_id: string
  kind: 'texto' | 'lapiz'
  title: string
  /** Documento del editor (JSON); null = página vacía */
  content: Record<string, unknown> | null
  /** Texto plano, para buscar */
  text: string
  /** Primeras líneas, para la lista */
  preview: string
  pinned: boolean
  created_at: string
  updated_at: string
}

export interface TableTypes {
  semesters: Semester
  subjects: Subject
  class_sessions: ClassSession
  tasks: Task
  pages: Page
}

export type Table = keyof TableTypes

/** Campos que pone la base de datos automáticamente */
export type NewRow<T extends Table> = Omit<TableTypes[T], 'id' | 'user_id' | 'created_at'>
