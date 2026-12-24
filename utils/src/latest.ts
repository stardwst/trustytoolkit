type Handlers<Output> = { done: (output: Output) => void; failed: (error: unknown) => void }

/**
 * Works on one input at a time, and then on the newest. What a person typed in between is skipped,
 * so that the work never falls behind them.
 */
export const latest = <Input, Output>(
  work: (input: Input) => Promise<Output>,
  { done, failed }: Handlers<Output>,
): ((input: Input) => void) => {
  let waiting: { input: Input } | undefined
  let working = false

  const next = (): void => {
    working = waiting !== undefined
    if (waiting === undefined) return
    const { input } = waiting
    waiting = undefined
    void work(input).then(done, failed).then(next)
  }

  return (input) => {
    waiting = { input }
    if (!working) next()
  }
}
