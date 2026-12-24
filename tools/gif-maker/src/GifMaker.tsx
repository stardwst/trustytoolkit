import { Button } from "@trustytoolkit/design-system/button"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Progress } from "@trustytoolkit/design-system/progress"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { dimensions } from "@trustytoolkit/image/words"
import { format } from "@trustytoolkit/utils/i18n"
import { fileSize } from "@trustytoolkit/utils/size"
import { connect, Unloaded, type Client } from "@trustytoolkit/utils/worker"
import { useCallback, useEffect, useId, useReducer, useRef } from "react"

import type { Jobs, Made } from "./jobs.ts"
import { Appearance, Course } from "./Options.tsx"
import { Pictures } from "./Pictures.tsx"
import { Preview } from "./Preview.tsx"
import {
  arranged,
  effectsOf,
  initial,
  isLooking,
  leader,
  orderOf,
  priceOf,
  reduce,
  type Action,
  type Known,
  type Outcome,
} from "./state.ts"
import type { Messages } from "./tool.ts"
import { useGuess } from "./useGuess.ts"

type Props = { locale: string; messages: Messages }

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

const outcomeOf = (made: Made | { failed: keyof Messages["failures"] | "metadata" }): Outcome => {
  if ("failed" in made) return { step: "failed", reason: made.failed }
  const [url, still] = [URL.createObjectURL(made.gif), URL.createObjectURL(made.still)]
  return { step: "done", result: { url, still, bytes: made.gif.size } }
}

export const GifMaker = ({ locale, messages }: Props) => {
  const [state, dispatch] = useReducer(reduce, initial)
  const { files, known, refusals, stalled, settings, outcome } = state
  const active = files.length > 0
  const working = outcome.step === "working"
  const result = outcome.step === "done" ? outcome.result : undefined
  const first = leader(state)
  const plan = orderOf(state)
  const order = plan && "files" in plan ? plan : undefined
  const lack = plan && "lack" in plan ? plan.lack : undefined
  const effects = effectsOf(state)
  const client = useRef<Client<Jobs>>(null)
  /** Ends the making of the GIF. */
  const making = useRef<AbortController>(null)
  /** What came back about the pictures and isn't on the page yet. */
  const news = useRef<Action[]>([])
  const status = useId()
  const createButton = useRef<HTMLButtonElement>(null)
  const stopButton = useRef<HTMLButtonElement>(null)
  const downloadLink = useRef<HTMLAnchorElement>(null)

  const work = useCallback((): Client<Jobs> => {
    client.current ??= connect<Jobs>(start)
    return client.current
  }, [])

  const { guess, guessing } = useGuess(order, working, work)

  useEffect(() => () => client.current?.stop(), [])
  useEffect(
    () => () => {
      if (result) [result.url, result.still].forEach((url) => URL.revokeObjectURL(url))
    },
    [result],
  )

  // The button that was pressed goes away or is turned off, and the focus would go with it. One that is
  // turned off can still have it for a moment.
  const { step } = outcome
  useEffect(() => {
    const { activeElement, body } = document
    if (activeElement !== body && activeElement !== createButton.current) return
    if (step === "working") stopButton.current?.focus()
    if (step === "done") downloadLink.current?.focus()
    if (step === "failed") createButton.current?.focus()
  }, [step])

  /** For everything that makes the GIF outdated, or the one that is being made. */
  const change = useCallback((action: Action) => {
    making.current?.abort()
    dispatch(action)
  }, [])

  /**
   * Takes news of the pictures together, the longer the list is, as each time it is drawn again takes
   * longer too.
   */
  const tell = useCallback((action: Action, count: number) => {
    news.current.push(action)
    if (news.current.length > 1) return
    setTimeout(() => news.current.splice(0).forEach(dispatch), Math.min(300, count))
  }, [])

  const look = useCallback(
    async (file: File, count: number) => {
      try {
        const answer = await work().run("look", file)
        if ("problem" in answer) {
          tell({ type: "looked", file, answer }, count)
          return
        }
        const { thumbnail, ...rest } = answer
        const picture: Known = { ...rest, url: URL.createObjectURL(thumbnail) }
        tell({ type: "looked", file, answer: picture }, count)
      } catch (error) {
        if (error instanceof Unloaded) tell({ type: "stalled", file }, count)
        else tell({ type: "looked", file, answer: { problem: "unread" } }, count)
      }
    },
    [work, tell],
  )

  const list = useCallback(
    (given: File[]) => {
      const next = arranged(files, given)
      change({ type: "listed", files: next })
      files
        .filter((file) => !next.includes(file))
        .forEach((file) => URL.revokeObjectURL(known.get(file)?.url ?? ""))
      const added = next.filter((file) => !files.includes(file))
      // Once more are added, those that couldn't be looked at get another try too.
      const again = stalled && added.length > 0
      next
        .filter((file) => (again ? !known.has(file) : added.includes(file)))
        .forEach((file) => look(file, next.length))
    },
    [files, known, stalled, change, look],
  )

  const reject = useCallback(
    (rejected: File[]) => dispatch({ type: "rejected", files: rejected }),
    [],
  )
  const retime = useCallback(
    (file: File, time: string) => change({ type: "timed", file, time }),
    [change],
  )

  const retry = () => {
    dispatch({ type: "retried" })
    files.filter((file) => !known.has(file)).forEach((file) => look(file, files.length))
  }

  const make = async () => {
    if (order === undefined || working) return
    dispatch({ type: "started" })
    const control = new AbortController()
    making.current = control
    // There can be a thousand steps, and the page only shows whole percents.
    let last = 0
    const report = (share: number) => {
      const percent = Math.round(share * 100)
      if (percent === last) return
      last = percent
      dispatch({ type: "went", outcome: { step: "working", share } })
    }
    const went = await work()
      .run("make", order, report, control.signal)
      .then(outcomeOf)
      .catch((error: unknown): Outcome => ({
        step: "failed",
        reason: error instanceof Unloaded ? "load" : "device",
      }))
    if (control.signal.aborted) return
    // What ran out of memory can't be used again, so the next try gets a new worker.
    if (went.step === "failed") work().stop()
    dispatch({ type: "went", outcome: went })
  }

  const stop = () => {
    change({ type: "stopped" })
    requestAnimationFrame(() => createButton.current?.focus())
  }

  const price = () => {
    if (guess === undefined) return undefined
    const percent = priceOf(guess)
    if (percent === 0) return messages.mixed.none
    const share = new Intl.NumberFormat(locale, { style: "percent" }).format(
      Math.abs(percent) / 100,
    )
    return format(percent > 0 ? messages.mixed.larger : messages.mixed.smaller, { percent: share })
  }

  const message = () => {
    if (isLooking(state)) return messages.looking
    if (stalled) return messages.unloaded
    if (lack === "pictures") return messages.few
    if (typeof lack === "object") {
      return format(messages.limit, { count: files.length, dimensions: dimensions(lack.limit) })
    }
    if (outcome.step === "failed") {
      const { reason } = outcome
      return messages.failures[reason === "metadata" ? "device" : reason]
    }
    if (order === undefined || working) return ""
    if (result) {
      const size = fileSize(result.bytes, locale)
      return format(messages.done, { size, dimensions: dimensions(order.size) })
    }
    if (guessing) return messages.guessing
    if (guess === undefined) return ""
    const seconds = order.times.reduce((sum, time) => sum + time, 0) / 100
    return format(guess.exact ? messages.guess : messages.rough, {
      size: fileSize(settings.mixed ? guess.mixed : guess.plain, locale),
      seconds: seconds.toLocaleString(locale),
    })
  }

  return (
    <LocaleProvider locale={locale}>
      <Workspace active={active}>
        <Pictures
          locale={locale}
          messages={messages}
          files={files}
          known={known}
          refusals={refusals}
          heic={state.heic}
          times={state.times}
          time={settings.timing === "own" ? settings.time : undefined}
          onList={list}
          onReject={reject}
          onTime={retime}
        />
        {first && (
          <>
            <Course
              locale={locale}
              messages={messages}
              settings={settings}
              onChange={(changed) => change({ type: "set", settings: changed })}
            />
            <Appearance
              locale={locale}
              messages={messages}
              settings={settings}
              first={first}
              effects={effects}
              price={price()}
              onChange={(changed) => change({ type: "set", settings: changed })}
            />
            <Notices
              messages={[
                ...(effects.enlarged ? [messages.enlarged] : []),
                ...(effects.adjusted ? [messages.adjusted] : []),
              ]}
            />
          </>
        )}
        {active && (
          <Actions>
            {stalled && <Button onClick={retry}>{messages.retry}</Button>}
            <Button
              ref={createButton}
              variant={result || stalled ? "outline" : "solid"}
              onClick={make}
              disabled={order === undefined || working || result !== undefined}
              aria-describedby={status}
            >
              {messages.make}
            </Button>
            {working && (
              <Button ref={stopButton} variant="outline" onClick={stop}>
                {messages.stop}
              </Button>
            )}
            {result && (
              <Button asChild>
                <a ref={downloadLink} href={result.url} download="animation.gif">
                  {messages.download}
                </a>
              </Button>
            )}
          </Actions>
        )}
        <Status id={status}>{message()}</Status>
        {working && <Progress label={messages.making} value={Math.round(outcome.share * 100)} />}
        {result && (
          <Preview
            key={result.url}
            messages={messages}
            url={result.url}
            still={result.still}
            clear={settings.background === "clear"}
          />
        )}
      </Workspace>
    </LocaleProvider>
  )
}
