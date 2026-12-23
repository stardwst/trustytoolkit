import { encodeJpeg } from "@trustytoolkit/image/converter/jpeg"
import { Refusal, serve } from "@trustytoolkit/image/converter/serve"
import { decodeWebp } from "@trustytoolkit/image/converter/webp"

const isJpeg = (bytes: Uint8Array): boolean => bytes[0] === 0xff && bytes[1] === 0xd8

serve(async (bytes) => {
  if (isJpeg(bytes)) throw new Refusal("already")
  const { picture, losses } = await decodeWebp(bytes)
  const encoded = await encodeJpeg(picture)
  return { outputs: [encoded.output], losses: [...losses, ...encoded.losses] }
})
