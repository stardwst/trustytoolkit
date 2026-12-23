import { Button } from "@trustytoolkit/design-system/button"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Progress } from "@trustytoolkit/design-system/progress"
import { Workspace } from "@trustytoolkit/design-system/workspace"
import { format } from "@trustytoolkit/utils/i18n"
import { useEffect, useId, useReducer, useRef } from "react"

import { createClient, type Client } from "./client.ts"
import { canMerge, initial, isChecking, lossesOf, reduce, type Outcome } from "./state.ts"
import type { Messages } from "./tool.ts"

type Props = { locale: string; messages: Messages }

export const MergePdf = ({ locale, messages }: Props) => {
  const [state, dispatch] = useReducer(reduce, initial)
  const { files, refusals, outcome } = state
  const active = files.length > 0
  const client = useRef<Client>(null)
  const hint = useId()

  const work = (): Client => {
    client.current ??= createClient()
    return client.current
  }

  useEffect(() => () => client.current?.stop(), [])

  const url = outcome.step === "done" ? outcome.url : undefined
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])

  const list = (next: File[]) => {
    if (outcome.step === "merging") work().stop()
    dispatch({ type: "listed", files: next })
    next
      .filter((file) => !files.includes(file))
      .forEach(async (file) => {
        const check = await work()
          .check(file)
          .catch(() => ({ problem: "unread" as const }))
        dispatch({ type: "checked", file, check })
      })
  }

  const merge = async () => {
    if (outcome.step === "merging") return
    dispatch({ type: "started" })
    const result = await work()
      .merge(files, (share) => dispatch({ type: "went", outcome: { step: "merging", share } }))
      .then((blob): Outcome => ({ step: "done", url: URL.createObjectURL(blob) }))
      .catch((): Outcome => ({ step: "failed" }))
    dispatch({ type: "went", outcome: result })
  }

  const status = () => {
    if (isChecking(state)) return messages.checking
    if (files.length === 1) return messages.few
    if (outcome.step === "done") return messages.done
    if (outcome.step === "failed") return messages.failed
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
        <output className="flex flex-col gap-2 empty:hidden">
          {lossesOf(state).map((loss) => (
            <span key={loss} className="border-l-2 border-accent pl-3 text-muted">
              {messages.losses[loss]}
            </span>
          ))}
        </output>
        {active && (
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Button
              variant={outcome.step === "done" ? "outline" : "solid"}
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
          </div>
        )}
        <output id={hint} className="text-center text-muted empty:hidden">
          {status()}
        </output>
        {outcome.step === "merging" && (
          <Progress label={messages.merging} value={Math.round(outcome.share * 100)} />
        )}
      </Workspace>
    </LocaleProvider>
  )
}
