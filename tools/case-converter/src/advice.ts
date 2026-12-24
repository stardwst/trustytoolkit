import type { Case, Input } from "./convert.ts"

/** Those that make a name for code of each line, where no language counts. */
export const isForCode = (to: Case): boolean => to === "camel" || to === "snake" || to === "kebab"

const turkish = /[ıİğĞ]/u

/** What is worth knowing about a result. */
export const adviceOn = ({ text, to, language }: Input): ("names" | "sharp" | "turkish")[] => {
  const advice = {
    turkish: language === "other" && !isForCode(to) && turkish.test(text),
    sharp: to === "upper" && text.includes("ß"),
    names: to === "sentence" && /\S/.test(text),
  }
  return (["turkish", "sharp", "names"] as const).filter((name) => advice[name])
}
