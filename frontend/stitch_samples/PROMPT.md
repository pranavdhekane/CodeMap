# Stitch prompt (original page brief)

The page structure we asked Google Stitch for at the start of the project, kept as history. The app has changed since.

The original colours, fonts and animations were replaced, so those parts are removed here. The current design rules are in [`frontend/DESIGN.md`](../DESIGN.md).

---

Design two screens for "CodeMap": a Landing page and a Login page (desktop 1440px, plus a mobile layout for each). CodeMap is a privacy-first developer tool that analyzes a Python codebase and shows a dependency map, call graph, dead code, circular dependencies, complexity hotspots, generated docs and an onboarding report. Tagline: "Understand any codebase. Nothing leaves your machine."

LANDING PAGE (single scroll)
1. Nav: small geometric logo mark (a tiny node-and-edge glyph), links (Features, How it works, Privacy, Docs), right side "Sign in" text link and a black "Analyze a project" button.
2. Hero: huge headline, one sentence beneath, black CTA "Analyze a project" plus a text link "See how it works →". On the right or beneath, a large animated graph of nodes and edges.
3. Privacy strip: one line, such as "$ codemap analyze ./my-project   → parsed locally · 0 bytes uploaded".
4. "Start reading any codebase." Three columns with thin icons: Parse (AST only, your code is never executed), Map (graph of modules, classes, calls), Understand (docs and an onboarding report). 
5. Feature showcase: a dark section with an interactive-looking product window (a dependency graph with a side panel showing a selected node, its file path, and "blast radius: 14"). A circular dependency is highlighted with a note "Suggested edge to remove".
6. Six compact feature rows divided by hairlines: Dependency map, Call graph, Dead code, Circular dependencies, Complexity hotspots, Onboarding report. Each has a one-line description and a tiny example.
7. Two modes side by side: Local (no login, one launcher file, SQLite) and Cloud (login, zip upload, history). Optional AI explanations are shown as OFF by default.
8. Final CTA: large headline "Read the code. Keep it private." with the black button.
9. Footer: logo, "Team CoCreate · MES IMCC", links, small uppercase legal links.

LOGIN PAGE
- Split layout. Left 45%: the form. Right 55%: ink-black panel with a slowly animated graph and one quiet line, "Your code never leaves your machine."
- Form: logo, headline "Welcome back." (light) / "Sign in." (bold), email and password with underline-style inputs (no boxes), a show/hide toggle, a black "Sign in" button, "Create account" link, "Forgot password" link.
- Below a hairline divider: "Prefer to stay offline? Continue in local mode, no login →" as a secondary outlined button.
- Include states: focus, error (inline message), loading (button text becomes a progress line), and a Register variant.
