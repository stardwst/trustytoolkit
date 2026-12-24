import { unpack } from "./unpack.ts"

/** What the page sends: the file's bytes as they arrive, and nothing once that was all. */
export type Input = Uint8Array | undefined

export type Output = { name: string; bytes: Uint8Array } | "done" | "failed"

const { readable, writable } = new TransformStream<Uint8Array<ArrayBuffer>>()
const writer = writable.getWriter()

addEventListener("message", ({ data }: MessageEvent<Uint8Array<ArrayBuffer> | undefined>) => {
  // What goes wrong here, `unpack` hears of too.
  void (data === undefined ? writer.close() : writer.write(data)).catch(() => {})
})

const tell = (output: Output, transfer: Transferable[] = []) => postMessage(output, { transfer })

// The build zips the file itself, so its size doesn't depend on the server.
unpack(readable.pipeThrough(new DecompressionStream("gzip")), (name, part) => {
  // Only its own bytes, and not all that stand around them.
  const bytes = part.slice()
  tell({ name, bytes }, [bytes.buffer])
}).then(
  () => tell("done"),
  () => tell("failed"),
)
