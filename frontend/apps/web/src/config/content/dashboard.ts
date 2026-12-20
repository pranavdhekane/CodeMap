export interface DummyProject {
  id: string
  name: string
  subtitle?: string
  repoUrl?: string
  modules: number
  edges: number
  cycles: number
  cycleNote?: string
  size: string
  sizeBytes: number
  uploadedAt: string
  order: number
}

export const dashboardContent = {
  header: {
    description:
      "Explore saved analyses or add a Python project from a ZIP archive, public Git repository, or local folder.",
  },
  filters: {
    searchPlaceholder: "Search projects…",
    scopeAll: "All",
    scopeMine: "Mine",
    sortOptions: [
      { id: "RECENT", label: "Most recent", display: "Most recent" },
      { id: "NAME_ASC", label: "Name (A–Z)", display: "Name (A–Z)" },
      { id: "CYCLES", label: "Cycle count", display: "Cycle count" },
      { id: "SIZE", label: "Project size", display: "Project size" },
    ],
  },
  tableHeader: {
    repository: "Project",
    timestamp: "Last analyzed",
    metrics: "Analysis summary",
    size: "Size",
    action: "Actions",
  },
  statusTicker: {
    liveEngine: "Saved analyses",
    totalParsed: "Total:",
    modulesSuffix: "modules",
    cacheLabel: "Size:",
  },
  emptyState: {
    title: "No projects yet",
    description:
      "Add a Python project from a ZIP archive, a public Git URL or owner/repo, or a local folder—or explore the sample project.",
    cta: "New project",
    privacyBadge: "Static AST analysis · Source code is never executed",
  },
  uploadModal: {
    tag: "Static analysis",
    title: "Add a project",
    closeAria: "Close dialog",
    slugLabel: "Project name",
    slugPlaceholder: "Auto-filled from source (optional)",
    tabs: {
      zip: "ZIP archive",
      git: "Git repo",
      local: "Local folder",
    },
    dropzone: {
      idlePrimary: "Drop a",
      idleBadge: ".zip",
      idleSecondary: "here or click to browse",
      constraint: "Max 50 MB · Python projects only",
    },
    git: {
      label: "Repository URL or owner/repo",
      placeholder: "pallets/flask or https://github.com/pallets/flask",
      hint: "Supports public repositories on GitHub, GitLab, Bitbucket, and Codeberg, branch links, or GitHub owner/repo shorthand.",
      submit: "Import & analyze",
      privacyNote:
        "The public repository archive is downloaded temporarily for analysis, then removed. Source code is never executed.",
    },
    local: {
      pathLabel: "Folder path on this machine",
      pathPlaceholder: "D:\\projects\\my-app or /home/user/my-app",
      pathHint:
        "Analyzed directly from disk without copying or uploading files. Ignored folders like .git, .venv, node_modules, and __pycache__ are skipped.",
      divider: "or",
      pickerLabel: "Choose a folder from your computer",
      pickerHint:
        "Only Python (.py, .pyi) files outside .git, .venv, node_modules, and __pycache__ are packaged (max 50 MB).",
      pickerBtn: "Browse folder",
      submit: "Analyze folder",
    },
    fileSelected: { metaSuffix: "ZIP archive", removeBtn: "Remove" },
    folderSelected: { removeBtn: "Remove" },
    cancelBtn: "Cancel",
    submitReady: "Analyze project",
    privacyNote:
      "Your project is read for static AST analysis. Source code is never executed.",
  },
} as const
