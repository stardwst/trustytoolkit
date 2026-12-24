import type { Goal, Strength } from "./compress.ts"

export const modes = ["light", "balanced", "strong", "limit"] as const

export type Settings = { mode: Strength | "limit"; limit: string }

export const isMode = (value: string | null): value is Settings["mode"] =>
  modes.some((mode) => mode === value)

const largest = 100_000

/** What the settings ask for, or `undefined` while the limit isn't a number that makes sense. */
export const goalOf = ({ mode, limit }: Settings): Goal | undefined => {
  if (mode !== "limit") return { strength: mode }
  const text = limit.trim()
  const kilobytes = Number(text)
  // Sites count a KB as 1000 or as 1024 bytes. The smaller one is under the limit either way.
  return /^\d+$/.test(text) && kilobytes >= 1 && kilobytes <= largest
    ? { limit: kilobytes * 1000 }
    : undefined
}
