import { serve } from "@trustytoolkit/utils/worker"

import { createCounter } from "./count.ts"
import type { Jobs } from "./protocol.ts"
import { segmentsFor } from "./segment.ts"

let count: ReturnType<typeof createCounter> | undefined

serve({
  count: async ({ text, locale }) => {
    // The page has one language, so what it knows about one text helps with the next.
    count ??= createCounter(segmentsFor(locale))
    return count(text)
  },
} satisfies Jobs)
