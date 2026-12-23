import { getStroke } from "perfect-freehand"

import { boxAround, type Art, type Point } from "./art.ts"

/** The size of the area that people draw in. Points are in its units, whatever its size on screen. */
export const pad = { width: 600, height: 240 }

/** One movement of the pen, from touching the paper to leaving it. */
export type Stroke = {
  points: (readonly [x: number, y: number, pressure: number])[]
  /** Whether the pressure is real. A mouse and a finger have none, so it is taken from their speed. */
  pressed: boolean
}

const thickness = 8

const round = (value: number) => Math.round(value * 10) / 10

const midpoint = ([ax, ay]: Point, [bx, by]: Point): Point => [(ax + bx) / 2, (ay + by) / 2]

const outlineOf = ({ points, pressed }: Stroke): Point[] =>
  getStroke(
    points.map((point) => [...point]),
    {
      size: thickness,
      thinning: 0.6,
      smoothing: 0.6,
      streamline: 0.45,
      simulatePressure: !pressed,
      last: true,
    },
  ).map(([x = 0, y = 0]): Point => [round(x), round(y)])

const write = (point: Point) => point.map(round).join(" ")

/** A closed curve that bends at every point instead of having a corner there. */
const curveThrough = (points: Point[]): string => {
  const first = points[0]
  const last = points.at(-1)
  if (first === undefined || last === undefined) return ""
  const curves = points.map(
    (point, index) =>
      `Q${write(point)} ${write(midpoint(point, points[(index + 1) % points.length] ?? first))}`,
  )
  return `M${write(midpoint(last, first))}${curves.join("")}Z`
}

/** What a pen would leave on paper. Nothing, if it never touched it. */
export const draw = (strokes: readonly Stroke[]): Art | undefined => {
  const outlines = strokes.map(outlineOf).filter((outline) => outline.length > 0)
  if (outlines.length === 0) return undefined
  return { paths: outlines.map(curveThrough), box: boxAround(outlines.flat()) }
}
