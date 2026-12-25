# CodeMap UI design system

A quiet, planar interface across the landing page, sign-in and registration, project workspace, add-project dialog, analysis views, docs, and GitHub Actions integrations.

## Typography

The app uses two fonts only. Do not add a third, and do not use a system monospace font.

- **Space Grotesk Variable (`font-sans`)**: everything except the two uses below, including file paths, symbol names, commit hashes, YAML, inline code, and the labels inside the graph. Use `tabular-nums` for metrics.
- **Newsreader (`font-accent` / `font-serif`)**: italic accent words inside `font-sans` display headings and the `CodeMap.` brand wordmark only (not general titles or body copy).
- `font-mono`, `code` and `pre` mark code in the markup, but resolve to Space Grotesk (`--font-mono` in `globals.css`).

Keep sentence case and readable metadata (`>= 12px`). Avoid widely spaced uppercase micro-labels.

## Colors and tokens

Use crisp ink-on-paper surfaces with 1px hairlines and one vermilion-orange accent (`#f15a24`):
- Light mode: `#ffffff` paper, `#1a1a1a` ink, `#e5e5e5` hairline, `#f15a24` accent.
- Dark mode: `#121214` paper, `#f5f5f5` ink, `#2c2c30` hairline, `#f15a24` accent.
- Inverted dark canvas tokens (`--canvas-*`) anchor alternating landing/docs bands, the sign-in artwork panel, YAML cards, and the analysis graph chamber.
- Reserve green for success, amber/orange-brown for warnings, and red for errors or destructive actions. Always pair status colors with text.

`packages/ui/src/styles/globals.css` is the single source of truth for all palette, font, surface, canvas, status, focus, scrollbar, and radius variables.

## Layout and components

- Share the `.page-container` content width (defined in `packages/ui/src/styles/globals.css`), keeping `max-w-6xl` (`72rem`) with 20px mobile and 32px desktop padding up to `1599px` (13" laptops unchanged) and widening fluidly from `1600px+` (`padding-inline: clamp(3rem, 6vw, 7.5rem)`, `max-width: 140rem`), wrapped via `PageShell`.
- Use planar 1px hairline-divided layouts, sharp `0px` corners, and zero drop shadows or gradients.
- Hide native scrollbars visually (`scrollbar-width: none` / `::-webkit-scrollbar { display: none }`) while preserving scroll behavior, and use `overflow-x: clip` (not `overflow-x-hidden`) on layout wrappers to avoid nested scroll containers.
- Primary CTAs use `Button variant="secondary"` (solid ink fill with paper text); outline buttons use `variant="default"` or `variant="outline"`.
- Shared dialogs use `ModalDialog` / `ConfirmModal` (portal, Escape close when idle, scroll lock, focus trap and restore) and shared errors use `ErrorBanner`.
- Navigation stays consistent across pages in local mode (`Home | Projects | Docs`) and highlights the active page in both local and cloud modes.
- Keep destructive actions separated from export/refresh actions and always confirm irreversible actions (deleting projects, revoking API keys).
- Analysis tabs are Overview (default), Code docs, Graph, Heatmap, Findings, Symbols, and Changes. Every symbol name links to its place in Code docs. Runs without a `summary` (made before `basic_algo_2`) show a short notice on Overview, have no guide to download, and keep the other tabs working.
- Overview is written for someone seeing the project for the first time: "Start here" (what it is, which file to open first, the graph, what to be careful with), then reading order, where it starts, main flows, functions to know, and only then what needs attention. Tests are left out of all of these.
- Code docs (`DocsTab.tsx`, `SymbolDoc.tsx`) reads like reference documentation: files by folder with one line each, then a page per file with its contents, and for every class and function what it does, takes, gives back, can fail with, its side effects and its steps in order. Text that was worked out from the code instead of the authors' notes is marked "(from the code)". Runs made before `basic_algo_3` show docstrings only.
- "Download guide (.md)" exports the same content, with the code docs at the end (`guideMarkdown.ts`). Both use `overviewModel.ts`, so change what is shown there. The file must read well as plain text too: short lists, at most one small table, and an explanation under each heading.
- The analysis search input highlights matching nodes on the Graph tab and filters Findings, Code docs, and Symbols (hidden on Overview and Changes); graph and symbol caps display explicit counts (`Showing X of Y`) and pagination.
- Write for someone new to the code: body text on analysis tabs is at least `text-sm`, metrics are shown in words (`symbolFacts.ts`), and every finding type has a plain explanation of what it means and what to do (`findingHelp.ts`). Add an entry there with each new finding type.
- The graph is a node-link chart (Cytoscape.js with the fcose layout, loaded only with the Graph tab). Names sit inside the circles. Arrow labels show when they are big enough to read, or on hover and selection. Elements are drawn directly at the current zoom (`drawSharp`), because Cytoscape's cached pictures make names blurry. Node colours are the app's own: orange `#f15a24`, paper `#f5f5f5`, grey `#9a9aa3`, peach `#ffb088`, rust `#a83c10`, slate `#5a5a64` (`graphModel.ts`), with further groups as an empty "Other" circle. No blue, green, or purple. All pairs were checked for colour blindness on the canvas background; never cycle or add colours without checking all pairs again.
- The heatmap (`HeatmapTab.tsx`) uses one orange hue in four steps (`--heat-1` to `--heat-4`), with separate steps for light and dark mode. Both were checked for contrast and even steps; check again after any change. The Symbols tab is its table view.
- "Group by folder" (`folderGraph.ts`) draws folders as dashed boxes. Closed boxes merge the arrows of what is inside. Double-click or the panel beside the graph opens and closes them.
- Cycles must be easy to find: the Cycles number links to the "Only cycles" filter on Findings, each cycle links to the graph, and the graph can be narrowed to all cycles or one (`cycles.ts`). Arrows in a cycle are orange.
- The same graph must always be drawn the same way (seeded layout), and the node list beside it must offer everything the canvas does, since canvas nodes cannot take keyboard focus.

## Motion and decoration

Use short 150ms color/transform transitions for interaction feedback and a spinner while real work is pending. Respect `prefers-reduced-motion`. Avoid typing effects, blinking cursors, drifting graphs, glows, gradients, and fake progress bars.

## Product and implementation rules

- Preserve local/cloud routing, authentication, uploads, Git/folder ingestion, saved results, analysis controls, and exports.
- Local mode requires no login, opens the system's folder window from the server (`folder_dialog.py`) and confirms in our own dialog, because the browser's picker adds an "Upload files?" box that cannot be styled, permits direct local folder paths on disk, keeps update checks opt-in (offline-safe), and blocks `/api/auth/*` login/signup/refresh.
- Cloud mode requires sign-in, blocks `/api/analyze` server-side path analysis, and exposes only safe ZIP and browser folder uploads plus public HTTPS Git repository cloning.
- Keep copy plain and honest. Do not invent sizes, latency figures, security certifications, versions, or unbuilt features (such as AI toggles before AI ships).
- Reuse shared components and keep API calls in `apps/web/src/api/`.
- Update `STATUS.md` when completing a change.
