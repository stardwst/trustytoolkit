import { isForCode, type Input } from "./convert.ts"

const turkish = /[ıİğĞ]/u

const kinds = ["turkish", "sharp", "georgian", "unknown", "names", "short", "foreign"] as const

/** What is worth knowing about a result. */
export const adviceOn = ({ text, to, language }: Input): (typeof kinds)[number][] => {
  const written = /\S/.test(text)
  const advice = {
    turkish: language === "other" && !isForCode(to) && turkish.test(text),
    sharp: to === "upper" && text.includes("ß"),
    georgian: to === "upper" && /\p{Script=Georgian}/u.test(text),
    // Letters that are newer than the browser. It doesn't know their capitals.
    unknown: /\p{Cn}/u.test(text),
    names: to === "sentence" && written,
    short: to === "title" && language === "other" && written,
    foreign: to === "title" && language !== "other" && written,
  }
  return kinds.filter((kind) => advice[kind])
}
