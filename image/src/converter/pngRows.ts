import type { Tone } from "./pngColors.ts"
import { Refusal } from "./protocol.ts"

export type Header = {
  width: number
  height: number
  bits: number
  type: number
  interlaced: boolean
}

/** Numbers for each pixel, by the color type: gray, colors, a place in a list, and with opacity. */
export const channelsOf: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }
const palette = 3

/** Adds the neighbors that a row was stored without. `size` is how far away the one before is. */
export const unfilter = (kind: number, row: Uint8Array, above: Uint8Array, size: number): void => {
  const { length } = row
  if (kind === 0) return
  if (kind === 1) {
    for (let at = size; at < length; at += 1) row[at] = (row[at] ?? 0) + (row[at - size] ?? 0)
    return
  }
  if (kind === 2) {
    for (let at = 0; at < length; at += 1) row[at] = (row[at] ?? 0) + (above[at] ?? 0)
    return
  }
  if (kind > 4) throw new Refusal("damaged")
  for (let at = 0; at < length; at += 1) {
    const left = at < size ? 0 : (row[at - size] ?? 0)
    const up = above[at] ?? 0
    if (kind === 3) {
      row[at] = (row[at] ?? 0) + ((left + up) >> 1)
      continue
    }
    const corner = at < size ? 0 : (above[at - size] ?? 0)
    const toLeft = Math.abs(up - corner)
    const toUp = Math.abs(left - corner)
    const toCorner = Math.abs(left + up - 2 * corner)
    const nearest = toUp <= toCorner ? up : corner
    row[at] = (row[at] ?? 0) + (toLeft <= toUp && toLeft <= toCorner ? left : nearest)
  }
}

const paintGray = (value: number, opacity: number, pixels: Uint8Array, to: number) => {
  pixels[to] = value
  pixels[to + 1] = value
  pixels[to + 2] = value
  pixels[to + 3] = opacity
}

/** What each number that so many bits can say becomes, as 8 bits. */
const tableOf = (bits: 8 | 16, tone: Tone): Uint8Array => {
  const most = 2 ** bits - 1
  return Uint8Array.from({ length: most + 1 }, (_, at) => Math.round(tone(at / most) * 255))
}

/** Turns the numbers of a row into pixels of red, green, blue and opacity. */
export const createPainter = (
  { bits, type }: Header,
  find: (name: string) => Uint8Array | undefined,
  tone: Tone = (value) => value,
) => {
  const channels = channelsOf[type] ?? 1
  const toned = tableOf(8, tone)
  // From all 16 bits, as a curve can pull the dark ones far apart.
  const tonedLong = bits === 16 ? tableOf(16, tone) : toned
  const colors = (find("PLTE") ?? new Uint8Array()).map((value) => toned[value] ?? 0)
  const clear = find("tRNS")
  if (type === palette && (colors.length < 3 || colors.length % 3 !== 0)) {
    throw new Refusal("damaged")
  }
  const step = bits === 16 ? 2 : 1
  /** A number as 8 bits: of 16, the closest one there is. */
  const level = (row: Uint8Array, at: number): number => {
    const high = row[at] ?? 0
    return bits === 16 ? ((high * 256 + (row[at + 1] ?? 0)) * 255 + 32_895) >> 16 : high
  }
  const shade = (row: Uint8Array, at: number): number => {
    const high = row[at] ?? 0
    return (bits === 16 ? tonedLong[high * 256 + (row[at + 1] ?? 0)] : toned[high]) ?? 0
  }
  const most = 2 ** Math.min(bits, 8) - 1

  /** The one color that is see-through, where a picture has no opacity for each pixel. */
  const hole =
    clear && (type === 0 || type === 2)
      ? clear.filter((_, at) => at < channels * 2 && (bits === 16 || at % 2 === 1))
      : undefined
  const opacityAt = (row: Uint8Array, at: number): number => {
    if (hole === undefined) return 255
    for (let index = 0; index < hole.length; index += 1) {
      if (row[at + index] !== hole[index]) return 255
    }
    return 0
  }

  const paintListed = (value: number, pixels: Uint8Array, to: number) => {
    if (value * 3 >= colors.length) throw new Refusal("damaged")
    pixels[to] = colors[value * 3] ?? 0
    pixels[to + 1] = colors[value * 3 + 1] ?? 0
    pixels[to + 2] = colors[value * 3 + 2] ?? 0
    pixels[to + 3] = clear?.[value] ?? 255
  }

  return (row: Uint8Array, count: number, pixels: Uint8Array, start: number, apart: number) => {
    let to = start
    for (let index = 0; index < count; index += 1, to += apart) {
      if (bits < 8) {
        const value = ((row[(index * bits) >> 3] ?? 0) >> (8 - bits - ((index * bits) & 7))) & most
        if (type === palette) paintListed(value, pixels, to)
        else paintGray(toned[(value * 255) / most] ?? 0, value === hole?.[0] ? 0 : 255, pixels, to)
        continue
      }
      const at = index * channels * step
      if (type === palette) paintListed(row[at] ?? 0, pixels, to)
      else if (channels <= 2) {
        const opacity = channels === 2 ? level(row, at + step) : opacityAt(row, at)
        paintGray(shade(row, at), opacity, pixels, to)
      } else {
        pixels[to] = shade(row, at)
        pixels[to + 1] = shade(row, at + step)
        pixels[to + 2] = shade(row, at + 2 * step)
        pixels[to + 3] = channels === 4 ? level(row, at + 3 * step) : opacityAt(row, at)
      }
    }
  }
}
