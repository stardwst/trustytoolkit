import { Button } from "@trustytoolkit/design-system/button"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Progress } from "@trustytoolkit/design-system/progress"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { isLacking } from "@trustytoolkit/utils/browser"
import { format } from "@trustytoolkit/utils/i18n"
import { connect, Unloaded, type Client } from "@trustytoolkit/utils/worker"
import { useEffect, useId, useReducer, useRef } from "react"

import type { Settings } from "./layout.ts"
import { PageSettings } from "./PageSettings.tsx"
import {
  canConvert,
  initial,
  isChecking,
  nameOf,
  reduce,
  type Checked,
  type Outcome,
} from "./state.ts"
import type { Messages } from "./tool.ts"
import type { Jobs } from "./worker.ts"

type Props = { locale: string; messages: Messages }

const accepted = {
  "image/jpeg": [".jpg", ".jpeg", ".jfif"],
  "image/png": [".png"],
  "image/webp": [".webp"],
}

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

export const JpgToPdf = ({ locale, messages }: Props) => {
  const [state, dispatch] = useReducer(reduce, initial)
  const { files, thumbnails, refusals, stalled, settings, outcome } = state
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
      const result = await work().run("check", file)
      const found: Checked =
        "problem" in result ? result : { thumbnail: URL.createObjectURL(result.thumbnail) }
      dispatch({ type: "checked", file, check: found })
    } catch (error) {
      if (error instanceof Unloaded) dispatch({ type: "stalled", file })
      else dispatch({ type: "checked", file, check: { problem: "unread" } })
    }
  }

  const interrupt = () => {
    if (outcome.step === "converting") work().stop()
  }

  const list = (next: File[]) => {
    interrupt()
    dispatch({ type: "listed", files: next })
    files
      .filter((file) => !next.includes(file))
      .forEach((file) => URL.revokeObjectURL(thumbnails.get(file) ?? ""))
    const added = next.filter((file) => !files.includes(file))
    // Once more are added, those that couldn't be checked get another try too.
    const waiting = stalled && added.length > 0
    next.filter((file) => (waiting ? !thumbnails.has(file) : added.includes(file))).forEach(check)
  }

  const retry = () => {
    dispatch({ type: "retried" })
    files.filter((file) => !thumbnails.has(file)).forEach(check)
  }

  const set = (changed: Partial<Settings>) => {
    interrupt()
    dispatch({ type: "set", settings: changed })
  }

  const convert = async () => {
    if (outcome.step === "converting") return
    dispatch({ type: "started" })
    const result = await work()
      .run("convert", { files, settings }, (share) =>
        dispatch({ type: "went", outcome: { step: "converting", share } }),
      )
      .then(({ pdf, renewed }): Outcome => ({
        step: "done",
        url: URL.createObjectURL(pdf),
        renewed,
      }))
      .catch((error: unknown): Outcome => ({ step: "failed", unloaded: error instanceof Unloaded }))
    dispatch({ type: "went", outcome: result })
  }

  const status = () => {
    if (isChecking(state)) return messages.checking
    if (stalled) return messages.unloaded
    if (outcome.step === "done") return messages.done
    if (outcome.step === "failed") {
      if (outcome.unloaded) return messages.unloaded
      return isLacking("CompressionStream") ? messages.unsupported : messages.failed
    }
    return ""
  }

  return (
    <LocaleProvider locale={locale}>
      <Workspace active={active}>
        <FileUpload
          accept={accepted}
          maxFiles={Number.POSITIVE_INFINITY}
          acceptedFiles={files}
          onFileAccept={({ files: next }) => list(next)}
          thumbnail={(file) => thumbnails.get(file)}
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
        {active && (
          <>
            <PageSettings messages={messages} settings={settings} onChange={set} />
            <Notices
              messages={
                outcome.step === "done"
                  ? outcome.renewed.map((file) => format(messages.renewed, { file }))
                  : []
              }
            />
            <Actions>
              {stalled && <Button onClick={retry}>{messages.retry}</Button>}
              <Button
                variant={outcome.step === "done" || stalled ? "outline" : "solid"}
                onClick={convert}
                disabled={!canConvert(state) || outcome.step === "converting"}
                aria-describedby={hint}
              >
                {messages.convert}
              </Button>
              {outcome.step === "done" && (
                <Button asChild>
                  <a href={outcome.url} download={nameOf(files)}>
                    {messages.download}
                  </a>
                </Button>
              )}
            </Actions>
          </>
        )}
        <Status id={hint}>{status()}</Status>
        {outcome.step === "converting" && (
          <Progress label={messages.converting} value={Math.round(outcome.share * 100)} />
        )}
      </Workspace>
    </LocaleProvider>
  )
}
