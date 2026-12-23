/** A point across and down from the top left, as on a screen. */
export type Point = readonly [x: number, y: number]

export type Box = { left: number; top: number; width: number; height: number }

/**
 * Something drawn in ink: outlines to fill, one by one, as SVG path data with only the commands
 * M, L, Q, C and Z. They stay sharp at any size, and what is around them stays transparent.
 */
export type Art = { paths: string[]; box: Box }

/** Dark blue, as a pen's, which tells a signature from printed text and still copies as black. */
export const ink = { hex: "#14235a", rgb: [0x14 / 255, 0x23 / 255, 0x5a / 255] } as const

export const boxAround = (points: readonly Point[]): Box => {
  const start = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
  // Not Math.min(...xs): a long drawing has more points than a call can take.
  const edges = points.reduce(
    ({ left, top, right, bottom }, [x, y]) => ({
      left: Math.min(left, x),
      top: Math.min(top, y),
      right: Math.max(right, x),
      bottom: Math.max(bottom, y),
    }),
    start,
  )
  return {
    left: edges.left,
    top: edges.top,
    width: edges.right - edges.left,
    height: edges.bottom - edges.top,
  }
}

export const cornersOf = ({ left, top, width, height }: Box): Point[] => [
  [left, top],
  [left + width, top],
  [left, top + height],
  [left + width, top + height],
]

export const viewBoxOf = ({ left, top, width, height }: Box): string =>
  [left, top, width, height].join(" ")
