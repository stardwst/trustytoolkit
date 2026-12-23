import { Refusal, serve } from "@trustytoolkit/heic-to-jpg/serve"
import { decodeWebp } from "@trustytoolkit/webp-to-jpg/webp"

import { encodePng, isPng } from "./png.ts"

serve(async (bytes) => {
  if (isPng(bytes)) throw new Refusal("already")
  const { picture, losses } = await decodeWebp(bytes)
  return { outputs: [{ blob: await encodePng(picture) }], losses }
})
