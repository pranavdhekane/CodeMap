# CodeMap UI design system

A quiet, editorial interface across the landing page, sign-in and registration, project workspace, add-project dialog, and analysis views. It keeps only the features CodeMap implements—without decorative widgets, fake terminal logs, or developer tweak panels. Files in `stitch_samples/` are historical references only; never import or ship them.

## Typography

Use self-hosted offline fonts bundled in `@workspace/ui`:
- **Geist Variable (`font-sans`)**: headings, navigation, buttons, labels, and tables. Use two-weight contrast (`font-light` framing + `font-semibold` anchor word) on primary display headlines and section headings, and `tabular-nums` for metrics.
- **Newsreader (`font-serif`)**: calm, readable lead sentences and short descriptions.
- **JetBrains Mono (`font-mono`)**: file paths, symbol keys, repository slugs, commit hashes, privacy status lines, table headers, and code examples.

Keep sentence case and readable metadata (`>= 12px`). Avoid widely spaced uppercase labels and decorative italics.

## Colors and tokens

Use warm ink-on-paper surfaces with crisp 1px hairlines, one royal violet accent, and restrained antique gold status markers:
- Light mode: `#f7f5f0` paper, `#fffefb` surface, `#111113` ink/primary action, `#dfdacf` hairline, `#4b2bb5` violet accent, `#a67f28` antique gold.
- Dark mode: `#0e0e11` paper, `#151519` surface, `#f4f1ea` ink/primary action, `#28282f` hairline, `#a792ff` violet accent, `#d9b45a` antique gold.
- Inverted dark canvas tokens (`--canvas-*`) anchor the landing CTA band, sign-in artwork panel, and analysis graph chamber.
- Reserve green for success, amber for warnings, and red for errors or destructive actions. Always pair status colors with text.

`packages/ui/src/styles/globals.css` defines all palette, font, surface, canvas, status, focus, and radius variables. `packages/ui/src/theme/tokens.ts` mirrors them for TypeScript.

## Layout and components

- Share a `max-w-6xl` content width, with 20px mobile and 32px desktop page padding.
- Use planar 1px hairline-divided layouts, subtle `2px`–`3px` corners, and zero drop shadows or gradients.
- Primary `Button` uses solid ink fill with paper text and subtle arrow hover shift. Outline buttons use crisp hairlines that darken on hover.
- Inputs have full borders, theme-aware surfaces, visible labels, and violet keyboard focus outlines.
- Navigation includes a theme toggle on every page and collapses into an accessible mobile menu.
- Project rows work with a keyboard; destructive actions remain visible without hover.
- The add-project dialog supports three sources (ZIP archive, public Git repo URL or `owner/repo`, and local folder), manages keyboard focus, supports Escape dismissal when idle, and shows an honest indeterminate loading spinner while work runs.
- Analysis graphs sit inside an inverted dark dot-grid chamber with crisp violet/gold node highlights, preserving graph toggles, search, filters, inspector details, and JSON export.

## Motion and decoration

Use short 150ms color/transform transitions for interaction feedback and a spinner while real work is pending. Respect `prefers-reduced-motion`. Avoid typing effects, blinking cursors, drifting graphs, glows, gradients, and fake progress bars.

## Product and implementation rules

- Preserve local/cloud routing, authentication, uploads, Git/folder ingestion, saved results, analysis controls, and exports.
- Local mode requires no login and permits direct local folder paths on disk. Cloud mode requires sign-in and exposes only safe ZIP and browser folder uploads plus public HTTPS Git repository cloning.
- AI remains optional and off by default.
- Keep copy plain and honest. Do not invent latency figures, security certifications, user identities, versions, or features.
- Reuse shared components. Keep API calls in `apps/web/src/api/`.
- Update `STATUS.md` when completing a change.
