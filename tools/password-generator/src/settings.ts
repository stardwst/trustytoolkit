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

export type Secret = { text: string; bits: number }

/** A new password or passphrase, unless the settings don't allow one or its words aren't there yet. */
export const make = (
  settings: Settings,
  words: readonly string[] | undefined,
  pick: Pick,
): Secret | undefined => {
  if (settings.mode === "password") {
    const length = numberIn(settings, "length")
    if (length === undefined || settings.kinds.length === 0) return undefined
    const chosen = { ...settings, length }
    return { text: makePassword(chosen, pick), bits: passwordBits(chosen) }
  }
  const count = numberIn(settings, "count")
  if (count === undefined || words === undefined) return undefined
  const chosen = { ...settings, count }
  return { text: makePassphrase(chosen, words, pick), bits: passphraseBits(chosen, words) }
}
