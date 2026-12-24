/**
 * The languages whose rules differ, and `other` for the rest. Greek isn't there, as its rules touch only
 * Greek letters and so always apply.
 */
export const languages = ["other", "az", "nl", "lt", "tr"] as const

export type Language = (typeof languages)[number]

const localeOf = (language: Language): string => (language === "other" ? "en" : language)

/** All in capitals, Greek loses its accents. The browser does that for the language Greek only. */
export const upper = (text: string, language: Language): string =>
  text.toLocaleUpperCase(language === "other" ? "el" : language)

export const lower = (text: string, language: Language): string =>
  text.toLocaleLowerCase(localeOf(language))

/** Two letters in one character, which have a form of their own at the start of a word. */
const digraphs: Record<string, string> = { Ǆ: "ǅ", Ǉ: "ǈ", Ǌ: "ǋ", Ǳ: "ǲ" }

const first = /^\P{L}*?(\p{L}\p{M}*)/u

/** The form of a letter at the start of a word. */
const initial = (letter: string, language: Language): string => {
  // Georgian has capitals only for whole words.
  if (/\p{Script=Georgian}/u.test(letter)) return letter
  // Not as Greek, so that an accent stays.
  const capital = letter.toLocaleUpperCase(localeOf(language))
  const digraph = digraphs[capital]
  if (digraph !== undefined) return digraph
  // One letter can become two, such as ß and SS.
  const [, start = capital] = first.exec(capital) ?? []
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
