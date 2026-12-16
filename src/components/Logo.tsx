/**
 * Marca de Lumo: una L que se abre como un libro, en blanco y menta sobre azul.
 */
export function LogoMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <rect width="100" height="100" rx="23" fill="#344D70" />
      <g transform="translate(50 50) scale(1.08) translate(-51.8 -49.4)">
        <path
          fill="#FFFFFF"
          d="M24.2 30 C24.2 24 29.5 20 38 19.5 C39 19.45 39.7 20.1 39.7 21.2 L39.7 49.8 C39.7 50.7 40.3 51.2 41.3 51.3 L49.5 51.9 C53.1 52.3 55.3 55 55.3 58.5 L55.3 72.5 C50 62.5 38 59.4 24.2 59.6 Z"
        />
        <path fill="#5FC9A7" d="M24.2 58.6 C38 58.4 50 61 55.4 71 L55.4 79.3 C50 72.5 38 69.3 27.8 68.6 C25.6 68.4 24.2 67.2 24.2 65 Z" />
        <path
          fill="#45AA8A"
          d="M55.3 79.3 L55.3 60 C59 54.5 68 51 78 50.4 C78.9 50.3 79.4 50.8 79.4 51.6 L79.4 61.5 C79.4 62.6 78.7 63.3 77.6 63.5 C66 65.5 59 70.5 55.3 79.3 Z"
        />
      </g>
    </svg>
  )
}

export function Logo({ className = '', size = 'md' }: { className?: string; size?: 'md' | 'lg' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark className={size === 'lg' ? 'size-10' : 'size-8'} />
      <span className={`font-bold tracking-[-0.03em] text-brand ${size === 'lg' ? 'text-[26px]' : 'text-[20px]'}`}>Lumo</span>
    </span>
  )
}
