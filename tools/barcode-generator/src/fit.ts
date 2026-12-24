import type { Drawing } from "./layout.ts"

/** How wide a module is on the screen where there is room, and from where on scanners tell the bars apart. */
const [usual, least] = [3, 2]

/**
 * How wide a module is in the preview, in pixels of the page. All bars get whole pixels of the screen, as
 * long as each module can have one, so that equal ones look equal.
 */
export const fit = (
  { width, bars }: Pick<Drawing, "width" | "bars">,
  room: number,
  density: number,
): { module: number; isCramped: boolean } => {
  // The wide bars of an ITF-14 end on halves of a module, which take two pixels for each.
  const step = (bars.some((bar) => bar.x % 1 !== 0 || bar.width % 1 !== 0) ? 2 : 1) / density
  const most = Math.min(usual, room / width)
  const module = Math.floor(most / step + 0.001) * step || most
  return { module, isCramped: module < least }
}
