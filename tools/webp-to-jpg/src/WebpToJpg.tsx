import { Converter } from "@trustytoolkit/image/converter/Converter"
import type { ConverterMessages } from "@trustytoolkit/image/converter/messages"

type Props = { locale: string; messages: ConverterMessages }

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

export const WebpToJpg = (props: Props) => (
  <Converter
    {...props}
    accept={{ "image/webp": [".webp"] }}
    extension="jpg"
    needs={["WebAssembly", "OffscreenCanvas"]}
    start={start}
  />
)
