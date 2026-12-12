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
        radius: 7,
        color: confirmed ? "#087452" : "#2454a0",
      })
        .bindTooltip(
          "Visit " +
            (index + 1) +
            (confirmed ? " · manager confirmed" : " · device reported"),
        )
        .addTo(markers)
    })
    markers.addTo(display)
    display.fitBounds(markers.getBounds(), { padding: [25, 25], maxZoom: 12 })
    return () => {
      display.remove()
    }
  }, [observations])
  return (
    <figure>
      <div
        ref={target}
        style={{ height: 220, width: "100%", background: "#e2e8f0", zIndex: 0 }}
        role="region"
        aria-label="Coarse case visit locations"
        tabIndex={0}
      />
      <figcaption>
        Coarse visit markers without map tiles. Coordinates and evidence status
        are listed below.
      </figcaption>
    </figure>
  )
}
