import { serve } from "@trustytoolkit/utils/worker"

import { convert } from "./convert.ts"
import type { Jobs } from "./protocol.ts"

serve({ convert: async (input) => convert(input) } satisfies Jobs)
