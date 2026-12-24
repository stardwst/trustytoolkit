import { serve } from "@trustytoolkit/utils/worker"

import { check, convert } from "./convert.ts"
import type { Settings } from "./layout.ts"

type Conversion = { files: File[]; settings: Settings }

const jobs = {
  check: (file: File) => check(file),
  convert: ({ files, settings }: Conversion, report: (share: number) => void) =>
    convert(files, settings, report),
}

export type Jobs = typeof jobs

serve(jobs)
