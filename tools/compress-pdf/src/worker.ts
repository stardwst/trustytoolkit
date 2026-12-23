import { compress } from "./compress.ts"
import { check, Unusable } from "./document.ts"
import type { Answer, Job, Request, Response } from "./protocol.ts"

const reply = (response: Response) => postMessage(response)

const read = async (file: File): Promise<Uint8Array | undefined> => {
  try {
    return new Uint8Array(await file.arrayBuffer())
  } catch {
    return undefined
  }
}

const run = async (id: number, job: Job): Promise<Answer> => {
  const bytes = await read(job.file)
  if (bytes === undefined) return { type: "refused", problem: "unread" }
  if (job.type === "check") return { type: "checked", check: check(bytes) }
  const result = await compress(bytes, job.strength, (share) =>
    reply({ id, type: "progress", share }),
  )
  if (result === undefined) return { type: "same" }
  return { type: "compressed", blob: new Blob([result], { type: "application/pdf" }) }
}

const refuse = (error: unknown): Answer =>
  error instanceof Unusable ? { type: "refused", problem: error.problem } : { type: "failed" }

// One job after another, so that only one file at a time takes up memory.
let last: Promise<void> = Promise.resolve()

addEventListener("message", ({ data: { id, job } }: MessageEvent<Request>) => {
  last = last
    .then(() => run(id, job))
    .catch(refuse)
    .then((answer) => reply({ id, ...answer }))
})

reply({ type: "ready" })
