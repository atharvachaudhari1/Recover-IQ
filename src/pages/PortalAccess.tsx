import { useRef, useState, type FormEvent, type ReactNode } from "react"
import { Eye, EyeOff, Landmark } from "lucide-react"
import { Link } from "react-router"
import { errorText } from "@/components/Load"
import { ModeBadge } from "@/components/data/StatusBadge"
import { ROLE_LABELS } from "@/components/layout/AppShell"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import {
  invitationClient,
  workspaceClient,
  workspaceMode,
} from "@/services/workspace"

function AccessCard({
  title,
  description,
  children,
  footer,
}: {
  title: string
  description: string
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-navy hover:underline"
          >
            <span className="flex size-8 items-center justify-center rounded-md bg-navy text-white">
              <Landmark className="size-4" aria-hidden="true" />
            </span>
            Recover-IQ
          </Link>
          <ModeBadge mode={workspaceMode()} />
        </div>
        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="space-y-1 px-5 pb-4 sm:px-6">
            <h1 className="text-2xl font-bold tracking-tight text-navy">
              {title}
            </h1>
            <CardDescription className="text-sm">{description}</CardDescription>
          </CardHeader>
          <CardContent className="px-5 sm:px-6">{children}</CardContent>
          {footer && (
            <div className="border-t border-border px-5 pt-4 text-center text-sm sm:px-6">
              {footer}
            </div>
          )}
        </Card>
      </div>
    </main>
  )
}

function AccessError({ message }: { message: string }) {
  return (
    message && (
      <p
        role="alert"
        className="rounded-md border border-destructive/30 bg-red-50 p-3 text-sm text-destructive"
      >
        {message}
      </p>
    )
  )
}

export function Login({
  onRoleSelected,
}: {
  onRoleSelected: (role: string) => void
}) {
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError("")
    onRoleSelected(String(form.get("role") ?? ""))
    try {
      const { error } = await workspaceClient().auth.signInWithPassword({
        email: String(form.get("email")).trim(),
        password: String(form.get("password")),
      })
      if (error) throw error
    } catch (err) {
      onRoleSelected("")
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AccessCard
      title="Sign in"
      description="Choose your workspace and enter your email and password."
      footer={
        <Link
          to="/create-account"
          className="font-semibold text-primary underline underline-offset-4"
        >
          Create an account
        </Link>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="login-role">Sign in as</Label>
          <NativeSelect id="login-role" name="role" className="h-11">
            <option value="">Use my assigned role</option>
            {Object.entries(ROLE_LABELS).map(([role, label]) => (
              <option key={role} value={role}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="login-email">Email</Label>
          <Input
            id="login-email"
            required
            type="email"
            name="email"
            autoComplete="username"
            className="h-11"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="login-password">Password</Label>
          <div className="relative">
            <Input
              id="login-password"
              required
              type={showPassword ? "text" : "password"}
              name="password"
              autoComplete="current-password"
              className="h-11 pr-11"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-controls="login-password"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground"
            >
              {showPassword ? (
                <EyeOff aria-hidden="true" />
              ) : (
                <Eye aria-hidden="true" />
              )}
            </Button>
          </div>
        </div>
        <AccessError message={error} />
        <Button type="submit" disabled={busy} className="h-11 w-full">
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </AccessCard>
  )
}

export function CreateAccount({ signedIn }: { signedIn: boolean }) {
  const accepted = useRef<ReturnType<typeof invitationClient> | null>(null)
  const submitting = useRef(false)
  const [invitationVerified, setInvitationVerified] = useState(false)
  const [busy, setBusy] = useState(false)
  const [complete, setComplete] = useState(false)
  const [error, setError] = useState("")
  const signInLink = (
    <Link
      to="/sign-in"
      className="font-semibold text-primary underline underline-offset-4"
    >
      Back to sign in
    </Link>
  )

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    const form = new FormData(event.currentTarget)
    const password = String(form.get("password"))
    setError("")
    if (password !== form.get("confirm-password")) {
      setError("The passwords must match.")
      return
    }

    submitting.current = true
    setBusy(true)
    try {
      if (!accepted.current) {
        const client = invitationClient()
        const { data, error } = await client.auth.verifyOtp({
          type: "invite",
          token_hash: String(form.get("invitation")).trim(),
        })
        if (error || !data.session) {
          if (error?.status === 429)
            throw Error("Too many attempts. Wait a moment and try again.")
          if (error?.name === "AuthRetryableFetchError")
            throw Error(
              "Unable to reach the sign-in service. Check your connection and try again.",
            )
          throw Error(
            "This invitation is invalid or expired. Check your code or ask your administrator for a new invitation.",
          )
        }
        accepted.current = client
        setInvitationVerified(true)
      }
      const { error } = await accepted.current.auth.updateUser({ password })
      if (error) throw error
      void accepted.current.auth.signOut({ scope: "local" })
      accepted.current = null
      setComplete(true)
    } catch (err) {
      setError(errorText(err))
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  if (signedIn) {
    return (
      <AccessCard
        title="You’re signed in"
        description="Sign out of your current workspace before setting up another account."
      >
        <Button asChild>
          <Link to="/sign-in">Return to workspace</Link>
        </Button>
      </AccessCard>
    )
  }

  if (complete) {
    return (
      <AccessCard
        title="Account set up"
        description="Sign in with the email address on your invitation and your new password."
      >
        <Button asChild className="h-11 w-full">
          <Link to="/sign-in">Sign in</Link>
        </Button>
      </AccessCard>
    )
  }

  return (
    <AccessCard
      title="Create an account"
      description="Use the invitation code from your organization administrator or lender to set your password."
      footer={signInLink}
    >
      <form onSubmit={submit} className="space-y-4">
        {invitationVerified ? (
          <p role="status" className="text-sm text-emerald-800">
            Invitation verified.
          </p>
        ) : (
          <div className="space-y-1.5">
            <Label htmlFor="invitation-code">Invitation code</Label>
            <Input
              id="invitation-code"
              name="invitation"
              type="password"
              autoComplete="off"
              required
              className="h-11"
            />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="new-password">New password</Label>
          <Input
            id="new-password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            aria-describedby="password-length"
            className="h-11"
          />
          <p id="password-length" className="text-xs text-muted-foreground">
            Use at least 8 characters.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm-password">Confirm password</Label>
          <Input
            id="confirm-password"
            name="confirm-password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            className="h-11"
          />
        </div>
        <AccessError message={error} />
        <Button type="submit" disabled={busy} className="h-11 w-full">
          {busy ? "Setting up account…" : "Set up account"}
        </Button>
      </form>
    </AccessCard>
  )
}
