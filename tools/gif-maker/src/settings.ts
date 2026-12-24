import type { Size } from "@trustytoolkit/image/pixels"
import { plainDigits } from "@trustytoolkit/utils/digits"

export type Side = "width" | "height"

/** The fields hold text, as a person may be halfway through typing a number. */
export type Settings = {
  /** How long each picture is shown, in seconds. */
  time: string
  /** Whether each picture has a time of its own. */
  timing: "same" | "own"
  loop: "endless" | "counted"
  /** How often a counted GIF runs. */
  plays: string
  /** The sides that were typed. Without them, the size follows from the first picture. */
  sides: Partial<Record<Side, string>>
  /** Whether the GIF has the shape of the first picture. Then one side follows the other. */
  locked: boolean
  /** What happens to a picture with another shape than the GIF's. */
  fitting: "fit" | "fill"
  background: "color" | "clear"
  /** As `#rrggbb`. */
  color: string
  mixed: boolean
}

export const initial: Settings = {
  time: "0.5",
  timing: "same",
  loop: "endless",
  plays: "3",
  sides: {},
  locked: true,
  fitting: "fit",
  background: "color",
  color: "#ffffff",
  mixed: false,
}

/** Browsers show a picture for longer than asked if it is less than 0.02 seconds. */
export const shortest = 0.02
/** A GIF has 16 bits for hundredths of a second. This is a round number below that. */
export const longest = 600
export const mostPlays = 1000

/** A larger GIF is a burden for whoever opens it, and larger pictures are too much for a phone. */
export const widest = 4096
const largest = 8_300_000
/** What all pictures may have together, which are 120 of 1920 × 1080. */
export const most = 250_000_000

/** Photos start out smaller than they are, as a GIF with full photos would be huge. */
const usual = 800

/** Hundredths of a second, or `undefined` if the text isn't a time that can be used. */
export const timeOf = (text: string): number | undefined => {
  const plain = plainDigits(text.trim()).replace(/[,٫]/, ".")
  if (!/^(\d+\.?\d*|\.\d+)$/.test(plain)) return undefined
  const time = Math.round(Number(plain) * 100)
  return time >= shortest * 100 && time <= longest * 100 ? time : undefined
}

const whole = (text: string, max: number): number | undefined => {
  const plain = plainDigits(text.trim())
  const value = Number(plain)
  return /^\d+$/.test(plain) && value >= 1 && value <= max ? value : undefined
}

export const isPixels = (text: string): boolean => whole(text, widest) !== undefined

/** How often the GIF runs, where 0 is without an end. */
export const playsOf = ({ loop, plays }: Settings): number | undefined =>
  loop === "endless" ? 0 : whole(plays, mostPlays)

const side = (length: number): number => Math.max(1, Math.round(length))

/** The size with one side that is given, where the other follows from a shape. */
const following = (shape: Size, name: Side, length: number): Size =>
  name === "width"
    ? { width: length, height: side((length * shape.height) / shape.width) }
    : { width: side((length * shape.width) / shape.height), height: length }

const usualFor = ({ width, height }: Size): Size => {
  const share = Math.min(1, usual / Math.max(width, height))
  return { width: side(width * share), height: side(height * share) }
}

/**
 * The size of the GIF, or `undefined` while the fields don't say. A side that follows can be longer than
 * a GIF may be, which `limitFor` finds.
 */
export const sizeOf = ({ sides, locked }: Settings, first: Size): Size | undefined => {
  const usually = usualFor(first)
  const typed = (name: Side) => (sides[name] === undefined ? undefined : whole(sides[name], widest))
  if (!locked) {
    const width = sides.width === undefined ? usually.width : typed("width")
    const height = sides.height === undefined ? usually.height : typed("height")
    return width === undefined || height === undefined ? undefined : { width, height }
  }
  const name = (["width", "height"] as const).find((each) => sides[each] !== undefined)
  if (name === undefined) return usually
  const length = typed(name)
  return length === undefined ? undefined : following(first, name, length)
}

/** What a field shows: what was typed there, or else what follows from the rest. */
export const shown = (settings: Settings, name: Side, first: Size): string =>
  settings.sides[name] ?? String(sizeOf(settings, first)?.[name] ?? "")

/** While one side follows the other, only the last one that was typed counts. */
export const type = (
  settings: Settings,
  name: Side,
  text: string,
  first: Size,
): Settings["sides"] =>
  settings.locked
    ? { [name]: text }
    : {
        width: shown(settings, "width", first),
        height: shown(settings, "height", first),
        [name]: text,
      }

/** Unlocking keeps the numbers that were on the screen. Locking goes on from the width. */
export const lock = (settings: Settings, locked: boolean, first: Size): Partial<Settings> => ({
  locked,
  sides: locked
    ? { width: shown(settings, "width", first) }
    : { width: shown(settings, "width", first), height: shown(settings, "height", first) },
})

const isAllowed = ({ width, height }: Size, count: number): boolean =>
  Math.max(width, height) <= widest && width * height <= Math.min(largest, most / count)

/**
 * If the size is too large for so many pictures, the largest one of this shape that isn't. Either side of
 * it can be typed, and the other one follows.
 */
export const limitFor = (size: Size, shape: Size, count: number): Size | undefined => {
  if (isAllowed(size, count)) return undefined
  const area = Math.min(largest, most / count)
  const start = Math.min(widest, Math.sqrt((area * shape.width) / shape.height))
  let width = Math.max(1, Math.floor(start))
  while (width > 1) {
    const next = following(shape, "width", width)
    if (isAllowed(next, count) && isAllowed(following(shape, "height", next.height), count)) {
      return next
    }
    width -= 1
  }
  return following(shape, "width", 1)
}
