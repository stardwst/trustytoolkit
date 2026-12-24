import type { Input } from "./convert.ts"

export type Jobs = { convert: (input: Input) => Promise<string> }
