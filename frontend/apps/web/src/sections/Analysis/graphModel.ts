import type { AnalysisRunDetails, RunEdge, RunSymbol } from "@/api/projects"
import type { Cycle } from "./cycles"
import { shortName } from "./names"
import type { RunIndex } from "./runIndex"

/** Which nodes and relationships the graph draws. Drawing itself is in GraphCanvas. */

export type GraphMode = "import" | "call" | "class"
export type RelationKind = RunEdge["kind"] | "contains"

export interface GraphNode {
  id: string
  /** Name broken into lines that fit inside the circle. */
  label: string
  /** Full name: the symbol's key or the folder's path. */
  name: string
  /** Not set on folders. */
  symbol?: RunSymbol
  /** Only set on folders, when the graph is grouped by folder. */
  folder?: { isOpen: boolean; members: string[] }
  /** The open folder this node is drawn in. */
  parent?: string
  /** Relationships drawn on this node. */
  degree: number
  color: string
  ink: string
  border: string
}

export interface GraphEdge {
  id: string
  source: string
  target: string
  kind: RelationKind
  label: string
  inLoop: boolean
  /** Import inside a function or under TYPE_CHECKING: it does not run at load time. */
  isDeferred: boolean
  /** Both ends are in the same cycle. */
  inCycle: boolean
}

export interface GroupStyle {
  name: string
  color: string
  ink: string
  border: string
}

/** Most connected symbols drawn at first; more names than this are too small to read. */
export const GRAPH_NODE_LIMIT = 30
/** Neighbours added by one expand. */
export const EXPAND_LIMIT = 25

/**
 * The app's own colours: the orange accent and its tints, paper, and greys. Fixed order.
 * Every pair can be told apart with full and with colour-blind vision, since any two nodes
 * can sit side by side.
 */
const PALETTE: Omit<GroupStyle, "name">[] = [
  { color: "#f15a24", ink: "#1a1a1a" },
  { color: "#f5f5f5", ink: "#1a1a1a" },
  { color: "#9a9aa3", ink: "#1a1a1a" },
  { color: "#ffb088", ink: "#1a1a1a" },
  { color: "#a83c10", ink: "#ffffff" },
  { color: "#5a5a64", ink: "#ffffff" },
].map((style) => ({ ...style, border: style.color }))
/** An empty circle: filled with the canvas background. */
const OTHER: GroupStyle = {
  name: "Other",
  color: "#1c1c1e",
  ink: "#f5f5f5",
  border: "#9a9aa3",
}

/** Folders look like `Other`; their box shape tells them apart. */
export const FOLDER_STYLE = {
  color: OTHER.color,
  ink: OTHER.ink,
  border: OTHER.border,
}

const KIND_NAMES: Record<RunSymbol["kind"], string> = {
  module: "Module",
  function: "Function",
  class: "Class",
  method: "Method",
}
const KIND_ORDER = Object.keys(KIND_NAMES) as RunSymbol["kind"][]

export const RELATION_LABELS: Record<RelationKind, string> = {
  imports: "IMPORTS",
  calls: "CALLS",
  inherits: "INHERITS",
  contains: "CONTAINS",
}

export function belongsToMode(symbol: RunSymbol, mode: GraphMode): boolean {
  if (mode === "import") return symbol.kind === "module"
  if (mode === "class") return symbol.kind === "class"
  return symbol.kind === "function" || symbol.kind === "method"
}

export const MODE_RELATION: Record<GraphMode, RelationKind> = {
  import: "imports",
  call: "calls",
  class: "inherits",
}

/** Every relationship with both ends in the project, including parent -> member. */
export function buildRelations(
  run: AnalysisRunDetails,
  index: RunIndex,
  cycles: Cycle[]
) {
  // A symbol is in at most one cycle of each kind: overlapping cycles are reported as one.
  const cycleOf = {
    imports: new Map<string, number>(),
    calls: new Map<string, number>(),
  }
  for (const cycle of cycles) {
    const map = cycle.graph === "import" ? cycleOf.imports : cycleOf.calls
    for (const key of cycle.members) map.set(key, cycle.id)
  }
  const relations: GraphEdge[] = []
  const seen = new Set<string>()
  const add = (edge: Omit<GraphEdge, "id">) => {
    const id = `${edge.kind}|${edge.source}|${edge.target}`
    if (seen.has(id)) return
    seen.add(id)
    relations.push({ ...edge, id })
  }
  for (const e of run.edges) {
    if (!e.target) continue
    if (!index.symbolByKey.has(e.source) || !index.symbolByKey.has(e.target)) {
      continue
    }
    const count = e.details?.count ?? 1
    const cycle =
      e.kind === "inherits" || e.source === e.target
        ? undefined
        : cycleOf[e.kind].get(e.source)
    add({
      source: e.source,
      target: e.target,
      kind: e.kind,
      label: `${RELATION_LABELS[e.kind]}${e.kind === "calls" && count > 1 ? ` ×${count}` : ""}`,
      inLoop: Boolean(e.details?.in_loop),
      isDeferred: Boolean(e.details?.deferred || e.details?.typing_only),
      inCycle:
        cycle !== undefined &&
        e.kind !== "inherits" &&
        cycleOf[e.kind].get(e.target) === cycle,
    })
  }
  for (const s of run.symbols) {
    const parent =
      s.parent_key ??
      (s.kind !== "module" && s.file
        ? index.moduleByFile.get(s.file)?.stable_key
        : undefined)
    if (!parent || !index.symbolByKey.has(parent)) continue
    add({
      source: parent,
      target: s.stable_key,
      kind: "contains",
      label: RELATION_LABELS.contains,
      inLoop: false,
      isDeferred: false,
      inCycle: false,
    })
  }
  return relations
}

/** Neighbours of a node, those with the most relationships to it first. */
export function neighboursOf(key: string, relations: GraphEdge[]): string[] {
  const weight = new Map<string, number>()
  for (const r of relations) {
    const other =
      r.source === key ? r.target : r.target === key ? r.source : null
    if (!other || other === key) continue
    weight.set(
      other,
      (weight.get(other) ?? 0) + (r.kind === "contains" ? 1 : 2)
    )
  }
  return [...weight].sort((a, b) => b[1] - a[1]).map(([other]) => other)
}

/**
 * The most connected symbols of a view, how many there are in total, and those left out
 * because nothing links them to the rest. If nothing is linked at all, all are drawn.
 */
export function startingNodes(
  run: AnalysisRunDetails,
  mode: GraphMode,
  relations: GraphEdge[]
): { keys: string[]; total: number; unconnected: string[] } {
  const candidates = run.symbols.filter((s) => belongsToMode(s, mode))
  const degree = new Map(candidates.map((s) => [s.stable_key, 0]))
  for (const r of relations) {
    if (r.kind !== MODE_RELATION[mode] || r.source === r.target) continue
    const from = degree.get(r.source)
    const to = degree.get(r.target)
    if (from === undefined || to === undefined) continue
    degree.set(r.source, from + 1)
    degree.set(r.target, to + 1)
  }
  const ranked = [...degree].sort((a, b) => b[1] - a[1])
  const linked = ranked.filter(([, count]) => count > 0)
  const drawn = linked.length > 0 ? linked : ranked
  const keysOf = (rows: [string, number][]) =>
    rows.slice(0, GRAPH_NODE_LIMIT).map(([key]) => key)
  const top = new Set(keysOf(drawn))
  // Some may link only to symbols past the limit; on their own they explain nothing.
  const linkedInTop = new Set(
    relations
      .filter(
        (r) =>
          r.kind === MODE_RELATION[mode] &&
          r.source !== r.target &&
          top.has(r.source) &&
          top.has(r.target)
      )
      .flatMap((r) => [r.source, r.target])
  )
  return {
    keys: [...top].filter(
      (key) => linkedInTop.size === 0 || linkedInTop.has(key)
    ),
    total: drawn.length,
    unconnected: linked.length > 0 ? keysOf(ranked.slice(linked.length)) : [],
  }
}

/** More circles than this cannot be read, even when only cycles are shown. */
const CYCLE_NODE_LIMIT = 60

/** Only the members of the given cycles, the smallest cycles first so they are shown whole. */
export function cycleNodes(cycles: Cycle[]) {
  const all = new Set(
    [...cycles]
      .sort((a, b) => a.members.length - b.members.length)
      .flatMap((c) => c.members)
  )
  return {
    keys: [...all].slice(0, CYCLE_NODE_LIMIT),
    total: all.size,
    unconnected: [] as string[],
  }
}

/** Module graph: colour by package. Function and class graphs: by module. */
function groupName(symbol: RunSymbol, mode: GraphMode, index: RunIndex) {
  const module =
    (symbol.file && index.moduleByFile.get(symbol.file)) || undefined
  const key = module?.stable_key ?? symbol.stable_key
  if (mode !== "import" || module?.details?.is_package) return key
  return key.includes(".") ? key.slice(0, key.lastIndexOf(".")) : "(top level)"
}

/** Colour of each symbol. Based on the starting nodes, so expanding never repaints. */
export function buildColoring(
  mode: GraphMode,
  focusKey: string | null,
  startKeys: string[],
  index: RunIndex
): (symbol: RunSymbol) => GroupStyle {
  if (focusKey) {
    return (symbol) => ({
      name: KIND_NAMES[symbol.kind],
      ...PALETTE[KIND_ORDER.indexOf(symbol.kind)],
    })
  }
  const sizes = new Map<string, number>()
  for (const key of startKeys) {
    const symbol = index.symbolByKey.get(key)
    if (!symbol) continue
    const name = groupName(symbol, mode, index)
    sizes.set(name, (sizes.get(name) ?? 0) + 1)
  }
  const styles = new Map(
    [...sizes]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, PALETTE.length)
      .map(([name], i) => [name, { name, ...PALETTE[i] }])
  )
  return (symbol) => styles.get(groupName(symbol, mode, index)) ?? OTHER
}

const LINE_LENGTH = 10
const MAX_LINES = 3

/** Break a name at underscores, dots and capitals so it fits inside a circle. */
export function wrapName(name: string): string {
  const parts = name.match(
    /__\w+?__|_*[A-Z]+(?![a-z])[_.]?|_*[A-Z]?[^A-Z_.]+[_.]?|[_.]+/g
  ) ?? [name]
  const lines: string[] = []
  let line = ""
  for (const part of parts) {
    if (line && (line + part).replace(/[_.]+$/, "").length > LINE_LENGTH) {
      lines.push(line)
      line = ""
    }
    line += part
    while (line.length > LINE_LENGTH + 1) {
      lines.push(line.slice(0, LINE_LENGTH))
      line = line.slice(LINE_LENGTH)
    }
  }
  if (line) lines.push(line)
  if (lines.length <= MAX_LINES) return lines.join("\n")
  return [
    ...lines.slice(0, MAX_LINES - 1),
    `${lines[MAX_LINES - 1].slice(0, LINE_LENGTH - 1)}…`,
  ].join("\n")
}

/** Legend entries: each style once with how often it is used, `Other` last. */
export function toGroups(styles: GroupStyle[]) {
  const groups = new Map<string, GroupStyle & { count: number }>()
  for (const style of styles) {
    const group = groups.get(style.name)
    if (group) group.count++
    else groups.set(style.name, { ...style, count: 1 })
  }
  return [...groups.values()].sort(
    (a, b) =>
      Number(a.name === OTHER.name) - Number(b.name === OTHER.name) ||
      b.count - a.count
  )
}

export function buildGraph(
  keys: Iterable<string>,
  relations: GraphEdge[],
  hiddenKinds: ReadonlySet<RelationKind>,
  colorOf: (symbol: RunSymbol) => GroupStyle,
  index: RunIndex
) {
  const visible = new Set(keys)
  const available = relations.filter(
    (r) => visible.has(r.source) && visible.has(r.target)
  )
  const edges = available.filter((r) => !hiddenKinds.has(r.kind))
  const degree = new Map<string, number>()
  for (const { source, target } of edges) {
    degree.set(source, (degree.get(source) ?? 0) + 1)
    if (target !== source) degree.set(target, (degree.get(target) ?? 0) + 1)
  }
  const nodes: GraphNode[] = []
  const styles: GroupStyle[] = []
  for (const key of visible) {
    const symbol = index.symbolByKey.get(key)
    if (!symbol) continue
    const style = colorOf(symbol)
    styles.push(style)
    nodes.push({
      id: key,
      name: key,
      label: wrapName(shortName(key)),
      symbol,
      degree: degree.get(key) ?? 0,
      color: style.color,
      ink: style.ink,
      border: style.border,
    })
  }
  const relationCounts = new Map<RelationKind, number>()
  for (const r of available) {
    relationCounts.set(r.kind, (relationCounts.get(r.kind) ?? 0) + 1)
  }
  return {
    nodes,
    edges,
    relationCounts,
    groups: toGroups(styles),
  }
}
