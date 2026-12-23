// pdf.js reads files in this worker, and listens here by itself.
// oxlint-disable-next-line import/no-unassigned-import
import "pdfjs-dist/legacy/build/pdf.worker.min.mjs"
import { serve } from "./assets.ts"
import { lost } from "./parser.ts"

serve(globalThis, () => postMessage(lost))
