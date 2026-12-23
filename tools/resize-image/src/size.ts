import type { Size } from "@trustytoolkit/compress-image/image/pixels"

export type Side = "width" | "height"

/** The fields hold text, as a person may be halfway through typing a number. */
export type Settings = {
  unit: "pixels" | "percent"
  /** Whether each image keeps its proportions. Then only `side` counts, and the other follows. */
  locked: boolean
  side: Side
  width: string
  height: string
  percent: string
}

export const initial: Settings = {
  unit: "pixels",
  locked: true,
  side: "width",
  width: "",
  height: "",
  percent: "50",
}

/** WebP can't be larger than 16383 pixels on a side. */
const longest = 16_000
const most = 100_000_000
const highest = 1000

const whole = (text: string, max: number): number | undefined => {
  const value = Number(text.trim())
  return /^\s*\d+\s*$/.test(text) && value >= 1 && value <= max ? value : undefined
}

export const isPixels = (text: string): boolean => whole(text, longest) !== undefined
export const isPercent = (text: string): boolean => whole(text, highest) !== undefined

const scaled = ({ width, height }: Size, share: number): Size => ({
  width: Math.max(1, Math.round(width * share)),
  height: Math.max(1, Math.round(height * share)),
})

/** The size an image gets, or `undefined` while the settings don't say. */
export const sizeFor = (settings: Settings, original: Size): Size | undefined => {
  if (settings.unit === "percent") {
    const percent = whole(settings.percent, highest)
    return percent === undefined ? undefined : scaled(original, percent / 100)
  }
  const width = whole(settings.width, longest)
  const height = whole(settings.height, longest)
  if (!settings.locked) {
    return width === undefined || height === undefined ? undefined : { width, height }
  }
  const value = settings.side === "width" ? width : height
  if (value === undefined) return undefined
  // The side that was typed is exact. Only the other one is rounded.
  return { ...scaled(original, value / original[settings.side]), [settings.side]: value }
}

export const isTooLarge = ({ width, height }: Size): boolean =>
  Math.max(width, height) > longest || width * height > most

export const isEnlarged = (original: Size, { width, height }: Size): boolean =>
  width > original.width || height > original.height

/** Whether the picture would look stretched, beyond what rounding to whole pixels does. */
export const isStretched = (original: Size, { width, height }: Size): boolean => {
  const exact = (width * original.height) / original.width
  return Math.abs(exact - height) > Math.max(1, height * 0.01)
}

/** What a field shows. The side that follows is filled in if it is the same for every image. */
export const shown = (settings: Settings, side: Side, originals: readonly Size[]): string => {
  if (!settings.locked || settings.side === side) return settings[side]
  const values = new Set(originals.map((original) => sizeFor(settings, original)?.[side]))
  const [value] = values
  return values.size === 1 && value !== undefined ? String(value) : ""
}

/** Unlocking the proportions keeps the numbers that were on the screen, so nothing jumps. */
export const lock = (
  settings: Settings,
  locked: boolean,
  originals: readonly Size[],
): Settings => ({
  ...settings,
  locked,
  width: shown(settings, "width", originals),
  height: shown(settings, "height", originals),
})
