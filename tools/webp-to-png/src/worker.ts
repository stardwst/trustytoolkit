import { encodePng } from "@trustytoolkit/image/converter/png"
import { serve } from "@trustytoolkit/image/converter/serve"
import { decodeWebp, loadDecoder } from "@trustytoolkit/image/converter/webp"

serve({
  load: loadDecoder,
  convert: async (bytes) => {
    const { picture, losses } = await decodeWebp(bytes)
    return { outputs: [{ blob: await encodePng(picture) }], losses }
  },
})
