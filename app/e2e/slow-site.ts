import { createServer, request, type IncomingMessage, type OutgoingHttpHeaders } from "node:http"
import type { AddressInfo } from "node:net"
import { setTimeout as sleep } from "node:timers/promises"

/** What a server knows of a request: also how much of the file it got rid of. */
export type Seen = {
  path: string
  status: number
  /** Of these, some browsers send one when they had to stop before. */
  range: string | undefined
  condition: string | undefined
  bytes: number
  isComplete: boolean
}

const ask = (url: URL, headers: OutgoingHttpHeaders) =>
  new Promise<IncomingMessage>((resolve, reject) => {
    request(url, { headers }, resolve).on("error", reject).end()
  })

/**
 * Stands between the browser and the site, and sends some files slowly. Playwright could hold them back
 * too, but then the browser keeps nothing, and nobody learns how much was sent.
 */
export const createSlowSite = async (
  site: string,
  isSlow: (path: string) => boolean,
  bytesPerSecond: number,
) => {
  const seen: Seen[] = []
  const step = bytesPerSecond / 20
  const server = createServer(async (question, answer) => {
    const url = new URL(question.url ?? "/", site)
    const { range, "if-none-match": condition } = question.headers
    const note: Seen = {
      path: url.pathname,
      status: 0,
      range,
      condition,
      bytes: 0,
      isComplete: false,
    }
    seen.push(note)
    answer.on("close", () => (note.isComplete = answer.writableFinished))
    const reply = await ask(url, { ...question.headers, host: url.host })
    note.status = reply.statusCode ?? 0
    answer.writeHead(note.status, reply.headers)
    for await (const chunk of reply) {
      const bytes: Buffer = chunk
      for (let at = 0; at < bytes.length && !answer.destroyed; at += step) {
        const part = bytes.subarray(at, at + step)
        answer.write(part)
        note.bytes += part.length
        // Slowness is the point.
        // oxlint-disable-next-line no-await-in-loop
        if (isSlow(url.pathname)) await sleep(1_000 * (part.length / bytesPerSecond))
      }
    }
    answer.end()
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}`,
    seen,
    close: () => {
      server.closeAllConnections()
      server.close()
    },
  }
}
