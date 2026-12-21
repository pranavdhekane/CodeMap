import { useEffect } from "react"
import { ArrowLeft, FileCode } from "lucide-react"
import type { AnalysisRunDetails, RunEdge, RunSymbol } from "@/api/projects"
import { FindingItem } from "./FindingsTab"
import { EmptyRow, Section, SymbolLink, Tag } from "./parts"
import { symbolLocation, type RunIndex } from "./runIndex"
import { ENTRY_TAGS, symbolFacts } from "./symbolFacts"

interface ModulesTabProps {
  files: AnalysisRunDetails["files"]
  index: RunIndex
  searchQuery: string
  /** Any symbol key: its module page is shown and scrolled to the symbol. */
  openKey: string | null
  onOpenSymbol: (key: string) => void
  onClose: () => void
  onShowInGraph: (key: string) => void
}

export function ModulesTab(props: ModulesTabProps) {
  const { files, index, searchQuery, openKey, onOpenSymbol } = props
  const openFile = openKey ? index.symbolByKey.get(openKey)?.file : undefined
  const openModule = openFile ? index.moduleByFile.get(openFile) : undefined
  if (openModule && openFile) {
    return <ModulePage {...props} module={openModule} path={openFile} />
  }

  const q = searchQuery.toLowerCase().trim()
  const matching = files.filter((f) => f.path.toLowerCase().includes(q))
  if (matching.length === 0) {
    return (
      <div className="mt-6">
        <EmptyRow>No modules match the current filter.</EmptyRow>
      </div>
    )
  }

  return (
    <div className="mt-6 overflow-x-auto">
      <p className="mb-4 text-sm text-muted-foreground">
        Every Python file in the project. Open one to see what it contains, what
        it depends on and what uses it.
      </p>
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-ink text-muted-foreground">
            <th className="px-2 py-2.5 font-medium">File</th>
            {["Lines", "Classes and functions", "Imported by", "Imports"].map(
              (label) => (
                <th key={label} className="px-2 py-2.5 text-right font-medium">
                  {label}
                </th>
              )
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline">
          {matching.map((file) => {
            const module = index.moduleByFile.get(file.path)
            const numbers = [
              module?.metrics.lines,
              (index.symbolsByFile.get(file.path) ?? []).filter(
                (s) => s !== module
              ).length,
              module?.metrics.fan_in,
              module?.metrics.fan_out,
            ]
            return (
              <tr key={file.file_id} className="hover:bg-row-hover">
                <td className="px-2 py-3">
                  <div className="flex items-start gap-2">
                    <FileCode className="size-4 shrink-0 text-muted-foreground" />
                    <div>
                      {module ? (
                        <SymbolLink
                          symbolKey={module.stable_key}
                          label={file.path}
                          onOpen={onOpenSymbol}
                        />
                      ) : (
                        <span className="font-mono break-all">{file.path}</span>
                      )}
                      {file.parse_error && (
                        <p className="mt-1 font-mono break-all text-destructive">
                          Not analyzed: {file.parse_error}
                        </p>
                      )}
                    </div>
                  </div>
                </td>
                {numbers.map((value, i) => (
                  <td
                    key={i}
                    className="px-2 py-3 text-right font-mono text-muted-foreground tabular-nums"
                  >
                    {value?.toLocaleString() ?? "—"}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** Outside packages by origin, e.g. stdlib -> [json, os]. */
function outsideImports(edges: RunEdge[]): [string, string[]][] {
  const byOrigin = new Map<string, Set<string>>()
  for (const e of edges) {
    if (e.kind !== "imports" || e.resolution === "internal") continue
    const origin = e.resolution ?? "external"
    const name = (e.target_reference ?? "").split(".")[0] || "?"
    byOrigin.set(origin, (byOrigin.get(origin) ?? new Set()).add(name))
  }
  return [...byOrigin].map(([origin, names]) => [origin, [...names].sort()])
}

function LinkList({
  label,
  keys,
  empty,
  onOpen,
}: {
  label: string
  keys: { key: string; note?: string }[]
  empty?: string
  onOpen: (key: string) => void
}) {
  if (keys.length === 0 && !empty) return null
  return (
    <div className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[8.5rem_minmax(0,1fr)]">
      <span className="text-muted-foreground">{label}</span>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        {keys.length === 0 && (
          <span className="text-muted-foreground">{empty}</span>
        )}
        {keys.map(({ key, note }) => (
          <span key={key}>
            <SymbolLink symbolKey={key} onOpen={onOpen} />
            {note && (
              <span className="ml-1.5 text-xs text-muted-foreground">
                {note}
              </span>
            )}
          </span>
        ))}
      </div>
    </div>
  )
}

/** A list of names outside the project, lined up with the link lists. */
function TextRow({ label, children }: { label: string; children: string }) {
  return (
    <div className="grid gap-x-4 gap-y-1 text-sm text-muted-foreground sm:grid-cols-[8.5rem_minmax(0,1fr)]">
      <span>{label}</span>
      <span className="font-mono text-[13px] break-all">{children}</span>
    </div>
  )
}

const ORIGIN_LABELS: Record<string, string> = {
  stdlib: "Python library",
  "third-party": "Installed packages",
  external: "Outside packages",
  unresolved: "Not found",
}

function targets(edges: RunEdge[], kind: RunEdge["kind"]) {
  return edges
    .filter((e) => e.kind === kind && e.target)
    .map((e) => ({
      key: e.target!,
      note: [
        e.line && `line ${e.line}`,
        e.details?.in_loop && "in a loop",
        e.details?.deferred && "only when needed",
        e.details?.typing_only && "for type checking only",
      ]
        .filter(Boolean)
        .join(", "),
    }))
}

function sources(edges: RunEdge[], kind: RunEdge["kind"]) {
  return edges.filter((e) => e.kind === kind).map((e) => ({ key: e.source }))
}

function SymbolBlock({
  symbol,
  index,
  isFocused,
  onOpenSymbol,
  onShowInGraph,
}: {
  symbol: RunSymbol
  index: RunIndex
  isFocused: boolean
  onOpenSymbol: (key: string) => void
  onShowInGraph: (key: string) => void
}) {
  const key = symbol.stable_key
  const outgoing = index.outgoing.get(key) ?? []
  const incoming = index.incoming.get(key) ?? []
  const details = symbol.details
  const isClass = symbol.kind === "class"
  const outside = [
    ...new Set(
      outgoing
        .filter((e) => ["stdlib", "third-party"].includes(e.resolution ?? ""))
        .map((e) => e.target_reference)
    ),
  ]

  return (
    <article
      id={`symbol-${key}`}
      className={`scroll-mt-20 space-y-3 border-l-2 px-4 py-5 ${
        isFocused ? "border-l-accent bg-accent-soft" : "border-l-transparent"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-mono text-base font-medium break-all text-ink">
          {details?.signature ??
            (isClass
              ? `class ${symbol.name}${details?.bases ? `(${details.bases.join(", ")})` : ""}`
              : symbol.name)}
        </h3>
        {details?.entry_points?.map((e) => (
          <Tag key={`${e.type}${e.detail}`} tone="accent" title={e.detail}>
            {ENTRY_TAGS[e.type]}
          </Tag>
        ))}
        {details?.decorators?.map((d) => (
          <Tag key={d}>@{d}</Tag>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        <span className="font-mono text-[13px] break-all">
          {symbolLocation(symbol)}
        </span>
        {symbolFacts(symbol).map((fact) => ` · ${fact}`)}
        {" · "}
        <button
          type="button"
          onClick={() => onShowInGraph(key)}
          className="cursor-pointer text-accent hover:underline"
        >
          Show in graph
        </button>
      </p>
      {symbol.docstring && (
        <p className="max-w-3xl text-sm whitespace-pre-line text-ink">
          {symbol.docstring}
        </p>
      )}
      {isClass ? (
        <>
          <LinkList
            label="Inherits from"
            keys={targets(outgoing, "inherits")}
            onOpen={onOpenSymbol}
          />
          <LinkList
            label="Subclasses"
            keys={sources(incoming, "inherits")}
            onOpen={onOpenSymbol}
          />
        </>
      ) : (
        <>
          <LinkList
            label="Calls"
            keys={targets(outgoing, "calls")}
            onOpen={onOpenSymbol}
          />
          <LinkList
            label="Called by"
            keys={sources(incoming, "calls")}
            empty="No caller found in the project"
            onOpen={onOpenSymbol}
          />
          {outside.length > 0 && (
            <TextRow label="Outside the project">{outside.join(", ")}</TextRow>
          )}
        </>
      )}
    </article>
  )
}

function ModulePage({
  module,
  path,
  files,
  index,
  openKey,
  onOpenSymbol,
  onClose,
  onShowInGraph,
}: ModulesTabProps & { module: RunSymbol; path: string }) {
  const symbols = index.symbolsByFile.get(path) ?? []
  const outgoing = index.outgoing.get(module.stable_key) ?? []
  const incoming = index.incoming.get(module.stable_key) ?? []
  const parseError = files.find((f) => f.path === path)?.parse_error
  const findings = [
    ...new Set(
      symbols.flatMap((s) => index.findingsBySymbol.get(s.stable_key) ?? [])
    ),
  ]
  const members = symbols.filter((s) => s !== module)

  useEffect(() => {
    const target =
      openKey === module.stable_key ? "module-page" : `symbol-${openKey}`
    document.getElementById(target)?.scrollIntoView({ block: "start" })
  }, [openKey, module.stable_key])

  return (
    <div id="module-page" className="mt-6 scroll-mt-20 space-y-8">
      <div>
        <button
          type="button"
          onClick={onClose}
          className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground hover:text-ink"
        >
          <ArrowLeft className="size-3.5" />
          All modules
        </button>
        <h2 className="mt-4 font-mono text-2xl font-medium break-all text-ink">
          {module.stable_key}
        </h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          <span className="font-mono text-[13px] break-all">{path}</span>
          {symbolFacts(module).map((fact) => ` · ${fact}`)}
          {" · "}
          <button
            type="button"
            onClick={() => onShowInGraph(module.stable_key)}
            className="cursor-pointer text-accent hover:underline"
          >
            Show in graph
          </button>
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {module.details?.is_package && <Tag>Package</Tag>}
          {module.details?.is_stub && <Tag>Type stub</Tag>}
          {module.details?.entry_points?.map((e) => (
            <Tag key={`${e.type}${e.detail}`} tone="accent" title={e.detail}>
              {ENTRY_TAGS[e.type]}
            </Tag>
          ))}
        </div>
        {parseError && (
          <p className="mt-3 font-mono text-xs text-destructive">
            Not analyzed: {parseError}
          </p>
        )}
        {module.docstring && (
          <p className="mt-4 max-w-3xl text-base whitespace-pre-line text-ink">
            {module.docstring}
          </p>
        )}
      </div>

      <Section title="Dependencies">
        <div className="space-y-2.5">
          <LinkList
            label="Imports"
            keys={targets(outgoing, "imports")}
            empty="No other project file"
            onOpen={onOpenSymbol}
          />
          <LinkList
            label="Imported by"
            keys={sources(incoming, "imports")}
            empty="No other project file"
            onOpen={onOpenSymbol}
          />
          {outsideImports(outgoing).map(([origin, names]) => (
            <TextRow key={origin} label={ORIGIN_LABELS[origin] ?? origin}>
              {names.join(", ")}
            </TextRow>
          ))}
          <LinkList
            label="Runs when loaded"
            keys={targets(outgoing, "calls")}
            onOpen={onOpenSymbol}
          />
        </div>
      </Section>

      {findings.length > 0 && (
        <Section title={`Findings (${findings.length})`}>
          <div className="divide-y divide-hairline">
            {findings.map((f) => (
              <FindingItem
                key={f.finding_id}
                finding={f}
                showType
                onOpenSymbol={onOpenSymbol}
              />
            ))}
          </div>
        </Section>
      )}

      {members.length > 0 && (
        <Section title="Classes and functions">
          <div className="divide-y divide-hairline">
            {members.map((s) => (
              <SymbolBlock
                key={s.stable_key}
                symbol={s}
                index={index}
                isFocused={s.stable_key === openKey}
                onOpenSymbol={onOpenSymbol}
                onShowInGraph={onShowInGraph}
              />
            ))}
          </div>
        </Section>
      )}
    </div>
  )
}
