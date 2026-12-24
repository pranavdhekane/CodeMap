import { IGNORED_DIRS_LABEL } from "@/utils/folderZip"

export interface UiProject {
  id: number
  name: string
  subtitle?: string
  repoUrl?: string
  defaultBranch?: string
  runsCount: number
  branches: string[]
  hasFailedRefresh: boolean
  files: number
  modules: number
  symbols: number
  edges: number
  cycles: number
  cycleNote?: string
  lastAnalyzed: string
  order: number
}

export const dashboardContent = {
  filters: {
    searchPlaceholder: "Search projects…",
    sortOptions: [
      { id: "RECENT", label: "Most recent" },
      { id: "NAME_ASC", label: "Name (A–Z)" },
      { id: "CYCLES", label: "Cycle count" },
      { id: "SYMBOLS", label: "Symbol count" },
    ],
  },
  tableHeader: {
    repository: "Project",
    timestamp: "Last analyzed",
    metrics: "Analysis summary",
    symbols: "Symbols",
    action: "Actions",
  },
  uploadModal: {
    title: "Add a project",
    closeAria: "Close dialog",
    slugLabel: "Project name",
    slugPlaceholder: "Auto-filled from source (optional)",
    tabs: {
      zip: "ZIP archive",
      git: "Git repo",
      local: "Local folder",
      folderUpload: "Upload folder",
    },
    dropzone: {
      idlePrimary: "Drop a",
      idleBadge: ".zip",
      idleSecondary: "here or click to browse",
      constraint: "Max 50 MB compressed · Python projects only",
    },
    git: {
      label: "Repository URL or owner/repo",
      placeholder: "pallets/flask or https://github.com/pallets/flask",
      hint: "GitHub, GitLab, Bitbucket, or Codeberg public URLs, branch links, or owner/repo.",
      submit: "Import & analyze",
      privacyNote:
        "Public repos are downloaded temporarily and removed after analysis.",
    },
    local: {
      pathLabel: "Project folder on this machine",
      pathPlaceholder: "D:\\projects\\my-app or /home/user/my-app",
      pathHint: "Analyzed directly from disk without uploading files.",
      divider: "or",
      pickerOpen: "Choose a folder in the window that opened…",
      pickerLabel: "Drop your project folder here or click to browse",
      pickerHint: `Packages .py and .pyi files (max 50 MB uncompressed). Skips ${IGNORED_DIRS_LABEL}.`,
      pickerBtn: "Browse folder",
      submit: "Analyze folder",
    },
    fileSelected: { metaSuffix: "ZIP archive" },
    removeBtn: "Remove",
    cancelBtn: "Cancel",
    submitReady: "Analyze project",
    privacyNote: "Read-only AST analysis. Source code is never executed.",
  },
} as const
