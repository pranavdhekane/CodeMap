export const colors = {
  paper: "var(--editorial-paper)",
  ink: "var(--editorial-ink)",
  hairline: "var(--editorial-hairline)",
  accent: "var(--editorial-accent)",
  gold: "var(--editorial-accent)",
  success: "var(--status-success)",
  ivory: "var(--editorial-ivory)",

  // Surfaces & Hovers
  surfaceWhite: "var(--surface)",
  surfaceContainer: "var(--surface-muted)",
  surfaceContainerLow: "var(--surface-subtle)",
  buttonHover: "var(--primary-hover)",
  rowHover: "var(--surface-hover)",

  // Dedicated dark technical graph and panel surfaces
  darkSurface: "var(--canvas-bg)",
  darkSurfaceElevated: "var(--canvas-panel)",
  darkSurfacePanel: "var(--canvas-panel)",
  darkHairline: "var(--canvas-hairline)",
  darkMuted: "var(--canvas-muted)",
  darkSubtle: "var(--canvas-muted)",

  // Status & Accents
  error: "var(--destructive)",
  warning: "var(--status-warning)",
} as const

export const fonts = {
  sans: "var(--font-sans)",
  serif: "var(--font-serif)",
  mono: "var(--font-sans)",
} as const

export const typography = {
  display: {
    fontFamily: fonts.sans,
    fontSize: "40px",
    lineHeight: "48px",
    letterSpacing: "-0.03em",
    fontWeight: "600",
  },
  displayMobile: {
    fontFamily: fonts.sans,
    fontSize: "32px",
    lineHeight: "44px",
    letterSpacing: "-0.02em",
    fontWeight: "600",
  },
  headlineLg: {
    fontFamily: fonts.sans,
    fontSize: "32px",
    lineHeight: "40px",
    letterSpacing: "-0.02em",
    fontWeight: "700",
  },
  headlineLgMobile: {
    fontFamily: fonts.sans,
    fontSize: "26px",
    lineHeight: "34px",
    letterSpacing: "-0.01em",
    fontWeight: "700",
  },
  headlineMd: {
    fontFamily: fonts.sans,
    fontSize: "22px",
    lineHeight: "28px",
    letterSpacing: "-0.01em",
    fontWeight: "600",
  },
  headlineSm: {
    fontFamily: fonts.sans,
    fontSize: "18px",
    lineHeight: "24px",
    letterSpacing: "0em",
    fontWeight: "600",
  },
  bodyLg: {
    fontFamily: fonts.sans,
    fontSize: "18px",
    lineHeight: "30px",
    letterSpacing: "-0.005em",
    fontWeight: "400",
  },
  bodyMd: {
    fontFamily: fonts.sans,
    fontSize: "16px",
    lineHeight: "26px",
    letterSpacing: "0em",
    fontWeight: "400",
  },
  bodySm: {
    fontFamily: fonts.sans,
    fontSize: "14px",
    lineHeight: "22px",
    letterSpacing: "0em",
    fontWeight: "400",
  },
  codeInline: {
    fontFamily: fonts.mono,
    fontSize: "13px",
    lineHeight: "20px",
    letterSpacing: "-0.01em",
    fontWeight: "400",
  },
  codeBlock: {
    fontFamily: fonts.mono,
    fontSize: "12px",
    lineHeight: "18px",
    letterSpacing: "0em",
    fontWeight: "400",
  },
  label: {
    fontFamily: fonts.sans,
    fontSize: "12px",
    lineHeight: "14px",
    letterSpacing: "0em",
    fontWeight: "700",
  },
  codeLabel: {
    fontFamily: fonts.mono,
    fontSize: "12px",
    lineHeight: "16px",
    letterSpacing: "0em",
    fontWeight: "500",
  },
} as const

export const spacing = {
  xs: "0.25rem",
  sm: "0.5rem",
  md: "1rem",
  lg: "1.5rem",
  xl: "2.5rem",
  margin: "3rem",
  marginMobile: "1.25rem",
  gutter: "1.5rem",
  gutterMobile: "1rem",
} as const

export const radius = {
  none: "0px",
  sm: "0px",
  interactive: "0px",
  full: "9999px",
} as const

export const motion = {
  durationFast: "150ms",
  durationNormal: "250ms",
  durationSlow: "600ms",
  durationLoopMin: "8000ms",
  easeOutCubic: "cubic-bezier(0.215, 0.61, 0.355, 1)",
  staggerDelay: "60ms",
} as const
