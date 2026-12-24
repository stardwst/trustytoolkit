import { format } from "@trustytoolkit/utils/i18n"

import type { Finding } from "./findings.ts"
import type { Split } from "./split.ts"
import type { Messages } from "./tool.ts"

type Words = Pick<Messages, "detail" | "present" | "details" | "left">

/** The camera's clock says nothing about a time zone, so the date is shown as it was noted. */
const dateFormat = (locale: string) =>
  new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short", timeZone: "UTC" })

/** What was found, as one short line for each kind: `Camera or phone: iPhone 15`. */
export const linesOf = (findings: readonly Finding[], words: Words, locale: string): string[] =>
  findings.map(({ type, values }) => {
    const shown =
      type === "date" ? values.map((value) => dateFormat(locale).format(new Date(value))) : values
    const value = new Intl.ListFormat(locale, { type: "unit" }).format(shown)
    return format(words.detail, { name: words.details[type], value: value || words.present })
  })

export const leftOf = ({ turned, colors }: Split["kept"], { left }: Words): string => {
  if (turned) return colors ? left.both : left.turned
  return colors ? left.colors : left.none
}
