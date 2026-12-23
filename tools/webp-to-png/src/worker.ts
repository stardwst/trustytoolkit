import { Refusal, serve } from "@trustytoolkit/image/converter/serve"
import { decodeWebp } from "@trustytoolkit/image/converter/webp"

import { encodePng, isPng } from "./png.ts"

serve(async (bytes) => {
  if (isPng(bytes)) throw new Refusal("already")
  const { picture, losses } = await decodeWebp(bytes)
  return { outputs: [{ blob: await encodePng(picture) }], losses }
})
