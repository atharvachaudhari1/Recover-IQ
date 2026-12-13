import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  UserCheck,
  XCircle,
} from "lucide-react"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { formatLabel } from "@/utils/format"

type Tone = "success" | "warning" | "danger" | "info" | "neutral" | "navy"

const TONE_CLASSES: Record<Tone, string> = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  danger: "border-red-200 bg-red-50 text-red-800",
  info: "border-blue-200 bg-blue-50 text-blue-800",
  neutral: "border-slate-200 bg-slate-100 text-slate-700",
  navy: "border-navy/20 bg-navy text-navy-foreground",
}

export function StatusPill({
  tone = "neutral",
  children,
  className,
}: {
  tone?: Tone
  children: React.ReactNode
  className?: string
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </Badge>
  )
}

export function RiskBandBadge({
  band,
  score,
}: {
  band: string | null | undefined
  score: number | null | undefined
}) {
  if (score === null || score === undefined || !band) {
    return (
      <StatusPill tone="neutral">
        <Clock className="size-3" aria-hidden="true" />
        Awaiting score
      </StatusPill>
    )
  }
  const tone: Tone =
    band === "high" ? "danger" : band === "medium" ? "warning" : "success"
  return (
    <StatusPill tone={tone} className="tabular-nums">
      {band === "high" ? (
        <AlertTriangle className="size-3" aria-hidden="true" />
      ) : band === "medium" ? (
        <Clock className="size-3" aria-hidden="true" />
      ) : (
        <CheckCircle2 className="size-3" aria-hidden="true" />
      )}
      {score}/100 · {formatLabel(band)}
    </StatusPill>
  )
}

export function LaneBadge({ lane }: { lane: string | null | undefined }) {
  if (!lane) return <StatusPill tone="neutral">Unrouted</StatusPill>
  if (lane === "field") {
    return (
      <StatusPill tone="info">
        <MapPin className="size-3" aria-hidden="true" />
        Field Agent
      </StatusPill>
    )
  }
  if (lane === "digital") {
    return (
      <StatusPill tone="success">
        <Smartphone className="size-3" aria-hidden="true" />
        Digital Self-Cure
      </StatusPill>
    )
  }
  return (
    <StatusPill tone="warning">
      <UserCheck className="size-3" aria-hidden="true" />
      Manager Review
    </StatusPill>
  )
}

export function CaseStatusBadge({ status }: { status: string }) {
  if (status === "paid" || status === "closed") {
    return (
      <StatusPill tone="success">
        <CheckCircle2 className="size-3" aria-hidden="true" />
        {formatLabel(status)}
      </StatusPill>
    )
  }
  return (
    <StatusPill tone="info">
      <Clock className="size-3" aria-hidden="true" />
      {formatLabel(status)}
    </StatusPill>
  )
}

export function DecisionBadge({ decision }: { decision: string }) {
  if (decision === "ALLOW") {
    return (
      <StatusPill tone="success">
        <ShieldCheck className="size-3" aria-hidden="true" />
        Allowed
      </StatusPill>
    )
  }
  if (decision === "DENY") {
    return (
      <StatusPill tone="danger">
        <XCircle className="size-3" aria-hidden="true" />
        Blocked
      </StatusPill>
    )
  }
  return (
    <StatusPill tone="warning">
      <ShieldAlert className="size-3" aria-hidden="true" />
      Needs Review
    </StatusPill>
  )
}

export function ModeBadge({ mode }: { mode: string }) {
  if (mode === "external_sandbox") {
    return (
      <StatusPill tone="info">
        Sandbox Mode · Razorpay Test
      </StatusPill>
    )
  }
  if (mode === "hosted_synthetic") {
    return (
      <StatusPill tone="warning">
        Hosted Simulation · Synthetic Data
      </StatusPill>
    )
  }
  return (
    <StatusPill tone="warning">
      Local Simulation · Synthetic Data
    </StatusPill>
  )
}
