import { Compressor } from "@trustytoolkit/image/compressor/Compressor"
import type { CompressorMessages } from "@trustytoolkit/image/compressor/messages"

type Props = { locale: string; messages: CompressorMessages }

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

export const CompressJpg = (props: Props) => (
  <Compressor {...props} formats={["jpeg"]} limit="200" start={start} />
)
