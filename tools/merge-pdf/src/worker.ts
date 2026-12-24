import { read } from "@trustytoolkit/pdf/document"
import { serve } from "@trustytoolkit/utils/worker"

import { check, merge } from "./pdf.ts"

const jobs = {
  check: async (file: File) => check(await read(file)),
  merge: (files: File[], report: (share: number) => void): Promise<Blob> =>
    merge(
      files.map((file) => () => read(file)),
      report,
    ),
}

export type Jobs = typeof jobs

serve(jobs)
