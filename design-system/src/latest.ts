import { latest } from "@trustytoolkit/utils/latest"
import { useEffect, useMemo, useState } from "react"

type State<Input, Output> = { input?: Input; output?: Output; failed: boolean }

/**
 * What `work` makes of the newest input. Until that is there, the last output stays. `work` and
 * `input` have to stay the same between renders, as each new one starts the work again.
 */
export const useLatest = <Input, Output>(work: (input: Input) => Promise<Output>, input: Input) => {
  const [state, setState] = useState<State<Input, Output>>({ failed: false })

  const run = useMemo(
    () =>
      latest(async (next: Input) => ({ input: next, output: await work(next) }), {
        done: (made) => setState({ ...made, failed: false }),
        failed: () => setState({ failed: true }),
      }),
    [work],
  )

  // Also the empty text at the start. So a worker loads with the page, whatever comes and when.
  useEffect(() => run(input), [run, input])

  return {
    output: state.output,
    working: state.input !== input && !state.failed,
    failed: state.failed,
    retry: () => run(input),
  }
}
