# CodeMap UI design system

Use a simple, consistent interface across the landing page, sign-in and registration, project workspace, upload dialog, and analysis views. This replaces the previous editorial design. Files in `stitch_samples/` are historical references only; never import or ship them.

## Typography

Use system sans-serif for headings, body text, buttons, labels, metrics, and graph labels. Fonts require no network downloads. Use system monospace only for code, file paths, and identifiers when useful. Use sentence case, medium or semibold weights, 14–16px body text, and supporting metadata of at least 12px. Avoid decorative serif fonts, widely spaced uppercase labels, oversized two-weight headlines, and italic body copy.

## Colors and tokens

Use neutral backgrounds, white panels, dark text, quiet borders, and blue actions. Dark mode uses the same hierarchy with theme-aware surfaces. Reserve green for success, amber for warnings, and red for errors or destructive actions. Always pair status colors with text.

`packages/ui/src/styles/globals.css` defines the palette, fonts, surfaces, status colors, focus styles, and radii. Tailwind utilities reference these variables. `packages/ui/src/theme/tokens.ts` exposes CSS-variable references and layout/type constants to TypeScript. Do not introduce another hardcoded palette.

Prefer semantic utilities such as `bg-surface-white`, `text-ink`, `text-muted-foreground`, `text-accent`, `bg-accent-soft`, `text-destructive`, and `bg-danger-soft`. Graphs use the same variables as the rest of the UI.

## Layout and components

- Share a `max-w-6xl` content width, with 20px mobile and 32px desktop page padding.
- Use consistent spacing, thin borders, 6–8px control corners, and 12px panel corners.
- Use shared `Button` variants: blue primary, neutral outline, ghost, and destructive. Labels use normal sentence case and readable 14px text.
- Inputs have full borders, theme-aware surfaces, visible labels, and keyboard focus outlines.
- Navigation includes a theme toggle on every page. Mobile navigation collapses into an accessible menu.
- Project rows work with a keyboard; destructive actions remain available without hover.
- Upload dialogs manage keyboard focus, support Escape dismissal when idle, and scroll within the viewport. Use honest indeterminate loading feedback during analysis, without simulated percentages or terminal logs.
- Analysis graphs and inspectors share the app's panel surfaces. Highlight selected nodes and connections in blue. Preserve graph interactions, search, filters, and exports.
- Wrap actions and filters on small screens, stack panels, and wrap or truncate long identifiers appropriately.

## Motion and decoration

Use short color transitions for interaction feedback and a spinner while real work is pending. Respect `prefers-reduced-motion`. Avoid typing effects, blinking cursors, drifting graphs, glows, gradients, animated marketing mockups, and user-facing developer tweak panels.

## Product and implementation rules

- Preserve local/cloud routing, authentication, uploads, saved results, analysis controls, and exports.
- Local mode requires no login and stores results locally. Cloud mode requires sign-in and uploads projects to the backend. Explain this difference accurately.
- AI remains optional and off by default.
- Keep copy plain. Do not invent latency figures, security certifications, user identities, versions, or features.
- Reuse shared components. Keep API calls in `apps/web/src/api/`.
- Follow the repository's branch, review, TypeScript, and formatting rules. Update `STATUS.md` when completing a change.
