import { latest } from "@trustytoolkit/utils/latest"
import { connect } from "@trustytoolkit/utils/worker"
import { useEffect, useMemo, useState } from "react"

import type { Input, Result } from "./convert.ts"
import type { Jobs } from "./protocol.ts"

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

type State = { input?: Input; result: Result; failed: boolean }

/** Works off the main thread. Until there is a new result, the last one stays. */
export const useResult = (input: Input) => {
  const [state, setState] = useState<State>({ result: { type: "nothing" }, failed: false })

  const client = useMemo(() => connect<Jobs>(start), [])
  const convert = useMemo(
    () =>
      latest(async (next: Input) => ({ input: next, result: await client.run("convert", next) }), {
        done: (made) => setState({ ...made, failed: false }),
        failed: () => setState({ result: { type: "nothing" }, failed: true }),
      }),
    [client],
  )

  // Also the empty text at the start. So the worker loads with the page, whatever comes and when.
  useEffect(() => convert(input), [convert, input])
  useEffect(() => client.stop, [client])

  return {
    result: state.result,
    working: state.input !== input && !state.failed,
    failed: state.failed,
    retry: () => convert(input),
  }
}
