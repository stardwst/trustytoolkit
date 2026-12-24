import { decodePng } from "@trustytoolkit/image/converter/decodePng"
import { encodeJpeg } from "@trustytoolkit/image/converter/jpeg"
import { Refusal, serve } from "@trustytoolkit/image/converter/serve"
import { knownIn } from "@trustytoolkit/image/neighbors"

serve(async (bytes) => {
  if (knownIn(bytes) === "jpeg") throw new Refusal("already")
  const { picture, losses } = await decodePng(bytes)
  const encoded = await encodeJpeg(picture)
  return { outputs: [encoded.output], losses: [...losses, ...encoded.losses] }
})
