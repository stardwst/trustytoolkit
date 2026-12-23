import { serve } from "@trustytoolkit/utils/worker"

import { check, read } from "./pages/document.ts"
import type { Written } from "./pages/write.ts"
import type { Part } from "./parts.ts"
import { pack } from "./split.ts"

const jobs = {
  check: async (file: File) => check(await read(file)),
  split: async (
    { file, parts }: { file: File; parts: Part[] },
    report: (share: number) => void,
  ): Promise<Written> => pack(await read(file), parts, report),
}

export type Jobs = typeof jobs

serve(jobs)
