import type {
  AnalysisRunDetails,
  EntryPoint,
  EntryPointType,
  RunFinding,
  RunSymbol,
} from "@/api/projects"
import { pluralize } from "@/utils/format"

/** What someone new to a project needs to know. Shared by the Overview tab and the guide. */

const HOTSPOT_ROWS = 5

export const ENTRY_LABELS: Record<Exclude<EntryPointType, "test">, string> = {
  "main-module": "Run with python -m",
  "main-block": "Scripts you can run directly",
  "main-function": "main() functions",
  handler: "Called by a framework (handlers)",
  exported: "Meant for other code to import (__all__)",
}

const HOTSPOTS = [
  {
    metric: "blast_radius",
    title: "Riskiest to change",
    hint: "How many functions depend on it, directly or through others",
    unit: ["affected", "affected"],
  },
  {
    metric: "complexity",
    title: "Most complex",
    hint: "Number of branches plus one. Above 10 is hard to test",
    unit: ["", ""],
    min: 5,
  },
  {
    metric: "fan_in",
    title: "Most called",
    hint: "Central code that many functions call directly",
    unit: ["caller", "callers"],
  },
  {
    metric: "fan_out",
    title: "Coordinators",
    hint: "They call the most other functions, so they show how parts fit together",
    unit: ["called", "called"],
  },
  {
    metric: "lines",
    title: "Longest",
    hint: "Candidates for splitting",
    unit: ["line", "lines"],
  },
  {
    metric: "loop_depth",
    title: "Deepest nested loops",
    hint: "Check these if the code is slow",
    unit: ["level", "levels"],
    min: 2,
  },
]

/** Graph ids of module-level code look like `pkg.mod.<module>`; the symbol is the module. */
export function symbolKeyOf(id: string): string {
  return id.replace(/\.<(module|main)>$/, "")
}

/** Same rule as `_is_test_path` in the analyzer. */
function isTestFile(path: string | null | undefined): boolean {
  if (!path) return false
  const folders = path.split("/")
  const name = folders.pop()!
  return (
    name.startsWith("test_") ||
    name.endsWith("_test.py") ||
    name === "conftest.py" ||
    folders.some((f) => f === "tests" || f === "test")
  )
}

const isFunction = (s: RunSymbol) =>
  s.kind === "function" || s.kind === "method"

/** First paragraph of a docstring, on one line. */
export function firstParagraph(docstring?: string | null): string {
  const text = (docstring ?? "")
    .trim()
    .split(/\n\s*\n/)[0]
    .replace(/\s+/g, " ")
  return text.length > 200 ? `${text.slice(0, 199).trimEnd()}…` : text
}

/** Entry points by type. Those in test files are only counted. */
export function entryPoints(symbols: RunSymbol[]) {
  const byType = new Map<
    EntryPointType,
    { symbol: RunSymbol; entry: EntryPoint }[]
  >()
  let tests = 0
  for (const symbol of symbols) {
    for (const entry of symbol.details?.entry_points ?? []) {
      if (entry.type === "test") tests++
      if (entry.type === "test" || isTestFile(symbol.file)) continue
      const rows = byType.get(entry.type) ?? []
      rows.push({ symbol, entry })
      byType.set(entry.type, rows)
    }
  }
  return { byType, tests }
}

/** The functions that stand out by each measure. Tests are left out. */
export function hotspots(symbols: RunSymbol[]) {
  const functions = symbols.filter((s) => isFunction(s) && !isTestFile(s.file))
  return HOTSPOTS.map(({ metric, min = 1, unit, ...table }) => ({
    ...table,
    metric,
    rows: functions
      .filter((s) => (s.metrics[metric] ?? 0) >= min)
      .sort((a, b) => b.metrics[metric] - a.metrics[metric])
      .slice(0, HOTSPOT_ROWS)
      .map((symbol) => {
        const value = symbol.metrics[metric]
        return { symbol, value, unit: unit[value === 1 ? 0 : 1] }
      }),
  })).filter((table) => table.rows.length > 0)
}

interface FindingGroup {
  type: string
  /** The most serious severity in the group. */
  severity: RunFinding["severity"]
  findings: RunFinding[]
}

/** Findings by type, the most serious types and findings first. */
export function findingGroups(findings: RunFinding[]): FindingGroup[] {
  const groups = new Map<string, FindingGroup>()
  for (const severity of ["high", "medium", "low"] as const) {
    for (const finding of findings) {
      if (finding.severity !== severity) continue
      const { type } = finding
      const group = groups.get(type)
      if (group) group.findings.push(finding)
      else groups.set(type, { type, severity, findings: [finding] })
    }
  }
  return [...groups.values()]
}

/** For example "6 high, 14 medium". */
export function severityCounts({ findings }: FindingGroup): string {
  return (["high", "medium", "low"] as const)
    .map((severity) => ({
      severity,
      count: findings.filter((f) => f.severity === severity).length,
    }))
    .filter(({ count }) => count > 0)
    .map(({ severity, count }) => `${count.toLocaleString()} ${severity}`)
    .join(", ")
}

/** How the parts of the project depend on each other, without its tests. */
export function architecture(run: AnalysisRunDetails) {
  const { groups, level } = run.summary!.dossier.architecture
  const modules = run.symbols.filter((s) => s.kind === "module")
  const isTestGroup = (name: string) => {
    const members = modules.filter(
      (m) => m.stable_key === name || m.stable_key.startsWith(`${name}.`)
    )
    return members.length > 0 && members.every((m) => isTestFile(m.file))
  }
  const tests = new Set(groups.map((g) => g.name).filter(isTestGroup))
  const parts = groups
    .filter((g) => !tests.has(g.name))
    .map((g) => ({
      ...g,
      depends_on: g.depends_on.filter((name) => !tests.has(name)),
      used_by: g.used_by.filter((name) => !tests.has(name)),
    }))
  // One file per part would only repeat the list of files.
  const isUseful = parts.length > 1 && parts.some((g) => g.modules > 1)
  return { level, parts: isUseful ? parts : [], hasTests: tests.size > 0 }
}

/** The size of the project and how it is started, in two sentences. */
export function projectSummary(run: AnalysisRunDetails): string {
  const functions = run.symbols.filter(isFunction).length
  const classes = run.symbols.filter((s) => s.kind === "class").length
  const starts = new Set(
    [...entryPoints(run.symbols).byType]
      .filter(([type]) => type !== "exported")
      .flatMap(([, rows]) => rows.map((r) => r.symbol.stable_key))
  ).size
  return (
    `This project has ${pluralize(run.files.length, "Python file")} with ` +
    `${pluralize(functions, "function")} and ${pluralize(classes, "class", "classes")}. ` +
    (starts > 0
      ? `It can be started or called from outside in ${pluralize(starts, "place")}.`
      : "It has no obvious starting point, so it is probably a library.")
  )
}

/** The few things to look at first. Anything the project does not have is undefined. */
export function startHere(run: AnalysisRunDetails) {
  const order = run.summary!.dossier.reading_order
  const topPackage = run.symbols.find(
    (s) =>
      s.kind === "module" &&
      !s.stable_key.includes(".") &&
      s.details?.is_package &&
      s.docstring &&
      !isTestFile(s.file)
  )
  // With several top folders, one package's notes describe only that part.
  const topFolders = new Set(
    run.files
      .filter((f) => f.path.includes("/") && !isTestFile(f.path))
      .map((f) => f.path.split("/")[0])
  )
  const isWholeProject =
    topFolders.size <= 1 || !topPackage?.file?.includes("/")
  const described = order.find((item) => item.summary)
  const about = topPackage
    ? {
        label: isWholeProject ? "What it is" : "What one part of it is",
        module: topPackage.stable_key,
        text: firstParagraph(topPackage.docstring),
      }
    : described && {
        // One file's notes do not describe the whole project, so do not claim that.
        label: "What it does, from one file",
        module: described.module,
        text: described.summary,
      }
  return {
    about,
    firstFile: order.at(0),
    riskiest: hotspots(run.symbols)
      .find((t) => t.metric === "blast_radius")
      ?.rows.at(0),
    problem: findingGroups(run.findings).find((g) => g.severity !== "low"),
  }
}
