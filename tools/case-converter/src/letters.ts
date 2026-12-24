/**
 * The languages whose rules differ, and `other` for the rest, which gets nothing that holds for one
 * language only. Greek isn't there, as its rules touch only Greek letters and so always apply.
 */
export const languages = ["en", "az", "nl", "lt", "tr", "other"] as const

export type Language = (typeof languages)[number]

/** The one that a page in some language starts with. */
export const languageOf = (locale: string): Language =>
  languages.find((language) => language === locale.split("-")[0]) ?? "other"

const localeOf = (language: Language): string => (language === "other" ? "en" : language)

// A run of accents without a letter is long only in made-up text, but is looked at once and not from each.
const greek =
  /(?<![\p{Script=Greek}\u0300-\u036F])[\p{Script=Greek}\u0300-\u036F]*\p{Script=Greek}[\p{Script=Greek}\u0300-\u036F]*/gu

/**
 * All in capitals, Greek loses its accents. Chromium and WebKit do that for the language Greek, and
 * Firefox doesn't.
 */
const upperGreek = (word: string): string => {
  const parts = word.normalize("NFD")
  // The word for "or" keeps its accent, which tells it from the article.
  if (/^[\u03B7\u0397][\u0313\u0314]?[\u0300\u0301]$/.test(parts)) return "\u0389"
  return (
    parts
      // Without its accent, the first vowel would seem to be one sound with the second.
      .replace(
        /([αεηιουωΑΕΗΙΟΥΩ][\u0304\u0306\u0308\u0313\u0314]*[\u0300\u0301\u0342]\u0345?[ιυΙΥ])(?!\u0308)/gu,
        "$1\u0308",
      )
      .replace(/[\u0300\u0301\u0304\u0306\u0313\u0314\u0342]/g, "")
      .toUpperCase()
      .normalize("NFC")
  )
}

/** Unicode has capitals for Georgian, but people hardly write them, and many fonts lack them. */
const georgian = /(\p{Script=Georgian}+)/u

export const upper = (text: string, language: Language): string =>
  text
    .split(georgian)
    .map((part) =>
      georgian.test(part)
        ? part
        : part.replace(greek, upperGreek).toLocaleUpperCase(localeOf(language)),
    )
    .join("")

export const lower = (text: string, language: Language): string =>
  text.toLocaleLowerCase(localeOf(language))

/** Two letters in one character, which have a form of their own at the start of a word. */
const digraphs: Record<string, string> = { Ǆ: "ǅ", Ǉ: "ǈ", Ǌ: "ǋ", Ǳ: "ǲ" }

const first = /^[^\p{Lu}\p{Lt}]*[\p{Lu}\p{Lt}]\p{M}*/u

/** The iota below a Greek vowel, which stays there in a word with only its first letter large. */
const iota = "\u0345"

/** The form of a letter at the start of a word. */
const initial = (letter: string, language: Language): string => {
  if (georgian.test(letter)) return letter
  const parts = letter.normalize("NFD")
  if (parts.includes(iota)) {
    return (parts.replace(iota, "").toUpperCase() + iota).normalize("NFC")
  }
  // Not as Greek, so that an accent stays.
  const capital = letter.toLocaleUpperCase(localeOf(language))
  const digraph = digraphs[capital]
  if (digraph !== undefined) return digraph
  // One letter can become two, such as ß and SS.
  const [start = capital] = first.exec(capital) ?? []
  return start + lower(capital.slice(start.length), language)
}

/** Gives a word in small letters its first capital. */
export const capitalize = (word: string, language: Language): string => {
  if (language === "nl" && word.startsWith("ij")) return `IJ${word.slice(2)}`
  return word.replace(/\p{L}\p{M}*/u, (letter) => initial(letter, language))
}

/** Small and capital in turns. Signs and digits don't count. */
export const alternate = (word: string, language: Language): string => {
  let count = 0
  return word.replace(/\p{L}\p{M}*/gu, (letter) => {
    count += 1
    return count % 2 === 0 ? initial(letter, language) : letter
  })
}
