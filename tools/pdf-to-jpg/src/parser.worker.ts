// pdf.js reads files in this worker, and listens here by itself.
// oxlint-disable-next-line import/no-unassigned-import
import "pdfjs-dist/legacy/build/pdf.worker.min.mjs"
import { serve } from "./assets.ts"
import { broken, lost } from "./parser.ts"

serve(globalThis, { lose: () => postMessage(lost), failed: () => postMessage(broken) })
