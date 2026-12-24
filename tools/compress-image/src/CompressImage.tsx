import { Compressor } from "@trustytoolkit/image/compressor/Compressor"
import type { CompressorMessages } from "@trustytoolkit/image/compressor/messages"

type Props = { locale: string; messages: CompressorMessages }

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

export const CompressImage = (props: Props) => (
  <Compressor {...props} formats={["jpeg", "png", "webp"]} limit="500" start={start} />
)
