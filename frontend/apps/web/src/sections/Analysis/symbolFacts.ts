import type { EntryPointType, RunSymbol } from "@/api/projects"
import { pluralize } from "@/utils/format"

/** What a symbol's metrics mean, in words, most useful first. Zeros are left out. */
export function symbolFacts(symbol: RunSymbol): string[] {
  const m = symbol.metrics
  const facts: string[] = []
  const add = (value: number | undefined, text: (n: number) => string) => {
    if (value) facts.push(text(value))
  }
  const isModule = symbol.kind === "module"
  if (isModule) {
    add(m.fan_in, (n) => `imported by ${pluralize(n, "module")}`)
    add(m.fan_out, (n) => `imports ${pluralize(n, "module")}`)
  } else {
    add(m.instantiated_from, (n) => `created in ${pluralize(n, "place")}`)
    add(m.fan_in, (n) => pluralize(n, "caller"))
    add(m.fan_out, (n) => `calls ${pluralize(n, "project function")}`)
  }
  add(
    m.blast_radius,
    (n) =>
      `a change can affect ${pluralize(n, isModule ? "module" : "function")}`
  )
  add(m.lines, (n) => pluralize(n, "line"))
  add(m.complexity, (n) => `complexity ${n}${n > 10 ? " (high)" : ""}`)
  if (m.loop_depth >= 2) facts.push(`loops nested ${m.loop_depth} deep`)
  return facts
}

export const ENTRY_TAGS: Record<EntryPointType, string> = {
  "main-module": "Run with python -m",
  "main-block": "Script",
  "main-function": "main()",
  handler: "Handler",
  exported: "Public API",
  test: "Test",
}
