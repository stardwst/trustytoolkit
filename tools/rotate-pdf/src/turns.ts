/** How far each page is turned to the right, in degrees. A page that isn't turned isn't listed. */
export type Turns = ReadonlyMap<number, number>

export type Direction = "left" | "right"

export const turnPages = (turns: Turns, pages: Iterable<number>, direction: Direction): Turns => {
  const next = new Map(turns)
  for (const page of pages) {
    const angle = ((turns.get(page) ?? 0) + (direction === "right" ? 90 : 270)) % 360
    if (angle === 0) next.delete(page)
    else next.set(page, angle)
  }
  return next
}
