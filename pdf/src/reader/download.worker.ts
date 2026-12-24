import address from "../../data/pdf-data.bin?url&no-inline"
import { unpack } from "./unpack.ts"

/** `gone` if the server doesn't have the file. */
export type Output = { name: string; bytes: Uint8Array } | "done" | "gone" | "failed"

/** How long nothing may arrive. It counts whether or not somebody waits for a file. */
const silence = 15_000

const tell = (output: Output, transfer: Transferable[] = []) => postMessage(output, { transfer })

/** Ends the download when nothing comes for too long. */
const createWatch = () => {
  const control = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const stop = () => clearTimeout(timer)
  const listen = () => {
    stop()
    timer = setTimeout(() => control.abort(new Error("Nothing came for too long.")), silence)
  }
  return { signal: control.signal, listen, stop }
}

const download = async (): Promise<Output> => {
  const { signal, listen, stop } = createWatch()
  try {
    listen()
    const { status, ok, body } = await fetch(address, { signal })
    if (status === 404 || status === 410) return "gone"
    if (!ok || body === null) return "failed"
    const heard = new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      transform: (chunk, control) => {
        listen()
        control.enqueue(chunk)
      },
      flush: stop,
    })
    // The build zips the file itself, so its size doesn't depend on the server.
    const stream = body.pipeThrough(heard).pipeThrough(new DecompressionStream("gzip"))
    await unpack(stream, (name, part) => {
      // Only its own bytes, and not all that stand around them.
      const bytes = part.slice()
      tell({ name, bytes }, [bytes.buffer])
    })
    return "done"
  } catch {
    return "failed"
  } finally {
    stop()
  }
}

void download().then((output) => tell(output))
