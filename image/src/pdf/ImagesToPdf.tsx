import { Button } from "@trustytoolkit/design-system/button"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Progress } from "@trustytoolkit/design-system/progress"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { isLacking } from "@trustytoolkit/utils/browser"
import { format } from "@trustytoolkit/utils/i18n"
import { connect, Unloaded, type Client } from "@trustytoolkit/utils/worker"
import { useEffect, useId, useReducer, useRef } from "react"

import { About } from "../About.tsx"
import type { Format } from "../inspect.ts"
import { kindsOf, offered, type Known } from "../neighbors.ts"
import { refusal } from "../refusal.tsx"
import type { Settings } from "./layout.ts"
import type { ImagesToPdfMessages } from "./messages.ts"
import { PageSettings } from "./PageSettings.tsx"
import {
  canConvert,
  filesWith,
  initial,
  isChecking,
  nameOf,
  reduce,
  type Checked,
  type Outcome,
} from "./state.ts"
import type { Jobs } from "./worker.ts"

type Props = { locale: string; messages: ImagesToPdfMessages; formats: readonly Format[] }

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

export const ImagesToPdf = ({ locale, messages, formats }: Props) => {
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

  const check = async (file: File, kind: Known | "unread" | undefined) => {
    if (kind === "unread") {
      dispatch({ type: "checked", file, check: { problem: "unread" } })
      return
    }
    if (!formats.some((taken) => taken === kind)) {
      dispatch({ type: "checked", file, check: { problem: "format", found: kind } })
      return
    }
    try {
      const result = await work().run("check", { file, formats })
      const found: Checked =
        "problem" in result
          ? result
          : { ...result, thumbnail: URL.createObjectURL(result.thumbnail) }
      dispatch({ type: "checked", file, check: found })
    } catch (error) {
      if (error instanceof Unloaded) dispatch({ type: "stalled", file })
      else dispatch({ type: "checked", file, check: { problem: "unread" } })
    }
  }

  const checkAll = async (added: File[]) => {
    if (added.length === 0) return
    // For any file, as a missing request would tell the server that it was refused. The check of a file
    // that isn't says when the worker didn't come.
    work()
      .loaded()
      .catch(() => {})
    const kinds = await kindsOf(added)
    added.forEach((file, index) => void check(file, kinds[index]))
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
    void checkAll(next.filter((file) => (waiting ? !thumbnails.has(file) : added.includes(file))))
  }

  const retry = () => {
    dispatch({ type: "retried" })
    void checkAll(files.filter((file) => !thumbnails.has(file)))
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
      .then(({ pdf, renewed, adjusted }): Outcome => ({
        step: "done",
        url: URL.createObjectURL(pdf),
        renewed,
        adjusted,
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

  const afterwards =
    outcome.step === "done"
      ? [
          ...outcome.renewed.map((file) => format(messages.renewed, { file })),
          ...(outcome.adjusted ?? []).map((file) => format(messages.adjusted, { file })),
        ]
      : []

  // A text that doesn't name the file is the same for each, so it is said once.
  const notices = new Set(
    (["clear", "animated", "hdr"] as const).flatMap((notice) => {
      const text = messages.notices?.[notice]
      return text ? filesWith(state, notice).map((file) => format(text, { file })) : []
    }),
  )

  return (
    <LocaleProvider locale={locale}>
      <Workspace active={active}>
        <FileUpload
          offers={offered(formats)}
          maxFiles={Number.POSITIVE_INFINITY}
          acceptedFiles={files}
          onFileAccept={({ files: next }) => list(next)}
          thumbnail={(file) => thumbnails.get(file)}
          messages={{
            ...messages.files,
            summary: files.length === 1 ? messages.files.single : messages.files.multiple,
            reasons: { FILE_EXISTS: messages.files.exists },
          }}
          problems={refusals.map(({ file, problem, found }) =>
            refusal({ file, known: found }, messages.neighbors, messages.problems[problem], locale),
          )}
        />
        {!active && (
          <About about={messages.about} newTab={messages.neighbors.newTab} locale={locale} />
        )}
        {active && (
          <>
            <PageSettings messages={messages} settings={settings} onChange={set} />
            {/* Below the settings, as these come while somebody may be about to press one. */}
            <Notices messages={[...notices, ...afterwards]} />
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
