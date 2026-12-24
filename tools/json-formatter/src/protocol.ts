import type { Input, Result } from "./convert.ts"

export type Jobs = { convert: (input: Input) => Promise<Result> }
