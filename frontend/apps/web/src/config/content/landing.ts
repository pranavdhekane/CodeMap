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
        desc: "Choose a Python project archive to start an analysis. CodeMap reads its structure without running your code.",
        meta: "Python source analysis",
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
      desc: "Run the app locally and analyze projects without an internet connection.",
      points: [
        "No sign-in required",
        "Local SQLite storage",
        "Works offline after setup",
      ],
      meta: "Your own machine",
      cta: "See how it works →",
    },
    cloudMode: {
      badge: "Sign in to get started",
      runtime: "Cloud mode",
      title: "Save your project analyses",
      desc: "Sign in, upload a Python project archive, and return to your saved results.",
      points: [
        "Project archive uploads",
        "Saved projects and analysis results",
        "Access through your account",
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
