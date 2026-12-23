import { check, read } from "@trustytoolkit/split-pdf/pages/document.ts"
import { serve } from "@trustytoolkit/split-pdf/pages/jobs.ts"

import { turn } from "./rotate.ts"
import type { Turns } from "./turns.ts"

const jobs = {
  check: async (file: File) => check(await read(file)),
  turn: async ({ file, turns }: { file: File; turns: Turns }): Promise<Blob> =>
    turn(await read(file), turns),
}

export type Jobs = typeof jobs

serve(jobs)
