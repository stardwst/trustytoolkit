/** Letters and signs that many fonts draw alike, and the one that stands for all of them. */
const alike: readonly (readonly [string, string])[] = [
  ["AАΑ", "A"],
  ["BВΒ", "B"],
  ["CС", "C"],
  ["EЕΕ", "E"],
  ["HНΗ", "H"],
  ["IІΙ", "I"],
  ["JЈ", "J"],
  ["KКΚ", "K"],
  ["MМΜ", "M"],
  ["NΝ", "N"],
  ["OОΟ", "O"],
  ["PРΡ", "P"],
  ["SЅ", "S"],
  ["TТΤ", "T"],
  ["XХΧ", "X"],
  ["YҮΥ", "Y"],
  ["ZΖ", "Z"],
  ["aа", "a"],
  ["cс", "c"],
  ["dԁ", "d"],
  ["eе", "e"],
  ["hһ", "h"],
  ["iі", "i"],
  ["jј", "j"],
  ["oоο", "o"],
  ["pр", "p"],
  ["qԛ", "q"],
  ["sѕ", "s"],
  ["vν", "v"],
  ["wԝ", "w"],
  ["xх", "x"],
  ["yу", "y"],
  ["\u03BC\u00B5", "\u03BC"],
  ["-\u2010\u2011\u2012\u2013\u2014\u2015\u2212\uFF0D", "-"],
  ["'\u2018\u2019\u201B\u2032\u00B4`", "'"],
  ['"\u201C\u201D\u201E\u201F\u2033', '"'],
  [",\u201A\uFF0C", ","],
  [":\uFF1A\u2236", ":"],
  [";\uFF1B\u037E", ";"],
]

const standIns = new Map(alike.flatMap(([all, one]) => [...all].map((sign) => [sign, one])))

/** What nobody sees, or can tell from a normal space. */
const unseen = /[\p{White_Space}\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}]/gu

const isPlain = (text: string): boolean => /^[\x21-\x7E]*$/.test(text)

/** The same for two texts that are hard to tell apart by looking at them. */
export const lookOf = (text: string): string => {
  const seen = text.replace(unseen, "")
  if (isPlain(seen)) return seen.replaceAll("`", "'")
  return seen
    .normalize("NFC")
    .replace(/[^\x21-\x5F\x61-\x7E]/gu, (sign) => standIns.get(sign) ?? sign)
}

/** As people can look it up, such as `U+200B`. */
export const codeOf = (character: string): string =>
  `U+${(character.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}`

/** A character that differs, and how many of it there are in a row. */
export type Named = { character: string; code: string; count: number }

/** What the first text has in a place, and the second has there instead. Either can be nothing. */
export type Hint = { first: Named[]; second: Named[] }

/** More would be hard to read. */
const most = 6

const namesOf = (characters: readonly string[]): Named[] => {
  const names: Named[] = []
  for (const character of characters) {
    const last = names.at(-1)
    if (last?.character === character) last.count += 1
    else if (names.length === most) return names
    else names.push({ character, code: codeOf(character), count: 1 })
  }
  return names
}

/** Names the characters that differ. */
export const hintOf = (first: string, second: string): Hint => {
  const [before, after] = [[...first], [...second]]
  const shorter = Math.min(before.length, after.length)
  let start = 0
  while (start < shorter && before[start] === after[start]) start += 1
  let end = 0
  while (end < shorter - start && before.at(-1 - end) === after.at(-1 - end)) end += 1
  return {
    first: namesOf(before.slice(start, before.length - end)),
    second: namesOf(after.slice(start, after.length - end)),
  }
}
