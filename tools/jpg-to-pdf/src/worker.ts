import { check, convert } from "./convert.ts"
import type { Job, Message, Request, Response } from "./protocol.ts"

const reply = (message: Message) => postMessage(message)

const run = async (id: number, job: Job): Promise<Response> => {
  if (job.type === "check") return { id, type: "checked", check: await check(job.file) }
  const blob = await convert(job.files, job.settings, (share) =>
    reply({ id, type: "progress", share }),
  )
  return { id, type: "converted", blob }
}

// One job after another, so that only one image at a time takes up memory.
let last: Promise<void> = Promise.resolve()

addEventListener("message", ({ data: { id, job } }: MessageEvent<Request>) => {
  last = last
    .then(() => run(id, job))
    .catch((): Response => ({ id, type: "failed" }))
    .then(reply)
})

reply({ type: "ready" })
