import { useState, type FormEvent } from "react"
import { Eye, EyeOff } from "lucide-react"
import { Logo } from "@/components/Logo"
import { loginContent } from "@/config/content/login"
import { ThemeToggle } from "@/components/ThemeToggle"
import { Button } from "@workspace/ui/components/button"
import { signIn, signUp } from "@/api/auth"

interface LoginPageProps {
  onNavigateLanding?: () => void
  onNavigateDashboard?: () => void
}

export function LoginPage({
  onNavigateLanding,
  onNavigateDashboard,
}: LoginPageProps) {
  const [isRegister, setIsRegister] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null)

  const [fullName, setFullName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [rememberDaemon, setRememberDaemon] = useState(true)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setNoticeMessage(null)
    setIsLoading(true)

    try {
      if (isRegister) {
        const result = await signUp(fullName, email, password, rememberDaemon)
        if (result.needsEmailConfirmation) {
          setNoticeMessage(
            "Account created. Check your email to confirm it, then sign in."
          )
          setIsRegister(false)
          return
        }
      } else {
        await signIn(email, password, rememberDaemon)
      }

      onNavigateDashboard?.()
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Authentication failed"
      )
    } finally {
      setIsLoading(false)
    }
  }

  const activeContent = isRegister ? loginContent.register : loginContent.signIn

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <header className="border-b border-hairline bg-surface-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 md:px-8">
          <button
            type="button"
            onClick={onNavigateLanding}
            aria-label="CodeMap home"
          >
            <Logo />
          </button>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={onNavigateLanding}>
              {loginContent.backToLanding}
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-5 py-10 sm:py-16">
        <section
          className="w-full max-w-md rounded-xl border border-hairline bg-surface-white p-6 sm:p-8"
          aria-labelledby="auth-title"
        >
          <h1 id="auth-title" className="text-2xl font-semibold tracking-tight">
            {isRegister ? "Create your account" : "Welcome back"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {activeContent.subtext}
          </p>
          {errorMessage && (
            <p
              role="alert"
              className="mt-5 rounded-md border border-destructive/25 bg-danger-soft p-3 text-sm text-destructive"
            >
              {errorMessage}
            </p>
          )}
          {noticeMessage && (
            <p
              role="status"
              className="mt-5 rounded-md border border-accent/25 bg-accent-soft p-3 text-sm text-ink"
            >
              {noticeMessage}
            </p>
          )}
          <form className="mt-7 space-y-5" onSubmit={handleSubmit}>
            {isRegister && (
              <div>
                <label
                  htmlFor="full-name"
                  className="mb-2 block text-sm font-medium"
                >
                  {loginContent.fields.fullName.label}
                </label>
                <input
                  id="full-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder={loginContent.fields.fullName.placeholder}
                  className="w-full"
                  disabled={isLoading}
                />
              </div>
            )}
            <div>
              <label
                htmlFor="work-email"
                className="mb-2 block text-sm font-medium"
              >
                {loginContent.fields.workEmail.label}
              </label>
              <input
                id="work-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={loginContent.fields.workEmail.placeholder}
                className="w-full"
                disabled={isLoading}
              />
            </div>
            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-medium"
              >
                {loginContent.fields.password.label}
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={
                    isRegister ? "new-password" : "current-password"
                  }
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={loginContent.fields.password.placeholder}
                  className="w-full pr-12"
                  disabled={isLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-md text-muted-foreground hover:text-ink"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </button>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={rememberDaemon}
                onChange={(event) => setRememberDaemon(event.target.checked)}
                className="size-4"
                disabled={isLoading}
              />
              {loginContent.fields.rememberDaemon}
            </label>
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={isLoading}
            >
              {isLoading
                ? loginContent.loadingStatus
                : activeContent.submitLabel}
            </Button>
          </form>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => {
              setIsRegister(!isRegister)
              setErrorMessage(null)
              setNoticeMessage(null)
            }}
            className="mt-5 w-full text-center text-sm font-medium text-accent hover:underline"
          >
            {isRegister
              ? loginContent.modeSwitch.toSignIn
              : loginContent.modeSwitch.toRegister}
          </button>
          <div className="mt-7 border-t border-hairline pt-5 text-sm text-muted-foreground">
            <p className="font-medium text-ink">Prefer to work offline?</p>
            <p className="mt-1">
              Run CodeMap locally without an account or internet connection.
            </p>
            <button
              type="button"
              onClick={onNavigateLanding}
              className="mt-2 font-medium text-accent hover:underline"
            >
              Learn about local mode →
            </button>
          </div>
        </section>
      </main>
      <footer className="pb-6 text-center text-xs text-muted-foreground">
        Team CoCreate · MES IMCC
      </footer>
    </div>
  )
}
