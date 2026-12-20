import { useState, type FormEvent } from "react"
import { Eye, EyeOff } from "lucide-react"
import { Logo } from "@/components/Logo"
import { AstrolabeCycle } from "@/components/Illustrations"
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
    <div className="grid min-h-screen grid-cols-1 bg-paper text-ink lg:grid-cols-12">
      {/* Left: Crisp Form */}
      <div className="flex flex-col lg:col-span-6">
        <header className="flex h-16 items-center justify-between border-b border-hairline px-5 md:px-10">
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
              Back
            </Button>
            <ThemeToggle />
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center px-5 py-12 md:px-10">
          <section className="w-full max-w-sm" aria-labelledby="auth-title">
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

            {errorMessage && (
              <p
                role="alert"
                className="mt-5 border border-destructive bg-danger-soft p-3 font-mono text-xs text-destructive"
              >
                {errorMessage}
              </p>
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
              </div>

              <label className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={rememberDaemon}
                  onChange={(event) => setRememberDaemon(event.target.checked)}
                  className="size-3.5"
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
              className="mt-5 w-full cursor-pointer text-center font-mono text-xs text-muted-foreground underline-offset-4 hover:text-accent hover:underline"
            >
              {isRegister
                ? loginContent.modeSwitch.toSignIn
                : loginContent.modeSwitch.toRegister}
            </button>
          </section>
        </main>

        <footer className="px-5 pb-6 font-mono text-[11px] text-muted-foreground md:px-10">
          Team CoCreate · MES IMCC
        </footer>
      </div>

      {/* Right: Matte Charcoal Line-Art Panel */}
      <aside className="hidden flex-col justify-between bg-canvas-bg p-10 text-canvas-ink lg:col-span-6 lg:flex">
        <div className="flex items-center justify-between">
          <Logo inverted />
          <span className="font-mono text-[11px] tracking-[0.12em] text-canvas-muted uppercase">
            STATIC AST
          </span>
        </div>

        <AstrolabeCycle className="mx-auto my-auto h-auto w-full max-w-md" />

        <div className="flex items-center justify-between border-t border-canvas-hairline pt-5 font-mono text-[11px] text-canvas-muted">
          <span className="inline-flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-canvas-accent" />
            code is never executed
          </span>
          <span>PYTHON</span>
        </div>
      </aside>
    </div>
  )
}
