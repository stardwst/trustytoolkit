import { Missing, Unknown, type Library, type Read } from "./library.ts"

type Question = { type: "start" } | { type: "read"; id: number; name: string }

type Answer = { id: number } & (
  | { bytes: Uint8Array<ArrayBuffer> }
  | { problem: "unknown" | "missing" | "unsupported" }
)

/** What a worker can do with the library of its page. */
export type Borrowed = Pick<Library, "start" | "read">

const problemOf = (error: unknown) => {
  if (error instanceof Unknown) return "unknown"
  return error instanceof Missing && error.isUnsupported ? "unsupported" : "missing"
}

/** Lets a worker at the other end of `port` read from the page's library, which outlives the worker. */
export const lend = (start: () => void, read: Read, port: MessagePort): void => {
  const answer = async (id: number, name: string) => {
    try {
      const bytes = await read(name)
      port.postMessage({ id, bytes } satisfies Answer, [bytes.buffer])
    } catch (error) {
      port.postMessage({ id, problem: problemOf(error) } satisfies Answer)
    }
  }
  port.addEventListener("message", ({ data }: MessageEvent<Question>) => {
    if (data.type === "start") start()
    else void answer(data.id, data.name)
  })
  port.start()
}

/** The library that a page lends through `port`. */
export const borrow = (port: MessagePort): Borrowed => {
  const waiting = new Map<number, (answer: Answer) => void>()
  let count = 0
  port.addEventListener("message", ({ data }: MessageEvent<Answer>) => {
    waiting.get(data.id)?.(data)
    waiting.delete(data.id)
  })
  port.start()
  const ask = (question: Question) => port.postMessage(question)
  return {
    start: () => ask({ type: "start" }),
    read: (name) =>
      new Promise((resolve, reject) => {
        count += 1
        waiting.set(count, (answer) => {
          if ("bytes" in answer) resolve(answer.bytes)
          else if (answer.problem === "unknown") reject(new Unknown(`There is no ${name}.`))
          else reject(new Missing(answer.problem === "unsupported"))
        })
        ask({ type: "read", id: count, name })
      }),
  }
}
