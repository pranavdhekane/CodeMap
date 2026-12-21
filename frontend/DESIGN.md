# CodeMap UI design system

A quiet, planar interface across the landing page, sign-in and registration, project workspace, add-project dialog, analysis views, docs, and GitHub Actions integrations. Files in `stitch_samples/` are historical references only; never import or ship them.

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

- Share a `max-w-6xl` content width, with 20px mobile and 32px desktop page padding, wrapped via `PageShell`.
- Use planar 1px hairline-divided layouts, sharp `0px` corners, and zero drop shadows or gradients.
- Hide native scrollbars visually (`scrollbar-width: none` / `::-webkit-scrollbar { display: none }`) while preserving scroll behavior, and use `overflow-x: clip` (not `overflow-x-hidden`) on layout wrappers to avoid nested scroll containers.
- Primary CTAs use `Button variant="secondary"` (solid ink fill with paper text); outline buttons use `variant="default"` or `variant="outline"`.
- Shared dialogs use `ModalDialog` / `ConfirmModal` (portal, Escape close when idle, scroll lock, focus trap and restore) and shared errors use `ErrorBanner`.
- Navigation stays consistent across pages in local mode (`Home | Projects | Docs`) and highlights the active page in both local and cloud modes.
- Keep destructive actions separated from export/refresh actions and always confirm irreversible actions (deleting projects, revoking API keys).
- Analysis tabs are Overview (default), Graph, Findings, Modules, Symbols, and Changes. Every symbol name links to its module page. Runs without a `summary` (made before `basic_algo_2`) show a short notice on Overview, have no guide to download, and keep the other tabs working.
- Overview is written for someone seeing the project for the first time: "Start here" (what it is, which file to open first, the graph, what to be careful with), then reading order, where it starts, main flows, functions to know, and only then what needs attention. Tests are left out of all of these.
- "Download guide (.md)" exports the same content (`guideMarkdown.ts`). Both use `overviewModel.ts`, so change what is shown there. The file must read well as plain text too: short lists, at most one small table, and an explanation under each heading.
- The analysis search input highlights matching nodes on the Graph tab and filters Findings, Modules, and Symbols (hidden on Overview and Changes); graph and symbol caps display explicit counts (`Showing X of Y`) and pagination.
- Write for someone new to the code: body text on analysis tabs is at least `text-sm`, metrics are shown in words (`symbolFacts.ts`), and every finding type has a plain explanation of what it means and what to do (`findingHelp.ts`). Add an entry there with each new finding type.
- The graph is a node-link chart (Cytoscape.js with the fcose layout, loaded only with the Graph tab). Names sit inside the circles and relationships are labelled arrows. Node colours are the app's own: orange `#f15a24`, paper `#f5f5f5`, grey `#9a9aa3`, peach `#ffb088`, rust `#a83c10`, slate `#5a5a64` (`graphModel.ts`), with further groups as an empty "Other" circle. No blue, green, or purple. All pairs were checked for colour blindness on the canvas background; never cycle or add colours without checking all pairs again.
- The same graph must always be drawn the same way (seeded layout), and the node list beside it must offer everything the canvas does, since canvas nodes cannot take keyboard focus.

## Motion and decoration

Use short 150ms color/transform transitions for interaction feedback and a spinner while real work is pending. Respect `prefers-reduced-motion`. Avoid typing effects, blinking cursors, drifting graphs, glows, gradients, and fake progress bars.

## Product and implementation rules

- Preserve local/cloud routing, authentication, uploads, Git/folder ingestion, saved results, analysis controls, and exports.
- Local mode requires no login, permits direct local folder paths on disk, keeps update checks opt-in (offline-safe), and blocks `/api/auth/*` login/signup/refresh.
- Cloud mode requires sign-in, blocks `/api/analyze` server-side path analysis, and exposes only safe ZIP and browser folder uploads plus public HTTPS Git repository cloning.
- Keep copy plain and honest. Do not invent sizes, latency figures, security certifications, versions, or unbuilt features (such as AI toggles before AI ships).
- Reuse shared components and keep API calls in `apps/web/src/api/`.
- Update `STATUS.md` when completing a change.
