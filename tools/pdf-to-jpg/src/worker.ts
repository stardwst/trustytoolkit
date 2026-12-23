import { makeZip } from "client-zip"

import { pageName } from "./names.ts"
import { check, convert, type Picture } from "./pdf.ts"
import type { Job, Request, Response } from "./protocol.ts"

const reply = (response: Response) => postMessage(response)

const zip = (file: File, pictures: Picture[]): Promise<Blob> => {
  const entries = pictures.map(({ image }, index) => ({
    name: pageName(file.name, index + 1, pictures.length),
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
  const pictures = await convert(job.file, job.quality, (share) =>
    reply({ id, type: "progress", share }),
  )
  const several = pictures.length > 1
  const result = { pictures, ...(several && { zip: await zip(job.file, pictures) }) }
  return { id, type: "converted", result }
}

// One job after another, so that only one page at a time takes up memory.
let last: Promise<void> = Promise.resolve()

addEventListener("message", ({ data: { id, job } }: MessageEvent<Request>) => {
  last = last
    .then(() => run(id, job))
    .catch((): Response => ({ id, type: "failed" }))
    .then(reply)
})
