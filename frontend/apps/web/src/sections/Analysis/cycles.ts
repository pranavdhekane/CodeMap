import type { AnalysisRunDetails, RunFinding } from "@/api/projects"
import { shortName } from "./names"

/** Cycles: files that import each other, or functions that call each other, in a circle. */

/** Value of the findings filter that shows both kinds. */
export const CYCLES_FILTER = "cycles"

/** The graph that shows a kind of cycle. */
const CYCLE_GRAPHS = { import_cycle: "import", call_cycle: "call" } as const
export type CycleGraph = (typeof CYCLE_GRAPHS)[keyof typeof CYCLE_GRAPHS]

/** What the graph is narrowed to: every cycle it can show, or one of them. */
export type CycleChoice = "all" | number

export interface Cycle {
  id: number
  graph: CycleGraph
  members: string[]
  /** For example "orders → billing (2 files)". */
  label: string
}

export function isCycle(finding: RunFinding): boolean {
  return finding.type in CYCLE_GRAPHS
}

export function cyclesOf(run: AnalysisRunDetails): Cycle[] {
  return run.findings.flatMap((f) => {
    if (!isCycle(f)) return []
    const graph = CYCLE_GRAPHS[f.type as keyof typeof CYCLE_GRAPHS]
    const names = f.symbols.slice(0, 3).map(shortName).join(" ↔ ")
    const unit = graph === "import" ? "files" : "functions"
    return {
      id: f.finding_id,
      graph,
      members: f.symbols,
      label: `${names}${f.symbols.length > 3 ? " …" : ""} (${f.symbols.length} ${unit})`,
    }
  })
}
