export const landingContent = {
  nav: {
    links: [
      { label: "Features", href: "#features-list" },
      { label: "How it works", href: "#architecture" },
      { label: "Local and cloud", href: "#modes" },
    ],
    signIn: { label: "Sign in", href: "#signin" },
    analyzeCta: { label: "Analyze a project", href: "#dashboard" },
  },
  hero: {
    engineTag: "A clearer view of your Python project",
    titleLight: "Understand your",
    titleBold: "codebase.",
    description:
      "See how your files, functions, and dependencies connect. Explore a Python project with clear visual maps and practical analysis, all in one workspace.",
    primaryCta: "Analyze a project",
    secondaryCta: "See how it works →",
    metrics: [
      { label: "Language", value: "Built for Python" },
      { label: "Analysis", value: "Code is never executed" },
      { label: "Local", value: "Offline mode available" },
    ],
    graph: {
      headerTag: "Your project, connected",
      modulesMeta: "Explore modules and their dependencies",
      nodes: [
        { id: "router", name: "api/router.py" },
        { id: "auth", name: "services/auth.py" },
        { id: "user", name: "models/user.py" },
        { id: "db", name: "database.py" },
      ],
    },
  },
  architecture: {
    index: "How it works",
    titleLight: "From source code ",
    titleBold: "to a clearer picture.",
    stages: [
      {
        stage: "01",
        title: "Add your project",
        desc: "Start from a ZIP archive, a public Git URL or owner/repo shorthand, or a local folder. CodeMap reads its structure without executing code.",
        meta: "ZIP · Git · Local folder",
      },
      {
        stage: "02",
        title: "Explore the connections",
        desc: "Follow imports, function calls, and relationships between files in a visual graph.",
        meta: "Dependency and call graphs",
      },
      {
        stage: "03",
        title: "Find what matters",
        desc: "Review findings, inspect symbols, and export your analysis for a closer look.",
        meta: "Findings and JSON export",
      },
    ],
  },
  featureRows: {
    index: "What you can explore",
    title: "Get to know your project.",
    description: "Useful views of your code, with the details close at hand.",
    items: [
      {
        name: "Dependencies",
        desc: "See which modules import and depend on each other.",
        example: "api → services → models",
        isAccent: false,
      },
      {
        name: "Function calls",
        desc: "Follow connections between functions and methods.",
        example: "handle_request → validate",
        isAccent: false,
      },
      {
        name: "Analysis findings",
        desc: "Review potential issues and filter them by severity.",
        example: "High · Medium · Low",
        isAccent: false,
      },
      {
        name: "Circular dependencies",
        desc: "Identify import and call cycles in your project.",
        example: "module_a → module_b → module_a",
        isAccent: true,
      },
      {
        name: "Files and symbols",
        desc: "Search modules, classes, functions, and their metrics.",
        example: "Files · Classes · Functions",
        isAccent: false,
      },
      {
        name: "Exportable results",
        desc: "Download your analysis to review or use elsewhere.",
        example: "analysis.json",
        isAccent: false,
      },
    ],
  },
  executionModes: {
    index: "Local and cloud",
    titleLight: "Work the way ",
    titleBold: "that suits you.",
    localMode: {
      badge: "No account needed",
      runtime: "Local mode",
      title: "Keep it on your machine",
      desc: "Run CodeMap locally and analyze folders on disk, ZIP archives, or public Git repos with no account required.",
      points: [
        "No sign-in required",
        "Direct local folder paths & SQLite storage",
        "Works offline after setup",
      ],
      meta: "Your own machine",
      cta: "Open local workspace →",
    },
    cloudMode: {
      badge: "Sign in to get started",
      runtime: "Cloud mode",
      title: "Save your project analyses",
      desc: "Sign in, analyze a ZIP archive, folder upload, or public Git repository, and return to your saved history.",
      points: [
        "ZIP, folder upload & public Git imports",
        "Saved projects and analysis history",
        "Private per-account workspace",
      ],
      meta: "Internet connection required",
      cta: "Sign in →",
    },
    aiDisclosure: {
      title: "AI is optional and off by default.",
      desc: "The standard analysis works without AI.",
    },
  },
  finalCta: {
    badge: "Ready when you are",
    titleLight: "Make sense of ",
    titleBold: "your next project.",
    description: "Start with a Python project and explore what is inside.",
    primaryCta: "Analyze a project",
    secondaryCta: "How it works",
  },
  footer: { credit: "Team CoCreate · MES IMCC" },
} as const
