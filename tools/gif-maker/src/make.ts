import type { Size } from "@trustytoolkit/image/pixels"
import { breathe } from "@trustytoolkit/utils/worker"

import { animate, type Options, type Picture } from "./gif/animate.ts"
import { choose, survey, type Survey } from "./gif/choose.ts"
import type { Guess, Made, Order } from "./jobs.ts"

/** Gives the picture with this number, as it is in the GIF. It is asked for each more than once. */
export type Read = (index: number) => Promise<Picture>

type Report = (share: number) => void

/**
 * Goes through some of the pictures one after another, so that only one is in memory. It ends between two
 * of them once nobody needs the result any more.
 */
const each = async (
  indices: Iterable<number>,
  read: Read,
  signal: AbortSignal,
  use: (picture: Picture, index: number) => void,
): Promise<void> => {
  for (const index of indices) {
    /* oxlint-disable no-await-in-loop */
    await breathe()
    signal.throwIfAborted()
    use(await read(index), index)
    /* oxlint-enable no-await-in-loop */
  }
}

/** What is known about the pictures without reading them. */
export type Stack = {
  size: Size
  count: number
  /** Whether a picture is most likely the same as the one before it. */
  repeated: (index: number) => boolean
}

/** Different pictures hardly ever have the same number of bytes. */
export const repeatedIn =
  (files: readonly { size: number }[]) =>
  (index: number): boolean =>
    index > 0 && files[index]?.size === files[index - 1]?.size

/** So many pixels are tried out, which takes a few seconds. */
const budget = 12_000_000
const [fewest, plenty] = [7, 13]

/** Which pictures to try, and for which of them the size says something about others. */
export type Sample = { tried: number[]; telling: Set<number> }

/**
 * Some of a list, spread evenly over it. They take turns between even and odd places, as every second
 * picture may be of another kind.
 */
const spread = (list: number[], most: number): number[] => {
  const count = Math.min(most, list.length)
  const places = Array.from({ length: count }, (_, turn) => {
    const place = Math.floor(((turn + 0.5) * list.length) / count)
    return place % 2 === turn % 2 ? place : Math.max(0, place - 1)
  })
  return [...new Set(places)].map((place) => list[place]!)
}

/** A picture's size depends on what has changed since the one before it, so each comes with that one. */
export const sample = ({ size, count, repeated }: Stack): Sample => {
  const room = Math.floor(budget / (size.width * size.height))
  const most = Math.min(plenty, Math.max(fewest, room))
  const later = Array.from({ length: count - 1 }, (_, index) => index + 1)
  if (count <= most) return { tried: [0, ...later], telling: new Set(later) }
  const again = later.filter(repeated).slice(0, 1)
  const fresh = later.filter((index) => !repeated(index))
  const pairs = Math.floor((most - 1) / 2) - again.length
  const telling = new Set([...spread(fresh, pairs), ...again])
  const tried = new Set([0, ...[...telling].flatMap((index) => [index - 1, index])])
  return { tried: [...tried].toSorted((one, other) => one - other), telling }
}

type Trial = { bytes: number; error: number }

/** Draws the sample in several ways, to tell how large the GIF would get and how good it would look. */
const attempt = async (
  stack: Stack,
  { tried, telling }: Sample,
  ways: Pick<Options, "colors" | "mixed">[],
  read: Read,
  signal: AbortSignal,
): Promise<Trial[]> => {
  const animations = ways.map((way) => animate({ ...stack.size, ...way }))
  const errors = ways.map(() => 0)
  await each(tried, read, signal, (picture) =>
    animations.forEach((animation, at) => {
      animation.add(picture, 0)
      errors[at]! += animation.error() / tried.length
    }),
  )
  const later = Array.from({ length: stack.count - 1 }, (_, index) => index + 1)
  return animations.map((animation, at) => {
    const [head = 0, start = 0, ...lengths] = animation.done(0).map(({ length }) => length)
    const total = [true, false].reduce((sum, isAgain) => {
      const alike = later.filter((index) => stack.repeated(index) === isAgain)
      const known = alike.filter((index) => telling.has(index))
      const bytes = known.reduce((all, index) => all + lengths[tried.indexOf(index) - 1]!, 0)
      return sum + (bytes / Math.max(1, known.length)) * alike.length
    }, 0)
    return { bytes: Math.round(head + start + total + 1), error: errors[at]! }
  })
}

/**
 * With mixed dots, one set of colors for all can make the GIF larger and worse at once: pictures that
 * have few colors each need no dots with their own.
 */
const isWorse = (shared: Trial, own: Trial): boolean =>
  shared.bytes >= own.bytes && shared.error > own.error

/** Looking at the colors of all pictures takes about this much of the time. */
const first = 0.35

const blobOf = (parts: Uint8Array<ArrayBuffer>[]) => new Blob(parts, { type: "image/gif" })

/** Makes the GIF from pictures that are read one at a time. */
export const make = async (
  { times, plays, mixed, ...rest }: Omit<Stack, "count"> & Pick<Order, "times" | "plays" | "mixed">,
  read: Read,
  report: Report,
  signal: AbortSignal,
): Promise<Made> => {
  const count = times.length
  const surveys: Survey[] = []
  await each(times.keys(), read, signal, (picture, index) => {
    surveys.push(survey(picture))
    report((first * (index + 1)) / count)
  })
  const stack = { ...rest, count }
  let { colors, settled } = choose(surveys)
  if (mixed && !settled) {
    const ways = [colors, undefined].map((set) => ({ colors: set, mixed }))
    const [shared, own] = await attempt(stack, sample(stack), ways, read, signal)
    if (isWorse(shared!, own!)) colors = undefined
  }
  const animation = animate({ ...stack.size, colors, mixed })
  await each(times.keys(), read, signal, (picture, index) => {
    animation.add(picture, times[index]!)
    report(first + ((1 - first) * (index + 1)) / count)
  })
  const parts = animation.done(plays)
  const [head, picture] = parts
  if (head === undefined || picture === undefined) throw new Error("There are no pictures.")
  return { gif: blobOf(parts), still: blobOf([head, picture, ...parts.slice(-1)]) }
}

/** Tries a few of the pictures to tell how large the GIF gets. */
export const guess = async (stack: Stack, read: Read, signal: AbortSignal): Promise<Guess> => {
  const sampled = sample(stack)
  const surveys: Survey[] = []
  await each(sampled.tried, read, signal, (picture) => surveys.push(survey(picture)))
  const { colors, settled } = choose(surveys)
  const ways = [
    { colors, mixed: false },
    { colors, mixed: true },
    ...(settled ? [] : [{ colors: undefined, mixed: true }]),
  ]
  const [plain, shared, own] = await attempt(stack, sampled, ways, read, signal)
  const mixed = own && isWorse(shared!, own) ? own : shared!
  return {
    plain: plain!.bytes,
    mixed: mixed.bytes,
    exact: sampled.tried.length === stack.count,
  }
}
