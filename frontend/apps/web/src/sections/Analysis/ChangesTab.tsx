import { useEffect, useState } from "react"
import {
  fetchRunDiff,
  type AnalysisRunDetails,
  type ProjectRun,
  type RunDiff,
} from "@/api/projects"
import { ErrorBanner } from "@/components/ErrorBanner"
import { formatFindingType, formatRelativeTime } from "@/utils/format"
import { EmptyRow, Section, SymbolLink } from "./parts"
import type { RunIndex } from "./runIndex"

const LIST_LIMIT = 50

interface ChangesTabProps {
  run: AnalysisRunDetails
  runs: ProjectRun[]
  index: RunIndex
  onOpenSymbol: (key: string) => void
}

type DiffState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "done"; against: number | null; diff: RunDiff | null }

export function ChangesTab(props: ChangesTabProps) {
  const [against, setAgainst] = useState<number | undefined>(undefined)
  // A new key starts the view over in its loading state.
  return (
    <DiffView
      key={`${props.run.run_id}-${against}`}
      {...props}
      against={against}
      onAgainstChange={setAgainst}
    />
  )
}

function DiffView({
  run,
  runs,
  index,
  against,
  onAgainstChange,
  onOpenSymbol,
}: ChangesTabProps & {
  against: number | undefined
  onAgainstChange: (runId: number) => void
}) {
  const [state, setState] = useState<DiffState>({ status: "loading" })

  useEffect(() => {
    let isMounted = true
    fetchRunDiff(run.run_id, against)
      .then((result) => {
        if (isMounted) setState({ status: "done", ...result })
      })
      .catch((err: unknown) => {
        if (!isMounted) return
        setState({
          status: "error",
          message:
            err instanceof Error ? err.message : "Failed to compare runs",
        })
      })
    return () => {
      isMounted = false
    }
  }, [run.run_id, against])

  const others = runs.filter(
    (r) => r.status === "done" && r.run_id !== run.run_id
  )
  const shownAgainst =
    against ?? (state.status === "done" ? state.against : null)

  return (
    <div className="mt-6 space-y-8">
      {others.length > 0 && (
        <label className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          Changes in run #{run.run_id} since
          <select
            value={shownAgainst ?? ""}
            onChange={(e) => onAgainstChange(Number(e.target.value))}
            className="border border-hairline bg-surface-white px-2.5 py-1.5 font-mono text-xs text-ink"
          >
            {shownAgainst === null && <option value="">Select a run</option>}
            {others.map((r) => (
              <option key={r.run_id} value={r.run_id}>
                #{r.run_id} · {r.branch || "HEAD"} ·{" "}
                {r.commit_hash?.slice(0, 7) ?? "—"} ·{" "}
                {formatRelativeTime(r.scanned_at)}
              </option>
            ))}
          </select>
        </label>
      )}

      {state.status === "loading" && <EmptyRow>Comparing runs…</EmptyRow>}
      {state.status === "error" && <ErrorBanner message={state.message} />}
      {state.status === "done" &&
        (state.diff ? (
          <DiffDetails
            diff={state.diff}
            index={index}
            onOpenSymbol={onOpenSymbol}
          />
        ) : (
          <EmptyRow>
            {others.length > 0
              ? "This is the oldest completed run. Pick another run to compare with."
              : "Only one completed run so far. Analyze the project again to see what changed."}
          </EmptyRow>
        ))}
    </div>
  )
}

function DiffDetails({
  diff,
  index,
  onOpenSymbol,
}: {
  diff: RunDiff
  index: RunIndex
  onOpenSymbol: (key: string) => void
}) {
  const stats = Object.entries(diff.stats)
  const findingTypes = Object.entries(diff.findings).filter(
    ([, f]) => f.new.length + f.gone.length > 0
  )
  const { changed } = diff.symbols
  const hasChanges =
    stats.length > 0 ||
    findingTypes.length > 0 ||
    changed.length > 0 ||
    [diff.modules, diff.symbols, diff.call_edges, diff.import_edges].some(
      (d) => d.added.length + d.removed.length > 0
    )
  const links = { index, onOpenSymbol }

  return (
    <div className="space-y-8">
      {!diff.same_algorithm && (
        <p className="border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning">
          These runs used different versions of the analysis, so only modules
          and symbols are compared.
        </p>
      )}
      {!hasChanges && <EmptyRow>No changes between these runs.</EmptyRow>}

      {stats.length > 0 && (
        <div className="flex flex-wrap gap-x-10 gap-y-4 border-t border-ink pt-4">
          {stats.map(([name, [before, after]]) => (
            <div key={name}>
              <span className="text-sm text-muted-foreground capitalize">
                {name}
              </span>
              <div className="mt-1 font-sans text-xl font-bold text-ink tabular-nums">
                {before?.toLocaleString() ?? "—"} →{" "}
                {after?.toLocaleString() ?? "—"}
              </div>
            </div>
          ))}
        </div>
      )}

      <ChangeList title="Modules" {...diff.modules} {...links} />
      <ChangeList title="Classes and functions" {...diff.symbols} {...links} />

      {changed.length > 0 && (
        <Section title={`Changed code (${changed.length})`}>
          <ul className="divide-y divide-hairline text-sm">
            {changed.slice(0, LIST_LIMIT).map((c) => (
              <li key={c.id} className="py-2">
                <SymbolLink symbolKey={c.id} onOpen={onOpenSymbol} />
                <span className="ml-2 text-muted-foreground">
                  {c.what} changed
                </span>
                {c.what === "signature" && (
                  <div className="mt-1 font-mono text-[13px] break-all">
                    <p className="text-destructive">- {c.old}</p>
                    <p className="text-success">+ {c.new}</p>
                  </div>
                )}
              </li>
            ))}
            <Hidden count={changed.length - LIST_LIMIT} />
          </ul>
        </Section>
      )}

      {findingTypes.map(([type, f]) => (
        <ChangeList
          key={type}
          title={`Findings: ${formatFindingType(type)}`}
          added={f.new}
          removed={f.gone}
          {...links}
        />
      ))}
      <ChangeList title="Imports" {...diff.import_edges} {...links} />
      <ChangeList title="Calls" {...diff.call_edges} {...links} />
    </div>
  )
}

function Hidden({ count }: { count: number }) {
  return count > 0 ? (
    <li className="py-1 text-muted-foreground">and {count} more</li>
  ) : null
}

function ChangeList({
  title,
  added,
  removed,
  index,
  onOpenSymbol,
}: {
  title: string
  added: string[]
  removed: string[]
  index: RunIndex
  onOpenSymbol: (key: string) => void
}) {
  if (added.length + removed.length === 0) return null
  return (
    <Section
      title={title}
      hint={`${added.length} added, ${removed.length} removed`}
    >
      <ul className="space-y-1.5 font-mono text-[13px] break-all">
        {added.slice(0, LIST_LIMIT).map((item) => (
          <li key={`+${item}`}>
            <span className="text-success">+ </span>
            {index.symbolByKey.has(item) ? (
              <SymbolLink symbolKey={item} onOpen={onOpenSymbol} />
            ) : (
              item
            )}
          </li>
        ))}
        <Hidden count={added.length - LIST_LIMIT} />
        {removed.slice(0, LIST_LIMIT).map((item) => (
          <li key={`-${item}`} className="text-muted-foreground">
            <span className="text-destructive">- </span>
            {item}
          </li>
        ))}
        <Hidden count={removed.length - LIST_LIMIT} />
      </ul>
    </Section>
  )
}
