import { streamPng } from "@trustytoolkit/image/converter/decodePng"
import { serve } from "@trustytoolkit/image/converter/serve"
import { createJpeg } from "@trustytoolkit/image/converter/writeJpeg"

serve({
  convert: async (bytes) => {
    const { made, profile, losses } = await streamPng(bytes, createJpeg)
    const encoded = made.finish({ profile })
    return { outputs: [encoded.output], losses: [...losses, ...encoded.losses] }
  },
})
