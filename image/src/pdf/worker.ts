import { serve } from "@trustytoolkit/utils/worker"

import type { Format } from "../inspect.ts"
import { check, convert } from "./convert.ts"
import type { Settings } from "./layout.ts"

type Look = { file: File; formats: readonly Format[] }
type Conversion = { files: File[]; settings: Settings }

const jobs = {
  check: ({ file, formats }: Look) => check(file, formats),
  convert: ({ files, settings }: Conversion, report: (share: number) => void) =>
    convert(files, settings, report),
}

export type Jobs = typeof jobs

serve(jobs)
