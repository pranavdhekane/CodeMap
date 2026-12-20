interface LogoProps {
  className?: string
  inverted?: boolean
}

export function Logo({ className = "", inverted = false }: LogoProps) {
  return (
    <span className={`inline-flex items-center select-none ${className}`}>
      <span
        className={`font-serif text-[21px] font-medium tracking-[-0.02em] ${
          inverted ? "text-canvas-ink" : "text-ink"
        }`}
      >
        CodeMap<span className="text-accent">.</span>
      </span>
    </span>
  )
}
