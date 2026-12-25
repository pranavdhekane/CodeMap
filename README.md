# CodeMap

Privacy-first codebase onboarding and analysis tool. Point it at a Python project and get a dependency map, call graph, dead code, circular dependencies, complexity hotspots, auto-generated docs and an onboarding report.

Team CoCreate (Group 43), MES IMCC, FY MCA.

> Read order for a new session: `README.md` (rules) -> `CONTEXT.md` (what we are building and the plan) -> `STATUS.md` (where we are right now). For any frontend work also read `frontend/DESIGN.md`.

---

## 1. Two modes, one engine

| | Local mode | Cloud mode |
|---|---|---|
| Login | None | Yes (Supabase Auth + `cm_...` API keys for CI) |
| Start | One launcher file, browser opens automatically | Hosted FastAPI + React |
| Input | Local folder path, ZIP, public Git repo | ZIP, folder upload, public Git repo, GitHub Actions CI |
| Updates | Manual multi-branch Git refresh | Multi-branch Git refresh + GitHub Actions triggers |
| Storage | SQLite | PostgreSQL (Supabase) |
| Code leaves machine | Never | Analyzed in temp dir, deleted after analysis |

All results come from the rule-based engine. There is no AI in the app, so do not mention it in the UI.

---

## 2. File map

```
codemap/
├── README.md            # rules + file map (this file)
├── CONTEXT.md           # project context, architecture, weekly plan
├── STATUS.md            # what is done so far (update every PR)
├── .gitignore
├── backend/
│   ├── core/            # THE ENGINE. Pure Python, no FastAPI imports
│   │   ├── engine/      # algorithm engine: validate -> run -> check output -> save to DB
│   │   └── analyzers/   # algorithms plug in here (one file each, auto-registered)
│   ├── app/             # FastAPI: routes, auth, upload, ingestion, CI, config
│   ├── migrations/      # Supabase SQL schema migrations
│   ├── cli/             # CLI that calls core directly
│   └── tests/
├── frontend/            # Vite + React + TypeScript + shadcn/ui + Tailwind (Turborepo)
│   ├── DESIGN.md        # design + build rules for the UI (read before frontend work)
│   ├── apps/web/        # the app
│   └── packages/ui/     # shared UI package: shadcn components, theme tokens, global CSS
├── Main_Algo_draft/     # the parser, graphs and analyses that basic_algo_2 and basic_algo_3 run
├── docs/EVALUATION.md   # comparison with vulture and pydeps
├── run.bat              # single-port dev launcher (Windows, port 8000)
├── scripts/
│   ├── run_local.py     # single-process launcher for local mode & exe
│   ├── build_exe.bat    # builds dist/CodeMap.exe locally
│   ├── run_cli.py       # launcher for the packaged CLI
│   ├── build_cli.py     # builds and checks dist/codemap-cli-windows.zip
│   └── build_cli.bat    # runs build_cli.py locally
└── samples/             # small Python projects used for testing
```

Rule of thumb: `core/` must never import from `app/` or `cli/`. The API and CLI both call `core/`. This is what keeps the engine reusable for both modes.

---

## 3. Git rules (both of us follow these, no exceptions)

1. **Never push to `main`.** Not even a typo fix. Turn on branch protection on GitHub so it is blocked.
2. **Every change goes on its own branch** and is merged through a **Pull Request**.
3. **A teammate reviews and merges the PR.** Do not merge your own PR.
4. Pull the latest `main` before you start a branch and before you open a PR.

### Branch names

```
feat/<short-name>     new feature         feat/ast-parser
fix/<short-name>      bug fix             fix/zip-slip-check
docs/<short-name>     docs only           docs/update-status
chore/<short-name>    setup, tooling      chore/add-ruff
```

### Daily flow

```bash
git checkout main
git pull origin main
git checkout -b feat/ast-parser
# ... work ...
git add <files>
git commit -m "feat(parser): extract function definitions"
git push -u origin feat/ast-parser
# open a PR on GitHub
```

### Commit messages

Format: `type(scope): short message`, lowercase, present tense, under 72 characters.

Types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`.

Examples:
- `feat(analyzers): add circular dependency detection`
- `fix(upload): reject files with .. in path`
- `docs(status): mark week 2 parser tasks done`

Commit small and often. One idea per commit. No "wip" or "changes" messages.

### Pull requests

- Small PRs (aim for under ~400 changed lines).
- Title follows the commit format. Description says **what** and **how to test it**.
- Update `STATUS.md` in the same PR if you finished something.
- Tests pass and linters are clean before asking for review.
- Use **squash and merge**, then delete the branch.
- Review within 24 hours. Leave comments, be kind.

### Never commit

- Secrets, `.env` files, API keys, tokens
- Uploaded zips or anyone's private code
- `node_modules/`, `__pycache__/`, `.venv/`, `dist/`, `*.db`

---

## 4. Coding guidelines

**General**
- Keep it simple. Readable beats clever.
- One function does one thing. If it needs a long comment, split it.
- No hardcoded paths, ports or secrets. Use config / environment variables.
- No dead code or commented-out code in PRs (we are building a dead code detector, after all).

**Python (backend, engine, CLI)**
- Python 3.11+. Type hints on all function signatures.
- Format with `black`, lint with `ruff`. Run both before committing.
- Docstring on every public function and class (the tool reads these!).
- Use `logging`, not `print`, except in CLI output.
- `snake_case` for functions and variables, `PascalCase` for classes.
- Every analyzer and parser feature needs a `pytest` test using a sample in `samples/`.
- Analyzers only read the shared graph. They do not parse files themselves.

**TypeScript / React (frontend)**
- TypeScript `strict` mode, no `any` unless justified in a comment.
- Functional components and hooks only.
- `PascalCase` for components, `camelCase` for variables.
- API calls live in one place (`frontend/apps/web/src/api/`), not scattered in components.
- Format with `prettier`, lint with `eslint`.

**Security (important for a privacy tool)**
- Safe zip extraction: block zip-slip, limit file size and file count.
- Always analyze in a temp workspace and delete it afterwards, even on errors (`try/finally`).
- Never execute or import the user's code. Parse only with `ast`.
- Never log source code contents.

**AI layer rules (if it is ever built)**
- Off by default. User must switch it on.
- Show a clear warning before any code snippet leaves the machine.
- The app must work fully with it off.

---

## 5. Working together

- Pick one task from the current week in `CONTEXT.md`, create a branch, do it, open a PR.
- Update `STATUS.md` when something is finished.
- Short sync twice a week (15 min): what is done, what is blocked.
- No deployment for now. Everything runs locally during development.

---

## 6. Running & packaging (Local & Cloud)

- **Local run (single port, Windows):** run `run.bat`. It builds `frontend/apps/web/dist` (with same-origin `/api`) and runs FastAPI (`uvicorn --reload` on `http://127.0.0.1:8000`) in one visible terminal with logs, respecting `.env`'s `RUN_LOCAL`.
- **Offline local mode (auto-browser):** run `.venv\Scripts\python.exe scripts\run_local.py`. It forces `RUN_LOCAL=true`, serves both `/api/*` and the built `frontend/apps/web/dist` on `127.0.0.1` (default port `8000`), and opens your browser. Close the terminal window (or press `Ctrl+C`) to stop.
- **Standalone `CodeMap.exe` (Windows):**
  ```bat
  set APP_VERSION=v0.1.0
  scripts\build_exe.bat
  ```
  Outputs `dist\CodeMap.exe` (with `codemap.db` saved beside the exe). No `.env` files or Supabase keys are bundled into the executable.
- **Command line (CLI):** runs the same engine on a local folder, with no server, login or database. `analyze` works fully offline; only `update` uses the internet, to download a new version from GitHub. To install the download (Windows):
  1. Unzip `codemap-cli.exe` into a folder you will keep, for example `C:\CodeMap`.
  2. Press Start, search "environment variables", and open **Edit environment variables for your account**.
  3. Select **Path**, choose **Edit**, then **New**, enter `C:\CodeMap`, and choose OK in both windows.
  4. Open a new terminal and run `codemap-cli --version`.

  Then use `codemap-cli analyze <folder>`, `codemap-cli update`, and `codemap-cli --help` for everything else. The same commands from source:
  ```bash
  python -m backend.cli analyze path/to/project                              # short summary
  python -m backend.cli analyze path/to/project --format md -o report.md     # onboarding report
  python -m backend.cli analyze path/to/project --format json -o result.json # full result
  ```
  It exits with `0` on success and `2` on an error. `scripts\build_cli.bat` (with `APP_VERSION` set as above) outputs `dist\codemap-cli-windows.zip`, which holds `codemap-cli.exe`.
- **Publishing versions:** create a release with a `v*` tag on GitHub (or run `git tag v0.1.0 && git push origin v0.1.0`). `.github/workflows/release-exe.yml` builds `CodeMap.exe` and `codemap-cli-windows.zip` with the tag baked in as `APP_VERSION` and attaches both to that GitHub Release. The CLI must stay a `.zip`: installed copies of the app take the first `.exe` in a release as their own update. The website's Docs page lists the latest and previous versions directly from GitHub Releases (no binary stored in git or Vercel).
- **Links & cross-references:** local mode links to the hosted web app via `WEB_APP_URL` (defaults to `https://codemap-cloud.vercel.app`), and the footer links to `https://github.com/pranavdhekane/CodeMap`.
- **Docs & API schema:** the app's `#docs` (and `/docs` locally) serves the end-user Docs & Download page. FastAPI's interactive Swagger UI lives at `/api/docs` (`/api/redoc`, `/api/openapi.json`).
- **Cloud mode** (Supabase Auth and shared project history via FastAPI):
  1. Keep `RUN_LOCAL=false` in `.env` (or omit it).
  2. In Supabase, open **Project Settings -> API** and copy the project URL, publishable key, and service role key.
  3. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SERVICE_KEY` in `backend/.env`. Keep the service role key on the backend only. Every backend serving the same accounts must use the same Supabase project. Cloud mode requires shared storage; it does not fall back to a machine's SQLite database when the service key is missing.
  4. In Supabase **Authentication -> Providers -> Email**, keep email/password enabled. For quick local testing, either disable email confirmation or confirm the new account from the email Supabase sends.
  5. Run [001_ci_and_branches.sql](backend/migrations/001_ci_and_branches.sql) once in the Supabase **SQL Editor** (adds `default_branch`, run metadata/branch columns, and the RLS-protected `api_key` table). Then run [002_algorithm_details.sql](backend/migrations/002_algorithm_details.sql), which `basic_algo_2` and `basic_algo_3` need, **before** deploying the backend.

### Git refresh, multi-branch runs & GitHub Actions CI

- **Run history & refresh (Local + Cloud):** git-linked projects keep all runs under one `project_id`. Use **Refresh** on the dashboard or enter any branch name on the analysis page to compare runs across branches (`GET /api/projects/{id}/runs`, `POST /api/projects/{id}/refresh`). Failed retries preserve the latest successful run.
- **GitHub Actions CI (Cloud only):** signed-in users open **CI / Keys** (`#integrations`) to create a `cm_...` API key (SHA-256 hashed in DB; account-wide or scoped to one project), save it as `CODEMAP_API_KEY` in GitHub secrets, and copy the generated `.github/workflows/codemap.yml` (push, PR, release, or manual triggers).
  - **One key for multiple repos:** create an **All projects** (unscoped) API key and omit `-F "project_id=..."` while passing `-F "repo=${{ github.repository }}"`. If a project with that `repo_url` already exists in your account, the run is appended to it; otherwise a new project is created automatically. (Hardcoding `project_id` targets only that project and rejects mismatched repos once the updated backend is deployed; project-scoped keys are restricted to one project.)
  - **Private repositories:** you must use **Upload ZIP** mode (`actions/checkout@v4` + package `.py`/`.pyi` into `codemap_src.zip` using `python3` + `-F "file=@codemap_src.zip"`). No GitHub PAT or extra secret is needed in CodeMap — GitHub's built-in checkout token handles cloning inside the runner (if your repository restricts default workflow permissions, add `permissions: contents: read`). **Pull by repo URL** mode (no `file` upload) works only for public repositories and returns **HTTP `400`** for private ones.
  - Endpoints: `GET /api/keys`, `POST /api/keys`, `DELETE /api/keys/{id}`, `POST /api/ci/analyze` (`Authorization: Bearer cm_...`; accepts runner `.zip` upload for public/private repos or `repo` URL pull for public repos).

### Manual run (macOS / Linux or without `run.bat`)

Build the frontend once with same-origin `/api`, then start FastAPI from the repo root:

```bash
cd frontend
npm install
VITE_API_URL=/api npm run build --workspace web
cd ..

python -m venv .venv
source .venv/bin/activate        # Windows: .\.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000`. In cloud mode, create an account and sign in (the frontend stores the session in `localStorage` when remember is checked, or `sessionStorage` otherwise, and the API validates protected requests against Supabase's `/auth/v1/user` endpoint). In local mode, it works offline without Supabase.

*(If you want frontend hot reload during UI work, run `npm run dev --workspace web` in `frontend/` on `http://localhost:5173` alongside `uvicorn` on `127.0.0.1:8000`.)*

Cloud projects and analyses belong to the authenticated user's ID. Existing rows with a null `user_id` have no recorded owner and are excluded from account history; only assign them to an account when their original ownership is known.

---

## 7. Algorithm engine

The engine (`backend/core/engine/`) runs every algorithm the same way: **validate the input, run the algorithm, check its output against the shared format, save it to the database, then run the after-run hooks.** Algorithms never touch the database.

- **Input**: `AlgorithmInput` (`project_path`, `options`). The engine checks the folder before the algorithm sees it.
- **Output**: `AlgorithmOutput` (`files` -> `symbols`, `edges`, `findings`), defined in `engine/schemas.py`. Unknown fields and dangling symbol references are rejected, and a failed run saves nothing and is marked `failed`.
- **API**: `GET /api/algorithms`, `POST /api/analyze` (returns `202` and runs in the background), `GET /api/runs/{run_id}`.

### Adding an algorithm

Copy `backend/core/analyzers/file_stats.py`, give the class a new `name`, and implement `run()`. Every `.py` file in `core/analyzers/` is imported automatically and `@register` adds it to the engine, so the engine itself is never edited.

### Tests

```bash
pip install -r backend/requirements-dev.txt
RUN_LOCAL=true python -m unittest discover -s backend/tests   # PowerShell: $env:RUN_LOCAL="true"; python -m unittest discover -s backend/tests
```

Start the API from the repo root with `uvicorn backend.app.main:app --reload`. The engine uses package-relative imports (`from ..engine import ...`) so this works; do not import `core.*` directly.
