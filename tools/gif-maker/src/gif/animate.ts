import type { Size } from "@trustytoolkit/image/pixels"

import type { Bytes } from "./bytes.ts"
import { count } from "./count.ts"
import { diffuse, plain, type Task } from "./dither.ts"
import { toLab } from "./lab.ts"
import { quantize } from "./quantize.ts"
import { frame, head, mostColors, nothing, tail, type Area, type Frame } from "./write.ts"

/**
 * A picture for the GIF. Each pixel is one number, `0xffBBGGRR`, or 0 where it is see-through: a GIF has
 * nothing in between.
 */
export type Picture = Uint32Array

export type Options = Size & {
  /** One set of colors for all pictures. Without it, each gets its own. */
  colors: readonly number[] | undefined
  /** Mixes dots of two colors where the right one is missing. */
  mixed: boolean
}

export type Animation = {
  /** Adds a picture, and says how many bytes there are so far. `time` is in hundredths of a second. */
  add: (picture: Picture, time: number) => number
  /** How far what the last picture shows is from what it should, on average, in Oklab. */
  error: () => number
  /** Ends the GIF. `plays` says how often it runs, and is 0 if it never stops. */
  done: (plays: number) => Bytes[]
}

const solid = 0xff000000
/** With more colors than this, close ones count as one. It takes longer and can't be seen. */
const enough = 1 << 16

/** The smallest area with everything that is marked, or `undefined` if nothing is. */
const around = (marks: Uint8Array, { width, height }: Size): Area | undefined => {
  let [left, right, top, bottom] = [width, -1, -1, -1]
  for (let y = 0; y < height; y += 1) {
    const row = marks.subarray(y * width, (y + 1) * width)
    const first = row.indexOf(1)
    if (first === -1) continue
    if (top === -1) top = y
    bottom = y
    left = Math.min(left, first)
    right = Math.max(right, row.lastIndexOf(1))
  }
  if (top === -1) return undefined
  return { left, top, width: right - left + 1, height: bottom - top + 1 }
}

const union = (one: Area, other: Area): Area => {
  const left = Math.min(one.left, other.left)
  const top = Math.min(one.top, other.top)
  const right = Math.max(one.left + one.width, other.left + other.width)
  const bottom = Math.max(one.top + one.height, other.top + other.height)
  return { left, top, width: right - left, height: bottom - top }
}

const difference = (one: Uint32Array, other: Uint32Array): number => {
  const [here, there] = [new Float32Array(3), new Float32Array(3)]
  let sum = 0
  for (let at = 0; at < one.length; at += 1) {
    if (one[at] === other[at]) continue
    toLab(one[at]! & 0xffffff, here, 0)
    toLab(other[at]! & 0xffffff, there, 0)
    sum += Math.hypot(here[0]! - there[0]!, here[1]! - there[1]!, here[2]! - there[2]!)
  }
  return sum / one.length
}

/** The same pixels on a larger area, where nothing is drawn beside them. */
const widened = (indices: Uint8Array, from: Area, to: Area): Uint8Array => {
  const wide = new Uint8Array(to.width * to.height).fill(nothing)
  for (let row = 0; row < from.height; row += 1) {
    const line = indices.subarray(row * from.width, (row + 1) * from.width)
    wide.set(line, (row + from.top - to.top) * to.width + from.left - to.left)
  }
  return wide
}

/** Cuts an area out of a list with one number for each pixel. */
const cut = <List extends Uint8Array | Uint32Array>(
  from: List,
  { width }: Size,
  area: Area,
  to: List,
): List => {
  for (let row = 0; row < area.height; row += 1) {
    const start = (area.top + row) * width + area.left
    to.set(from.subarray(start, start + area.width), row * area.width)
  }
  return to
}

/** Where in the list a pixel's color is, counted from 1. */
const placesOf = (colors: readonly number[]): Map<number, number> =>
  new Map(colors.map((color, index) => [(color | solid) >>> 0, index + 1]))

/**
 * Draws what stays once more, in the color that it already has, if there is one for it. That often packs
 * better than holes do. There is no such list if nothing can be drawn again.
 */
const redraw = (
  indices: Uint8Array,
  before: Uint32Array,
  colors: readonly number[],
): Uint8Array | undefined => {
  const places = placesOf(colors)
  let redrawn: Uint8Array | undefined
  for (let at = 0; at < indices.length; at += 1) {
    if (indices[at] !== nothing || before[at] === 0) continue
    const index = places.get(before[at]!)
    if (index === undefined) continue
    redrawn ??= indices.slice()
    redrawn[at] = index
  }
  return redrawn
}

/** The colors that pixels had before, as places in the list. What isn't in there is `nothing`. */
const again = (pixels: Uint32Array, colors: readonly number[]): Uint8Array => {
  const places = placesOf(colors)
  return Uint8Array.from(pixels, (pixel) => places.get(pixel) ?? nothing)
}

export const animate = ({ width, height, colors, mixed }: Options): Animation => {
  const size = { width, height }
  /** What a person sees at this point, and what it stands for in the last picture. */
  const shown = new Uint32Array(width * height)
  const wanted = new Uint32Array(width * height)
  const marks = new Uint8Array(width * height)
  const parts: Bytes[] = []
  let written = 0
  /**
   * The last picture, which waits as the next one can need it to go away. There may be two ways to draw
   * it that look the same.
   */
  let waiting: { picture: Frame; ways: Uint8Array[] } | undefined

  const store = () => {
    if (waiting === undefined) return
    const { picture, ways } = waiting
    const files = ways.map((indices) => frame(picture, indices))
    const bytes = files.reduce((best, next) => (next.length < best.length ? next : best))
    parts.push(bytes)
    written += bytes.length
    waiting = undefined
  }

  /**
   * Lets the last picture go away if this one has to be see-through where something is. Gives the pixels
   * that went away with it although they stay the same, in the color that they had.
   */
  const uncover = (picture: Picture): Uint32Array | undefined => {
    for (let at = 0; at < picture.length; at += 1) {
      marks[at] = picture[at] === 0 && shown[at] !== 0 ? 1 : 0
    }
    const gone = around(marks, size)
    if (gone === undefined || waiting === undefined) return undefined
    const { picture: last, ways } = waiting
    const all = union(last, gone)
    waiting = {
      picture: { ...last, ...all, cleared: true },
      ways: ways.map((indices) => widened(indices, last, all)),
    }
    const lost = new Uint32Array(picture.length)
    for (let row = all.top; row < all.top + all.height; row += 1) {
      const start = row * width + all.left
      for (let at = start; at < start + all.width; at += 1) {
        if (picture[at] === wanted[at]) lost[at] = shown[at]!
        shown[at] = 0
      }
    }
    return lost
  }

  /** Marks what has to be drawn. The rest is right already, or stands for the same color as before. */
  const compare = (picture: Picture) => {
    for (let at = 0; at < picture.length; at += 1) {
      const pixel = picture[at]!
      const stays = pixel === shown[at] || (pixel === wanted[at] && shown[at] !== 0)
      marks[at] = stays ? 0 : 1
    }
  }

  const colorsOf = ({ pixels, drawn }: Task): readonly number[] => {
    if (colors) return colors
    const counts = count(pixels, drawn, enough)
    return counts.colors.length <= mostColors ? [...counts.colors] : quantize(counts, mostColors)
  }

  return {
    add: (picture, time) => {
      const lost = uncover(picture)
      compare(picture)
      store()
      // Even a picture that changes nothing has to be there for its time.
      const area = around(marks, size) ?? { left: 0, top: 0, width: 1, height: 1 }
      const length = area.width * area.height
      const task: Task = {
        width: area.width,
        height: area.height,
        pixels: cut(picture, size, area, new Uint32Array(length)),
        drawn: cut(marks, size, area, new Uint8Array(length)),
      }
      const own = colorsOf(task)
      const kept = lost && again(cut(lost, size, area, new Uint32Array(length)), own)
      kept?.forEach((index, at) => index !== nothing && (task.drawn[at] = 0))
      const indices = (mixed ? diffuse : plain)(task, own)
      kept?.forEach((index, at) => index !== nothing && (indices[at] = index))
      const before = cut(shown, size, area, new Uint32Array(length))
      const redrawn = redraw(indices, before, own)
      for (let at = 0; at < length; at += 1) {
        const index = indices[at]!
        if (index === nothing) continue
        const row = Math.floor(at / area.width)
        shown[(row + area.top) * width + area.left + at - row * area.width] =
          own[index - 1]! | solid
      }
      wanted.set(picture)
      waiting = {
        picture: {
          ...area,
          colors: colors ? undefined : own,
          shared: colors?.length ?? 0,
          time,
          cleared: false,
        },
        ways: redrawn ? [indices, redrawn] : [indices],
      }
      return written
    },
    error: () => difference(shown, wanted),
    done: (plays) => {
      store()
      return [head(size, colors ?? [], plays), ...parts, tail]
    },
  }
}
