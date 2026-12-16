/**
 * Colores para las materias. Tonos medios que armonizan con la paleta de Lumo.
 * En el horario se usan como fondo suave + borde + texto oscuro del mismo tono.
 */
export const SUBJECT_COLORS = [
  '#2f8f72', // verde
  '#3b7dd8', // azul
  '#7a5fd1', // violeta
  '#cf5c84', // rosa
  '#e07b39', // naranja
  '#c99a2e', // dorado
  '#2a9db0', // turquesa
  '#b4553f', // terracota
  '#6a8f3a', // oliva
  '#5d6b8c', // pizarra
]

export function nextColor(used: string[]) {
  return SUBJECT_COLORS.find((c) => !used.includes(c)) ?? SUBJECT_COLORS[used.length % SUBJECT_COLORS.length]
}

/** Estilos de un bloque de materia: fondo tenue, borde y texto del mismo tono */
export function tint(color: string) {
  return {
    background: `color-mix(in srgb, ${color} 13%, var(--color-surface))`,
    borderColor: `color-mix(in srgb, ${color} 30%, var(--color-surface))`,
    color: `color-mix(in srgb, ${color} 62%, var(--tint-ink))`,
    accent: color,
  }
}
