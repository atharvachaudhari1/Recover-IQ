import { useState } from "react"
import { Check, Copy } from "lucide-react"
import { cn } from "cn"
import { formatShortRef } from "@/utils/format"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

export function RefChip({
  id,
  prefix = "CASE",
  label,
  className,
  showCopy = true,
}: {
  id: string
  prefix?: string
  label?: string
  className?: string
  showCopy?: boolean
}) {
  const [copied, setCopied] = useState(false)
  const display = label ?? formatShortRef(id, prefix)

  async function copy() {
    try {
      await navigator.clipboard.writeText(id)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      /* Clipboard can be blocked in headless/restricted contexts. */
    }
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border border-border bg-secondary/70 px-2 py-0.5 font-mono text-xs font-semibold tracking-tight text-navy",
        className,
      )}
      data-full-id={id}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <span>{display}</span>
        </TooltipTrigger>
        <TooltipContent>
          <span className="font-mono text-xs">Internal ID: {id}</span>
        </TooltipContent>
      </Tooltip>
      {showCopy && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            void copy()
          }}
          aria-label={`Copy full ${prefix} identifier`}
          className="no-print ml-0.5 inline-flex size-4 items-center justify-center rounded text-muted-foreground hover:text-foreground"
        >
          {copied ? (
            <Check className="size-3 text-emerald-700" aria-hidden="true" />
          ) : (
            <Copy className="size-3" aria-hidden="true" />
          )}
        </button>
      )}
    </span>
  )
}
