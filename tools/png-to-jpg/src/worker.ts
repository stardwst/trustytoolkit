import { streamPng } from "@trustytoolkit/image/converter/decodePng"
import { Refusal, serve } from "@trustytoolkit/image/converter/serve"
import { createJpeg } from "@trustytoolkit/image/converter/writeJpeg"
import { knownIn } from "@trustytoolkit/image/neighbors"

serve(async (bytes) => {
  if (knownIn(bytes) === "jpeg") throw new Refusal("already")
  const { made, profile, losses } = await streamPng(bytes, createJpeg)
  const encoded = made.finish({ profile })
  return { outputs: [encoded.output], losses: [...losses, ...encoded.losses] }
})
