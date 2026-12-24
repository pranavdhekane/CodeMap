import { useMemo, useState } from "react"
import type { RunSymbol } from "@/api/projects"
import { EmptyRow, FilterButtons, ShowMore, SymbolLink, Tag } from "./parts"
import { symbolLocation } from "./runIndex"
import { DocText } from "./SymbolDoc"
import { summaryOf } from "./docModel"
import { ENTRY_TAGS } from "./symbolFacts"

const PAGE_SIZE = 100

const KIND_OPTIONS = [
  { value: "all", label: "All" },
  { value: "function", label: "Functions" },
  { value: "method", label: "Methods" },
  { value: "class", label: "Classes" },
  { value: "module", label: "Modules" },
] as const

const COLUMNS = [
  { metric: "lines", label: "Lines", hint: "Lines of code" },
  {
    metric: "complexity",
    label: "Complexity",
    hint: "Cyclomatic complexity: 1 + decision points. Above 10 is hard to test.",
  },
  { metric: "fan_in", label: "Used by", hint: "Direct callers or importers" },
  { metric: "fan_out", label: "Uses", hint: "Direct callees or imports" },
  {
    metric: "blast_radius",
    label: "Can affect",
    hint: "Everything that reaches this directly or indirectly, so a change could affect it",
  },
] as const

type Kind = (typeof KIND_OPTIONS)[number]["value"]
type SortKey = "source" | (typeof COLUMNS)[number]["metric"]

export function SymbolsTab({
  symbols,
  searchQuery,
  onOpenSymbol,
}: {
  symbols: RunSymbol[]
  searchQuery: string
  onOpenSymbol: (key: string) => void
}) {
  const [kind, setKind] = useState<Kind>("all")
  const [sortKey, setSortKey] = useState<SortKey>("source")
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  const matching = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    const rows = symbols.filter(
      (s) =>
        (kind === "all" || s.kind === kind) &&
        (!q || s.stable_key.toLowerCase().includes(q))
    )
    if (sortKey !== "source") {
      rows.sort(
        (a, b) => (b.metrics[sortKey] ?? -1) - (a.metrics[sortKey] ?? -1)
      )
    }
    return rows
  }, [symbols, kind, searchQuery, sortKey])

  const visible = matching.slice(0, visibleCount)

  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FilterButtons
          label="Symbol kind"
          options={KIND_OPTIONS}
          value={kind}
          onChange={setKind}
        />
        <span className="text-sm text-muted-foreground tabular-nums">
          Showing {visible.length} of {matching.length}
        </span>
      </div>

      <p className="max-w-3xl text-sm text-muted-foreground">
        Select a column heading to sort by it.{" "}
        <span className="text-ink">Complexity</span> counts the branches in a
        function: above 10 is hard to test.{" "}
        <span className="text-ink">Can affect</span> counts everything that
        depends on it, directly or through other code.
      </p>

      {matching.length === 0 ? (
        <EmptyRow>No symbols match the current filters.</EmptyRow>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-b border-ink text-muted-foreground">
                <th className="px-2 py-2.5 font-medium">
                  <button
                    type="button"
                    onClick={() => setSortKey("source")}
                    className={`cursor-pointer hover:text-ink ${sortKey === "source" ? "text-ink" : ""}`}
                  >
                    Symbol
                  </button>
                </th>
                <th className="px-2 py-2.5 font-medium">Kind</th>
                {COLUMNS.map((c) => (
                  <th
                    key={c.metric}
                    aria-sort={sortKey === c.metric ? "descending" : undefined}
                    className="px-2 py-2.5 text-right font-medium whitespace-nowrap"
                  >
                    <button
                      type="button"
                      title={c.hint}
                      onClick={() => setSortKey(c.metric)}
                      className={`cursor-pointer hover:text-ink ${sortKey === c.metric ? "text-ink" : ""}`}
                    >
                      {c.label}
                      {sortKey === c.metric ? " ↓" : ""}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {visible.map((sym) => (
                <tr key={sym.stable_key} className="hover:bg-row-hover">
                  <td className="px-2 py-3">
                    <SymbolLink
                      symbolKey={sym.stable_key}
                      onOpen={onOpenSymbol}
                    />
                    <div className="mt-0.5 font-mono text-xs break-all text-muted-foreground">
                      {symbolLocation(sym)}
                    </div>
                    <p className="mt-1 max-w-xl text-ink">
                      <DocText>{summaryOf(sym)}</DocText>
                    </p>
                  </td>
                  <td className="px-2 py-3">
                    <div className="flex flex-wrap gap-1">
                      <Tag>
                        <span className="capitalize">{sym.kind}</span>
                      </Tag>
                      {sym.details?.entry_points?.map((e) => (
                        <Tag
                          key={`${e.type}${e.detail}`}
                          tone={e.type === "test" ? "neutral" : "accent"}
                          title={e.detail}
                        >
                          {ENTRY_TAGS[e.type]}
                        </Tag>
                      ))}
                    </div>
                  </td>
                  {COLUMNS.map((c) => (
                    <td
                      key={c.metric}
                      className="px-2 py-3 text-right font-mono text-muted-foreground tabular-nums"
                    >
                      {sym.metrics[c.metric]?.toLocaleString() ?? "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ShowMore
        remaining={matching.length - visible.length}
        pageSize={PAGE_SIZE}
        onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
      />
    </div>
  )
}
