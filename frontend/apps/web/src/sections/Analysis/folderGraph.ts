import type { AnalysisRunDetails, RunSymbol } from "@/api/projects"
import { pluralize } from "@/utils/format"
import {
  belongsToMode,
  FOLDER_STYLE,
  GRAPH_NODE_LIMIT,
  MODE_RELATION,
  RELATION_LABELS,
  toGroups,
  wrapName,
  type GraphEdge,
  type GraphMode,
  type GraphNode,
  type GroupStyle,
} from "./graphModel"
import { shortName } from "./names"

/** The graph grouped by folder: a closed folder is one box, an open one holds its symbols. */

const FOLDER_PREFIX = "folder:"
/** More boxes than this cannot be read. The folders with the most symbols are kept. */
const FOLDER_LIMIT = 40

export const isFolderId = (id: string) => id.startsWith(FOLDER_PREFIX)

export function folderIdOf(symbol: RunSymbol): string {
  const path = symbol.file ?? ""
  return FOLDER_PREFIX + path.slice(0, Math.max(0, path.lastIndexOf("/")))
}

export const folderName = (id: string) =>
  id.slice(FOLDER_PREFIX.length) || "(top folder)"

export interface Folder {
  id: string
  /** Every symbol of the view in this folder, the most connected first. */
  members: string[]
}

/** The folders of a view, largest first. */
export function foldersOf(
  run: AnalysisRunDetails,
  mode: GraphMode,
  relations: GraphEdge[]
): Folder[] {
  const degree = new Map<string, number>()
  for (const r of relations) {
    if (r.kind !== MODE_RELATION[mode]) continue
    degree.set(r.source, (degree.get(r.source) ?? 0) + 1)
    degree.set(r.target, (degree.get(r.target) ?? 0) + 1)
  }
  const folders = new Map<string, string[]>()
  for (const symbol of run.symbols) {
    if (!belongsToMode(symbol, mode)) continue
    const id = folderIdOf(symbol)
    const members = folders.get(id)
    if (members) members.push(symbol.stable_key)
    else folders.set(id, [symbol.stable_key])
  }
  return [...folders]
    .map(([id, members]) => ({
      id,
      members: members.sort(
        (a, b) => (degree.get(b) ?? 0) - (degree.get(a) ?? 0)
      ),
    }))
    .sort((a, b) => b.members.length - a.members.length)
}

export function buildFolderGraph({
  folders,
  openIds,
  addedKeys,
  mode,
  unit,
  relations,
  colorOf,
  symbolByKey,
}: {
  folders: Folder[]
  openIds: ReadonlySet<string>
  /** Symbols to draw in an open folder even when it has more than fit. */
  addedKeys: string[]
  mode: GraphMode
  /** What the members are called, e.g. "module". */
  unit: [singular: string, plural: string]
  relations: GraphEdge[]
  colorOf: (symbol: RunSymbol) => GroupStyle
  symbolByKey: Map<string, RunSymbol>
}) {
  // Open folders stay, also when they are past the limit.
  const drawn = folders.filter((f, i) => i < FOLDER_LIMIT || openIds.has(f.id))
  const added = new Set(addedKeys)
  /** Symbol -> the node that stands for it: itself, or its folder. */
  const nodeOf = new Map<string, string>()
  const nodes: GraphNode[] = []
  const styles: GroupStyle[] = []
  for (const { id, members } of drawn) {
    const isOpen = openIds.has(id)
    const shown = isOpen
      ? members.filter((key, i) => i < GRAPH_NODE_LIMIT || added.has(key))
      : []
    for (const key of members) nodeOf.set(key, id)
    const count = pluralize(members.length, unit[0], unit[1])
    nodes.push({
      id,
      name: folderName(id),
      label: isOpen
        ? `${folderName(id)} (${shown.length < members.length ? `${shown.length} of ${count}` : count})`
        : `${wrapName(folderName(id).split("/").pop()!)}\n${count.replace(" ", "\n")}`,
      folder: { isOpen, members },
      degree: 0,
      ...FOLDER_STYLE,
    })
    for (const key of shown) {
      nodeOf.set(key, key)
      const symbol = symbolByKey.get(key)!
      const style = colorOf(symbol)
      styles.push(style)
      nodes.push({
        id: key,
        name: key,
        label: wrapName(shortName(key)),
        symbol,
        parent: id,
        degree: 0,
        color: style.color,
        ink: style.ink,
        border: style.border,
      })
    }
  }

  const merged = new Map<string, GraphEdge & { count: number }>()
  for (const r of relations) {
    if (r.kind !== MODE_RELATION[mode]) continue
    const source = nodeOf.get(r.source)
    const target = nodeOf.get(r.target)
    if (!source || !target) continue
    const isSymbolEdge = source === r.source && target === r.target
    if (!isSymbolEdge) {
      // Inside one folder: nothing to show between a folder and itself or its own symbols.
      const [from, to] = [r.source, r.target].map((key) =>
        folderIdOf(symbolByKey.get(key)!)
      )
      if (from === to) continue
    }
    const id = `${r.kind}|${source}|${target}`
    const edge = merged.get(id)
    if (edge) {
      edge.count++
      edge.label = `${RELATION_LABELS[r.kind]} ×${edge.count}`
      edge.inCycle ||= r.inCycle
      edge.inLoop ||= r.inLoop
      edge.isDeferred &&= r.isDeferred
    } else merged.set(id, { ...r, id, source, target, count: 1 })
  }

  const edges = [...merged.values()]
  const byId = new Map(nodes.map((n) => [n.id, n]))
  for (const { source, target } of edges) {
    byId.get(source)!.degree++
    if (target !== source) byId.get(target)!.degree++
  }
  return {
    nodes,
    edges,
    groups: toGroups(styles),
    hiddenFolders: folders.length - drawn.length,
  }
}
