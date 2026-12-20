import { apiBaseUrl } from "@/api/config"

export interface WorkflowYamlOptions {
  projectId?: string
  branches?: string[]
  onPush?: boolean
  onPullRequest?: boolean
  onRelease?: boolean
  onManual?: boolean
  uploadMode?: "zip" | "pull"
}

export function resolveCiEndpointUrl(): string {
  if (/^https?:\/\//i.test(apiBaseUrl)) {
    return `${apiBaseUrl}/ci/analyze`
  }
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://your-api-host"
  return `${origin}${apiBaseUrl}/ci/analyze`
}

export function isLoopbackUrl(url: string): boolean {
  try {
    const hostname = new URL(url).hostname.toLowerCase()
    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname === "[::1]" ||
      hostname === "0.0.0.0"
    )
  } catch {
    return false
  }
}

export function buildWorkflowYaml({
  projectId = "",
  branches = ["main"],
  onPush = true,
  onPullRequest = false,
  onRelease = true,
  onManual = true,
  uploadMode = "zip",
}: WorkflowYamlOptions = {}): string {
  const sanitizedBranches = branches
    .map((b) => b.trim())
    .filter((b) => b.length > 0 && !/[\r\n]/.test(b))
  const branchList = sanitizedBranches.length > 0 ? sanitizedBranches : ["main"]
  const branchYaml = `[${branchList.map((b) => JSON.stringify(b)).join(", ")}]`

  const triggers: string[] = []
  if (onPush) {
    triggers.push(`  push:\n    branches: ${branchYaml}`)
  }
  if (onPullRequest) {
    triggers.push(`  pull_request:\n    branches: ${branchYaml}`)
  }
  if (onRelease) {
    triggers.push(`  release:\n    types: [published]`)
  }
  if (onManual || triggers.length === 0) {
    triggers.push(`  workflow_dispatch:`)
  }

  const endpoint = resolveCiEndpointUrl()
  const projectField = projectId
    ? `            -F "project_id=${projectId}" \\\n`
    : ""

  const analyzeStep =
    uploadMode === "zip"
      ? `      - name: Package Python sources
        run: |
          python3 - <<'PY'
          import os, zipfile
          skip = {".git", ".venv", "venv", "node_modules", "__pycache__", ".pytest_cache", "dist", "build"}
          with zipfile.ZipFile("codemap_src.zip", "w", zipfile.ZIP_DEFLATED) as zf:
              for root, dirs, files in os.walk("."):
                  dirs[:] = [d for d in dirs if d not in skip]
                  for name in files:
                      if name.endswith((".py", ".pyi")):
                          path = os.path.join(root, name)
                          zf.write(path, os.path.relpath(path, "."))
          PY

      - name: Upload analysis to CodeMap
        env:
          CODEMAP_API_KEY: \${{ secrets.CODEMAP_API_KEY }}
        run: |
          BRANCH="\${GITHUB_HEAD_REF:-\${GITHUB_REF_NAME}}"
          curl -sfS -X POST "${endpoint}" \\
            -H "Authorization: Bearer \${CODEMAP_API_KEY}" \\
${projectField}            -F "repo=\${{ github.repository }}" \\
            -F "branch=\${BRANCH}" \\
            -F "commit_hash=\${{ github.sha }}" \\
            -F "git_ref=\${{ github.ref }}" \\
            -F "event_name=\${{ github.event_name }}" \\
            -F "file=@codemap_src.zip"`
      : `      - name: Trigger CodeMap analysis
        env:
          CODEMAP_API_KEY: \${{ secrets.CODEMAP_API_KEY }}
        run: |
          BRANCH="\${GITHUB_HEAD_REF:-\${GITHUB_REF_NAME}}"
          curl -sfS -X POST "${endpoint}" \\
            -H "Authorization: Bearer \${CODEMAP_API_KEY}" \\
${projectField}            -F "repo=\${{ github.repository }}" \\
            -F "branch=\${BRANCH}" \\
            -F "commit_hash=\${{ github.sha }}" \\
            -F "git_ref=\${{ github.ref }}" \\
            -F "event_name=\${{ github.event_name }}"`

  const checkoutStep =
    uploadMode === "zip" ? `      - uses: actions/checkout@v4\n\n` : ""

  return `name: CodeMap Analysis

on:
${triggers.join("\n")}

jobs:
  analyze:
    runs-on: ubuntu-latest
    steps:
${checkoutStep}${analyzeStep}
`
}
