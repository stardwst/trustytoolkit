import { breathe } from "@trustytoolkit/utils/worker"

import { animate, type Animation, type Picture } from "./gif/animate.ts"
import { choose, survey } from "./gif/choose.ts"
import type { Counts } from "./gif/quantize.ts"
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

/** Looking at the colors of all pictures takes about this much of the time. */
const first = 0.35

const blobOf = (parts: Uint8Array<ArrayBuffer>[]) => new Blob(parts, { type: "image/gif" })

/** Makes the GIF from pictures that are read one at a time. */
export const make = async (
  { size, times, plays, mixed }: Omit<Order, "files">,
  read: Read,
  report: Report,
  signal: AbortSignal,
): Promise<Made> => {
  const count = times.length
  const surveys: Counts[] = []
  await each(times.keys(), read, signal, (picture, index) => {
    surveys.push(survey(picture))
    report((first * (index + 1)) / count)
  })
  const animation = animate({ ...size, colors: choose(surveys), mixed })
  await each(times.keys(), read, signal, (picture, index) => {
    animation.add(picture, times[index]!)
    report(first + ((1 - first) * (index + 1)) / count)
  })
  const parts = animation.done(plays)
  const [head, picture] = parts
  if (head === undefined || picture === undefined) throw new Error("There are no pictures.")
  return { gif: blobOf(parts), still: blobOf([head, picture, ...parts.slice(-1)]) }
}

/** Up to so many pictures are all tried, and a guess about them is exact. */
const few = 4

/**
 * Which pictures to try. Each but the first comes with the one before it, as its size depends on what
 * has changed: at the beginning, in the middle and at the end.
 */
export const sample = (count: number): number[] => {
  if (count <= few) return Array.from({ length: count }, (_, index) => index)
  const middle = Math.floor(count / 2)
  return [...new Set([0, 1, middle, middle + 1, count - 2, count - 1])].filter(
    (index) => index < count,
  )
}

/** Tries a few of the pictures to tell how large the GIF gets. */
export const guess = async (
  { size }: Pick<Order, "size">,
  count: number,
  read: Read,
  signal: AbortSignal,
): Promise<Guess> => {
  const tried = sample(count)
  const surveys: Counts[] = []
  await each(tried, read, signal, (picture) => surveys.push(survey(picture)))
  const colors = choose(surveys)
  const plain = animate({ ...size, colors, mixed: false })
  const mixed = animate({ ...size, colors, mixed: true })
  await each(tried, read, signal, (picture) => {
    plain.add(picture, 0)
    mixed.add(picture, 0)
  })
  const bytesOf = (animation: Animation): number => {
    const lengths = animation.done(0).map(({ length }) => length)
    const [head = 0, start = 0] = lengths
    // Those that come after a gap have more to draw than they would in the GIF.
    const next = tried.flatMap((index, at) =>
      at > 0 && tried[at - 1] === index - 1 ? [lengths[at + 1] ?? 0] : [],
    )
    const usual = next.reduce((sum, length) => sum + length, 0) / Math.max(1, next.length)
    return Math.round(head + start + usual * (count - 1) + 1)
  }
  return { plain: bytesOf(plain), mixed: bytesOf(mixed) }
}
