import type {
  AnalysisRunDetails,
  RunEdge,
  RunFinding,
  RunSymbol,
} from "@/api/projects"

/** Lookups over one run, built once and shared by the analysis tabs. */
export interface RunIndex {
  symbolByKey: Map<string, RunSymbol>
  symbolsByFile: Map<string, RunSymbol[]>
  /** File path -> its module symbol. */
  moduleByFile: Map<string, RunSymbol>
  outgoing: Map<string, RunEdge[]>
  incoming: Map<string, RunEdge[]>
  findingsBySymbol: Map<string, RunFinding[]>
}

function push<T>(map: Map<string, T[]>, key: string, value: T) {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}

export function buildRunIndex(run: AnalysisRunDetails): RunIndex {
  const index: RunIndex = {
    symbolByKey: new Map(),
    symbolsByFile: new Map(),
    moduleByFile: new Map(),
    outgoing: new Map(),
    incoming: new Map(),
    findingsBySymbol: new Map(),
  }
  for (const symbol of run.symbols) {
    index.symbolByKey.set(symbol.stable_key, symbol)
    if (!symbol.file) continue
    push(index.symbolsByFile, symbol.file, symbol)
    if (symbol.kind === "module") index.moduleByFile.set(symbol.file, symbol)
  }
  for (const edge of run.edges) {
    push(index.outgoing, edge.source, edge)
    if (edge.target && edge.target !== edge.source) {
      push(index.incoming, edge.target, edge)
    }
  }
  for (const finding of run.findings) {
    for (const key of finding.symbols)
      push(index.findingsBySymbol, key, finding)
  }
  return index
}

export function symbolLocation(symbol: RunSymbol): string {
  if (!symbol.file) return "—"
  return symbol.start_line && symbol.kind !== "module"
    ? `${symbol.file}:${symbol.start_line}`
    : symbol.file
}
