import { useState, type FormEvent } from "react"
import { Eye, EyeOff } from "lucide-react"
import { Logo } from "@/components/Logo"
import { AstrolabeCycle } from "@/components/Illustrations"
import { ErrorBanner } from "@/components/ErrorBanner"
import { loginContent } from "@/config/content/login"
import { landingContent } from "@/config/content/landing"
import { ThemeToggle } from "@/components/ThemeToggle"
import { Button } from "@workspace/ui/components/button"
import { signIn, signUp } from "@/api/auth"
import type { PendingImport } from "@/App"

interface LoginPageProps {
  pendingImport?: PendingImport | null
  onNavigateLanding?: () => void
  onNavigateDashboard?: () => void
}

function pendingImportMessage(pending: PendingImport): string {
  if (pending.tab === "GIT" && pending.repo) {
    return `Sign in to analyze ${pending.repo}.`
  }
  if (pending.tab === "GIT") {
    return "Sign in to import a Git repository."
  }
  if (pending.tab === "LOCAL") {
    return "Sign in to upload a Python project folder."
  }
  return "Sign in to upload a ZIP archive."
}

export function LoginPage({
  pendingImport = null,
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
  const [rememberMe, setRememberMe] = useState(true)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setNoticeMessage(null)
    if (isRegister && password.length < 6) {
      setErrorMessage("Password must be at least 6 characters.")
      return
    }
    setIsLoading(true)

    try {
      if (isRegister) {
        const result = await signUp(fullName, email, password, rememberMe)
        if (result.needsEmailConfirmation) {
          setNoticeMessage(
            "Account created. Check your email to confirm it, then sign in."
          )
          setIsRegister(false)
          return
        }
      } else {
        await signIn(email, password, rememberMe)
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
    <div className="grid min-h-screen grid-cols-1 bg-paper text-ink lg:grid-cols-12">
      {/* Left: Form */}
      <div className="flex flex-col lg:col-span-6">
        <header className="flex h-16 items-center justify-between border-b border-hairline px-5 md:px-10 min-[1600px]:px-14 min-[1920px]:px-20">
          <button
            type="button"
            onClick={onNavigateLanding}
            aria-label="CodeMap home"
            className="cursor-pointer"
          >
            <Logo />
          </button>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onNavigateLanding}>
              {loginContent.backToLanding}
            </Button>
            <ThemeToggle />
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center px-5 py-12 md:px-10 min-[1600px]:px-14 min-[1920px]:px-20">
          <section
            className="w-full max-w-sm min-[1600px]:max-w-[420px]"
            aria-labelledby="auth-title"
          >
            <h1
              id="auth-title"
              className="font-sans text-3xl font-medium tracking-[-0.025em] text-ink"
            >
              {isRegister ? (
                <>
                  Create your{" "}
                  <em className="font-accent font-normal text-accent">
                    account
                  </em>
                </>
              ) : (
                <>
                  Welcome{" "}
                  <em className="font-accent font-normal text-accent">back</em>
                </>
              )}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
              {activeContent.subtext}
            </p>

            {pendingImport && !noticeMessage && (
              <p className="mt-4 border border-hairline bg-surface-container-low px-3 py-2 font-mono text-xs text-ink">
                {pendingImportMessage(pendingImport)}
              </p>
            )}

            {errorMessage && (
              <ErrorBanner message={errorMessage} className="mt-5" />
            )}
            {noticeMessage && (
              <p
                role="status"
                className="mt-5 border border-accent bg-accent-soft p-3 font-mono text-xs text-ink"
              >
                {noticeMessage}
              </p>
            )}

            <form className="mt-7 space-y-5" onSubmit={handleSubmit}>
              {isRegister && (
                <div>
                  <label
                    htmlFor="full-name"
                    className="mb-1.5 block text-xs font-medium text-ink"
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
                    className="w-full font-mono text-xs"
                    disabled={isLoading}
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="work-email"
                  className="mb-1.5 block text-xs font-medium text-ink"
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
                  className="w-full font-mono text-xs"
                  disabled={isLoading}
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-xs font-medium text-ink"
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
                    minLength={isRegister ? 6 : undefined}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={loginContent.fields.password.placeholder}
                    className="w-full pr-11 font-mono text-xs"
                    disabled={isLoading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 flex w-10 cursor-pointer items-center justify-center text-muted-foreground hover:text-ink"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" strokeWidth={1.5} />
                    ) : (
                      <Eye className="size-4" strokeWidth={1.5} />
                    )}
                  </button>
                </div>
                {isRegister && (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    At least 6 characters.
                  </p>
                )}
              </div>

              {!isRegister && (
                <label className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(event) => setRememberMe(event.target.checked)}
                    className="size-3.5"
                    disabled={isLoading}
                  />
                  {loginContent.fields.rememberMe}
                </label>
              )}

              <Button
                type="submit"
                size="lg"
                variant="secondary"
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
              className="mt-5 w-full cursor-pointer text-center font-mono text-xs text-muted-foreground underline-offset-4 hover:text-accent hover:underline"
            >
              {isRegister
                ? loginContent.modeSwitch.toSignIn
                : loginContent.modeSwitch.toRegister}
            </button>
          </section>
        </main>

        <footer className="px-5 pb-6 text-xs text-muted-foreground md:px-10 min-[1600px]:px-14 min-[1920px]:px-20">
          {landingContent.footer.credit}
        </footer>
      </div>

      {/* Right: Inverted Artwork Panel */}
      <aside className="hidden flex-col justify-between bg-canvas-bg p-10 text-canvas-ink lg:col-span-6 lg:flex min-[1600px]:p-14 min-[1920px]:p-20">
        <Logo inverted />

        <AstrolabeCycle className="mx-auto my-auto h-auto w-full max-w-md min-[1600px]:max-w-lg min-[1920px]:max-w-xl" />

        <p className="border-t border-canvas-hairline pt-5 text-xs text-canvas-muted">
          Saved run history, branch refresh, and automated GitHub Actions runs.
        </p>
      </aside>
    </div>
  )
}
