import { useMemo, useState } from "react"
import { FileCode } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import type { AnalysisRunDetails, RunFinding, RunSymbol } from "@/api/projects"
import { formatFindingType } from "@/utils/format"

const SYMBOLS_PAGE_SIZE = 100

function formatMetricsCompact(metrics: Record<string, number>): string {
  const entries = Object.entries(metrics)
  if (entries.length === 0) return "—"
  return entries.map(([k, v]) => `${v} ${k}`).join(" · ")
}

interface FindingsTabProps {
  findings: RunFinding[]
  severityFilter: string
  onSeverityChange: (severity: string) => void
}

export function FindingsTab({
  findings,
  severityFilter,
  onSeverityChange,
}: FindingsTabProps) {
  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
        {["all", "high", "medium", "low"].map((sev) => (
          <button
            key={sev}
            type="button"
            onClick={() => onSeverityChange(sev)}
            className={`cursor-pointer border px-2.5 py-1 text-xs capitalize transition-colors ${
              severityFilter === sev
                ? "border-accent/40 bg-accent-soft font-medium text-accent"
                : "border-hairline bg-surface-white text-ink hover:border-ink hover:bg-row-hover"
            }`}
          >
            {sev}
          </button>
        ))}
      </div>

      {findings.length === 0 ? (
        <div className="border-t border-hairline p-12 text-center">
          <p className="font-mono text-xs text-muted-foreground">
            No findings match the current filters.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-hairline border-t border-ink">
          {findings.map((finding) => (
            <div
              key={finding.finding_id}
              className="p-4 transition-colors hover:bg-row-hover"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`border px-1.5 py-0.5 font-mono text-xs font-medium capitalize ${
                    finding.severity === "high"
                      ? "border-destructive/30 bg-danger-soft text-destructive"
                      : finding.severity === "medium"
                        ? "border-warning/30 bg-warning-soft text-warning"
                        : "border-hairline bg-surface-container text-muted-foreground"
                  }`}
                >
                  {finding.severity}
                </span>
                <span className="border border-hairline bg-surface-container-low px-1.5 py-0.5 font-mono text-xs text-ink">
                  {formatFindingType(finding.type)}
                </span>
                {finding.certainty !== "certain" && (
                  <span className="font-mono text-xs text-muted-foreground capitalize">
                    {finding.certainty}
                  </span>
                )}
              </div>

              <p className="mt-2.5 font-sans text-sm font-medium text-ink">
                {finding.description}
              </p>

              {finding.symbols.length > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pt-0.5">
                  {finding.symbols.map((symKey) => (
                    <span
                      key={symKey}
                      className="max-w-full border border-hairline bg-paper px-1.5 py-0.5 font-mono text-xs break-all text-ink"
                    >
                      {symKey}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

interface ModulesTabProps {
  files: AnalysisRunDetails["files"]
  symbols: RunSymbol[]
}

export function ModulesTab({ files, symbols }: ModulesTabProps) {
  const statsByPath = useMemo(() => {
    const map = new Map<string, { lines: number; symbols: number }>()
    for (const sym of symbols) {
      if (!sym.file) continue
      const entry = map.get(sym.file) ?? { lines: 0, symbols: 0 }
      entry.symbols += 1
      if (sym.kind === "module" && sym.metrics?.lines) {
        entry.lines = sym.metrics.lines
      }
      map.set(sym.file, entry)
    }
    return map
  }, [symbols])

  if (files.length === 0) {
    return (
      <div className="mt-6 border-t border-hairline p-12 text-center">
        <p className="font-mono text-xs text-muted-foreground">
          No modules match the current filter.
        </p>
      </div>
    )
  }

  return (
    <div className="mt-6 overflow-x-auto">
      <div className="grid min-w-[600px] grid-cols-12 gap-4 border-b border-ink px-2 py-2.5 text-xs font-medium text-muted-foreground">
        <div className="col-span-6">File path</div>
        <div className="col-span-2 text-right">Lines</div>
        <div className="col-span-2 text-right">Symbols</div>
        <div className="col-span-2 text-right">Language</div>
      </div>

      <div className="divide-y divide-hairline">
        {files.map((file) => {
          const stats = statsByPath.get(file.path)
          return (
            <div
              key={file.file_id}
              title={
                file.content_hash ? `SHA-256: ${file.content_hash}` : undefined
              }
              className="grid min-w-[600px] grid-cols-12 items-center gap-4 px-2 py-3 text-xs hover:bg-row-hover"
            >
              <div className="col-span-6 flex min-w-0 items-center gap-2">
                <FileCode className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 font-mono text-xs break-all text-ink">
                  {file.path}
                </span>
              </div>
              <div className="col-span-2 text-right font-mono text-xs text-muted-foreground tabular-nums">
                {stats && stats.lines > 0 ? stats.lines.toLocaleString() : "—"}
              </div>
              <div className="col-span-2 text-right font-mono text-xs text-muted-foreground tabular-nums">
                {stats ? stats.symbols : 0}
              </div>
              <div className="col-span-2 text-right font-mono text-xs text-muted-foreground">
                {file.language}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

interface SymbolsTabProps {
  symbols: RunSymbol[]
  symbolKindFilter: string
  onKindChange: (kind: string) => void
}

export function SymbolsTab({
  symbols,
  symbolKindFilter,
  onKindChange,
}: SymbolsTabProps) {
  const [visibleCount, setVisibleCount] = useState(SYMBOLS_PAGE_SIZE)
  const visibleSymbols = symbols.slice(0, visibleCount)
  const remaining = symbols.length - visibleSymbols.length

  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          {["all", "function", "class", "method", "module"].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                onKindChange(k)
                setVisibleCount(SYMBOLS_PAGE_SIZE)
              }}
              className={`cursor-pointer border px-2.5 py-1 text-xs capitalize transition-colors ${
                symbolKindFilter === k
                  ? "border-accent/40 bg-accent-soft font-medium text-accent"
                  : "border-hairline bg-surface-white text-ink hover:border-ink hover:bg-row-hover"
              }`}
            >
              {k}
            </button>
          ))}
        </div>

        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          Showing {visibleSymbols.length} of {symbols.length}
        </span>
      </div>

      {symbols.length === 0 ? (
        <div className="border-t border-hairline p-12 text-center">
          <p className="font-mono text-xs text-muted-foreground">
            No symbols match the current filters.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div className="grid min-w-[640px] grid-cols-12 gap-4 border-b border-ink px-2 py-2.5 text-xs font-medium text-muted-foreground">
            <div className="col-span-5">Symbol</div>
            <div className="col-span-2">Kind</div>
            <div className="col-span-3">Parent</div>
            <div className="col-span-2 text-right">Metrics</div>
          </div>

          <div className="divide-y divide-hairline">
            {visibleSymbols.map((sym) => (
              <div
                key={sym.stable_key}
                className="grid min-w-[640px] grid-cols-12 items-center gap-4 px-2 py-3 text-xs hover:bg-row-hover"
              >
                <div className="col-span-5 flex min-w-0 flex-col">
                  <span className="font-mono text-xs font-medium break-all text-ink">
                    {sym.name}
                  </span>
                  <span className="font-mono text-xs break-all text-muted-foreground">
                    {sym.stable_key}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="border border-hairline bg-surface-container-low px-1.5 py-0.5 font-mono text-xs text-ink">
                    {sym.kind}
                  </span>
                </div>
                <div className="col-span-3 truncate font-mono text-xs text-muted-foreground">
                  {sym.parent_key || "—"}
                </div>
                <div className="col-span-2 text-right font-mono text-xs text-muted-foreground tabular-nums">
                  {formatMetricsCompact(sym.metrics)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {remaining > 0 && (
        <div className="flex justify-center border-t border-hairline pt-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setVisibleCount((prev) => prev + SYMBOLS_PAGE_SIZE)}
          >
            Show {Math.min(SYMBOLS_PAGE_SIZE, remaining)} more ({remaining}{" "}
            remaining)
          </Button>
        </div>
      )}
    </div>
  )
}
