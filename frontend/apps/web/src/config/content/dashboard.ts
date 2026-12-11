export interface DummyProject {
  id: string
  name: string
  subtitle?: string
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
      "Explore your saved analyses or add a Python project to get started.",
  },
  filters: {
    searchPlaceholder: "Search your projects…",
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
      "Upload a Python project ZIP, or explore a sample project to see how CodeMap works.",
    cta: "New project",
    privacyBadge: "Static analysis · Your code is never executed",
  },
  uploadModal: {
    tag: "Python analysis",
    title: "Add a project",
    closeAria: "Close dialog",
    slugLabel: "Project name",
    slugPlaceholder: "e.g. billing-service",
    dropzone: {
      idlePrimary: "Drop a",
      idleBadge: ".zip",
      idleSecondary: "here or click to browse",
      constraint: "Max 50 MB · Python projects only",
    },
    fileSelected: { metaSuffix: "ZIP archive", removeBtn: "Remove" },
    cancelBtn: "Cancel",
    submitReady: "Analyze project",
  },
} as const
