import { format } from "@trustytoolkit/utils/i18n"
import { fileSize } from "@trustytoolkit/utils/size"

import { paletteArea, type Size } from "../pixels.ts"
import { dimensions } from "../words.ts"
import type { Compressed, Goal } from "./compress.ts"
import type { CompressorMessages } from "./messages.ts"

type Words = Pick<
  CompressorMessages,
  | "result"
  | "same"
  | "under"
  | "shrunk"
  | "over"
  | "turned"
  | "exact"
  | "crowded"
  | "mended"
  | "losses"
>

/** What to say about an image's result, as one or two short lines. */
export const report = (
  before: Size & { size: number },
  { blob, format: type, width, height, fits, kept, mended, loss }: Compressed,
  goal: Goal | undefined,
  words: Words,
  locale: string,
): string[] => {
  const size = fileSize(blob.size, locale)
  const saved = 1 - blob.size / before.size
  // A file that still exists never saved all of it, however the rest rounds.
  const percent = new Intl.NumberFormat(locale, { style: "percent" }).format(Math.min(saved, 0.99))
  const shrunk =
    width === before.width && height === before.height
      ? []
      : [format(words.shrunk, { dimensions: dimensions({ width, height }) })]
  const notices = [
    mended && words.mended && format(words.mended, { size }),
    loss && words.losses?.[loss],
  ].filter((line) => typeof line === "string")
  if (!fits) return [format(words.over, { size }), ...shrunk, ...notices]
  if (mended && saved < 0.01) return notices
  // Only a picture that had to be turned upright is written anew without getting smaller.
  if (!kept && saved <= 0 && words.turned) {
    return [format(words.turned, { size }), ...shrunk, ...notices]
  }
  // Asked for fewer colors, which only a picture up to a certain size can get.
  const crowded =
    kept &&
    type === "png" &&
    width * height > paletteArea &&
    goal !== undefined &&
    "strength" in goal &&
    goal.strength !== "light"
  const about = [...(crowded && words.crowded ? [words.crowded] : []), ...notices]
  if (saved < 0.01) {
    return [goal && "limit" in goal ? format(words.under, { size }) : words.same, ...about]
  }
  const exact = kept && !crowded && words.exact ? [words.exact] : []
  return [format(words.result, { size, percent }), ...shrunk, ...exact, ...about]
}
