import { decodeJpeg, loadDecoder } from "@trustytoolkit/image/converter/decodeJpeg"
import { encodePng } from "@trustytoolkit/image/converter/png"
import { serve } from "@trustytoolkit/image/converter/serve"

serve({
  load: loadDecoder,
  convert: async (bytes) => {
    const { picture, losses } = await decodeJpeg(bytes)
    return { outputs: [{ blob: await encodePng(picture) }], losses }
  },
})
