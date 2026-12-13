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
}: SectionHeaderProps) {
  return (
    <div className={`mb-8 text-left ${className}`}>
      <p className="mb-2 text-sm font-medium text-accent">
        {indexLabel.replace(/^\d+ \/ /, "")}
      </p>
      <h2 className="text-2xl leading-tight font-semibold tracking-tight text-ink md:text-3xl">
        {lightTitle}
        {boldTitle}
      </h2>
    </div>
  )
}
