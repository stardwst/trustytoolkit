import { changesIn } from "./changes.ts"
import { blocksOf } from "./hunks.ts"
import { finish } from "./work.ts"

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

/** Whether nobody can see it, or can tell what kind of space it is. */
export const isUnseen = (character: string): boolean => character.replace(unseen, "") === ""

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

/** The first characters in a place, and how many more there are. */
export type Names = { named: Named[]; more: number }

/** What the first text has in a place, and the second has there instead. Either can be nothing. */
export type Hint = { first: Names; second: Names }

/** More would be hard to read. */
const most = 6

const namesOf = (characters: readonly string[]): Names => {
  const named: Named[] = []
  let more = 0
  for (const character of characters) {
    const last = named.at(-1)
    if (more === 0 && last?.character === character) last.count += 1
    else if (named.length === most) more += 1
    else named.push({ character, code: codeOf(character), count: 1 })
  }
  return { named, more }
}

/** Names the characters that differ between two texts that look the same. */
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

const emoji = /\p{Extended_Pictographic}/u

/** Persian and the languages of India need these between their letters. */
const joiner = /[\u200C\u200D]/
const simple = /[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}]/u

const isWhole = (letter: string): boolean =>
  emoji.test(letter) || (joiner.test(letter) && /\p{L}/u.test(letter) && !simple.test(letter))

const letters = new Intl.Segmenter(undefined, { granularity: "grapheme" })

/** Single characters, but some as a whole: what holds their parts together isn't there on its own. */
const signsOf = (text: string): string[] =>
  Array.from(letters.segment(text)).flatMap(({ segment }) =>
    isWhole(segment) ? [segment] : Array.from(segment),
  )

/** The same for signs that people could take for each other. What nobody sees stays what it is. */
const sightOf = (sign: string): string => {
  if (/^\p{White_Space}$/u.test(sign)) return " "
  return isUnseen(sign) ? sign : lookOf(sign)
}

/** Whether a word has letters of two alphabets, as when somebody was to be fooled by it. */
const isMixed = (text: string): boolean =>
  (text.match(/\p{L}+/gu) ?? []).some(
    (word) => /\p{Script=Latin}/u.test(word) && /[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(word),
  )

/** Nobody sees it, and it isn't a normal space either. */
const isOdd = (sign: string): boolean => sign !== " " && isUnseen(sign)

/** A place in two texts, with the signs that differ there. */
export type Spot = { first: string[]; second: string[] }

/**
 * Finds what is hard to see where two texts also differ in what everybody sees: signs that only one of
 * them has and nobody sees, and signs that look like the ones in the other text.
 */
export const spotsIn = (first: string, second: string): Spot[] => {
  const [before, after] = [signsOf(first), signsOf(second)]
  const changes = finish(changesIn(before.map(sightOf), after.map(sightOf)))
  const spots: Spot[] = []
  const twins: Spot[] = []

  let [at, to] = [0, 0]
  for (const { from, to: end, start, end: stop } of [
    ...blocksOf(changes),
    { from: before.length, to: before.length, start: after.length, end: after.length },
  ]) {
    for (; at < from && to < start; at += 1, to += 1) {
      const [one = "", other = ""] = [before[at], after[to]]
      if (one === other) continue
      const isLetter = /\p{L}/u.test(one) && /\p{L}/u.test(other)
      ;(isLetter ? twins : spots).push({ first: [one], second: [other] })
    }
    const spot = {
      first: before.slice(from, end).filter(isOdd),
      second: after.slice(start, stop).filter(isOdd),
    }
    if (spot.first.length + spot.second.length > 0) spots.push(spot)
    ;[at, to] = [end, stop]
  }
  // A word in another language has some of these too, and there they mean nothing.
  const isTrick =
    isMixed(first) || isMixed(second) || 2 * twins.length >= Math.max(before.length, after.length)
  return isTrick ? [...spots, ...twins] : spots
}

/** Names the signs of a place. */
export const namesIn = ({ first, second }: Spot): Hint => ({
  first: namesOf(first),
  second: namesOf(second),
})
