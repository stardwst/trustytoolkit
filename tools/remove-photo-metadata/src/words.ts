import type { Kept } from "@trustytoolkit/image/clean/split"
import { format } from "@trustytoolkit/utils/i18n"

import type { Finding } from "./findings.ts"
import type { Messages } from "./tool.ts"

type Words = Pick<Messages, "detail" | "present" | "empty" | "details" | "left">

/** The camera's clock says nothing about a time zone, so the date is shown as it was noted. */
const dateFormat = (locale: string) =>
  new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short", timeZone: "UTC" })

/** The place in the Gulf of Guinea that stands for no place at all in many files. */
const nowhere = /^-?0\.0000, -?0\.0000$/

/** What was found, as one short line for each kind: `Camera or phone: iPhone 15`. */
export const linesOf = (findings: readonly Finding[], words: Words, locale: string): string[] =>
  findings.map(({ type, values }) => {
    const shown = values.map((value) => {
      if (type === "date") return dateFormat(locale).format(new Date(value))
      return type === "location" && nowhere.test(value) ? format(words.empty, { value }) : value
    })
    const value = new Intl.ListFormat(locale, { type: "unit" }).format(shown)
    return format(words.detail, { name: words.details[type], value: value || words.present })
  })

/** What the new file still says, as one sentence. */
export const leftOf = (kept: Kept, { left }: Words, locale: string): string => {
  const others = (["turned", "colors", "resolution"] as const).filter((part) => kept[part])
  if (others.length === 0) return left.none
  const parts = [left.picture, ...others.map((part) => left[part])]
  return format(left.some, { parts: new Intl.ListFormat(locale).format(parts) })
}
