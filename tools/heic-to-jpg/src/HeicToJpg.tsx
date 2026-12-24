import { Converter } from "@trustytoolkit/image/converter/Converter"
import type { ConverterMessages } from "@trustytoolkit/image/converter/messages"

type Props = { locale: string; messages: ConverterMessages }

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

export const HeicToJpg = (props: Props) => (
  <Converter
    {...props}
    takes="heic"
    extension="jpg"
    needs={["WebAssembly", "OffscreenCanvas"]}
    start={start}
  />
)
