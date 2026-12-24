import type { Drawing } from "./layout.ts"
import { barPath, strokePath } from "./svg.ts"

/** How wide a module is on the screen, if there is room for it. */
const module = 2.5

type Props = { drawing: Drawing | undefined; label: string; empty: string }

export const Preview = ({ drawing, label, empty }: Props) => {
  if (drawing === undefined) {
    return (
      <div className="mx-auto flex h-56 w-full max-w-72 items-center justify-center border border-dashed bg-surface p-6 text-center text-muted">
        {empty}
      </div>
    )
  }
  const { width, height, weight } = drawing
  return (
    <div className="flex min-h-56 items-center">
      <svg
        role="img"
        aria-label={label}
        viewBox={`0 0 ${width} ${height}`}
        className="mx-auto h-auto max-w-full"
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
    </div>
  )
}
