import type {
  AnalysisRunDetails,
  ProjectItem,
  RunFinding,
  RunSymbol,
  SymbolDoc,
} from "@/api/projects"
import { formatFindingType, pluralize } from "@/utils/format"
import { FINDING_HELP, plainDescription } from "./findingHelp"
import {
  architecture,
  ENTRY_LABELS,
  entryPoints,
  findingGroups,
  hotspots,
  isTestFile,
  projectSummary,
  severityCounts,
  startHere,
  symbolKeyOf,
} from "./overviewModel"
import { buildRunIndex, symbolLocation } from "./runIndex"
import { byFolder, membersOf, summaryOf } from "./docModel"

/**
 * The downloadable project guide. It has to read well both rendered and as plain text, so it
 * uses short lists, one small table, and the same plain explanations as the app.
 */

const LIST_ROWS = 10
/** A bigger diagram is too tangled to read. */
const DIAGRAM_PARTS = 12

const code = (text: string) => `\`${text}\``

/** Text from the analyzed code: keep it from being read as markdown. */
function prose(text: string): string {
  return text
    .split(/(`+[^`]*`+)/)
    .map((part, i) =>
      i % 2
        ? part
        : part
            .replace(/([*<[\]|])/g, "\\$1")
            .replace(/\b__\w+?__\b/g, (name) => code(name))
    )
    .join("")
}

const more = (total: number, unit: string) =>
  total > LIST_ROWS
    ? [`- and ${pluralize(total - LIST_ROWS, `more ${unit}`)}`]
    : []

const CERTAINTY_NOTES = {
  certain: "",
  likely: " Likely, not certain.",
  uncertain: " Not sure: check by hand.",
}

function findingLines(finding: RunFinding): string[] {
  const text = plainDescription(finding.description)
    .split(/('?[A-Za-z_]\w*(?:\.\w+)*'?)/)
    .map((part) => {
      const key = part.replaceAll("'", "")
      return finding.symbols.includes(key) ? code(key) : part
    })
    .join("")
  const { path, line } = finding.details ?? {}
  const where = path ? ` (${code(line ? `${path}:${line}` : path)})` : ""
  const hops = (finding.details?.hops ?? []).map(
    (hop) =>
      `  - ${code(hop.src)}${hop.line ? `, line ${hop.line}` : ""}: ${code(hop.statement ?? `calls ${hop.dst}`)}`
  )
  return [
    `- ${prose(text).replace(/\.$/, "")}${where}.${CERTAINTY_NOTES[finding.certainty]}`,
    ...hops,
  ]
}

function startSection(run: AnalysisRunDetails): string[] {
  const { about, firstFile, riskiest, problem } = startHere(run)
  const lines = ["## Start here", "", projectSummary(run), ""]
  if (about) {
    lines.push(
      `- **${about.label}:** ${prose(about.text)} (from the notes in ${code(about.module)})`
    )
  }
  if (firstFile) {
    lines.push(
      `- **Open this file first:** ${code(firstFile.module)} (${prose(firstFile.why)})`
    )
  }
  if (riskiest) {
    lines.push(
      `- **Be careful changing:** ${code(riskiest.symbol.stable_key)}. A change here can affect ${pluralize(riskiest.value, "function")}.`
    )
  }
  if (problem) {
    lines.push(
      `- **Look into first:** ${formatFindingType(problem.type)} (${problem.findings.length} found). See "Needs attention" below.`
    )
  }
  return lines
}

function readingSection(run: AnalysisRunDetails): string[] {
  const { reading_order: order, foundations } = run.summary!.dossier
  if (order.length === 0) return []
  const lines = [
    "## Read the files in this order",
    "",
    "Where the project starts comes first, then what that imports.",
    "",
    ...order.map(
      (item, i) =>
        `${i + 1}. ${code(item.module)} (${prose(item.why)})${item.summary ? `: ${prose(item.summary)}` : ""}`
    ),
  ]
  if (foundations.length > 0) {
    lines.push(
      "",
      `Many files build on these: ${foundations.map(code).join(", ")}.`
    )
  }
  return lines
}

function entrySection(run: AnalysisRunDetails): string[] {
  const { byType, tests } = entryPoints(run.symbols)
  const lines = [
    "## Where it starts",
    "",
    byType.size > 0
      ? "Code that is run or used from outside the project."
      : "No starting point found. This looks like a library.",
  ]
  for (const [type, label] of Object.entries(ENTRY_LABELS)) {
    const rows = byType.get(type as keyof typeof ENTRY_LABELS)
    if (!rows) continue
    lines.push("", `### ${prose(label)}`, "")
    for (const { symbol, entry } of rows.slice(0, LIST_ROWS)) {
      const detail = type === "handler" ? `: ${code(entry.detail)}` : ""
      lines.push(
        `- ${code(symbol.stable_key)} in ${code(symbolLocation(symbol))}${detail}`
      )
    }
    lines.push(...more(rows.length, "place"))
  }
  if (tests > 0) {
    lines.push(
      "",
      `Tests and fixtures are not listed (${tests.toLocaleString("en")}).`
    )
  }
  return lines
}

function flowSection(run: AnalysisRunDetails): string[] {
  // A flow that only repeats calls listed before it adds nothing.
  const flows = run.summary!.dossier.flows.filter((flow) =>
    flow.calls.some((row) => row.id && !row.repeated)
  )
  if (flows.length === 0) return []
  const lines = [
    "## What happens when it runs",
    "",
    "Each starting point, the project functions it calls, and what those call (up to 3 levels).",
  ]
  for (const flow of flows) {
    lines.push(
      "",
      `### ${code(symbolKeyOf(flow.id))}`,
      "",
      `Reaches ${pluralize(flow.reaches, "function")}.`,
      ""
    )
    for (const row of flow.calls) {
      const notes = [
        row.in_loop && "in a loop",
        row.repeated && "shown above",
      ].filter(Boolean)
      const text = row.id
        ? code(symbolKeyOf(row.id))
        : `and ${pluralize(row.more ?? 0, "more call")}`
      lines.push(
        `${"  ".repeat(row.depth)}- ${text}${notes.length > 0 ? ` (${notes.join(", ")})` : ""}`
      )
    }
  }
  return lines
}

function architectureSection(run: AnalysisRunDetails): string[] {
  const { parts, hasTests } = architecture(run)
  if (parts.length === 0) return []
  const list = (names: string[]) => names.map(code).join(", ") || "nothing"
  const lines = [
    "## How the parts fit together",
    "",
    `Files grouped by the start of their name. The parts others build on come first.${hasTests ? " Tests are left out." : ""}`,
    "",
    "| Part | Files | Lines | Depends on |",
    "| --- | ---: | ---: | --- |",
    ...parts.map(
      (g) =>
        `| ${code(g.name)}${g.in_cycle ? " (in a cycle)" : ""} | ${g.modules} | ${g.lines.toLocaleString("en")} | ${list(g.depends_on)} |`
    ),
  ]
  const ids = new Map(parts.map((g, i) => [g.name, `part${i + 1}`]))
  const arrows = parts.flatMap((g) =>
    g.depends_on
      .filter((name) => ids.has(name))
      .map((name) => `  ${ids.get(g.name)} --> ${ids.get(name)}`)
  )
  if (parts.length <= DIAGRAM_PARTS && arrows.length > 0) {
    lines.push(
      "",
      'The same as a diagram, drawn by GitHub and many editors. An arrow means "depends on".',
      "",
      "```mermaid",
      "flowchart LR",
      ...parts.map((g) => `  ${ids.get(g.name)}["${g.name}"]`),
      ...arrows,
      "```"
    )
  }
  return lines
}

function hotspotSection(run: AnalysisRunDetails): string[] {
  const tables = hotspots(run.symbols)
  if (tables.length === 0) return []
  return [
    "## Functions to know",
    "",
    "The functions that stand out. Look at these before changing anything big.",
    ...tables.flatMap((table) => [
      "",
      `### ${table.title}`,
      "",
      `${table.hint}.`,
      "",
      ...table.rows.map(
        ({ symbol, value, unit }) =>
          `- **${value.toLocaleString("en")}${unit && ` ${unit}`}**: ${code(symbol.stable_key)} in ${code(symbolLocation(symbol))}`
      ),
    ]),
  ]
}

function findingSection(run: AnalysisRunDetails): string[] {
  const groups = findingGroups(run.findings)
  const serious = groups.filter((g) => g.severity !== "low")
  const minor = groups.filter((g) => g.severity === "low")
  const help = (type: string) => prose(FINDING_HELP[type] ?? "")
  const lines = [
    "## Needs attention",
    "",
    serious.length > 0
      ? "The most serious kinds of findings come first."
      : "No high or medium severity findings.",
  ]
  for (const group of serious) {
    const { type, findings } = group
    lines.push(
      "",
      `### ${formatFindingType(type)} (${severityCounts(group)})`,
      "",
      help(type),
      "",
      ...findings.slice(0, LIST_ROWS).flatMap(findingLines),
      ...more(findings.length, "finding")
    )
  }
  if (minor.length > 0) {
    lines.push(
      "",
      "### Minor",
      "",
      ...minor.map(
        (g) =>
          `- **${formatFindingType(g.type)} (${g.findings.length}):** ${help(g.type)}`
      )
    )
  }
  return lines
}

function trustSection(run: AnalysisRunDetails): string[] {
  const { resolution, warnings } = run.summary!
  return [
    "## How much to trust this",
    "",
    `The code was read, not run. Python decides some calls only while running, so ${resolution.percent}% of ${pluralize(resolution.calls, "call")} could be followed. Code listed as unused may still be used in a way that cannot be seen by reading.`,
    ...(warnings.length > 0
      ? ["", "Warnings:", "", ...warnings.map((w) => `- ${prose(w)}`)]
      : []),
  ]
}

/** One class or function, and what is defined inside it. */
function symbolLines(symbol: RunSymbol, symbols: RunSymbol[]): string[] {
  const doc = symbol.details?.doc
  const name =
    symbol.details?.signature ??
    (symbol.kind === "class" ? `class ${symbol.name}` : symbol.name)
  const about = summaryOf(symbol)
  const facts: [string, string[] | undefined][] = [
    [
      "Holds",
      doc?.attributes?.map((a) =>
        code(a.type ? `${a.name}: ${a.type}` : a.name)
      ),
    ],
    [
      "Takes",
      doc?.params
        ?.filter((p) => p.about)
        .map((p) => `${code(p.name)} (${prose(p.about!)})`),
    ],
    ["Gives back", doc?.returns?.map(prose)],
    [
      "Can fail with",
      doc?.raises?.map(
        (r) => code(r.type) + (r.when ? ` if ${prose(r.when)}` : "")
      ),
    ],
    ["Side effects", doc?.effects?.map(prose)],
  ]
  const lines = ["", `#### ${code(name)}`, ""]
  if (about) lines.push(`${prose(about).replace(/\.$/, "")}.`, "")
  lines.push(`- Where: ${code(symbolLocation(symbol))}`)
  for (const [label, values] of facts) {
    if (values?.length) lines.push(`- ${label}: ${values.join("; ")}`)
  }
  lines.push(...stepLines(doc, "What it does, in order"))
  for (const member of membersOf(symbol.stable_key, symbols)) {
    lines.push(...symbolLines(member, symbols))
  }
  return lines
}

function stepLines(doc: SymbolDoc | undefined, title: string): string[] {
  if (!doc?.steps) return []
  return [
    `- ${title}:`,
    ...doc.steps.map(
      (step) => `${"  ".repeat(step.depth + 1)}- ${prose(step.text)}`
    ),
    ...(doc.more_steps
      ? [`  - and ${pluralize(doc.more_steps, "more step")}`]
      : []),
  ]
}

function fileSection(run: AnalysisRunDetails): string[] {
  const { symbolsByFile, moduleByFile } = buildRunIndex(run)
  const lines = [
    "## Every file explained",
    "",
    "What each file, class and function does. Where the authors left no notes, the text was worked out from the names and the code. Tests are only listed.",
  ]
  for (const [, files] of byFolder(run.files)) {
    for (const file of files) {
      const module = moduleByFile.get(file.path)
      const about = summaryOf(module)
      lines.push("", `### ${code(file.path)}`, "")
      if (file.parse_error) {
        lines.push(`Could not be read. ${prose(file.parse_error)}`)
        continue
      }
      lines.push(about ? `${prose(about).replace(/\.$/, "")}.` : "No notes.")
      if (!module || isTestFile(file.path)) continue
      const start = stepLines(module.details?.doc, "When you run this file")
      if (start.length > 0) lines.push("", ...start)
      const symbols = symbolsByFile.get(file.path) ?? []
      for (const member of membersOf(module.stable_key, symbols)) {
        lines.push(...symbolLines(member, symbols))
      }
    }
  }
  return lines
}

/** Needs a run with a `summary`. */
export function buildGuide(
  project: ProjectItem,
  run: AnalysisRunDetails
): string {
  const source = [
    `Made by CodeMap on ${run.scanned_at.slice(0, 10)}`,
    run.branch && `branch ${code(run.branch)}`,
    run.commit_hash && `commit ${code(run.commit_hash.slice(0, 7))}`,
  ].filter(Boolean)
  const sections = [
    [
      `# ${prose(project.name)}: project guide`,
      "",
      'For anyone seeing this code for the first time. Read "Start here", then open the files in the suggested order. Use the rest to look things up.',
      "",
      `${source.join(", ")}.`,
    ],
    startSection(run),
    readingSection(run),
    entrySection(run),
    flowSection(run),
    architectureSection(run),
    hotspotSection(run),
    findingSection(run),
    trustSection(run),
    fileSection(run),
  ]
  return `${sections
    .filter((lines) => lines.length > 0)
    .map((lines) => lines.join("\n"))
    .join("\n\n")}\n`
}
