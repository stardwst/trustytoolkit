/** How many pixels to an inch screens, cameras, scanners and printers have. */
const usual = [72, 90, 96, 100, 120, 144, 150, 180, 192, 200, 240, 300, 350, 360, 400, 600, 1200]

export type Resolution = {
  /** Pixels to an inch, in both directions. */
  value: number
  /** Whether it was that before, but for rounding: some formats count by the meter. */
  same: boolean
}

/** As many pixels to an inch as nothing has. */
const most = 25_400

const closest = (value: number): number =>
  usual.reduce((best, one) =>
    Math.abs(Math.log(value / one)) < Math.abs(Math.log(value / best)) ? one : best,
  )

/**
 * The usual resolution that is closest to this one. Browsers don't read it, and programs only take a
 * size for printing from it, so an unusual number says more about a file than about its picture.
 * `undefined` if it says nothing, or if pixels aren't square.
 *
 * @param inch How long an inch is in the unit that the pixels are counted by.
 */
export const usualResolution = (
  across: number,
  down: number,
  inch: number,
): Resolution | undefined => {
  const both = [across, down]
  if (!both.every((value) => value > 0 && value * inch <= most)) return undefined
  const value = closest(across * inch)
  if (closest(down * inch) !== value) return undefined
  // A file has whole numbers, which can be rounded up or down.
  return { value, same: both.every((one) => Math.abs(one - value / inch) < 1) }
}
