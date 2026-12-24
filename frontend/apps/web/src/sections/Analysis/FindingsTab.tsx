import { useMemo, useState } from "react"
import type { RunFinding } from "@/api/projects"
import { formatFindingType } from "@/utils/format"
import { CYCLES_FILTER, isCycle } from "./cycles"
import { FINDING_HELP, plainDescription } from "./findingHelp"
import { EmptyRow, FilterButtons, SeverityTag, SymbolLink, Tag } from "./parts"

const GROUP_ROWS = 5
const GROUP_PAGE = 50
const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 }
const CERTAINTY_ORDER = { certain: 0, likely: 1, uncertain: 2 }

type SeverityFilter = "all" | RunFinding["severity"]
type CertaintyFilter = "all" | RunFinding["certainty"]

const SEVERITY_OPTIONS = [
  { value: "all", label: "Any severity" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
] as const

const CERTAINTY_OPTIONS = [
  { value: "all", label: "Any certainty" },
  { value: "certain", label: "Certain" },
  { value: "likely", label: "Likely" },
  { value: "uncertain", label: "Check by hand" },
] as const

const CERTAINTY_NOTES = {
  certain: null,
  likely: "Likely, not certain",
  uncertain: "Not sure: check by hand",
}

/** The description with every symbol it names turned into a link. */
function LinkedDescription({
  text,
  symbols,
  onOpenSymbol,
}: {
  text: string
  symbols: string[]
  onOpenSymbol: (key: string) => void
}) {
  // Splitting on whole dotted names keeps `shop.orders` from matching in `shop.orders.quote`.
  const parts = plainDescription(text).split(/('?[A-Za-z_][\w]*(?:\.[\w]+)*'?)/)
  return parts.map((part, i) => {
    const key = part.replaceAll("'", "")
    return symbols.includes(key) ? (
      <SymbolLink key={i} symbolKey={key} onOpen={onOpenSymbol} />
    ) : (
      part
    )
  })
}

function Evidence({
  finding,
  onOpenSymbol,
}: {
  finding: RunFinding
  onOpenSymbol: (key: string) => void
}) {
  const d = finding.details
  if (!d) return null
  const lines = d.lines && d.lines.length > 1 ? d.lines : null

  return (
    <>
      {d.path && (
        <p className="font-mono text-[13px] break-all">
          {d.path}
          {lines
            ? `, lines ${lines.join(", ")}`
            : d.line
              ? `, line ${d.line}`
              : ""}
        </p>
      )}
      {d.statement && (
        <p className="font-mono text-[13px] break-all">{d.statement}</p>
      )}
      {d.hops && (
        <ol className="space-y-0.5 font-mono text-[13px]">
          {d.hops.map((hop, i) => (
            <li key={i} className="break-all">
              {hop.src}
              {hop.line ? `, line ${hop.line}` : ""}:{" "}
              {hop.statement ?? `calls ${hop.dst}`}
            </li>
          ))}
        </ol>
      )}
      {d.reasons?.map((reason) => (
        <p key={reason} className="first-letter:uppercase">
          {reason}
        </p>
      ))}
      {d.callers && (
        <p className="flex flex-wrap gap-x-2">
          Called by
          {d.callers.map((key) => (
            <SymbolLink key={key} symbolKey={key} onOpen={onOpenSymbol} />
          ))}
        </p>
      )}
      {d.contains && (
        <p>
          Also unused inside it:{" "}
          <span className="font-mono text-[13px] break-all">
            {d.contains.join(", ")}
          </span>
        </p>
      )}
    </>
  )
}

export function FindingItem({
  finding,
  showType = false,
  onOpenSymbol,
  onShowCycle,
}: {
  finding: RunFinding
  /** For lists that mix finding types. */
  showType?: boolean
  onOpenSymbol: (key: string) => void
  /** Offered on cycles. */
  onShowCycle?: (finding: RunFinding) => void
}) {
  const unnamed = finding.symbols.filter(
    (key) => !finding.description.includes(key)
  )
  const certainty = CERTAINTY_NOTES[finding.certainty]
  return (
    <div className="grid gap-x-4 gap-y-2 py-3.5 sm:grid-cols-[4.5rem_minmax(0,1fr)]">
      <span>
        <SeverityTag severity={finding.severity} />
      </span>
      <div className="min-w-0 space-y-1 text-sm text-muted-foreground">
        <p className="break-words text-ink">
          {showType && (
            <span className="mr-2">
              <Tag>{formatFindingType(finding.type)}</Tag>
            </span>
          )}
          <LinkedDescription
            text={finding.description}
            symbols={finding.symbols}
            onOpenSymbol={onOpenSymbol}
          />
        </p>
        <Evidence finding={finding} onOpenSymbol={onOpenSymbol} />
        {unnamed.length > 0 && (
          <p className="flex flex-wrap gap-x-3">
            In
            {unnamed.map((key) => (
              <SymbolLink key={key} symbolKey={key} onOpen={onOpenSymbol} />
            ))}
          </p>
        )}
        {certainty && <p>{certainty}</p>}
        {onShowCycle && isCycle(finding) && (
          <button
            type="button"
            onClick={() => onShowCycle(finding)}
            className="cursor-pointer text-accent hover:underline"
          >
            Show this cycle in the graph
          </button>
        )}
      </div>
    </div>
  )
}

function FindingGroup({
  type,
  findings,
  isOnly,
  onOpenSymbol,
  onShowCycle,
}: {
  type: string
  findings: RunFinding[]
  isOnly: boolean
  onOpenSymbol: (key: string) => void
  onShowCycle: (finding: RunFinding) => void
}) {
  const [extraRows, setExtraRows] = useState(0)
  const visible = findings.slice(
    0,
    (isOnly ? GROUP_PAGE : GROUP_ROWS) + extraRows
  )
  const remaining = findings.length - visible.length
  return (
    <section className="border-t border-ink pt-5">
      <h2 className="font-sans text-xl font-medium tracking-[-0.02em] text-ink">
        {formatFindingType(type)}{" "}
        <span className="text-muted-foreground tabular-nums">
          {findings.length}
        </span>
      </h2>
      {FINDING_HELP[type] && (
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          {FINDING_HELP[type]}
        </p>
      )}
      <div className="mt-3 divide-y divide-hairline">
        {visible.map((finding) => (
          <FindingItem
            key={finding.finding_id}
            finding={finding}
            onOpenSymbol={onOpenSymbol}
            onShowCycle={onShowCycle}
          />
        ))}
      </div>
      {remaining > 0 && (
        <button
          type="button"
          onClick={() => setExtraRows((n) => n + GROUP_PAGE)}
          className="cursor-pointer py-2 text-sm text-accent hover:underline"
        >
          Show {Math.min(GROUP_PAGE, remaining)} more ({remaining} remaining)
        </button>
      )}
    </section>
  )
}

export function FindingsTab({
  findings,
  type,
  onTypeChange,
  searchQuery,
  onOpenSymbol,
  onShowCycle,
}: {
  findings: RunFinding[]
  type: string
  onTypeChange: (type: string) => void
  searchQuery: string
  onOpenSymbol: (key: string) => void
  onShowCycle: (finding: RunFinding) => void
}) {
  const [severity, setSeverity] = useState<SeverityFilter>("all")
  const [certainty, setCertainty] = useState<CertaintyFilter>("all")

  const typeOptions = useMemo(() => {
    const counts = new Map<string, number>()
    for (const f of findings) counts.set(f.type, (counts.get(f.type) ?? 0) + 1)
    return [...counts]
      .map(([value, count]) => ({
        value,
        count,
        label: formatFindingType(value),
      }))
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [findings])

  const cycleCount = findings.filter(isCycle).length

  /** Matching findings by type; the types with the most serious findings come first. */
  const groups = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    const byType = new Map<string, RunFinding[]>()
    const matching = findings
      .filter(
        (f) =>
          (severity === "all" || f.severity === severity) &&
          (certainty === "all" || f.certainty === certainty) &&
          (type === "all" ||
            f.type === type ||
            (type === CYCLES_FILTER && isCycle(f))) &&
          (!q ||
            f.description.toLowerCase().includes(q) ||
            formatFindingType(f.type).toLowerCase().includes(q) ||
            (f.details?.path ?? "").toLowerCase().includes(q) ||
            f.symbols.some((s) => s.toLowerCase().includes(q)))
      )
      .sort(
        (a, b) =>
          SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
          CERTAINTY_ORDER[a.certainty] - CERTAINTY_ORDER[b.certainty]
      )
    for (const f of matching) {
      byType.set(f.type, [...(byType.get(f.type) ?? []), f])
    }
    return [...byType]
  }, [findings, searchQuery, severity, certainty, type])

  const total = groups.reduce((sum, [, list]) => sum + list.length, 0)

  return (
    <div className="mt-6 space-y-8">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <select
            aria-label="Finding type"
            value={type}
            onChange={(e) => onTypeChange(e.target.value)}
            className="border border-hairline bg-surface-white px-2.5 py-1.5 text-sm text-ink"
          >
            <option value="all">All types ({findings.length})</option>
            {cycleCount > 0 && (
              <option value={CYCLES_FILTER}>All cycles ({cycleCount})</option>
            )}
            {typeOptions.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label} ({t.count})
              </option>
            ))}
          </select>
          {cycleCount > 0 && (
            <button
              type="button"
              aria-pressed={type === CYCLES_FILTER}
              onClick={() =>
                onTypeChange(type === CYCLES_FILTER ? "all" : CYCLES_FILTER)
              }
              className={`cursor-pointer border px-2.5 py-1 text-sm transition-colors ${
                type === CYCLES_FILTER
                  ? "border-accent/40 bg-accent-soft font-medium text-accent"
                  : "border-hairline bg-surface-white text-ink hover:border-ink hover:bg-row-hover"
              }`}
            >
              Only cycles ({cycleCount})
            </button>
          )}
          <FilterButtons
            label="Severity"
            options={SEVERITY_OPTIONS}
            value={severity}
            onChange={setSeverity}
          />
          <FilterButtons
            label="Certainty"
            options={CERTAINTY_OPTIONS}
            value={certainty}
            onChange={setCertainty}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          {total === findings.length
            ? `${total} findings`
            : `${total} of ${findings.length} findings`}
          . Severity says how much it matters; certainty says how sure the
          analysis is.
        </p>
      </div>

      {groups.length === 0 ? (
        <EmptyRow>
          {findings.length === 0
            ? "No findings in this run."
            : "No findings match the current filters."}
        </EmptyRow>
      ) : (
        groups.map(([groupType, list]) => (
          <FindingGroup
            key={groupType}
            type={groupType}
            findings={list}
            isOnly={groups.length === 1}
            onOpenSymbol={onOpenSymbol}
            onShowCycle={onShowCycle}
          />
        ))
      )}
    </div>
  )
}
