import type { Input, Output } from "./convert.ts"

export type Jobs = { convert: (input: Input) => Promise<Output> }
