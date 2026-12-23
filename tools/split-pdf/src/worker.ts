import { check, read } from "./pages/document.ts"
import { serve } from "./pages/jobs.ts"
import type { Part } from "./parts.ts"
import { pack } from "./split.ts"

const jobs = {
  check: async (file: File) => check(await read(file)),
  split: async (
    { file, parts }: { file: File; parts: Part[] },
    report: (share: number) => void,
  ): Promise<Blob> => pack(await read(file), parts, report),
}

export type Jobs = typeof jobs

serve(jobs)
