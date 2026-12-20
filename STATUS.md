# CodeMap: Status

Last updated: 20 Dec 2026
Current week: **Week 1 (setup)**

Update this file in every PR that finishes something. Keep it short and honest.

## Done

- [x] Single-process local mode & Windows exe packaging: `run.bat` builds the UI and runs FastAPI on one port (`127.0.0.1:8000`) with live logs respecting `.env`, `scripts/run_local.py` forces `RUN_LOCAL=true` and auto-opens the browser (saving `codemap.db` beside the frozen exe), and `scripts/build_exe.bat` + `.github/workflows/release-exe.yml` build `dist/CodeMap.exe` and publish versioned GitHub Releases.
- [x] Docs page & mode-specific Home copy: added `#docs` / `/docs` (`DocsPage.tsx`) pulling latest and previous `CodeMap.exe` builds from public GitHub Releases (with update instructions and newer-version notice in local exe mode), moved FastAPI Swagger UI to `/api/docs`, added local ↔ cloud links (`https://codemap-cloud.vercel.app`) and the GitHub footer link, fixed signed-in logo navigation to Home, simplified the signed-out Navbar, portaled modals, and added a custom delete confirmation modal.
- [x] Git & local folder project ingestion: added `POST /api/projects/git` (public GitHub, GitLab, Bitbucket, and Codeberg URLs, branch links, and GitHub `owner/repo` shorthand via HTTPS ZIP archive download with SSRF/redirect checks, Python-only extraction, commit SHA capture from archive comments, and temp cleanup — no `git` binary required) and `POST /api/projects/local` (local mode only), plus client-side Python folder packaging via browser folder picker in both modes.
- [x] Clean editorial UI refinement: restored warm paper/ink/hairline palette, royal violet accent, antique gold status pips, offline Geist/Newsreader/JetBrains Mono fonts, split sign-in panel, interactive hero graph, dark inverted CTA band, and dark dot-grid analysis graph chamber while keeping only implemented features.
- [x] UI normalization: system fonts, neutral and blue design tokens, consistent controls and panels, theme-aware analysis views, simplified landing/authentication pages, and removal of decorative animations and developer tweaks.

- [x] Scope proposal written and submitted (5 Oct 2026)
- [x] Tech stack decided (Python, FastAPI, React + TS, SQLite / PostgreSQL)
- [x] Two modes decided (cloud and local), AI optional in both
- [x] README, CONTEXT, STATUS drafted
- [x] 6 week plan drafted
- [x] Folder structure and `.gitignore` added
- [x] Frontend scaffolded: Turborepo + npm workspaces, `apps/web` (Vite, React 19, TypeScript strict), `packages/ui` (shadcn/ui, Tailwind v4), eslint and prettier configured
- [x] Stitch design samples (landing, login, dashboard) and prompts stored in `frontend/stitch_samples/`
- [x] `frontend/DESIGN.md` written: design rules, product rules, component and animation specs, known gaps in the samples
- [x] Frontend: theme constants (`packages/ui/src/theme/tokens.ts`): colors, fonts, type scale, spacing, motion; mapped to Tailwind v4 and CSS variables
- [x] Frontend: self-hosted fonts (`@fontsource-variable/geist`, `@fontsource/newsreader`, `@fontsource/jetbrains-mono`) for air-gapped offline support
- [x] Frontend: mode config (`apps/web/src/config/mode.ts`) and centralized landing content (`apps/web/src/config/content/landing.ts`)
- [x] Frontend: static landing page ported from Stitch reference adhering to all rules in `frontend/DESIGN.md` (Navbar, Hero with interactive AST graph, Privacy strip with typing simulator, Architecture pipeline, Inverted product inspection chamber, 6 feature rows, Execution modes with AI disclosure, Left-aligned final CTA, Footer with Team CoCreate credit, and Dev Tweaks Panel)
- [x] Frontend: enabled light mode by default across ThemeProvider and components
- [x] Frontend: login page ported from Stitch sample (split 45/55 layout, underline inputs, register/sign-in variants, offline local mode alternative, and right-hand matte black AST dependency network)
- [x] Frontend: client-side routing between Landing, Login, and Dashboard pages
- [x] Frontend: static dashboard page ported from Stitch reference adhering to `DESIGN.md` (Authenticated Navbar, Page Header with dual-weight typography, Filter & Sort bar, interactive project table rows with flagged cycle markers, empty state, dropzone & simulated terminal upload modal)
- [x] Cloud auth: FastAPI + Supabase email/password signup, login, JWT validation, refresh, logout, and protected dashboard routing
- [x] Local Mode Toggle: root `.env` / `RUN_LOCAL=true` flag accessible by both frontend and backend; bypasses cloud/Supabase auth, removes sign-in/up UI, and routes directly to offline workspace
- [x] Page Authentication Map: centralized route & page access control (`routes.ts`) mapping public, protected, cloud-only, and local routes; applies auth and local mode checks universally across all pages

- [x] Algorithm engine (#8): `backend/core/engine/` validates input, runs a registered algorithm, enforces the shared output format, saves to SQLite in one transaction and runs after-run hooks. Example algorithm `file_stats`, API routes (`/api/algorithms`, `/api/analyze`, `/api/runs/{id}`), 15 tests

## In progress

- [ ] Faculty review of proposal (pending)

## Next up (Week 1)

- [ ] Create GitHub repo and add collaborator
- [ ] Turn on branch protection for `main` (require PR)
- [ ] Remove the stray `frontend/.git` folder left by the scaffold (the repo root is the only git repo)
- [ ] Set up black, ruff, pytest (eslint and prettier are done for the frontend)
- [ ] Add 2 to 3 small sample projects in `samples/`
- [ ] Design graph data model (nodes, edges)

## Progress by module

| Module | Status |
|---|---|
| M1 Ingestion and user management | In progress (Supabase auth & Local mode route map completed) |
| M2 Parser and graph engine | In progress (algorithm engine done; `Main_Algo_draft` still to be wired in as an algorithm) |
| M3 Analyzers | Not started |
| M4 Docs and report | Not started |
| M5 Dashboard and CLI | In progress (frontend Landing, Login, and Dashboard UI completed) |

## Blockers / questions

- Cloud mode: `/api/analyze` takes a server-side `project_path`. Fine for local mode; before cloud mode ships, replace it with the safe zip upload (week 5).
- Confirm with the faculty guide that the optional AI toggle is fine alongside the rule-based engine.

## Changelog

- 20 Dec 2026: unified local run on one port (`run.bat` builds the UI and runs `uvicorn --reload` on `127.0.0.1:8000` respecting `.env`), added `scripts/run_local.py`, Windows `.exe` builder (`scripts/build_exe.bat`), GitHub Releases workflow (`.github/workflows/release-exe.yml`), end-user Docs page (`#docs` / `/docs`, Swagger moved to `/api/docs`), custom delete/portaled modals, and mode-specific Home copy.
- 20 Dec 2026: added public Git repo URL / `owner/repo` and local folder ingestion (direct path in local mode + browser folder picker in both modes), plus refined the UI to a clean editorial aesthetic using offline Geist/Newsreader/JetBrains Mono fonts without clutter.
- 11 Dec 2026: normalized all app pages with system typography, semantic colors, consistent light/dark surfaces, and simpler upload feedback.

- 11 Oct 2026: planning docs created.
- 14 Oct 2026: frontend scaffold, Stitch samples and `frontend/DESIGN.md` added.
- 15 Oct 2026: static landing page ported to React 19 + Tailwind v4 with design tokens and offline fonts.
- 21 Oct 2026: static dashboard page with authenticated navbar, project list, filter & sort controls, empty state, and ingestion upload modal ported to React 19.
- 24 Oct 2026: shared `RUN_LOCAL` root flag implemented across frontend and backend; offline UI state without sign up/sign in.
- 28 Oct 2026: centralized page authentication map (`routes.ts`) created to universally enforce access control across all pages in both cloud and local modes.
- 19 Nov 2026: algorithm engine (#8) added with example algorithm, API routes and tests; imports made package-relative so `uvicorn backend.app.main:app` works.
