import type { Pick } from "./random.ts"

export const kinds = ["lowercase", "uppercase", "digits", "symbols"] as const

export type Kind = (typeof kinds)[number]

export type PasswordSettings = {
  length: number
  kinds: readonly Kind[]
  /** Leaves out what is easily taken for something else. */
  distinct: boolean
}

const characters: Record<Kind, string> = {
  lowercase: "abcdefghijklmnopqrstuvwxyz",
  uppercase: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  digits: "0123456789",
  // What most sites allow. Quotes, slashes and brackets are what they turn down.
  symbols: "!#$%&*+-=?@^_",
}

const lookalikes = /[Il1O0]/g

const setsOf = ({ kinds: chosen, distinct }: PasswordSettings): string[] =>
  chosen.map((kind) => (distinct ? characters[kind].replace(lookalikes, "") : characters[kind]))

const isPossible = ({ length, kinds: chosen }: PasswordSettings): boolean =>
  chosen.length > 0 && length >= chosen.length

/**
 * A password with at least one character of each kind. One without is thrown away as a whole. Putting
 * the missing kind in instead would make some passwords more likely than others.
 */
export const makePassword = (settings: PasswordSettings, pick: Pick): string => {
  if (!isPossible(settings)) throw new Error("No password is possible.")
  const sets = setsOf(settings)
  const all = sets.join("")
  for (;;) {
    const password = Array.from({ length: settings.length }, () => all[pick(all.length)]).join("")
    if (sets.every((set) => Array.from(password).some((letter) => set.includes(letter)))) {
      return password
    }
  }
}

type Omission = { gone: number; sign: number }

/** All ways to leave out some of the sets: how many characters go, and whether to add or subtract. */
const omissions = ([size, ...others]: readonly number[]): Omission[] =>
  size === undefined
    ? [{ gone: 0, sign: 1 }]
    : omissions(others).flatMap(({ gone, sign }) => [
        { gone, sign },
        { gone: gone + size, sign: -sign },
      ])

/** How many passwords the settings allow, as a power of two. Those without one of the kinds don't count. */
export const passwordBits = (settings: PasswordSettings): number => {
  if (!isPossible(settings)) return 0
  const sizes = setsOf(settings).map((set) => set.length)
  const all = sizes.reduce((sum, size) => sum + size, 0)
  const allowed = omissions(sizes).reduce(
    (sum, { gone, sign }) => sum + sign * ((all - gone) / all) ** settings.length,
    0,
  )
  return settings.length * Math.log2(all) + Math.log2(allowed)
}
