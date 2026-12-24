import { Converter } from "@trustytoolkit/image/converter/Converter"
import type { ConverterMessages } from "@trustytoolkit/image/converter/messages"

type Props = { locale: string; messages: ConverterMessages }

const names = [".heic", ".heif", ".hif"]

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

export const HeicToPng = (props: Props) => (
  <Converter
    {...props}
    accept={{ "image/heic": names, "image/heif": names }}
    extension="png"
    needs={["WebAssembly", "CompressionStream"]}
    start={start}
  />
)
