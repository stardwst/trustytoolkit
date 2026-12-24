import { Button } from "@trustytoolkit/design-system/button"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Progress } from "@trustytoolkit/design-system/progress"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { format } from "@trustytoolkit/utils/i18n"
import { connect, Unloaded, type Client } from "@trustytoolkit/utils/worker"
import { useEffect, useId, useReducer, useRef } from "react"

import {
  canMerge,
  initial,
  isChecking,
  lossesOf,
  reduce,
  unchecked,
  type Outcome,
} from "./state.ts"
import type { Messages } from "./tool.ts"
import type { Jobs } from "./worker.ts"

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

type Props = { locale: string; messages: Messages }

export const MergePdf = ({ locale, messages }: Props) => {
  const [state, dispatch] = useReducer(reduce, initial)
  const { files, stalled, refusals, outcome } = state
  const active = files.length > 0
  const client = useRef<Client<Jobs>>(null)
  const hint = useId()

  const work = (): Client<Jobs> => {
    client.current ??= connect<Jobs>(start)
    return client.current
  }

  useEffect(() => () => client.current?.stop(), [])

  const url = outcome.step === "done" ? outcome.url : undefined
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])

  const check = async (file: File) => {
    try {
      dispatch({ type: "checked", file, check: await work().run("check", file) })
    } catch (error) {
      if (error instanceof Unloaded) dispatch({ type: "stalled", file })
      else dispatch({ type: "checked", file, check: { problem: "unread" } })
    }
  }

  const list = (next: File[]) => {
    if (outcome.step === "merging") work().stop()
    // Once more are added, those that couldn't be checked get another try too.
    const added = next.filter((file) => !files.includes(file))
    const waiting = stalled && added.length > 0 ? unchecked(state) : []
    dispatch({ type: "listed", files: next })
    ;[...waiting.filter((file) => next.includes(file)), ...added].forEach(check)
  }

  const retry = () => {
    dispatch({ type: "retried" })
    unchecked(state).forEach(check)
  }

  const merge = async () => {
    if (outcome.step === "merging") return
    dispatch({ type: "started" })
    const result = await work()
      .run("merge", files, (share) =>
        dispatch({ type: "went", outcome: { step: "merging", share } }),
      )
      .then((blob): Outcome => ({ step: "done", url: URL.createObjectURL(blob) }))
      .catch((error: unknown): Outcome => ({ step: "failed", unloaded: error instanceof Unloaded }))
    dispatch({ type: "went", outcome: result })
  }

  const status = () => {
    if (isChecking(state)) return messages.checking
    if (stalled) return messages.unloaded
    if (files.length === 1) return messages.few
    if (outcome.step === "done") return messages.done
    if (outcome.step === "failed") return outcome.unloaded ? messages.unloaded : messages.failed
    return ""
  }

  return (
    <LocaleProvider locale={locale}>
      <Workspace active={active}>
        <FileUpload
          accept={{ "application/pdf": [".pdf"] }}
          maxFiles={Number.POSITIVE_INFINITY}
          acceptedFiles={files}
          onFileAccept={({ files: next }) => list(next)}
          messages={{
            ...messages.files,
            summary: files.length === 1 ? messages.files.single : messages.files.multiple,
            reasons: {
              FILE_INVALID_TYPE: messages.problems.format,
              FILE_EXISTS: messages.files.exists,
            },
          }}
          problems={refusals.map(({ file, problem }) =>
            format(messages.problems[problem], { file }),
          )}
        />
        <Notices messages={lossesOf(state).map((loss) => messages.losses[loss])} />
        {active && (
          <Actions>
            {stalled && <Button onClick={retry}>{messages.retry}</Button>}
            <Button
              variant={outcome.step === "done" || stalled ? "outline" : "solid"}
              onClick={merge}
              disabled={!canMerge(state) || outcome.step === "merging"}
              aria-describedby={hint}
            >
              {messages.merge}
            </Button>
            {outcome.step === "done" && (
              <Button asChild>
                <a href={outcome.url} download="merged.pdf">
                  {messages.download}
                </a>
              </Button>
            )}
          </Actions>
        )}
        <Status id={hint}>{status()}</Status>
        {outcome.step === "merging" && (
          <Progress label={messages.merging} value={Math.round(outcome.share * 100)} />
        )}
      </Workspace>
    </LocaleProvider>
  )
}
