import { makeZip } from "client-zip"

import { pageName } from "./names.ts"
import { Unloaded } from "./parser.ts"
import { check, convert, Undrawable, type Picture } from "./pdf.ts"
import type { Job, Message, Request, Response } from "./protocol.ts"
import type { Format } from "./settings.ts"

const reply = (message: Message) => postMessage(message)

const failure = (id: number, error: unknown): Response => {
  if (error instanceof Unloaded) return { id, type: "unloaded" }
  return { id, type: "failed", ...(error instanceof Undrawable && { page: error.page }) }
}

const zip = (file: File, pictures: Picture[], format: Format): Promise<Blob> => {
  const entries = pictures.map(({ image }, index) => ({
    name: pageName(file.name, { page: index + 1, count: pictures.length, format }),
    input: image,
    size: image.size,
    lastModified: new Date(),
  }))
  return new globalThis.Response(makeZip(entries), {
    headers: { "Content-Type": "application/zip" },
  }).blob()
}

const run = async (id: number, job: Job): Promise<Response> => {
  if (job.type === "check") return { id, type: "checked", check: await check(job.file) }
  const { file, format, settings } = job
  const pictures = await convert(file, { format, settings }, (share) =>
    reply({ id, type: "progress", share }),
  )
  const several = pictures.length > 1
  const result = { pictures, ...(several && { zip: await zip(file, pictures, format) }) }
  return { id, type: "converted", result }
}

// One job after another, so that only one page at a time takes up memory.
let last: Promise<void> = Promise.resolve()

addEventListener("message", ({ data: { id, job } }: MessageEvent<Request>) => {
  last = last
    .then(() => run(id, job))
    .catch((error: unknown) => failure(id, error))
    .then(reply)
})

reply({ type: "ready" })
