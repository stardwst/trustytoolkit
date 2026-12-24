import { useCallback, useState } from "react"

import { fit } from "./fit.ts"
import type { Drawing } from "./layout.ts"
import { barPath, strokePath } from "./svg.ts"

type Props = {
  drawing: Drawing | undefined
  label: string
  empty: string
  /** Says that there is too little room for bars that a scanner can tell apart. */
  cramped: string
}

/** How wide an element is, in pixels of the page. */
const useWidth = () => {
  const [width, setWidth] = useState<number>()
  const ref = useCallback((element: HTMLDivElement) => {
    const observer = new ResizeObserver(() => setWidth(element.clientWidth))
    observer.observe(element)
    setWidth(element.clientWidth)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

export const Preview = ({ drawing, label, empty, cramped }: Props) => {
  const [ref, room] = useWidth()
  if (drawing === undefined) {
    return (
      <div className="mx-auto flex h-56 w-full max-w-72 items-center justify-center border border-dashed bg-surface p-6 text-center text-muted">
        {empty}
      </div>
    )
  }
  const { width, height, weight } = drawing
  const { module, isCramped } = fit(drawing, room ?? 0, window.devicePixelRatio)
  return (
    <div ref={ref} className="flex min-h-56 flex-col items-center justify-center gap-2">
      <svg
        role="img"
        aria-label={label}
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto max-w-full"
        style={{ width: width * module }}
      >
        {/* Black on white in every theme, as scanners need it. */}
        <path fill="#fff" d={`M0 0h${width}v${height}H0z`} />
        <path fill="#000" shapeRendering="crispEdges" d={barPath(drawing)} />
        <path
          fill="none"
          stroke="#000"
          strokeWidth={weight}
          strokeLinecap="round"
          strokeLinejoin="round"
          d={strokePath(drawing)}
        />
      </svg>
      {isCramped && <p className="text-center text-sm text-muted">{cramped}</p>}
    </div>
  )
}
