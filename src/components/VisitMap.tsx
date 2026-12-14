import { useEffect, useRef } from "react"
import { circleMarker, featureGroup, map } from "leaflet"
import "leaflet/dist/leaflet.css"

export default function VisitMap({
  observations,
}: {
  observations: {
    id: string
    latitude: number
    longitude: number
    confirmed: boolean
  }[]
}) {
  const target = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!target.current || !observations.length) return
    const display = map(target.current, {
      maxZoom: 13,
      attributionControl: false,
    })
    const markers = featureGroup()
    observations.forEach(({ latitude, longitude, confirmed }, index) => {
      circleMarker([latitude, longitude], {
        radius: 8,
        weight: 2,
        fillOpacity: 0.75,
        color: confirmed ? "#047857" : "#1D4ED8",
        fillColor: confirmed ? "#10B981" : "#3B82F6",
      })
        .bindTooltip(
          "Visit " +
            (index + 1) +
            (confirmed ? " · manager confirmed" : " · device reported"),
        )
        .addTo(markers)
    })
    markers.addTo(display)
    display.fitBounds(markers.getBounds(), { padding: [28, 28], maxZoom: 12 })
    return () => {
      display.remove()
    }
  }, [observations])

  return (
    <figure className="space-y-2">
      <div
        ref={target}
        className="h-56 w-full rounded-lg border border-border bg-slate-100"
        style={{ zIndex: 0 }}
        role="region"
        aria-label="Coarse case visit locations"
        tabIndex={0}
      />
      <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          Coarse 0.01° visit cells without external map tiles. Full records are
          listed alongside.
        </span>
        <span className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span
              className="size-2.5 rounded-full bg-emerald-600"
              aria-hidden="true"
            />
            Confirmed
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="size-2.5 rounded-full bg-primary"
              aria-hidden="true"
            />
            Device reported
          </span>
        </span>
      </figcaption>
    </figure>
  )
}
