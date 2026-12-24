import { decodeJpeg, init } from "@trustytoolkit/image/converter/decodeJpeg"
import { encodePng } from "@trustytoolkit/image/converter/png"
import { Refusal, serve } from "@trustytoolkit/image/converter/serve"
import { knownIn } from "@trustytoolkit/image/neighbors"

// Right away, so that what the page asks the server for says nothing about the file.
init().catch(() => {})

serve(async (bytes) => {
  if (knownIn(bytes) === "png") throw new Refusal("already")
  const { picture, losses } = await decodeJpeg(bytes)
  return { outputs: [{ blob: await encodePng(picture) }], losses }
})
