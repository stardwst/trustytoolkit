import { encodeJpeg } from "@trustytoolkit/image/converter/jpeg"
import { serve } from "@trustytoolkit/image/converter/serve"
import { decodeWebp, loadDecoder } from "@trustytoolkit/image/converter/webp"

serve({
  load: loadDecoder,
  convert: async (bytes) => {
    const { picture, losses } = await decodeWebp(bytes)
    const encoded = await encodeJpeg(picture)
    return { outputs: [encoded.output], losses: [...losses, ...encoded.losses] }
  },
})
