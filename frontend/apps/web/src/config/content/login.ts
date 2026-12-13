export const loginContent = {
  backToLanding: "Back to home",
  signIn: {
    subtext: "Sign in to view your saved projects and analyses.",
    submitLabel: "Sign in",
  },
  register: {
    subtext: "Save your projects and explore their code structure.",
    submitLabel: "Create account",
  },
  fields: {
    fullName: { label: "Full name", placeholder: "Your name" },
    workEmail: { label: "Email address", placeholder: "you@example.com" },
    password: { label: "Password", placeholder: "Enter your password" },
    rememberDaemon: "Remember me",
  },
  modeSwitch: {
    toRegister: "Don't have an account? Create one",
    toSignIn: "Already have an account? Sign in",
  },
  loadingStatus: "Please wait…",
} as const
