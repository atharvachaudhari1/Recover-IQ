import type { ReactNode } from "react"
import { cn } from "cn"
import { Card, CardContent } from "@/components/ui/card"

export function KpiCard({
  label,
  value,
  subtitle,
  icon,
  tone = "default",
  className,
}: {
  label: string
  value: string
  subtitle?: string
  icon?: ReactNode
  tone?: "default" | "success" | "warning" | "danger" | "navy"
  className?: string
}) {
  const iconTone = {
    default: "bg-accent text-primary",
    success: "bg-emerald-50 text-emerald-700",
    warning: "bg-amber-50 text-amber-700",
    danger: "bg-red-50 text-destructive",
    navy: "bg-navy/10 text-navy",
  }[tone]

  return (
    <Card className={cn("border-border bg-card shadow-xs", className)}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            {label}
          </p>
          {icon && (
            <span
              aria-hidden="true"
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-md",
                iconTone,
              )}
            >
              {icon}
            </span>
          )}
        </div>
        <p className="mt-2 text-2xl font-bold tracking-tight text-foreground tabular-nums">
          {value}
        </p>
        {subtitle && (
          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
            {subtitle}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
