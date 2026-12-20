interface SectionHeaderProps {
  indexLabel: string
  lightTitle: string
  boldTitle: string
  className?: string
  isInverted?: boolean
}

export function SectionHeader({
  indexLabel,
  lightTitle,
  boldTitle,
  className = "",
  isInverted = false,
}: SectionHeaderProps) {
  return (
    <div className={`mb-10 text-left ${className}`}>
      <p
        className={`mb-3 inline-flex items-center gap-2 font-mono text-xs ${
          isInverted ? "text-canvas-muted" : "text-muted-foreground"
        }`}
      >
        <span
          className={`size-1.5 ${isInverted ? "bg-canvas-gold" : "bg-gold"}`}
          aria-hidden="true"
        />
        <span>{indexLabel}</span>
      </p>
      <h2
        className={`font-sans text-3xl leading-[1.15] tracking-[-0.025em] md:text-[38px] ${
          isInverted ? "text-canvas-ink" : "text-ink"
        }`}
      >
        <span className="font-light">{lightTitle}</span>
        <span className="font-semibold">{boldTitle}</span>
      </h2>
    </div>
  )
}
