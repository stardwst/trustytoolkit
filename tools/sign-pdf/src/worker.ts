import { check, sign } from "./pdf.ts"
import type { Job, Message, Request, Response } from "./protocol.ts"

const read = async (file: File): Promise<Uint8Array> => new Uint8Array(await file.arrayBuffer())

const run = async (id: number, job: Job): Promise<Response> => {
  const bytes = await read(job.file)
  if (job.type === "check") return { id, type: "checked", check: await check(bytes) }
  const signed = await sign(bytes, job.drawings)
  return { id, type: "signed", blob: new Blob([signed], { type: "application/pdf" }) }
}

addEventListener("message", async ({ data: { id, job } }: MessageEvent<Request>) => {
  postMessage(await run(id, job).catch((): Response => ({ id, type: "failed" })))
})

postMessage({ type: "ready" } satisfies Message)
