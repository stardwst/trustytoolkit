import { Refusal, serve } from "@trustytoolkit/image/converter/serve"
import { decodeWebp } from "@trustytoolkit/image/converter/webp"

import { encodePng, isPng } from "./png.ts"

serve(async (bytes) => {
  if (isPng(bytes)) throw new Refusal("already")
  const { picture, losses } = await decodeWebp(bytes)
  const encoded = await encodePng(picture)
  return { outputs: [encoded.output], losses: [...losses, ...encoded.losses] }
})
