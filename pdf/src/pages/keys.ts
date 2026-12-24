export type Grid = {
  count: number
  columns: number
  /** Whether the first page of a row is on the right. */
  isRightToLeft: boolean
}

/**
 * How many places further a key leads from a page, counted from 1, or back if that is less than 0.
 * Only some keys lead anywhere. Up and down stay where there is no other row.
 */
export const placesFor = (
  key: string,
  place: number,
  { count, columns, isRightToLeft }: Grid,
): number | undefined => {
  const rowOf = (one: number) => Math.ceil(one / columns)
  const right = isRightToLeft ? -1 : 1
  const places: Record<string, number> = {
    ArrowLeft: -right,
    ArrowRight: right,
    ArrowUp: rowOf(place) === 1 ? 0 : -columns,
    ArrowDown: rowOf(place) === rowOf(count) ? 0 : columns,
    Home: 1 - place,
    End: count - place,
  }
  return places[key]
}
