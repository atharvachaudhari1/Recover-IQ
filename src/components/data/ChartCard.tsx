import { useState, type ReactNode } from "react"
import { BarChart3, Table2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export function ChartCard({
  title,
  titleId,
  description,
  chart,
  table,
  empty,
  emptyMessage = "No data available for the selected scope.",
}: {
  title: string
  titleId?: string
  description?: string
  chart: ReactNode
  table: ReactNode
  empty?: boolean
  emptyMessage?: string
}) {
  const [showTable, setShowTable] = useState(false)

  return (
    <Card className="border-border bg-card shadow-xs">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-3">
        <div>
          <CardTitle
            id={titleId}
            className="text-base font-semibold text-foreground"
          >
            {title}
          </CardTitle>
          {description && (
            <CardDescription className="mt-0.5 text-xs text-muted-foreground">
              {description}
            </CardDescription>
          )}
        </div>
        {!empty && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowTable((prev) => !prev)}
            aria-pressed={showTable}
          >
            {showTable ? (
              <>
                <BarChart3 className="size-3.5" aria-hidden="true" />
                Chart view
              </>
            ) : (
              <>
                <Table2 className="size-3.5" aria-hidden="true" />
                Table view
              </>
            )}
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {empty ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            {emptyMessage}
          </p>
        ) : showTable ? (
          <div className="overflow-x-auto">{table}</div>
        ) : (
          <div className="w-full">{chart}</div>
        )}
      </CardContent>
    </Card>
  )
}
