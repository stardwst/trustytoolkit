import { Converter } from "@trustytoolkit/image/converter/Converter"
import type { ConverterMessages } from "@trustytoolkit/image/converter/messages"

type Props = { locale: string; messages: ConverterMessages }

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

export const PngToJpg = (props: Props) => (
  <Converter
    {...props}
    accept={{ "image/png": [".png"] }}
    extension="jpg"
    needs={["CompressionStream", "OffscreenCanvas"]}
    start={start}
  />
)
