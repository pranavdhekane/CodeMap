interface LogoProps {
  className?: string
  showText?: boolean
  inverted?: boolean
}

export function Logo({
  className = "",
  showText = true,
  inverted = false,
}: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      {showText ? (
        <span
          className={`font-serif text-[21px] font-medium tracking-[-0.02em] ${
            inverted ? "text-canvas-ink" : "text-ink"
          }`}
        >
          CodeMap<span className="text-accent">.</span>
        </span>
      ) : (
        <span className="size-2.5 rounded-full bg-accent" aria-hidden="true" />
      )}
    </span>
  )
}
