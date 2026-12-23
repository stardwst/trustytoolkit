import { encodeJpeg } from "@trustytoolkit/image/converter/jpeg"
import type { Loss, Output } from "@trustytoolkit/image/converter/protocol"
import { serve } from "@trustytoolkit/image/converter/serve"
import wasm from "libheif-js/libheif-wasm/libheif.wasm?url"

import { decodeHeic, startLibheif, type Libheif } from "./heic.ts"

const load = async (): Promise<Libheif> => {
  const response = await fetch(wasm)
  if (!response.ok) throw new Error("The decoder couldn't be loaded.")
  return startLibheif(await response.arrayBuffer())
}

let libheif: Promise<Libheif> | undefined

serve(async (bytes) => {
  libheif ??= load()
  const outputs: Output[] = []
  const losses = new Set<Loss>()
  await decodeHeic(await libheif, bytes, async (picture) => {
    const { output, losses: missing } = await encodeJpeg(picture)
    outputs.push(output)
    missing.forEach((loss) => losses.add(loss))
    if (picture.hdr) losses.add("hdr")
    if (picture.offColors) losses.add("colors")
  })
  if (outputs.length > 1) losses.add("several")
  return { outputs, losses: [...losses] }
})
