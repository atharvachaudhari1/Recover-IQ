import { useId, useState, type InputHTMLAttributes } from "react"
import { cn } from "cn"
import { minorToRupeeString, paiseFromRupees } from "@/utils/format"

interface CurrencyInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "defaultValue" | "onChange"
  > {
  defaultMinor?: number | bigint
  maxMinor?: number
  minMinor?: number
}

/**
 * Displays and edits Indian Rupees (₹) while validating exact paise bounds.
 * Pair with paiseFromRupees() / paiseStringFromRupees() on submit for exact integer arithmetic.
 */
export function CurrencyInput({
  defaultMinor,
  maxMinor,
  minMinor = 1,
  className,
  id,
  name,
  required,
  disabled,
  placeholder = "0.00",
  ...props
}: CurrencyInputProps) {
  const [text, setText] = useState(() =>
    defaultMinor !== undefined ? minorToRupeeString(defaultMinor) : "",
  )
  const errorId = useId()

  const parsed = paiseFromRupees(text, minMinor)
  const outOfRange =
    text.trim().length > 0 &&
    (parsed === null ||
      parsed < minMinor ||
      (maxMinor !== undefined && parsed > maxMinor))
  const description = [props["aria-describedby"], outOfRange && errorId]
    .filter(Boolean)
    .join(" ")

  return (
    <div className="space-y-1">
      <div className="relative flex items-center">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-3 text-sm font-semibold text-muted-foreground"
        >
          ₹
        </span>
        <input
          id={id}
          name={name}
          type="text"
          inputMode="decimal"
          required={required}
          disabled={disabled}
          value={text}
          placeholder={placeholder}
          aria-invalid={outOfRange || undefined}
          onChange={(e) => setText(e.target.value)}
          className={cn(
            "flex h-10 w-full rounded-md border border-input bg-card py-2 pr-3 pl-7 text-sm font-medium text-foreground tabular-nums shadow-xs transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 aria-invalid:border-destructive",
            className,
          )}
          {...props}
          aria-describedby={description || undefined}
        />
      </div>
      {outOfRange && (
        <p id={errorId} className="text-xs text-destructive">
          Enter an INR amount of at least ₹{minorToRupeeString(minMinor, true)}
          {maxMinor !== undefined
            ? ` and at most ₹${minorToRupeeString(maxMinor, true)}`
            : ""}{" "}
          (up to 2 decimals).
        </p>
      )}
    </div>
  )
}
