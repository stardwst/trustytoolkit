import type { Size } from "@trustytoolkit/image/pixels"
import { dimensions } from "@trustytoolkit/image/words"
import { format } from "@trustytoolkit/utils/i18n"
import { fileSize } from "@trustytoolkit/utils/size"

import type { Compressed, Goal } from "./compress.ts"
import type { Messages } from "./tool.ts"

type Words = Pick<Messages, "result" | "same" | "under" | "shrunk" | "over" | "turned" | "renewed">

/** What to say about an image's result, as one or two short lines. */
export const report = (
  before: Size & { size: number },
  { blob, width, height, fits, kept, renewed }: Compressed,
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
  if (!fits) return [format(words.over, { size }), ...shrunk]
  // Only a picture that had to be turned upright, or came in a damaged file, is written anew without
  // getting smaller.
  if (!kept && saved <= 0) {
    return [format(renewed ? words.renewed : words.turned, { size }), ...shrunk]
  }
  if (saved >= 0.01) return [format(words.result, { size, percent }), ...shrunk]
  return [goal && "limit" in goal ? format(words.under, { size }) : words.same]
}
