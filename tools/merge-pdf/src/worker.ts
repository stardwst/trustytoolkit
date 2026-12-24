import { read } from "@trustytoolkit/pdf/document"
import { serve } from "@trustytoolkit/utils/worker"

import { check, merge } from "./pdf.ts"

const jobs = {
  check: async (file: File) => check(await read(file)),
  merge: async (files: File[], report: (share: number) => void) => {
    const bytes = await merge(
      files.map((file) => () => read(file)),
      report,
    )
    return new Blob([bytes], { type: "application/pdf" })
  },
}

export type Jobs = typeof jobs

serve(jobs)
