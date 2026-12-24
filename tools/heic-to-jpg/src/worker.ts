import { encodeJpeg } from "@trustytoolkit/image/converter/jpeg"
import type { Loss, Output } from "@trustytoolkit/image/converter/protocol"
import { Refusal, serve } from "@trustytoolkit/image/converter/serve"
import { decodeHeic } from "@trustytoolkit/image/heic/heic"
import { loadLibheif } from "@trustytoolkit/image/heic/load"
import { knownIn } from "@trustytoolkit/image/neighbors"

serve(async (bytes) => {
  // First, so that what the page asks the server for says nothing about the file.
  const libheif = await loadLibheif()
  if (knownIn(bytes) === "jpeg") throw new Refusal("already")
  const outputs: Output[] = []
  const losses = new Set<Loss>()
  await decodeHeic(libheif, bytes, async (picture) => {
    const { output, losses: missing } = await encodeJpeg(picture)
    outputs.push(output)
    missing.forEach((loss) => losses.add(loss))
    if (picture.hdr) losses.add("hdr")
    if (picture.offColors) losses.add("colors")
  })
  if (outputs.length > 1) losses.add("several")
  return { outputs, losses: [...losses] }
})
