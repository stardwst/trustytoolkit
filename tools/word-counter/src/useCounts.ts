import { latest } from "@trustytoolkit/utils/latest"
import { connect } from "@trustytoolkit/utils/worker"
import { useEffect, useMemo, useState } from "react"

import { nothing, type Counts } from "./count.ts"
import type { Jobs } from "./protocol.ts"

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

type State = { text: string; counts: Counts; failed: boolean }

/** Counts a text off the main thread. While a long one is counted, the last numbers stay. */
export const useCounts = (text: string, locale: string) => {
  const [state, setState] = useState<State>({ text: "", counts: nothing, failed: false })

  const client = useMemo(() => connect<Jobs>(start), [])
  const count = useMemo(
    () =>
      latest(
        async (input: string) => ({
          text: input,
          counts: await client.run("count", { text: input, locale }),
        }),
        {
          done: (result) => setState({ ...result, failed: false }),
          failed: () => setState((last) => ({ ...last, failed: true })),
        },
      ),
    [client, locale],
  )

  // Also the empty text at the start. So the worker loads with the page, whatever is typed and when.
  useEffect(() => count(text), [count, text])
  useEffect(() => client.stop, [client])

  return {
    counts: state.counts,
    counting: state.text !== text && !state.failed,
    failed: state.failed,
    retry: () => count(text),
  }
}
