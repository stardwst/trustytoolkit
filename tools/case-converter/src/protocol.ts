import type { Input } from "./convert.ts"

export type Output = {
  text: string
  /** What stayed as it is, as it looks like the name of a site or file. */
  guessed: string[]
}

export type Jobs = { convert: (input: Input) => Promise<Output> }
