import { format } from "@trustytoolkit/utils/i18n"

import type { Hint, Named } from "./looks.ts"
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
  const side = (names: readonly Named[]) => {
    if (names.length === 0) return messages.nothing
    const all = names.map((named) => {
      const character = nameOf(named, messages)
      return named.count === 1
        ? character
        : format(messages.several, {
            count: new Intl.NumberFormat(locale).format(named.count),
            character,
          })
    })
    return new Intl.ListFormat(locale, { type: "conjunction" }).format(all)
  }
  return format(messages.hint, { first: side(first), second: side(second) })
}
