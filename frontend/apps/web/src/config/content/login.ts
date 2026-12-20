export const loginContent = {
  backToLanding: "Back to home",
  signIn: {
    subtext: "Sign in for saved run history, branch refresh, and GitHub Actions CI.",
    submitLabel: "Sign in",
  },
  register: {
    subtext: "Save projects, track branches, and connect GitHub Actions.",
    submitLabel: "Create account",
  },
  fields: {
    fullName: { label: "Full name", placeholder: "Your name" },
    workEmail: { label: "Email address", placeholder: "you@example.com" },
    password: { label: "Password", placeholder: "Enter your password" },
    rememberMe: "Remember me",
  },
  modeSwitch: {
    toRegister: "Don't have an account? Create one",
    toSignIn: "Already have an account? Sign in",
  },
  loadingStatus: "Please wait…",
} as const
