import { Converter } from "./converter/Converter.tsx"
import type { ConverterMessages } from "./converter/messages.ts"

type Props = { locale: string; messages: ConverterMessages }

const names = [".heic", ".heif", ".hif"]

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

export const HeicToJpg = (props: Props) => (
  <Converter
    {...props}
    accept={{ "image/heic": names, "image/heif": names }}
    extension="jpg"
    needs={["WebAssembly", "OffscreenCanvas"]}
    start={start}
  />
)
