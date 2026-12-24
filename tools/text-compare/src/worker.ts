import { serve } from "@trustytoolkit/utils/worker"

import { createComparer } from "./comparison.ts"

serve(createComparer())
