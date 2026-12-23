import { check, read } from "@trustytoolkit/pdf/document"
import type { Written } from "@trustytoolkit/pdf/write"
import { serve } from "@trustytoolkit/utils/worker"

import { remove } from "./remove.ts"

const jobs = {
  check: async (file: File) => check(await read(file)),
  remove: async ({ file, pages }: { file: File; pages: ReadonlySet<number> }): Promise<Written> =>
    remove(await read(file), pages),
}

export type Jobs = typeof jobs

serve(jobs)
