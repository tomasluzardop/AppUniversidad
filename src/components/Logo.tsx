/**
 * Marca de Campus: un arco (la puerta del campus) en menta sobre verde profundo,
 * con un punto dorado arriba.
 */
export function LogoMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8.5" fill="#20483F" />
      <path
        fillRule="evenodd"
        fill="#55B99B"
        d="M9.6 24.3V16a6.4 6.4 0 0 1 12.8 0v8.3zM12.8 24.3V16a3.2 3.2 0 0 1 6.4 0v8.3z"
      />
      <circle cx="16" cy="6.6" r="1.35" fill="#E8B967" />
    </svg>
  )
}

export function Logo({ className = '', size = 'md' }: { className?: string; size?: 'md' | 'lg' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark className={size === 'lg' ? 'size-10' : 'size-8'} />
      <span className={`font-semibold tracking-[-0.035em] text-brand ${size === 'lg' ? 'text-[26px]' : 'text-[19px]'}`}>campus</span>
    </span>
  )
}
