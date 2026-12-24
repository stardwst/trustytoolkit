import { encodePng, isPng } from "@trustytoolkit/image/converter/png"
import type { Loss, Output } from "@trustytoolkit/image/converter/protocol"
import { Refusal, serve } from "@trustytoolkit/image/converter/serve"
import { decodeHeic } from "@trustytoolkit/image/heic/heic"
import { loadLibheif } from "@trustytoolkit/image/heic/load"

serve(async (bytes) => {
  // First, so that what the page asks the server for says nothing about the file.
  const libheif = await loadLibheif()
  if (isPng(bytes)) throw new Refusal("already")
  const outputs: Output[] = []
  const losses = new Set<Loss>()
  await decodeHeic(libheif, bytes, async (picture) => {
    outputs.push({ blob: await encodePng(picture) })
    if (picture.details) losses.add("details")
    if (picture.hdr) losses.add("hdr")
    if (picture.offColors) losses.add("colors")
  })
  if (outputs.length > 1) losses.add("several")
  return { outputs, losses: [...losses] }
})
