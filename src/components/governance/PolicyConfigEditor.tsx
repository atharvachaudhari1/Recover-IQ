import { useId, useState } from "react"
import { Code2, SlidersHorizontal } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import {
  formatLabel,
  formatMinutesAsTime,
  minorToRupeeString,
  paiseFromRupees,
  timeStringToMinutes,
} from "@/utils/format"
import {
  parsePolicyConfig,
  serializePolicyConfig,
  type StructuredPolicy,
} from "@/utils/policySchema"
import type { Json } from "@/types/database"

/**
 * Dual-mode policy configuration editor:
 * - Structured corporate form controls for non-technical managers
 * - Synced raw JSON textarea (preserving unknown keys & Playwright accessibility)
 */
export function PolicyConfigEditor({
  name,
  labelText,
  value,
  onChange,
}: {
  name?: string
  labelText: string
  value: string
  onChange: (nextJson: string) => void
}) {
  const editorId = useId()
  const [rawMode, setRawMode] = useState(false)

  let parsed: StructuredPolicy | null = null
  try {
    if (value.trim()) {
      parsed = parsePolicyConfig(JSON.parse(value) as Json)
    }
  } catch {
    parsed = null
  }

  function updateStructured(
    updater: (prev: StructuredPolicy) => StructuredPolicy,
  ) {
    if (!parsed) return
    const next = updater(parsed)
    onChange(JSON.stringify(serializePolicyConfig(next), null, 2))
  }

  const weightTotal = parsed
    ? Object.values(parsed.weights).reduce((acc, n) => acc + n, 0)
    : 0

  return (
    <div className="space-y-4 rounded-lg border border-border bg-secondary/30 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold tracking-wide text-navy uppercase">
          {parsed ? "Structured Policy Controls" : "JSON Policy Editor"}
        </div>
        {parsed && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRawMode((v) => !v)}
          >
            {rawMode ? (
              <>
                <SlidersHorizontal className="size-3.5" aria-hidden="true" />
                Structured form
              </>
            ) : (
              <>
                <Code2 className="size-3.5" aria-hidden="true" />
                Inspect / edit raw JSON
              </>
            )}
          </Button>
        )}
      </div>

      {parsed && !rawMode && (
        <div className="space-y-5">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h4 className="text-xs font-semibold text-foreground uppercase">
                Risk Factor Weights
              </h4>
              <span className="text-xs text-muted-foreground tabular-nums">
                Sum: {weightTotal}
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(parsed.weights).map(([k, val]) => (
                <div key={k} className="space-y-1">
                  <Label
                    htmlFor={editorId + "-weight-" + k}
                    className="text-xs"
                  >
                    {formatLabel(k)}
                  </Label>
                  <Input
                    id={editorId + "-weight-" + k}
                    type="number"
                    min={0}
                    max={1000}
                    step={1}
                    value={val}
                    onChange={(e) => {
                      const nextVal = Number(e.target.value)
                      if (!Number.isFinite(nextVal)) return
                      updateStructured((p) => ({
                        ...p,
                        weights: { ...p.weights, [k]: nextVal },
                      }))
                    }}
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <h4 className="mb-2 text-xs font-semibold text-foreground uppercase">
              Band Cutoffs &amp; Default Rule
            </h4>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor={editorId + "-medium"} className="text-xs">
                  Medium Risk Cutoff (0–100)
                </Label>
                <Input
                  id={editorId + "-medium"}
                  type="number"
                  min={0}
                  max={100}
                  value={parsed.medium}
                  onChange={(e) =>
                    updateStructured((p) => ({
                      ...p,
                      medium: Number(e.target.value),
                    }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={editorId + "-high"} className="text-xs">
                  High Risk Cutoff (0–100)
                </Label>
                <Input
                  id={editorId + "-high"}
                  type="number"
                  min={0}
                  max={100}
                  value={parsed.high}
                  onChange={(e) =>
                    updateStructured((p) => ({
                      ...p,
                      high: Number(e.target.value),
                    }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={editorId + "-default-mode"} className="text-xs">
                  Default Classification Mode
                </Label>
                <NativeSelect
                  id={editorId + "-default-mode"}
                  value={parsed.default_mode}
                  onChange={(e) => {
                    const m = e.target.value
                    if (
                      m === "either" ||
                      m === "both" ||
                      m === "count" ||
                      m === "amount"
                    ) {
                      updateStructured((p) => ({ ...p, default_mode: m }))
                    }
                  }}
                >
                  <option value="either">Either count or amount</option>
                  <option value="both">Both count and amount</option>
                  <option value="count">Missed EMI count only</option>
                  <option value="amount">Overdue EMI amount only</option>
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label
                  htmlFor={editorId + "-default-count"}
                  className="text-xs"
                >
                  Missed EMI Count Threshold
                </Label>
                <Input
                  id={editorId + "-default-count"}
                  type="number"
                  min={1}
                  max={100}
                  value={parsed.default_count}
                  onChange={(e) =>
                    updateStructured((p) => ({
                      ...p,
                      default_count: Number(e.target.value),
                    }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label
                  htmlFor={editorId + "-default-amount"}
                  className="text-xs"
                >
                  Default Amount Threshold (INR ₹)
                </Label>
                <Input
                  id={editorId + "-default-amount"}
                  type="text"
                  inputMode="decimal"
                  defaultValue={minorToRupeeString(parsed.default_amount)}
                  onChange={(e) => {
                    const minor = paiseFromRupees(e.target.value)
                    e.currentTarget.setCustomValidity(
                      minor === null
                        ? "Enter a positive INR amount with up to two decimals."
                        : "",
                    )
                    if (minor !== null) {
                      updateStructured((p) => ({ ...p, default_amount: minor }))
                    }
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={editorId + "-freshness"} className="text-xs">
                  Evidence Freshness (Days)
                </Label>
                <Input
                  id={editorId + "-freshness"}
                  type="number"
                  min={1}
                  max={365}
                  value={parsed.evidence_days}
                  onChange={(e) =>
                    updateStructured((p) => ({
                      ...p,
                      evidence_days: Number(e.target.value),
                    }))
                  }
                />
              </div>
            </div>
          </div>

          <div>
            <h4 className="mb-2 text-xs font-semibold text-foreground uppercase">
              Compliance Contact Window &amp; Frequency Caps
            </h4>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1">
                <Label htmlFor={editorId + "-start"} className="text-xs">
                  Contact Start ({parsed.timezone})
                </Label>
                <Input
                  id={editorId + "-start"}
                  type="time"
                  value={formatMinutesAsTime(parsed.start_minute)}
                  onChange={(e) =>
                    updateStructured((p) => ({
                      ...p,
                      start_minute: timeStringToMinutes(e.target.value),
                    }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={editorId + "-end"} className="text-xs">
                  Contact End (24:00 = 1440m)
                </Label>
                <Input
                  id={editorId + "-end"}
                  type="number"
                  min={0}
                  max={1440}
                  step={15}
                  value={parsed.end_minute}
                  onChange={(e) =>
                    updateStructured((p) => ({
                      ...p,
                      end_minute: Number(e.target.value),
                    }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={editorId + "-window"} className="text-xs">
                  Rolling Window (Min)
                </Label>
                <Input
                  id={editorId + "-window"}
                  type="number"
                  min={1}
                  max={10080}
                  value={parsed.window_minutes}
                  onChange={(e) =>
                    updateStructured((p) => ({
                      ...p,
                      window_minutes: Number(e.target.value),
                    }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={editorId + "-channel-cap"} className="text-xs">
                  Per-Channel Cap
                </Label>
                <Input
                  id={editorId + "-channel-cap"}
                  type="number"
                  min={1}
                  max={100}
                  value={parsed.channel_cap}
                  onChange={(e) =>
                    updateStructured((p) => ({
                      ...p,
                      channel_cap: Number(e.target.value),
                    }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={editorId + "-global-cap"} className="text-xs">
                  Cross-Channel Global Cap
                </Label>
                <Input
                  id={editorId + "-global-cap"}
                  type="number"
                  min={1}
                  max={100}
                  value={parsed.global_cap}
                  onChange={(e) =>
                    updateStructured((p) => ({
                      ...p,
                      global_cap: Number(e.target.value),
                    }))
                  }
                />
              </div>
            </div>
          </div>

          <div>
            <h4 className="mb-2 text-xs font-semibold text-foreground uppercase">
              Approved Channel Templates
            </h4>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {Object.entries(parsed.templates).map(([channel, tpl]) => (
                <div key={channel} className="space-y-1">
                  <Label
                    htmlFor={editorId + "-template-" + channel}
                    className="text-xs uppercase"
                  >
                    {channel}
                  </Label>
                  <Input
                    id={editorId + "-template-" + channel}
                    type="text"
                    value={tpl}
                    onChange={(e) =>
                      updateStructured((p) => ({
                        ...p,
                        templates: {
                          ...p.templates,
                          [channel]: e.target.value,
                        },
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div hidden={!!parsed && !rawMode} className="space-y-1.5">
        <Label htmlFor={editorId + "-json"}>{labelText}</Label>
        <Textarea
          id={editorId + "-json"}
          name={name}
          required
          rows={10}
          className="font-mono text-xs"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  )
}
