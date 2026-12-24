import { serve } from "@trustytoolkit/utils/worker"

import { convert, guessedIn } from "./convert.ts"
import type { Jobs } from "./protocol.ts"

serve({
  convert: async (input) => ({ text: convert(input), guessed: guessedIn(input) }),
} satisfies Jobs)
