import { useMemo, type ReactNode } from "react"
import type {
  AnalysisRunDetails,
  EntryPointType,
  RunFinding,
  RunSummary,
  RunSymbol,
} from "@/api/projects"
import { formatFindingType, pluralize } from "@/utils/format"
import { FINDING_HELP } from "./findingHelp"
import {
  architecture,
  ENTRY_LABELS,
  entryPoints,
  findingGroups,
  hotspots,
  projectSummary,
  severityCounts,
  startHere,
  symbolKeyOf,
} from "./overviewModel"
import { Section, SeverityTag, SymbolLink, Tag } from "./parts"
import { symbolLocation, type RunIndex } from "./runIndex"
import { DocText } from "./SymbolDoc"
import { summaryOf } from "./docModel"

const ENTRY_ROWS = 10

interface OverviewTabProps {
  run: AnalysisRunDetails
  index: RunIndex
  onOpenSymbol: (key: string) => void
  onOpenFindings: (type: string) => void
  onOpenDocs: () => void
  onOpenGraph: () => void
}

export function OverviewTab({
  run,
  index,
  onOpenSymbol,
  onOpenFindings,
  onOpenDocs,
  onOpenGraph,
}: OverviewTabProps) {
  const { summary } = run
  if (!summary) {
    return (
      <div className="mt-6 border-t border-ink py-12 text-center">
        <p className="text-sm text-ink">
          This run was made before the overview existed.
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Analyze the project again to get entry points, main flows, hot spots
          and the downloadable guide. The other tabs still show this run.
        </p>
      </div>
    )
  }
  const { dossier } = summary

  return (
    <div className="mt-6 space-y-10">
      <StartHere
        run={run}
        onOpenSymbol={onOpenSymbol}
        onOpenFindings={onOpenFindings}
        onOpenDocs={onOpenDocs}
        onOpenGraph={onOpenGraph}
      />

      <nav
        aria-label="On this page"
        className="flex flex-wrap gap-x-5 gap-y-2 text-sm"
      >
        {SECTIONS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => document.getElementById(id)?.scrollIntoView()}
            className="cursor-pointer text-muted-foreground underline decoration-hairline-strong underline-offset-4 hover:text-accent"
          >
            {label}
          </button>
        ))}
      </nav>

      {summary.warnings.length > 0 && (
        <Section title="Warnings">
          <ul className="space-y-1 font-mono text-[13px] break-all text-warning">
            {summary.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Section>
      )}

      <Section
        id="reading-order"
        title="Suggested reading order"
        hint="New to this code? Read the files in this order: where it starts first, then what that imports."
      >
        <ol className="divide-y divide-hairline">
          {dossier.reading_order.map((item, i) => (
            <li key={item.module} className="flex gap-4 py-2.5 text-sm">
              <span className="w-5 shrink-0 text-right font-mono text-muted-foreground tabular-nums">
                {i + 1}
              </span>
              <div>
                <SymbolLink symbolKey={item.module} onOpen={onOpenSymbol} />
                <span className="ml-2 text-muted-foreground">{item.why}</span>
                {item.summary && (
                  <p className="mt-0.5 text-ink">
                    <DocText>{item.summary}</DocText>
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
        {dossier.foundations.length > 0 && (
          <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
            Many files build on these:
            {dossier.foundations.map((m) => (
              <SymbolLink key={m} symbolKey={m} onOpen={onOpenSymbol} />
            ))}
          </p>
        )}
      </Section>

      <EntryPoints symbols={run.symbols} onOpenSymbol={onOpenSymbol} />
      <Flows summary={summary} index={index} onOpenSymbol={onOpenSymbol} />
      <Architecture run={run} />
      <Hotspots symbols={run.symbols} onOpenSymbol={onOpenSymbol} />
      <Attention findings={run.findings} onOpenFindings={onOpenFindings} />
      <LongestChains
        summary={summary}
        index={index}
        onOpenSymbol={onOpenSymbol}
      />
      <Coverage summary={summary} />
    </div>
  )
}

const SECTIONS = [
  ["reading-order", "Reading order"],
  ["entry-points", "Where it starts"],
  ["flows", "Main flows"],
  ["hot-spots", "Functions to know"],
  ["attention", "Needs attention"],
  ["trust", "How much to trust this"],
] as const

function StartHere({
  run,
  onOpenSymbol,
  onOpenFindings,
  onOpenDocs,
  onOpenGraph,
}: {
  run: AnalysisRunDetails
  onOpenSymbol: (key: string) => void
  onOpenFindings: (type: string) => void
  onOpenDocs: () => void
  onOpenGraph: () => void
}) {
  const { about, firstFile, riskiest, problem } = useMemo(
    () => startHere(run),
    [run]
  )
  return (
    <section>
      <h2 className="font-sans text-2xl font-medium tracking-[-0.025em] text-ink">
        New to this project?{" "}
        <span className="font-accent text-accent">Start here.</span>
      </h2>
      <p className="mt-2 max-w-2xl text-base text-ink">{projectSummary(run)}</p>
      <dl className="mt-5 divide-y divide-hairline border-y border-hairline">
        {about && (
          <StartRow label={about.label}>
            <p className="text-ink">{about.text}</p>
            <p>
              From the notes in{" "}
              <SymbolLink symbolKey={about.module} onOpen={onOpenSymbol} />
            </p>
          </StartRow>
        )}
        {firstFile && (
          <StartRow label="Open this file first">
            <SymbolLink symbolKey={firstFile.module} onOpen={onOpenSymbol} />
            <p>
              Then follow the reading order below. Select any underlined name to
              see what it does and what uses it.
            </p>
          </StartRow>
        )}
        <StartRow label="Read what the code does">
          <TextButton onClick={onOpenDocs}>Open the code docs</TextButton>
          <p>
            Every file, class and function explained in plain words, step by
            step.
          </p>
        </StartRow>
        <StartRow label="See the whole picture">
          <TextButton onClick={onOpenGraph}>Open the graph</TextButton>
          <p>Each circle is a file. Arrows show which file uses which.</p>
        </StartRow>
        {riskiest && (
          <StartRow label="Be careful changing">
            <SymbolLink
              symbolKey={riskiest.symbol.stable_key}
              onOpen={onOpenSymbol}
            />
            <p>
              A change here can affect {pluralize(riskiest.value, "function")}.
            </p>
          </StartRow>
        )}
        {problem && (
          <StartRow label="Look into first">
            <TextButton onClick={() => onOpenFindings(problem.type)}>
              {formatFindingType(problem.type)} ({problem.findings.length})
            </TextButton>
            <p>{FINDING_HELP[problem.type]}</p>
          </StartRow>
        )}
      </dl>
    </section>
  )
}

function StartRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-1 py-3 text-sm sm:grid-cols-[12rem_minmax(0,1fr)]">
      <dt className="font-medium text-ink">{label}</dt>
      <dd className="max-w-3xl space-y-0.5 text-muted-foreground">
        {children}
      </dd>
    </div>
  )
}

function TextButton({
  onClick,
  children,
}: {
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="cursor-pointer self-start text-left font-medium text-ink underline decoration-hairline-strong underline-offset-4 hover:text-accent"
    >
      {children}
    </button>
  )
}

function Attention({
  findings,
  onOpenFindings,
}: {
  findings: RunFinding[]
  onOpenFindings: (type: string) => void
}) {
  const groups = findingGroups(findings).filter((g) => g.severity !== "low")
  return (
    <Section id="attention" title="Needs attention">
      {groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No high or medium severity findings.
        </p>
      ) : (
        <ul className="divide-y divide-hairline">
          {groups.map((group) => (
            <li
              key={group.type}
              className="grid gap-x-4 gap-y-1 py-3 text-sm sm:grid-cols-[4.5rem_12rem_minmax(0,1fr)]"
            >
              <span>
                <SeverityTag severity={group.severity} />
              </span>
              <span>
                <TextButton onClick={() => onOpenFindings(group.type)}>
                  {formatFindingType(group.type)}
                </TextButton>
                <span className="block text-muted-foreground">
                  {severityCounts(group)}
                </span>
              </span>
              <span className="text-muted-foreground">
                {FINDING_HELP[group.type]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

function EntryPoints({
  symbols,
  onOpenSymbol,
}: {
  symbols: RunSymbol[]
  onOpenSymbol: (key: string) => void
}) {
  const { byType, tests } = useMemo(() => entryPoints(symbols), [symbols])

  return (
    <Section
      id="entry-points"
      title="Where execution starts"
      hint="Code that is run or used from outside the project"
    >
      {byType.size === 0 && (
        <p className="text-sm text-muted-foreground">
          No entry points found. This looks like a library without scripts or
          __all__.
        </p>
      )}
      <div className="grid gap-6 md:grid-cols-2">
        {Object.entries(ENTRY_LABELS).map(([type, label]) => {
          const rows = byType.get(type as EntryPointType)
          if (!rows) return null
          return (
            <div key={type}>
              <h3 className="text-sm font-medium text-ink">
                {label} ({rows.length})
              </h3>
              <ul className="mt-1.5 space-y-1.5 text-sm">
                {rows.slice(0, ENTRY_ROWS).map(({ symbol, entry }) => (
                  <li key={symbol.stable_key + entry.detail}>
                    <SymbolLink
                      symbolKey={symbol.stable_key}
                      onOpen={onOpenSymbol}
                    />
                    {type === "handler" && (
                      <span className="ml-2 font-mono break-all text-muted-foreground">
                        {entry.detail}
                      </span>
                    )}
                  </li>
                ))}
                {rows.length > ENTRY_ROWS && (
                  <li className="text-muted-foreground">
                    and {rows.length - ENTRY_ROWS} more
                  </li>
                )}
              </ul>
            </div>
          )
        })}
      </div>
      {tests > 0 && (
        <p className="mt-4 text-sm text-muted-foreground">
          Plus {tests.toLocaleString()} tests and fixtures.
        </p>
      )}
    </Section>
  )
}

function Flows({
  summary,
  index,
  onOpenSymbol,
}: {
  summary: RunSummary
  index: RunIndex
  onOpenSymbol: (key: string) => void
}) {
  const { flows } = summary.dossier
  return (
    <Section
      id="flows"
      title="Main flows"
      hint="What happens from each starting point: the project functions it calls, and what those call, up to 3 levels deep. Select one to open it."
    >
      {flows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No function calls into the project&apos;s own code.
        </p>
      ) : (
        <div className="divide-y divide-hairline">
          {flows.map((flow, i) => (
            <details key={flow.id} open={i === 0} className="py-3 text-sm">
              <summary className="cursor-pointer text-ink">
                <span className="font-mono text-[13px] break-all">
                  {symbolKeyOf(flow.id)}
                </span>
                <span className="ml-2 text-muted-foreground">
                  reaches {pluralize(flow.reaches, "function")}
                </span>
              </summary>
              <ul className="mt-2 space-y-1">
                {flow.calls.map((row, j) => (
                  <li
                    key={j}
                    style={{ paddingLeft: `${(row.depth + 1) * 20}px` }}
                  >
                    {row.id ? (
                      <SymbolLink
                        symbolKey={symbolKeyOf(row.id)}
                        onOpen={onOpenSymbol}
                      />
                    ) : (
                      <span className="text-muted-foreground">
                        and {pluralize(row.more ?? 0, "more call")}
                      </span>
                    )}
                    {row.in_loop && (
                      <span className="ml-2 text-warning">in a loop</span>
                    )}
                    {row.repeated && (
                      <span className="ml-2 text-muted-foreground">
                        shown above
                      </span>
                    )}
                    {row.id && !row.repeated && (
                      <span className="block text-muted-foreground">
                        <DocText>
                          {summaryOf(
                            index.symbolByKey.get(symbolKeyOf(row.id))
                          )}
                        </DocText>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      )}
    </Section>
  )
}

function Architecture({ run }: { run: AnalysisRunDetails }) {
  const { level, parts, hasTests } = useMemo(() => architecture(run), [run])
  if (parts.length === 0) return null
  return (
    <Section
      title="How the parts fit together"
      hint={`Files are grouped by the first ${level === 1 ? "part" : `${level} parts`} of their name; the parts others build on come first.${hasTests ? " Tests are left out." : ""}`}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-b border-hairline-strong text-muted-foreground">
              <th className="py-2 pr-4 font-medium">Part</th>
              <th className="py-2 pr-4 text-right font-medium">Files</th>
              <th className="py-2 pr-4 text-right font-medium">Lines</th>
              <th className="py-2 pr-4 font-medium">Depends on</th>
              <th className="py-2 font-medium">Used by</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline font-mono text-[13px]">
            {parts.map((g) => (
              <tr key={g.name} className="align-top">
                <td className="py-2 pr-6 whitespace-nowrap text-ink">
                  {g.name} {g.in_cycle && <Tag tone="warning">In a cycle</Tag>}
                </td>
                <td className="py-2 pr-4 text-right tabular-nums">
                  {g.modules}
                </td>
                <td className="py-2 pr-4 text-right tabular-nums">
                  {g.lines.toLocaleString()}
                </td>
                <td className="py-2 pr-4 text-muted-foreground">
                  {g.depends_on.join(", ") || "—"}
                </td>
                <td className="py-2 text-muted-foreground">
                  {g.used_by.join(", ") || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  )
}

function Hotspots({
  symbols,
  onOpenSymbol,
}: {
  symbols: RunSymbol[]
  onOpenSymbol: (key: string) => void
}) {
  const tables = useMemo(() => hotspots(symbols), [symbols])
  if (tables.length === 0) return null
  return (
    <Section
      id="hot-spots"
      title="Functions to know"
      hint="The functions that stand out. Look at these before changing anything big."
    >
      <div className="grid gap-x-10 gap-y-8 md:grid-cols-2">
        {tables.map((table) => (
          <div key={table.metric}>
            <h3 className="text-base font-medium text-ink">{table.title}</h3>
            <p className="text-sm text-muted-foreground">{table.hint}</p>
            <ul className="mt-2 divide-y divide-hairline border-t border-hairline">
              {table.rows.map(({ symbol, value, unit }) => (
                <li
                  key={symbol.stable_key}
                  className="flex items-baseline justify-between gap-3 py-2"
                >
                  <span title={symbolLocation(symbol)}>
                    <SymbolLink
                      symbolKey={symbol.stable_key}
                      onOpen={onOpenSymbol}
                    />
                  </span>
                  <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                    <span className="font-medium text-ink">
                      {value.toLocaleString()}
                    </span>{" "}
                    {unit}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Section>
  )
}

function LongestChains({
  summary,
  index,
  onOpenSymbol,
}: {
  summary: RunSummary
  index: RunIndex
  onOpenSymbol: (key: string) => void
}) {
  const chains = [
    { label: "Calls", chain: summary.graphs.call.longest_chain },
    { label: "Imports", chain: summary.graphs.import.longest_chain },
  ]
  if (chains.every((c) => !c.chain)) return null
  return (
    <Section
      title="Longest chains"
      hint="The longest path from one piece of the project's code to another. Long chains are harder to follow and debug."
    >
      <div className="space-y-3">
        {chains.map(({ label, chain }) =>
          chain ? (
            <p
              key={label}
              className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm"
            >
              <span className="text-muted-foreground">
                {label} ({pluralize(chain.length, "step")})
              </span>
              {chain.path.map((id, i) => {
                const key = symbolKeyOf(id)
                return (
                  <span key={i}>
                    {i > 0 && (
                      <span className="mr-2 text-muted-foreground">→</span>
                    )}
                    {index.symbolByKey.has(key) ? (
                      <SymbolLink symbolKey={key} onOpen={onOpenSymbol} />
                    ) : (
                      <span className="font-mono text-[13px]">{key}</span>
                    )}
                  </span>
                )
              })}
            </p>
          ) : null
        )}
      </div>
    </Section>
  )
}

function Coverage({ summary }: { summary: RunSummary }) {
  const { resolution, notes } = summary
  const reasons = Object.entries(resolution.unresolved_reasons).sort(
    (a, b) => b[1] - a[1]
  )
  const inProject =
    (resolution.by_status.local ?? 0) + (resolution.by_status.internal ?? 0)
  return (
    <Section
      id="trust"
      title="How much to trust this"
      hint="The code was read, not run. Python decides some calls only while running, so not every call can be followed."
    >
      <p className="text-sm text-ink">
        {resolution.percent}% of {pluralize(resolution.calls, "call")} could be
        followed: {inProject.toLocaleString()} inside the project
        {Object.entries(resolution.external_kinds).map(
          ([kind, n]) => `, ${n.toLocaleString()} ${kind}`
        )}
        .
        {resolution.inferred > 0 &&
          ` ${pluralize(resolution.inferred, "call")} relied on an inferred type.`}
      </p>
      {reasons.length > 0 && (
        <table className="mt-3 w-full text-left text-sm">
          <thead>
            <tr className="border-b border-hairline-strong text-muted-foreground">
              <th className="py-2 pr-4 text-right font-medium">Not followed</th>
              <th className="py-2 font-medium">Why</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {reasons.map(([reason, count]) => (
              <tr key={reason}>
                <td className="w-28 py-1.5 pr-4 text-right font-mono tabular-nums">
                  {count.toLocaleString()}
                </td>
                <td className="py-1.5 text-muted-foreground">
                  {resolution.reason_help[reason] ?? reason}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <ul className="mt-3 max-w-3xl list-disc space-y-1 pl-4 text-sm text-muted-foreground">
        {notes.map((note) => (
          <li key={note}>{note.replace(/`/g, "")}</li>
        ))}
      </ul>
    </Section>
  )
}
