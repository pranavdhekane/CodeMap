import { useEffect, useRef } from "react"
import { ArrowLeft } from "lucide-react"
import type { AnalysisRunDetails, RunEdge, RunSymbol } from "@/api/projects"
import { pluralize } from "@/utils/format"
import { FindingItem } from "./FindingsTab"
import { EmptyRow, Section, SymbolLink, Tag } from "./parts"
import { symbolLocation, type RunIndex } from "./runIndex"
import { Description, DocFacts, DocText, Steps } from "./SymbolDoc"
import { byFolder, membersOf, summaryOf } from "./docModel"
import { ENTRY_TAGS, symbolFacts } from "./symbolFacts"

interface DocsTabProps {
  files: AnalysisRunDetails["files"]
  index: RunIndex
  searchQuery: string
  /** Any symbol key: its module page is shown and scrolled to the symbol. */
  openKey: string | null
  onOpenSymbol: (key: string) => void
  onClose: () => void
  onShowInGraph: (key: string) => void
}

export function DocsTab(props: DocsTabProps) {
  const { files, index, searchQuery, openKey, onOpenSymbol } = props
  const openFile = openKey ? index.symbolByKey.get(openKey)?.file : undefined
  const openModule = openFile ? index.moduleByFile.get(openFile) : undefined
  if (openModule && openFile) {
    return <ModulePage {...props} module={openModule} path={openFile} />
  }

  const q = searchQuery.toLowerCase().trim()
  const matching = files.filter(
    (f) =>
      f.path.toLowerCase().includes(q) ||
      (index.symbolsByFile.get(f.path) ?? []).some((s) =>
        `${s.name} ${summaryOf(s)}`.toLowerCase().includes(q)
      )
  )
  if (matching.length === 0) {
    return (
      <div className="mt-6">
        <EmptyRow>Nothing in the docs matches the current search.</EmptyRow>
      </div>
    )
  }
  const hasDocs = [...index.symbolByKey.values()].some((s) => s.details?.doc)

  return (
    <div className="mt-6 space-y-8">
      <p className="max-w-3xl text-sm text-muted-foreground">
        {hasDocs
          ? "Every file and what it is for. Open one to read what each class and function does, step by step."
          : "This run was made before the step-by-step docs existed. Analyze the project again to get them."}
      </p>
      {byFolder(matching).map(([folder, folderFiles]) => (
        <section key={folder} className="border-t border-ink pt-4">
          <h2 className="text-base font-medium break-all text-ink">
            {folder ? `${folder}/` : "Top folder"}
          </h2>
          <ul className="mt-2 divide-y divide-hairline">
            {folderFiles.map((file) => {
              const module = index.moduleByFile.get(file.path)
              return (
                <li
                  key={file.file_id}
                  className="grid gap-x-6 gap-y-1 py-2.5 text-sm md:grid-cols-[14rem_minmax(0,1fr)_5rem] min-[1600px]:grid-cols-[18rem_minmax(0,1fr)_6rem]"
                >
                  {module ? (
                    <SymbolLink
                      symbolKey={module.stable_key}
                      label={file.path.split("/").at(-1)}
                      onOpen={onOpenSymbol}
                    />
                  ) : (
                    <span className="break-all">
                      {file.path.split("/").at(-1)}
                    </span>
                  )}
                  <span className="text-ink">
                    {file.parse_error ? (
                      <span className="break-all text-destructive">
                        Not analyzed: {file.parse_error}
                      </span>
                    ) : (
                      <DocText>{summaryOf(module)}</DocText>
                    )}
                  </span>
                  <span className="text-muted-foreground tabular-nums md:text-right">
                    {module &&
                      pluralize(Number(module.metrics.lines ?? 0), "line")}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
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
  openKey,
  onOpenSymbol,
  onShowInGraph,
}: {
  symbol: RunSymbol
  index: RunIndex
  openKey: string | null
  onOpenSymbol: (key: string) => void
  onShowInGraph: (key: string) => void
}) {
  const key = symbol.stable_key
  const outgoing = index.outgoing.get(key) ?? []
  const incoming = index.incoming.get(key) ?? []
  const details = symbol.details
  const isClass = symbol.kind === "class"
  const isFocused = key === openKey
  const members = membersOf(
    key,
    index.symbolsByFile.get(symbol.file ?? "") ?? []
  )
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
      <Description symbol={symbol} />
      {details?.doc && <DocFacts doc={details.doc} />}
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
          {details?.doc?.steps ? (
            <Steps
              doc={details.doc}
              title="What it does, in order"
              onOpenSymbol={onOpenSymbol}
            />
          ) : (
            <LinkList
              label="Calls"
              keys={targets(outgoing, "calls")}
              onOpen={onOpenSymbol}
            />
          )}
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
      {members.length > 0 && (
        <div className="space-y-2 border-l border-hairline pl-2 sm:pl-4">
          {members.map((member) => (
            <SymbolBlock
              key={member.stable_key}
              symbol={member}
              index={index}
              openKey={openKey}
              onOpenSymbol={onOpenSymbol}
              onShowInGraph={onShowInGraph}
            />
          ))}
        </div>
      )}
    </article>
  )
}

/** One line per class and function of a file, to find the right one quickly. */
function Contents({
  members,
  symbols,
  onOpenSymbol,
}: {
  members: RunSymbol[]
  symbols: RunSymbol[]
  onOpenSymbol: (key: string) => void
}) {
  return (
    <ul className="divide-y divide-hairline">
      {members.map((member) => {
        const inside = membersOf(member.stable_key, symbols)
        return (
          <li key={member.stable_key} className="py-2 text-sm">
            <ContentsRow symbol={member} onOpenSymbol={onOpenSymbol} />
            {inside.length > 0 && (
              <ul className="mt-1.5 space-y-1.5 pl-5">
                {inside.map((s) => (
                  <li key={s.stable_key}>
                    <ContentsRow symbol={s} onOpenSymbol={onOpenSymbol} />
                  </li>
                ))}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function ContentsRow({
  symbol,
  onOpenSymbol,
}: {
  symbol: RunSymbol
  onOpenSymbol: (key: string) => void
}) {
  return (
    <div className="grid gap-x-4 gap-y-0.5 sm:grid-cols-[15rem_minmax(0,1fr)]">
      <SymbolLink
        symbolKey={symbol.stable_key}
        label={symbol.kind === "class" ? `class ${symbol.name}` : symbol.name}
        onOpen={onOpenSymbol}
      />
      <span className="text-muted-foreground">
        <DocText>{summaryOf(symbol)}</DocText>
      </span>
    </div>
  )
}

/** The other files, to move around the docs without going back. */
function FileNav({
  files,
  index,
  path,
  onOpenSymbol,
}: {
  files: AnalysisRunDetails["files"]
  index: RunIndex
  path: string
  onOpenSymbol: (key: string) => void
}) {
  const current = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    // Scroll only this list, never the page.
    const button = current.current
    const nav = button?.closest("nav")
    if (button && nav) nav.scrollTop = button.offsetTop - nav.clientHeight / 2
  }, [path])

  return (
    <nav
      aria-label="Files"
      className="sticky top-20 hidden max-h-[calc(100vh-6rem)] space-y-4 self-start overflow-y-auto text-sm lg:block"
    >
      {byFolder(files).map(([folder, folderFiles]) => (
        <div key={folder}>
          <p className="font-medium break-all text-ink">
            {folder ? `${folder}/` : "Top folder"}
          </p>
          <ul className="mt-1 border-l border-hairline">
            {folderFiles.map((file) => {
              const module = index.moduleByFile.get(file.path)
              if (!module) return null
              const isCurrent = file.path === path
              return (
                <li key={file.file_id}>
                  <button
                    ref={isCurrent ? current : undefined}
                    type="button"
                    aria-current={isCurrent ? "page" : undefined}
                    onClick={() => onOpenSymbol(module.stable_key)}
                    className={`-ml-px block w-full cursor-pointer border-l py-1 pl-3 text-left break-all ${
                      isCurrent
                        ? "border-accent text-accent"
                        : "border-transparent text-muted-foreground hover:text-ink"
                    }`}
                  >
                    {file.path.split("/").at(-1)}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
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
}: DocsTabProps & { module: RunSymbol; path: string }) {
  const symbols = index.symbolsByFile.get(path) ?? []
  const outgoing = index.outgoing.get(module.stable_key) ?? []
  const incoming = index.incoming.get(module.stable_key) ?? []
  const parseError = files.find((f) => f.path === path)?.parse_error
  const findings = [
    ...new Set(
      symbols.flatMap((s) => index.findingsBySymbol.get(s.stable_key) ?? [])
    ),
  ]
  const members = membersOf(module.stable_key, symbols)
  const doc = module.details?.doc

  useEffect(() => {
    const target =
      openKey === module.stable_key ? "module-page" : `symbol-${openKey}`
    document.getElementById(target)?.scrollIntoView({ block: "start" })
  }, [openKey, module.stable_key])

  return (
    <div className="mt-6 grid gap-10 lg:grid-cols-[13rem_minmax(0,1fr)] min-[1600px]:grid-cols-[15.5rem_minmax(0,1fr)] min-[1600px]:gap-12 min-[1920px]:grid-cols-[17.5rem_minmax(0,1fr)]">
      <FileNav
        files={files}
        index={index}
        path={path}
        onOpenSymbol={onOpenSymbol}
      />
      <div id="module-page" className="min-w-0 scroll-mt-20 space-y-8">
        <div>
          <button
            type="button"
            onClick={onClose}
            className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground hover:text-ink"
          >
            <ArrowLeft className="size-3.5" />
            All files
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
          <div className="mt-4 space-y-3">
            <Description symbol={module} />
            {doc && <DocFacts doc={doc} />}
            {doc && (
              <Steps
                doc={doc}
                title="When you run this file"
                onOpenSymbol={onOpenSymbol}
              />
            )}
          </div>
        </div>

        {members.length > 0 && (
          <Section title="In this file">
            <Contents
              members={members}
              symbols={symbols}
              onOpenSymbol={onOpenSymbol}
            />
          </Section>
        )}

        <Section title="How it connects to other files">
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

        {members.length > 0 && (
          <Section title="Classes and functions in detail">
            <div className="divide-y divide-hairline">
              {members.map((s) => (
                <SymbolBlock
                  key={s.stable_key}
                  symbol={s}
                  index={index}
                  openKey={openKey}
                  onOpenSymbol={onOpenSymbol}
                  onShowInGraph={onShowInGraph}
                />
              ))}
            </div>
          </Section>
        )}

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
      </div>
    </div>
  )
}
