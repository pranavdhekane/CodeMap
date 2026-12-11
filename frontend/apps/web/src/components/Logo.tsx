interface LogoProps {
  className?: string
  showText?: boolean
}

export function Logo({ className = "", showText = true }: LogoProps) {
  return (
    <div
      className={`inline-flex items-center gap-2.5 select-none ${className}`}
    >
      <svg
        className="size-6 shrink-0 text-accent"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <circle cx="6" cy="6" r="3.5" />
        <circle cx="18" cy="18" r="3.5" />
        <path d="M8.5 8.5L15.5 15.5" />
      </svg>
      {showText && (
        <span className="font-sans text-lg font-semibold tracking-tight text-ink">
          CodeMap
        </span>
      )}
    </div>
  )
}
