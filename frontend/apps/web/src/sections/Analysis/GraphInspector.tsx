import { ArrowLeft } from "lucide-react"
import type { RunEdge, RunSymbol } from "@/api/projects"
import type { GraphNode } from "./graphModel"
import { symbolLocation, type RunIndex } from "./runIndex"
import { summaryOf } from "./docModel"
import { symbolFacts } from "./symbolFacts"

interface GraphInspectorProps {
  symbol: RunSymbol | undefined
  /** The selected node when it is a folder. */
  folder: GraphNode | undefined
  nodes: GraphNode[]
  matches: Set<string> | null
  index: RunIndex
  focusKey: string | null
  hasExpandedLayout: boolean
  onSelect: (key: string | null) => void
  onGoTo: (key: string) => void
  onExpand: (key: string) => void
  onFocus: (key: string) => void
  onOpenSymbol: (key: string) => void
}

export function GraphInspector(props: GraphInspectorProps) {
  return (
    <aside
      className={`overflow-y-auto border-t border-canvas-hairline bg-canvas-panel p-4 lg:border-t-0 lg:border-l ${
        props.hasExpandedLayout
          ? "min-h-0"
          : "max-h-[560px] lg:max-h-[720px] min-[1600px]:max-h-[clamp(720px,74vh,980px)]"
      }`}
    >
      {props.symbol ? (
        <SymbolDetails {...props} symbol={props.symbol} />
      ) : props.folder?.folder ? (
        <FolderDetails
          onSelect={props.onSelect}
          onGoTo={props.onGoTo}
          onExpand={props.onExpand}
          node={props.folder}
          folder={props.folder.folder}
        />
      ) : (
        <NodeList {...props} />
      )}
    </aside>
  )
}

/** The same nodes as the drawing, reachable by keyboard and screen reader. */
function NodeList({ nodes, matches, onSelect }: GraphInspectorProps) {
  const listed = matches ? nodes.filter((n) => matches.has(n.id)) : nodes
  return (
    <>
      <h3 className="font-medium">
        {matches ? "Matches" : "Most connected first"}
      </h3>
      {listed.length === 0 && (
        <p className="mt-2 text-canvas-muted">
          Nothing in this graph matches your search.
        </p>
      )}
      <ul className="mt-2">
        {[...listed]
          .sort((a, b) => b.degree - a.degree)
          .map((n) => (
            <li key={n.id}>
              <button
                type="button"
                title={n.name}
                onClick={() => onSelect(n.id)}
                className="flex w-full cursor-pointer items-center gap-2 py-1 text-left hover:text-canvas-accent"
              >
                <span
                  className={`size-2.5 shrink-0 border ${n.folder ? "border-dashed" : "rounded-full"}`}
                  style={{ backgroundColor: n.color, borderColor: n.border }}
                />
                <span className="truncate font-mono text-xs">{n.name}</span>
                <span className="ml-auto text-xs text-canvas-muted tabular-nums">
                  {n.degree}
                </span>
              </button>
            </li>
          ))}
      </ul>
    </>
  )
}

function BackToNodes({ onSelect }: Pick<GraphInspectorProps, "onSelect">) {
  return (
    <button
      type="button"
      onClick={() => onSelect(null)}
      className="mb-3 flex cursor-pointer items-center gap-2 text-xs text-canvas-muted hover:text-canvas-ink"
    >
      <ArrowLeft className="size-3.5" />
      All nodes
    </button>
  )
}

function FolderDetails({
  node,
  folder,
  onSelect,
  onGoTo,
  onExpand,
}: Pick<GraphInspectorProps, "onSelect" | "onGoTo" | "onExpand"> & {
  node: GraphNode
  folder: NonNullable<GraphNode["folder"]>
}) {
  return (
    <div className="space-y-4">
      <div>
        <BackToNodes onSelect={onSelect} />
        <h3 className="font-mono text-base font-medium break-all">
          {node.name}
        </h3>
        <p className="mt-0.5 text-xs text-canvas-muted">Folder</p>
      </div>
      <div className="text-canvas-accent">
        <Action onClick={() => onExpand(node.id)}>
          {folder.isOpen ? "Close folder" : "Open folder"}
        </Action>
      </div>
      <div>
        <h4 className="text-xs text-canvas-muted">
          In this folder ({folder.members.length})
        </h4>
        <KeyList keys={folder.members} onGoTo={onGoTo} />
      </div>
    </div>
  )
}

function KeyList({
  keys,
  onGoTo,
}: {
  keys: string[]
  onGoTo: (key: string) => void
}) {
  return (
    <ul className="mt-1 max-h-48 space-y-0.5 overflow-y-auto">
      {keys.map((key) => (
        <li key={key}>
          <button
            type="button"
            onClick={() => onGoTo(key)}
            className="cursor-pointer text-left font-mono text-xs break-all hover:text-canvas-accent"
          >
            {key}
          </button>
        </li>
      ))}
    </ul>
  )
}

function SymbolDetails({
  symbol,
  index,
  focusKey,
  onSelect,
  onGoTo,
  onExpand,
  onFocus,
  onOpenSymbol,
}: GraphInspectorProps & { symbol: RunSymbol }) {
  const key = symbol.stable_key
  const outgoing = index.outgoing.get(key) ?? []
  const incoming = index.incoming.get(key) ?? []
  const to = (kind: RunEdge["kind"]) =>
    outgoing.flatMap((e) => (e.kind === kind && e.target ? [e.target] : []))
  const from = (kind: RunEdge["kind"]) =>
    incoming.filter((e) => e.kind === kind).map((e) => e.source)
  const groups: [string, string[]][] = [
    ["Imported by", from("imports")],
    ["Imports", to("imports")],
    ["Called by", from("calls")],
    ["Calls", to("calls")],
    ["Subclasses", from("inherits")],
    ["Inherits from", to("inherits")],
  ]
  const parameters = symbol.signature.filter(
    (item) => item.role === "return" || item.name !== "self"
  )

  return (
    <div className="space-y-4">
      <div>
        <BackToNodes onSelect={onSelect} />
        <h3 className="font-mono text-base font-medium break-all">
          {symbol.name}
        </h3>
        <p className="mt-0.5 text-xs text-canvas-muted">
          <span className="capitalize">{symbol.kind}</span> in{" "}
          <span className="font-mono break-all">{symbolLocation(symbol)}</span>
        </p>
      </div>

      <p className="line-clamp-5 whitespace-pre-line">
        {symbol.docstring || summaryOf(symbol).replaceAll("`", "")}
      </p>

      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-canvas-accent">
        <Action onClick={() => onOpenSymbol(key)}>Read the docs</Action>
        <Action onClick={() => onExpand(key)}>Add neighbours</Action>
        {focusKey !== key && (
          <Action onClick={() => onFocus(key)}>Show only this</Action>
        )}
      </div>

      <ul className="space-y-0.5 text-canvas-muted">
        {symbolFacts(symbol).map((fact) => (
          <li key={fact} className="first-letter:uppercase">
            {fact}
          </li>
        ))}
      </ul>

      {parameters.length > 0 && (
        <div>
          <h4 className="text-xs text-canvas-muted">Parameters and result</h4>
          <ul className="mt-1 space-y-0.5 font-mono text-xs">
            {parameters.map((item, i) => (
              <li key={i} className="break-all">
                {item.role === "return" ? "returns" : item.name}
                <span className="text-canvas-muted">
                  : {item.type || "no type given"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {groups.map(([label, keys]) =>
        keys.length > 0 ? (
          <div key={label}>
            <h4 className="text-xs text-canvas-muted">
              {label} ({new Set(keys).size})
            </h4>
            <KeyList keys={[...new Set(keys)]} onGoTo={onGoTo} />
          </div>
        ) : null
      )}
    </div>
  )
}

function Action({
  onClick,
  children,
}: {
  onClick: () => void
  children: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="cursor-pointer hover:underline"
    >
      {children}
    </button>
  )
}
