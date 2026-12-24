import { format } from "@trustytoolkit/utils/i18n"

import type { Hint, Named, Names } from "./looks.ts"
import type { Messages } from "./tool.ts"

const scriptOf = (character: string): keyof Messages["scripts"] | undefined => {
  if (/\p{Script=Cyrillic}/u.test(character)) return "Cyrillic"
  if (/\p{Script=Greek}/u.test(character)) return "Greek"
  return /\p{Script=Latin}/u.test(character) ? "Latin" : undefined
}

/** Says which character it is, as nobody could tell by looking. */
const nameOf = ({ character, code }: Named, { characters, scripts }: Messages): string => {
  const known = characters[code]
  if (known !== undefined) return `${known} (${code})`
  if (/[\p{C}\p{Z}]/u.test(character)) return code
  const script = scriptOf(character)
  // A mark that belongs to a letter gets a circle to sit on.
  const shown = /\p{M}/u.test(character) ? `\u25CC${character}` : character
  return `${script ? format(scripts[script], { character: shown }) : shown} (${code})`
}

/** Says what two lines have in a place where they look the same. */
export const sentenceOf = ({ first, second }: Hint, locale: string, messages: Messages): string => {
  const number = (count: number) => new Intl.NumberFormat(locale).format(count)
  const side = ({ named, more }: Names) => {
    if (named.length === 0) return messages.nothing
    const all = named.map((one) => {
      const character = nameOf(one, messages)
      return one.count === 1
        ? character
        : format(messages.several, { count: number(one.count), character })
    })
    if (more > 0) all.push(format(messages.others, { count: number(more) }))
    return new Intl.ListFormat(locale, { type: "conjunction" }).format(all)
  }
  return format(messages.hint, { first: side(first), second: side(second) })
}
