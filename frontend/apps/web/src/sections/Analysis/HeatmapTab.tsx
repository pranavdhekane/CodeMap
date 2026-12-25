import { useMemo, useState } from "react"
import type { RunSymbol } from "@/api/projects"
import { pluralize } from "@/utils/format"
import { summaryOf } from "./docModel"
import { shortName } from "./names"
import { isTestFile } from "./overviewModel"
import { EmptyRow, ShowMore } from "./parts"
import { symbolLocation } from "./runIndex"

/** One hue, more intense = more complex. Checked for contrast and colour blindness per theme. */
const LEVELS = [
  { upTo: 5, label: "1–5 simple", className: "bg-heat-1" },
  { upTo: 10, label: "6–10 fine", className: "bg-heat-2" },
  { upTo: 20, label: "11–20 hard to test", className: "bg-heat-3" },
  { upTo: Infinity, label: "21+ consider splitting", className: "bg-heat-4" },
]
const PAGE_SIZE = 40
const TOOLTIP_WIDTH = 288

const levelOf = (complexity: number) =>
  LEVELS.find((level) => complexity <= level.upTo)!

interface Tip {
  symbol: RunSymbol
  left: number
  top: number
}

/** Every function as a square, one row per file, coloured by its cyclomatic complexity. */
export function HeatmapTab({
  symbols,
  searchQuery,
  onOpenSymbol,
}: {
  symbols: RunSymbol[]
  searchQuery: string
  onOpenSymbol: (key: string) => void
}) {
  const [hasTests, setHasTests] = useState(false)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [tip, setTip] = useState<Tip | null>(null)

  const rows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    const byFile = new Map<string, RunSymbol[]>()
    for (const symbol of symbols) {
      if (!symbol.file || symbol.metrics.complexity === undefined) continue
      if (!hasTests && isTestFile(symbol.file)) continue
      if (
        query &&
        !symbol.stable_key.toLowerCase().includes(query) &&
        !symbol.file.toLowerCase().includes(query)
      ) {
        continue
      }
      const list = byFile.get(symbol.file)
      if (list) list.push(symbol)
      else byFile.set(symbol.file, [symbol])
    }
    return [...byFile]
      .map(([file, list]) => ({
        file,
        functions: list.sort(
          (a, b) => b.metrics.complexity - a.metrics.complexity
        ),
      }))
      .sort(
        (a, b) =>
          b.functions[0].metrics.complexity -
            a.functions[0].metrics.complexity || a.file.localeCompare(b.file)
      )
  }, [symbols, searchQuery, hasTests])

  const showTip = (symbol: RunSymbol, cell: HTMLElement) => {
    const chart = cell.closest<HTMLElement>("[data-heatmap]")!
    const box = chart.getBoundingClientRect()
    const at = cell.getBoundingClientRect()
    setTip({
      symbol,
      left: Math.max(
        0,
        Math.min(at.left - box.left, box.width - TOOLTIP_WIDTH)
      ),
      top: at.bottom - box.top + 6,
    })
  }

  return (
    <div className="mt-6 space-y-4">
      <p className="max-w-3xl text-sm text-muted-foreground">
        Each square is a function, each row a file. The stronger the colour, the
        more branches the function has and the harder it is to understand and
        test. The files with the most complex functions come first. Select a
        square to read about it. The same numbers are in the Symbols tab.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 text-sm">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="text-muted-foreground">Complexity:</span>
          {LEVELS.map((level) => (
            <span key={level.label} className="flex items-center gap-1.5">
              <span className={`size-3.5 ${level.className}`} />
              {level.label}
            </span>
          ))}
        </div>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={hasTests}
            onChange={(e) => setHasTests(e.target.checked)}
          />
          Include tests
        </label>
      </div>

      {rows.length === 0 ? (
        <EmptyRow>
          {searchQuery.trim()
            ? "No functions match your search."
            : "There are no functions with a complexity value in this run."}
        </EmptyRow>
      ) : (
        <div
          data-heatmap
          className="relative border-t border-ink"
          onMouseLeave={() => setTip(null)}
        >
          {rows.slice(0, visibleCount).map(({ file, functions }) => (
            <div
              key={file}
              className="grid gap-x-6 gap-y-2 border-b border-hairline py-3 md:grid-cols-[260px_minmax(0,1fr)] min-[1600px]:grid-cols-[320px_minmax(0,1fr)] min-[1920px]:grid-cols-[380px_minmax(0,1fr)]"
            >
              <div className="text-sm">
                <p className="break-all text-ink">{file}</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {pluralize(functions.length, "function")}, highest{" "}
                  {functions[0].metrics.complexity}
                </p>
              </div>
              <div className="flex flex-wrap content-start gap-0.5">
                {functions.map((symbol) => (
                  <button
                    key={symbol.stable_key}
                    type="button"
                    aria-label={`${symbol.stable_key}, complexity ${symbol.metrics.complexity}`}
                    onClick={() => onOpenSymbol(symbol.stable_key)}
                    onMouseEnter={(e) => showTip(symbol, e.currentTarget)}
                    onFocus={(e) => showTip(symbol, e.currentTarget)}
                    onBlur={() => setTip(null)}
                    className={`size-6 cursor-pointer outline-offset-1 hover:outline-2 hover:outline-ink focus-visible:outline-2 focus-visible:outline-ink ${levelOf(symbol.metrics.complexity).className}`}
                  />
                ))}
              </div>
            </div>
          ))}
          {tip && (
            <div
              className="pointer-events-none absolute z-10 border border-ink bg-surface-white px-3 py-2 text-xs text-muted-foreground"
              style={{ left: tip.left, top: tip.top, width: TOOLTIP_WIDTH }}
            >
              <p className="text-sm font-medium break-all text-ink">
                {shortName(tip.symbol.stable_key)}
              </p>
              <p className="text-ink">
                Complexity {tip.symbol.metrics.complexity} ·{" "}
                {pluralize(tip.symbol.metrics.lines ?? 0, "line")}
              </p>
              <p className="break-all">{symbolLocation(tip.symbol)}</p>
              <p className="mt-1 line-clamp-2">
                {summaryOf(tip.symbol).replaceAll("`", "")}
              </p>
            </div>
          )}
        </div>
      )}
      <ShowMore
        remaining={rows.length - visibleCount}
        pageSize={PAGE_SIZE}
        onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
      />
    </div>
  )
}
