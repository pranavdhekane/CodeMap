# CodeMap: Status

Last updated: 25 Dec 2026
Current phase: **scope built, evaluation done, final fixes and report**

Update this file in every PR that finishes something. Keep it short and honest.

## Done

- [x] Proposal officially approved by the review committee
- [x] Large-screen responsiveness & Docs page accuracy pass: shared `.page-container` keeps 13" monitors (`1280–1536px`) unchanged and widens fluidly from `1600px+` (`padding-inline: clamp(3rem, 6vw, 7.5rem)`, `max-width: 140rem`); scaled graph chamber/inspector, Code docs sidebar/rows, heatmap label column, landing illustrations/type, and login layout on larger monitors; streamlined Docs page with a combined Desktop + CLI download card and aligned Previous versions ledger, a prominent "Works fully offline." band covering Windows app, CLI, and Cloud honestly, concise CLI install and copyable dark command blocks, compact tabs & input rules, tight CI steps, sticky-header scroll offset on `#ci-integration`, and the `exeSize` falsy guard.
- [x] Complexity heatmap (new Heatmap tab): every function as a square, by file, light to dark by complexity.
- [x] Folder groups in the graph: "Group by folder" draws one box per folder that opens and closes, for modules, functions and classes.
- [x] Evaluation on requests, click, flask, httpx and rich against vulture and pydeps: `docs/EVALUATION.md`.
- [x] Backend, CLI and engine tests run on every pull request (`.github/workflows/backend-ci.yml`).
- [x] Page text matches what works: no "API key" on the home page, no AI in the docs.
- [x] Offline CLI (`backend/cli/`, `codemap-cli analyze <folder>`): text summary, markdown onboarding report or full JSON from the same engine as the app. Analysis never uses the network; `codemap-cli update` is the only command that does. Install steps are in `--help`, the Docs page and the README. Each release now carries `codemap-cli-windows.zip` next to `CodeMap.exe`, and the Docs page offers the download.
- [x] Cycle filters on Findings and the graph, sharp graph text at every zoom, the system folder window without the browser's "Upload files?" box in local mode (`POST /api/local/choose-folder`), and folders can be dropped on the Add project dialog.
- [x] `basic_algo_3` (new default algorithm): `basic_algo_2` plus plain-language documentation for every file, class and function (what it does, inputs, results, errors, side effects, steps in order), written by rules without AI (`backend/core/analyzers/_explain.py`). Shown in the new Code docs tab (replaces Modules) and at the end of the project guide. No new migration. In cloud mode, texts and numbers from the code are hidden in it.
- [x] First-look pass: Overview opens with "Start here" and leaves tests out, the export is a plain-language project guide (`.md`), the graph uses the app's own colours, and the whole app uses only Space Grotesk and Newsreader.
- [x] Neo4j-style graph (Cytoscape.js: names in coloured circles, labelled relationships, drag, zoom, expand neighbours, focus on one symbol, full screen) and a readability pass over every analysis tab (project summary, "Needs attention", findings grouped by type with explanations, metrics in words).
- [x] `basic_algo_2` (new default algorithm): saves everything `Main_Algo_draft` finds plus cyclomatic complexity and blast radius, fixes the wrong inheritance, `__main__`, certainty and broken-file results of `basic_algo_1`, adds `GET /api/runs/{id}/diff`, and new Overview / Changes tabs, module pages, class graph and guide download. Cloud needs `backend/migrations/002_algorithm_details.sql` run **before** deploying. Cloud keeps only a one-line docstring summary.
- [x] UX, copy, local/cloud consistency, and redundancy audit fixes: removed bare `d` theme hotkey, synced `document.title` per page, unified Local/Cloud Navbar (`Home | Projects | Docs` in local mode, active page highlight, mobile drawer actions), updated Landing/Login/Docs/Dashboard/UploadModal/AnalysisPage/IntegrationsPage copy & flows (removed fabricated `size`/`sizeBytes`, dead `All/Mine` filter, unbuilt AI footnote, `commit: local` in Cloud, silent `.slice(0,30)`/`.slice(0,100)` caps, and Cloud CI clutter in Local mode; added opt-in update check in offline Local Docs, pending-import banner & 6-char hint on Login, Graph search highlighting & non-clipping SVG layout, clickable inspector connections, `ConfirmModal` for API key revoke, and separated Delete project action), split `AnalysisPage` into modular components, extracted `ModalDialog`/`ConfirmModal`/`ErrorBanner`/`PageShell`/`useCopyFeedback`, gated `POST /api/analyze` to local mode, hardened ZIP upload check, rejected `/api/auth/{signup,login,refresh}` in local mode, unified `/api/health` (`run_local`), extracted shared backend helpers (`_db_common.py`, `_ensure_algorithm`, `_download_repo_archive`, `_require_local_mode`), removed dead files/exports, and synced `frontend/DESIGN.md`.
- [x] Multi-branch Git refresh & cloud GitHub Actions CI: added `default_branch`, `branch`, `trigger_source`, `git_ref`, `event_name`, and `api_key` storage (`backend/migrations/001_ci_and_branches.sql` for Supabase + auto-migrated SQLite), `GET /api/projects/{id}/runs`, `POST /api/projects/{id}/refresh` (keeps latest `done` run if a retry fails), cloud-only `GET/POST/DELETE /api/keys` (SHA-256 hashed `cm_...` keys) and `POST /api/ci/analyze` (runner ZIP upload or public repo pull), safe `extract_zip_bytes()` reuse for uploads, run history/branch UI on Dashboard and AnalysisPage, cloud-only `#integrations` page with `.github/workflows/codemap.yml` generator, and updated landing/login/docs copy.
- [x] Single-process local mode & Windows exe packaging: `run.bat` builds the UI and runs FastAPI on one port (`127.0.0.1:8000`) with live logs respecting `.env`, `scripts/run_local.py` forces `RUN_LOCAL=true` and auto-opens the browser (saving `codemap.db` beside the frozen exe), and `scripts/build_exe.bat` + `.github/workflows/release-exe.yml` build `dist/CodeMap.exe` and publish versioned GitHub Releases.
- [x] Docs page & mode-specific Home copy: added `#docs` / `/docs` (`DocsPage.tsx`) pulling latest and previous `CodeMap.exe` builds from public GitHub Releases (with update instructions and newer-version notice in local exe mode), moved FastAPI Swagger UI to `/api/docs`, added local ↔ cloud links (`https://codemap-cloud.vercel.app`) and the GitHub footer link, fixed signed-in logo navigation to Home, simplified the signed-out Navbar, portaled modals, and added a custom delete confirmation modal.
- [x] Git & local folder project ingestion: added `POST /api/projects/git` (public GitHub, GitLab, Bitbucket, and Codeberg URLs, branch links, and GitHub `owner/repo` shorthand via HTTPS ZIP archive download with SSRF/redirect checks, Python-only extraction, commit SHA capture from archive comments, and temp cleanup — no `git` binary required) and `POST /api/projects/local` (local mode only), plus client-side Python folder packaging via browser folder picker in both modes.
- [x] Clean editorial UI refinement: split sign-in panel, dark inverted bands, and dark analysis graph chamber while keeping only implemented features. Current colours and fonts are in `frontend/DESIGN.md`.
- [x] UI normalization: consistent controls and panels, theme-aware analysis views, simplified landing/authentication pages, and removal of decorative animations and developer tweaks.

- [x] Scope proposal written and submitted (5 Oct 2026)
- [x] Tech stack decided (Python, FastAPI, React + TS, SQLite / PostgreSQL)
- [x] Two modes decided (cloud and local), AI optional in both
- [x] README, CONTEXT, STATUS drafted
- [x] 6 week plan drafted
- [x] Folder structure and `.gitignore` added
- [x] Frontend scaffolded: Turborepo + npm workspaces, `apps/web` (Vite, React 19, TypeScript strict), `packages/ui` (shadcn/ui, Tailwind v4), eslint and prettier configured
- [x] `frontend/DESIGN.md` written: design rules, product rules, component and animation specs, known gaps in the samples
- [x] Frontend: design tokens (colours, fonts, surfaces, radius) as CSS variables mapped to Tailwind v4 in `packages/ui/src/styles/globals.css`
- [x] Frontend: two self-hosted fonts for offline use: Space Grotesk for all text, Newsreader for the `CodeMap.` wordmark and italic accent words
- [x] Frontend: mode config (`apps/web/src/config/mode.ts`) and centralized landing content (`apps/web/src/config/content/landing.ts`)
- [x] Frontend: landing page (since redesigned; see `frontend/DESIGN.md`)
- [x] Frontend: enabled light mode by default across ThemeProvider and components
- [x] Frontend: login page ported from Stitch sample (split 45/55 layout, underline inputs, register/sign-in variants, offline local mode alternative, and right-hand matte black AST dependency network)
- [x] Frontend: client-side routing between Landing, Login, and Dashboard pages
- [x] Frontend: static dashboard page ported from Stitch reference adhering to `DESIGN.md` (Authenticated Navbar, Page Header with dual-weight typography, Filter & Sort bar, interactive project table rows with flagged cycle markers, empty state, dropzone & simulated terminal upload modal)
- [x] Cloud auth: FastAPI + Supabase email/password signup, login, JWT validation, refresh, logout, and protected dashboard routing
- [x] Local Mode Toggle: root `.env` / `RUN_LOCAL=true` flag accessible by both frontend and backend; bypasses cloud/Supabase auth, removes sign-in/up UI, and routes directly to offline workspace
- [x] Page Authentication Map: centralized route & page access control (`routes.ts`) mapping public, protected, cloud-only, and local routes; applies auth and local mode checks universally across all pages

- [x] Algorithm engine (#8): `backend/core/engine/` validates input, runs a registered algorithm, enforces the shared output format, saves to SQLite in one transaction and runs after-run hooks. Example algorithm `file_stats`, API routes (`/api/algorithms`, `/api/analyze`, `/api/runs/{id}`), 15 tests

## In progress


## Next up

- [ ] Publish a release that includes the CLI, then check `codemap-cli update` against it
- [ ] Suggest which edge to break in a circular dependency (M3a)
- [ ] Nesting depth of branches, not only of loops (M3c)
- [ ] List everything a change can affect, not only the count and direct callers (M3d)
- [ ] Fewer false dead-code findings in libraries and conditional imports (see `docs/EVALUATION.md`)
- [ ] Set up black and ruff

## Progress by module

| Module | Status |
|---|---|
| M1 Ingestion and user management | Done. No profile page, on purpose: accounts and saved projects cover the need |
| M2 Parser and graph engine | Done for Python (`basic_algo_3` runs the `Main_Algo_draft` pipeline) |
| M3 Analyzers | Mostly done: cycles, dead code, complexity, blast radius count, loops. Open: edge to break, nesting depth, full blast radius list |
| M4 Docs and report | Done: project guide (`.md`), code docs for every file, class and function |
| M5 Dashboard and CLI | Done: dashboard, graph with folder groups, heatmap, history, export, CLI |
| Evaluation | Done: `docs/EVALUATION.md` |


## Changelog

- 25 Dec 2026: scaled layout responsiveness for monitors wider than `1599px` (13" laptops untouched) and updated the Docs page with analysis overview, verified input limits/privacy notes, CLI details, and `#ci-integration` scroll offset fix.
- 25 Dec 2026: removed the old Stitch mockups, empty placeholder folders and the template frontend README.
- 25 Dec 2026: added the heatmap, folder groups in the graph, backend CI and the evaluation report; corrected page text.
- 25 Dec 2026: added the CLI, its Windows build (`scripts/build_cli.py`), and its download in releases and on the Docs page.
- 24 Dec 2026: faster cloud mode. The Vercel backend runs in Sydney (`vercel.json`), next to the Supabase database; Supabase connections are reused, independent queries run at the same time, the project list needs one query for all runs, and pages open without waiting for the sign-in check.
- 24 Dec 2026: cycles can be filtered and shown on the graph, graph names are no longer blurry, and a project folder can be dropped on the Add project dialog.
- 24 Dec 2026: added `basic_algo_3` and the Code docs tab. Projects analyzed earlier need a new analysis to get the step-by-step docs.
- 21 Dec 2026: Overview starts with "Start here"; reading order, flows, hot spots and architecture leave tests out; new project guide export replaces the dossier markdown (built in the frontend, so `summary.dossier.markdown` is gone from the API); graph recoloured to the app palette; monospace font removed; old design descriptions removed from the markdown files. Projects analyzed earlier need a new analysis to get the improved reading order.
- 21 Dec 2026: added `basic_algo_2`, Supabase migration 002, run diff, and the matching analysis UI; Supabase storage now pages past 1,000 rows and inserts in batches.
- 20 Dec 2026: standardized remaining upright `font-serif` headings/copy (`IntegrationsPage`, `AnalysisPage`, `ConfirmModal`, `UploadModal`, `GraphChamber`) to `font-sans` (Space Grotesk Variable) to match all other pages; updated `frontend/DESIGN.md` and `STATUS.md` font guidance (Newsreader limited to the `CodeMap.` wordmark and italic `font-accent` words).
- 20 Dec 2026: applied full UX, copy, local/cloud consistency, security/mode, and code-deduplication fixes from `ux_and_code_audit_temp.txt` across frontend and backend; updated `frontend/DESIGN.md` to match current design tokens.
- 20 Dec 2026: added multi-branch Git refresh and run history (Local + Cloud), cloud-only `cm_...` API keys and GitHub Actions CI (`POST /api/ci/analyze`, `#integrations` workflow generator), Supabase migration `backend/migrations/001_ci_and_branches.sql`, and updated Landing/Login/Docs copy and markdown files.
- 20 Dec 2026: unified local run on one port (`run.bat` builds the UI and runs `uvicorn --reload` on `127.0.0.1:8000` respecting `.env`), added `scripts/run_local.py`, Windows `.exe` builder (`scripts/build_exe.bat`), GitHub Releases workflow (`.github/workflows/release-exe.yml`), end-user Docs page (`#docs` / `/docs`, Swagger moved to `/api/docs`), custom delete/portaled modals, and mode-specific Home copy.
- 20 Dec 2026: added public Git repo URL / `owner/repo` and local folder ingestion (direct path in local mode + browser folder picker in both modes), plus refined the UI to a clean editorial aesthetic without clutter.
- 11 Dec 2026: normalized all app pages with semantic colors, consistent light/dark surfaces, and simpler upload feedback.

- 11 Oct 2026: planning docs created.
- 14 Oct 2026: frontend scaffold, Stitch samples and `frontend/DESIGN.md` added.
- 15 Oct 2026: static landing page ported to React 19 + Tailwind v4 with design tokens and offline fonts.
- 21 Oct 2026: static dashboard page with authenticated navbar, project list, filter & sort controls, empty state, and ingestion upload modal ported to React 19.
- 24 Oct 2026: shared `RUN_LOCAL` root flag implemented across frontend and backend; offline UI state without sign up/sign in.
- 28 Oct 2026: centralized page authentication map (`routes.ts`) created to universally enforce access control across all pages in both cloud and local modes.
- 19 Nov 2026: algorithm engine (#8) added with example algorithm, API routes and tests; imports made package-relative so `uvicorn backend.app.main:app` works.
