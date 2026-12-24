import type { Input, Output } from "./convert.ts"

const turkish = /[ıİğĞ]/u

const kinds = [
  "turkish",
  "sharp",
  "georgian",
  "unknown",
  "me",
  "ordinary",
  "hesitant",
  "headline",
  "caps",
  "short",
  "foreign",
] as const

type Made = Pick<Output, "lines" | "hesitant">

/** What is worth knowing about a result. */
export const adviceOn = (
  { text, to, language }: Input,
  { lines, hesitant }: Made,
): (typeof kinds)[number][] => {
  const written = /\S/.test(text)
  const inSentences = to === "sentence"
  const advice = {
    turkish: (language === "other" || language === "en") && turkish.test(text),
    sharp: to === "upper" && text.includes("ß"),
    georgian: to === "upper" && /\p{Script=Georgian}/u.test(text),
    // Letters that are newer than the browser. It doesn't know their capitals.
    unknown: /\p{Cn}/u.test(text),
    me: inSentences && language === "en" && /(?<![\p{L}\p{N}.'’])i(?![\p{L}\p{N}.])/u.test(text),
    ordinary: inSentences && lines.ordinary > 0,
    hesitant,
    headline: inSentences && lines.headline + lines.caps > 0,
    caps: lines.caps > 0,
    short: to === "title" && language === "en" && written,
    foreign: to === "title" && language !== "en" && written,
  }
  return kinds.filter((kind) => advice[kind])
}
