import { makePassphrase, passphraseBits, type PassphraseSettings } from "./passphrase.ts"
import { kinds, makePassword, passwordBits, type PasswordSettings } from "./password.ts"
import type { Pick } from "./random.ts"

export const modes = ["password", "passphrase"] as const

/** What a person set, with the numbers as they typed them. */
export type Settings = {
  mode: (typeof modes)[number]
  length: string
  count: string
} & Omit<PasswordSettings, "length"> &
  Omit<PassphraseSettings, "count">

export const usual: Settings = {
  mode: "password",
  length: "20",
  kinds,
  distinct: false,
  count: "6",
  separator: "hyphen",
  capitals: false,
  digit: false,
}

export const limits = { length: { min: 4, max: 128 }, count: { min: 3, max: 20 } } as const

/** The number that was typed, if it is a whole one within the limits. */
export const numberIn = (settings: Settings, name: keyof typeof limits): number | undefined => {
  const typed = settings[name].trim()
  const value = Number(typed)
  const { min, max } = limits[name]
  return /^\d+$/.test(typed) && value >= min && value <= max ? value : undefined
}

/** What to make a password from, if the settings allow one. */
const passwordOf = (settings: Settings): PasswordSettings | undefined => {
  const length = numberIn(settings, "length")
  return length === undefined || settings.kinds.length === 0 ? undefined : { ...settings, length }
}

const passphraseOf = (settings: Settings): PassphraseSettings | undefined => {
  const count = numberIn(settings, "count")
  return count === undefined ? undefined : { ...settings, count }
}

/** How hard it is to guess what these settings make. It is known before anything is made. */
export const bitsOf = (
  settings: Settings,
  words: readonly string[] | undefined,
): number | undefined => {
  if (settings.mode === "password") {
    const chosen = passwordOf(settings)
    return chosen && passwordBits(chosen)
  }
  const chosen = passphraseOf(settings)
  return chosen && words && passphraseBits(chosen, words)
}

/** An object, so that two that happen to be the same still count as two. */
export type Secret = { text: string }

/** A new password or passphrase, unless the settings don't allow one or its words aren't there yet. */
export const make = (
  settings: Settings,
  words: readonly string[] | undefined,
  pick: Pick,
): Secret | undefined => {
  if (settings.mode === "password") {
    const chosen = passwordOf(settings)
    return chosen && { text: makePassword(chosen, pick) }
  }
  const chosen = passphraseOf(settings)
  return chosen && words && { text: makePassphrase(chosen, words, pick) }
}
