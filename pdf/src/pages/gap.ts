export type Point = { x: number; y: number }
export type Box = { left: number; top: number; right: number; bottom: number }

/** How far a place is outside of a stretch. */
const beyond = (place: number, from: number, to: number): number =>
  Math.max(from - place, 0, place - to)

/**
 * Where something goes that is dropped at a point among boxes in rows: how many of them are in front
 * of it. The nearest box in the nearest row decides, and which half of it the point is at.
 */
export const gapAt = (boxes: readonly Box[], point: Point, isRightToLeft = false): number => {
  const rows = boxes.map(({ top, bottom }) => beyond(point.y, top, bottom))
  const row = Math.min(...rows)
  const distances = boxes.map(({ left, right }, index) =>
    rows[index] === row ? beyond(point.x, left, right) : Infinity,
  )
  const nearest = distances.indexOf(Math.min(...distances))
  const box = boxes[nearest]
  if (box === undefined) return 0
  const isRightHalf = point.x > (box.left + box.right) / 2
  return nearest + (isRightHalf === isRightToLeft ? 0 : 1)
}
