import { evenWidth, outline, widthOf } from "./picture.ts"
import type { Matrix } from "./qr/matrix.ts"

/** Small codes are easier to scan when they are larger than they have to be. */
const least = 240
/** What a square needs on a screen, so that a phone can tell it from the next one. */
const square = 3

type Props = { code: Matrix | undefined; label: string; empty: string }

export const Preview = ({ code, label, empty }: Props) => {
  if (code === undefined) {
    return (
      <div className="mx-auto flex size-60 items-center justify-center border border-dashed bg-surface p-6 text-center text-muted">
        {empty}
      </div>
    )
  }
  const width = widthOf(code)
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${width} ${width}`}
      shapeRendering="crispEdges"
      className="mx-auto h-auto max-w-full"
      style={{ width: Math.max(evenWidth(code, least), width * square) }}
    >
      {/* Black on white in every theme, as scanners need it. */}
      <path fill="#fff" d={`M0 0h${width}v${width}H0z`} />
      <path fill="#000" d={outline(code)} />
    </svg>
  )
}
