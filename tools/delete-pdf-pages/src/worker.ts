import { check, read } from "@trustytoolkit/split-pdf/pages/document.ts"
import { serve } from "@trustytoolkit/split-pdf/pages/jobs.ts"

import { remove } from "./remove.ts"

const jobs = {
  check: async (file: File) => check(await read(file)),
  remove: async ({ file, pages }: { file: File; pages: ReadonlySet<number> }): Promise<Blob> =>
    remove(await read(file), pages),
}

export type Jobs = typeof jobs

serve(jobs)
