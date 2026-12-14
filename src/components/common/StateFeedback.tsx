import { type ReactNode } from "react"
import {
  AlertCircle,
  CheckCircle2,
  Inbox,
  ShieldAlert,
  WifiOff,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <Card className="border-dashed bg-card">
      <CardContent className="flex flex-col items-center justify-center px-6 py-10 text-center">
        <div className="mb-3 flex size-10 items-center justify-center rounded-full bg-secondary text-muted-foreground">
          {icon ?? <Inbox className="size-5" aria-hidden="true" />}
        </div>
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          {description}
        </p>
        {action && <div className="mt-4">{action}</div>}
      </CardContent>
    </Card>
  )
}

export function StatusNotice({
  message,
  variant = "info",
}: {
  message: string
  variant?: "info" | "error"
}) {
  if (!message) return null
  if (variant === "error") {
    return (
      <Alert variant="destructive" role="alert" className="my-3">
        <AlertCircle className="size-4" />
        <AlertTitle>Action could not complete</AlertTitle>
        <AlertDescription>{message}</AlertDescription>
      </Alert>
    )
  }
  return (
    <Alert
      role="status"
      className="my-3 border-emerald-200 bg-emerald-50 text-emerald-900"
    >
      <CheckCircle2 className="size-4 text-emerald-700" />
      <AlertTitle>Status</AlertTitle>
      <AlertDescription className="text-emerald-800">{message}</AlertDescription>
    </Alert>
  )
}

export function OfflineBanner({ online }: { online: boolean }) {
  if (online) return null
  return (
    <div
      role="status"
      className="flex items-center gap-2 border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900"
    >
      <WifiOff className="size-4 shrink-0 text-amber-700" aria-hidden="true" />
      <span>
        Offline mode — viewing cached shell and encrypted local field drafts.
        Server mutations require reconnection.
      </span>
    </div>
  )
}

export function RestrictedState({
  title,
  message,
  action,
}: {
  title: string
  message: string
  action?: ReactNode
}) {
  return (
    <Card className="mx-auto my-8 max-w-lg border-destructive/30">
      <CardContent className="flex flex-col items-start gap-3 p-6">
        <div className="flex items-center gap-2 text-destructive">
          <ShieldAlert className="size-5" aria-hidden="true" />
          <h1 className="text-lg font-semibold">{title}</h1>
        </div>
        <p role="alert" className="text-sm text-muted-foreground">
          {message}
        </p>
        {action}
      </CardContent>
    </Card>
  )
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <Card key={n}>
            <CardContent className="space-y-2 p-5">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-8 w-32" />
              <Skeleton className="h-3 w-36" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardContent className="space-y-3 p-5">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-48 w-full" />
        </CardContent>
      </Card>
    </div>
  )
}
