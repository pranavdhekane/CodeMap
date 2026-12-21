/** What each finding type means and what to do about it, for people new to the terms. */
export const FINDING_HELP: Record<string, string> = {
  parse_error:
    "These files could not be read, so nothing in them is part of this map. Fix the syntax error and analyze again.",
  missing_import:
    "These imports point into the project, but nothing exists there. The import will probably fail when the code runs.",
  import_cycle:
    "These files import each other in a circle. That can fail at startup and makes them hard to change separately. Move the shared code to its own file, or import inside the function that needs it.",
  call_cycle:
    "These functions call each other in a circle. That is fine if it is meant to be recursion; otherwise it can loop forever.",
  recursion:
    "These functions call themselves. Check that each one has a case where it stops.",
  indirect_recursion:
    "These functions reach themselves again through other functions. Check that each one has a case where it stops.",
  high_complexity:
    "These functions have many branches, so there are many paths to understand and test. Splitting them into smaller functions helps. Above 10 counts as complex.",
  call_in_loop:
    "Work inside a loop that calls more loops or recursion. It can become slow as the data grows.",
  nested_loop:
    "Loops inside loops. The work multiplies at each level, so check how much data goes through them.",
  dead_code:
    "Nothing in the project seems to use this code. If nothing outside the project needs it either, it can be deleted.",
  unused_import: "Imported but never used. These lines can usually be removed.",
  long_file:
    "Very long files are hard to find your way around. Consider splitting them.",
}

/** The group heading already says "Import cycle"; say what kind it is instead. */
const CYCLE_KINDS: [string, string][] = [
  ["Import cycle (import-time): ", "While the files load: "],
  [
    "Import cycle (deferred): ",
    "Partly inside functions, so it can still load: ",
  ],
  ["Import cycle (typing-only): ", "Only for type checking, so harmless: "],
]

export function plainDescription(description: string): string {
  const kind = CYCLE_KINDS.find(([prefix]) => description.startsWith(prefix))
  return (
    kind ? kind[1] + description.slice(kind[0].length) : description
  ).replaceAll(" -> ", " → ")
}
