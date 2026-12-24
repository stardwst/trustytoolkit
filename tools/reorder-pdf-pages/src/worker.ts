import { check, read } from "@trustytoolkit/pdf/document"
import { serve } from "@trustytoolkit/utils/worker"

import type { Order } from "./order.ts"
import { reorder } from "./reorder.ts"

const jobs = {
  check: async (file: File) => check(await read(file)),
  reorder: async ({ file, order }: { file: File; order: Order }): Promise<Blob> =>
    reorder(await read(file), order),
}

export type Jobs = typeof jobs

serve(jobs)
