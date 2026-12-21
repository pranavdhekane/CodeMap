import type { ReactNode } from "react"
import { Button } from "@workspace/ui/components/button"
import type { RunFinding } from "@/api/projects"

/** Small building blocks shared by the analysis tabs. */

export function Section({
  id,
  title,
  hint,
  children,
}: {
  id?: string
  title: string
  hint?: string
  children: ReactNode
}) {
  return (
    <section id={id} className="scroll-mt-20 border-t border-ink pt-5">
      <h2 className="font-sans text-xl font-medium tracking-[-0.02em] text-ink">
        {title}
      </h2>
      {hint && (
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{hint}</p>
      )}
      <div className="mt-4">{children}</div>
    </section>
  )
}

export function Tag({
  tone = "neutral",
  title,
  children,
}: {
  tone?: "neutral" | "accent" | "warning" | "danger"
  title?: string
  children: ReactNode
}) {
  const tones = {
    neutral: "border-hairline bg-surface-container-low text-ink",
    accent: "border-accent/40 bg-accent-soft text-accent",
    warning: "border-warning/30 bg-warning-soft text-warning",
    danger: "border-destructive/30 bg-danger-soft text-destructive",
  }
  return (
    <span
      title={title}
      className={`inline-block border px-1.5 py-0.5 font-mono text-xs ${tones[tone]}`}
    >
      {children}
    </span>
  )
}

export function SeverityTag({
  severity,
}: {
  severity: RunFinding["severity"]
}) {
  const tone = { high: "danger", medium: "warning", low: "neutral" } as const
  return (
    <Tag tone={tone[severity]}>
      <span className="font-medium capitalize">{severity}</span>
    </Tag>
  )
}

export function SymbolLink({
  symbolKey,
  label,
  onOpen,
}: {
  symbolKey: string
  label?: string
  onOpen: (key: string) => void
}) {
  const nameStart = symbolKey.lastIndexOf(".") + 1
  return (
    <button
      type="button"
      onClick={() => onOpen(symbolKey)}
      className="cursor-pointer text-left font-mono text-[13px] break-all text-ink underline decoration-hairline-strong underline-offset-2 transition-colors hover:text-accent hover:decoration-accent"
    >
      {label ?? (
        <>
          <span className="text-muted-foreground">
            {symbolKey.slice(0, nameStart)}
          </span>
          {symbolKey.slice(nameStart)}
        </>
      )}
    </button>
  )
}

export function FilterButtons<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap items-center gap-2 text-sm"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`cursor-pointer border px-2.5 py-1 transition-colors ${
            value === option.value
              ? "border-accent/40 bg-accent-soft font-medium text-accent"
              : "border-hairline bg-surface-white text-ink hover:border-ink hover:bg-row-hover"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function EmptyRow({ children }: { children: ReactNode }) {
  return (
    <div className="border-t border-hairline p-12 text-center">
      <p className="text-sm text-muted-foreground">{children}</p>
    </div>
  )
}

export function ShowMore({
  remaining,
  pageSize,
  onClick,
}: {
  remaining: number
  pageSize: number
  onClick: () => void
}) {
  if (remaining <= 0) return null
  return (
    <div className="flex justify-center border-t border-hairline pt-4">
      <Button variant="outline" size="sm" onClick={onClick}>
        Show {Math.min(pageSize, remaining)} more ({remaining} remaining)
      </Button>
    </div>
  )
}
