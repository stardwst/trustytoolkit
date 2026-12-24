// pdf.js reads files in this worker, and listens here by itself.
// oxlint-disable-next-line import/no-unassigned-import
import "pdfjs-dist/legacy/build/pdf.worker.min.mjs"
import { borrow } from "@trustytoolkit/pdf/reader/lending"

import { serve } from "./assets.ts"
import { added, lent, lost } from "./parser.ts"

addEventListener("message", ({ data, ports: [port] }: MessageEvent) => {
  if (data !== lent || port === undefined) return
  const library = borrow(port)
  serve(globalThis, library, () => postMessage(lost))
  addEventListener("message", (event: MessageEvent) => {
    if (event.data === added) library.start()
  })
})
