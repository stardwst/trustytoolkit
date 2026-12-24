import { encodePng, isPng } from "@trustytoolkit/image/converter/png"
import { Refusal, serve } from "@trustytoolkit/image/converter/serve"
import { decodeWebp } from "@trustytoolkit/image/converter/webp"

serve(async (bytes) => {
  if (isPng(bytes)) throw new Refusal("already")
  const { picture, losses } = await decodeWebp(bytes)
  return { outputs: [{ blob: await encodePng(picture) }], losses }
})
