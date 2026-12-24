import { encodePng } from "@trustytoolkit/image/converter/png"
import type { Loss, Output } from "@trustytoolkit/image/converter/protocol"
import { serve } from "@trustytoolkit/image/converter/serve"
import { decodeHeic } from "@trustytoolkit/image/heic/heic"
import { loadLibheif } from "@trustytoolkit/image/heic/load"

serve({
  load: loadLibheif,
  convert: async (bytes) => {
    const outputs: Output[] = []
    const losses = new Set<Loss>()
    await decodeHeic(await loadLibheif(), bytes, async (picture) => {
      const { output, losses: missing } = await encodePng(picture)
      outputs.push(output)
      missing.forEach((loss) => losses.add(loss))
      if (picture.details) losses.add("details")
      if (picture.hdr) losses.add("hdr")
      if (picture.offColors) losses.add("colors")
    })
    if (outputs.length > 1) losses.add("several")
    return { outputs, losses: [...losses] }
  },
})
