import { isLocalMode } from "@/config/mode"

export function PrivacyStrip() {
  const local = isLocalMode()
  return (
    <section
      id="privacy-bar"
      className="border-y border-hairline bg-surface-container-low"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3.5 md:px-8">
        <p className="inline-flex items-center gap-2.5 font-mono text-xs text-ink">
          <span className="size-1.5 shrink-0 bg-gold" aria-hidden="true" />
          <span>
            {local
              ? "local mode · SQLite storage · source code never leaves your machine"
              : "cloud mode · local offline mode available · static AST only"}
          </span>
        </p>
        <span className="font-mono text-xs text-muted-foreground">
          {local ? "no account required" : "per-account history"}
        </span>
      </div>
    </section>
  )
}
