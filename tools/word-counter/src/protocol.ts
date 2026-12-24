import type { Counts } from "./count.ts"

export type Jobs = {
  count: (input: { text: string; locale: string }) => Promise<Counts>
}
