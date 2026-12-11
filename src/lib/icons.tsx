import {
  Atom, BookOpen, Brain, Briefcase, Building2, Calculator, ChartLine, ChartPie, Clapperboard, Code, Compass, Cpu,
  Database, Dna, Feather, FlaskConical, Gavel, Globe, Handshake, HeartPulse, Landmark, Languages, Leaf, Lightbulb,
  Megaphone, Microscope, Music, Newspaper, Palette, PenTool, Rocket, Ruler, Scale, Sigma, Stethoscope, Telescope,
  TrendingUp, Users, Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { Subject } from './types'
import { tint } from './colors'

/** Colección de íconos para las materias. La clave es lo que se guarda en la base de datos. */
export const SUBJECT_ICONS: { key: string; label: string; icon: LucideIcon }[] = [
  { key: 'book', label: 'Libro', icon: BookOpen },
  { key: 'calculator', label: 'Calculadora', icon: Calculator },
  { key: 'sigma', label: 'Matemáticas', icon: Sigma },
  { key: 'ruler', label: 'Geometría', icon: Ruler },
  { key: 'chart-line', label: 'Gráfica', icon: ChartLine },
  { key: 'chart-pie', label: 'Estadística', icon: ChartPie },
  { key: 'trending', label: 'Finanzas', icon: TrendingUp },
  { key: 'wallet', label: 'Contabilidad', icon: Wallet },
  { key: 'briefcase', label: 'Negocios', icon: Briefcase },
  { key: 'megaphone', label: 'Mercadeo', icon: Megaphone },
  { key: 'handshake', label: 'Negociación', icon: Handshake },
  { key: 'users', label: 'Personas', icon: Users },
  { key: 'landmark', label: 'Economía', icon: Landmark },
  { key: 'scale', label: 'Derecho', icon: Scale },
  { key: 'gavel', label: 'Justicia', icon: Gavel },
  { key: 'globe', label: 'Mundo', icon: Globe },
  { key: 'languages', label: 'Idiomas', icon: Languages },
  { key: 'newspaper', label: 'Comunicación', icon: Newspaper },
  { key: 'feather', label: 'Escritura', icon: Feather },
  { key: 'brain', label: 'Psicología', icon: Brain },
  { key: 'lightbulb', label: 'Ideas', icon: Lightbulb },
  { key: 'code', label: 'Programación', icon: Code },
  { key: 'cpu', label: 'Sistemas', icon: Cpu },
  { key: 'database', label: 'Datos', icon: Database },
  { key: 'flask', label: 'Química', icon: FlaskConical },
  { key: 'atom', label: 'Física', icon: Atom },
  { key: 'dna', label: 'Biología', icon: Dna },
  { key: 'microscope', label: 'Laboratorio', icon: Microscope },
  { key: 'telescope', label: 'Astronomía', icon: Telescope },
  { key: 'leaf', label: 'Ambiente', icon: Leaf },
  { key: 'heart-pulse', label: 'Salud', icon: HeartPulse },
  { key: 'stethoscope', label: 'Medicina', icon: Stethoscope },
  { key: 'building', label: 'Arquitectura', icon: Building2 },
  { key: 'compass', label: 'Diseño', icon: Compass },
  { key: 'pen-tool', label: 'Dibujo', icon: PenTool },
  { key: 'palette', label: 'Arte', icon: Palette },
  { key: 'music', label: 'Música', icon: Music },
  { key: 'clapperboard', label: 'Cine', icon: Clapperboard },
  { key: 'rocket', label: 'Emprendimiento', icon: Rocket },
]

const byKey = new Map(SUBJECT_ICONS.map((i) => [i.key, i.icon]))

export function iconFor(key: string | null | undefined): LucideIcon {
  return (key && byKey.get(key)) || BookOpen
}

const SIZES = {
  sm: { box: 'size-7 rounded-[8px]', icon: 'size-[15px]' },
  md: { box: 'size-10 rounded-[11px]', icon: 'size-5' },
  lg: { box: 'size-12 rounded-[14px]', icon: 'size-6' },
  xl: { box: 'size-14 rounded-[16px]', icon: 'size-7' },
}

/** Ícono de la materia sobre un fondo suave de su color */
export function SubjectIcon({ subject, size = 'md', className = '' }: { subject: Pick<Subject, 'icon' | 'color'>; size?: keyof typeof SIZES; className?: string }) {
  const Icon = iconFor(subject.icon)
  const s = SIZES[size]
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${s.box} ${className}`}
      style={{ background: tint(subject.color).background, color: subject.color }}
      aria-hidden
    >
      <Icon className={s.icon} strokeWidth={1.9} />
    </span>
  )
}
