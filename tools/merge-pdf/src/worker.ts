import { check, merge } from "./pdf.ts"
import type { Job, Message, Request, Response } from "./protocol.ts"

const reply = (message: Message) => postMessage(message)

const read = async (file: File): Promise<Uint8Array> => new Uint8Array(await file.arrayBuffer())

const run = async (id: number, job: Job): Promise<Response> => {
  if (job.type === "check") {
    return { id, type: "checked", check: await check(await read(job.file)) }
  }
  const bytes = await merge(
    job.files.map((file) => () => read(file)),
    (share) => reply({ id, type: "progress", share }),
  )
  return { id, type: "merged", blob: new Blob([bytes], { type: "application/pdf" }) }
}

// One job after another, so that only one file at a time takes up memory.
let last: Promise<void> = Promise.resolve()

addEventListener("message", ({ data: { id, job } }: MessageEvent<Request>) => {
  last = last
    .then(() => run(id, job))
    .catch((): Response => ({ id, type: "failed" }))
    .then(reply)
})

reply({ type: "ready" })
