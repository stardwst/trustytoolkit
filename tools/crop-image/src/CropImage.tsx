import { Button } from "@trustytoolkit/design-system/button"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Progress } from "@trustytoolkit/design-system/progress"
import { Select } from "@trustytoolkit/design-system/select"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { rename } from "@trustytoolkit/image/names"
import { dimensions } from "@trustytoolkit/image/words"
import { format } from "@trustytoolkit/utils/i18n"
import { fileSize } from "@trustytoolkit/utils/size"
import { connect, Unloaded, type Client } from "@trustytoolkit/utils/worker"
import { useEffect, useId, useMemo, useReducer, useRef } from "react"

import type { Area } from "./frame.ts"
import { Frame } from "./Frame.tsx"
import type { Jobs } from "./jobs.ts"
import { Sides } from "./Sides.tsx"
import {
  initial,
  isUnclear,
  proportions,
  reduce,
  type Action,
  type Outcome,
  type Proportions,
} from "./state.ts"
import type { Messages } from "./tool.ts"

type Props = { locale: string; messages: Messages }

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

const names = Object.keys(proportions) as Proportions[]

export const CropImage = ({ locale, messages }: Props) => {
  const [state, dispatch] = useReducer(reduce, initial)
  const { file, picture, stalled, refusal, area, draft, outcome } = state
  const active = file !== undefined
  const opening = active && picture === undefined && !stalled
  const working = outcome.step === "working"
  const unclear = isUnclear(state)
  const chosen = proportions[state.proportions]
  const client = useRef<Client<Jobs>>(null)
  /** The latest cropping. One that a change has ended finds another here, or none. */
  const current = useRef<symbol>(null)
  const status = useId()
  const items = useMemo(
    () => names.map((value) => ({ value, label: messages.proportions.items[value] })),
    [messages],
  )

  const work = (): Client<Jobs> => {
    client.current ??= connect<Jobs>(start)
    return client.current
  }

  useEffect(() => () => client.current?.stop(), [])
  useEffect(() => () => picture?.preview.close(), [picture])
  useEffect(
    () => () => {
      if (outcome.step === "done") URL.revokeObjectURL(outcome.result.url)
    },
    [outcome],
  )

  /** For everything that makes a result outdated. */
  const change = (action: Action) => {
    current.current = null
    if (working || opening) work().stop()
    dispatch(action)
  }

  const look = async (next: File) => {
    try {
      dispatch({ type: "opened", file: next, answer: await work().run("open", next) })
    } catch (error) {
      if (error instanceof Unloaded) dispatch({ type: "stalled", file: next })
      else dispatch({ type: "opened", file: next, answer: { problem: "unread" } })
    }
  }

  const pick = async (next: File | undefined) => {
    if (next === file) return
    change({ type: "picked", file: next })
    if (next !== undefined) await look(next)
  }

  const retry = async () => {
    if (file === undefined) return
    dispatch({ type: "retried" })
    await look(file)
  }

  const make = async (source: File, part: Area): Promise<Outcome> => {
    try {
      const made = await work().run("crop", { file: source, area: part })
      if ("failed" in made) {
        // What ran out of memory can't be used again, so the next try gets a new worker.
        work().stop()
        return { step: "failed", reason: made.failed }
      }
      const { blob, width, height, format: type } = made
      const name = rename(source.name, "cropped", type)
      const url = URL.createObjectURL(blob)
      return { step: "done", result: { url, bytes: blob.size, name, width, height } }
    } catch (error) {
      return { step: "failed", reason: error instanceof Unloaded ? "load" : "device" }
    }
  }

  const crop = async () => {
    if (file === undefined || working) return
    const run = Symbol("run")
    current.current = run
    dispatch({ type: "went", outcome: { step: "working" } })
    const next = await make(file, area)
    if (current.current === run) dispatch({ type: "went", outcome: next })
    else if (next.step === "done") URL.revokeObjectURL(next.result.url)
  }

  const detail = () =>
    picture && (
      <p className="text-sm text-muted">
        {format(messages.now, { dimensions: dimensions(picture) })}
      </p>
    )

  const news = () => {
    if (opening) return messages.opening
    if (stalled) return messages.unloaded
    if (outcome.step === "failed") return messages.failures[outcome.reason]
    if (outcome.step !== "done") return ""
    const { result } = outcome
    return format(messages.done, {
      dimensions: dimensions(result),
      size: fileSize(result.bytes, locale),
    })
  }

  return (
    <LocaleProvider locale={locale}>
      <Workspace active={active}>
        <FileUpload
          accept={{
            "image/jpeg": [".jpg", ".jpeg", ".jfif"],
            "image/png": [".png"],
            "image/webp": [".webp"],
          }}
          maxFiles={1}
          acceptedFiles={file ? [file] : []}
          onFileAccept={({ files: [next] }) => void pick(next)}
          messages={{
            ...messages.files,
            reasons: {
              FILE_INVALID_TYPE: messages.problems.format,
              TOO_MANY_FILES: messages.files.many,
            },
          }}
          problems={refusal && [format(messages.problems[refusal.problem], { file: refusal.file })]}
          detail={detail}
        />
        {file && picture && (
          <>
            <Frame
              messages={messages.frame}
              name={file.name}
              picture={picture}
              preview={picture.preview}
              area={area}
              proportions={chosen}
              onChange={(next) => change({ type: "framed", area: next })}
            />
            <Select
              label={messages.proportions.label}
              items={items}
              value={[state.proportions]}
              onValueChange={({ value: [value] }) => {
                const next = names.find((name) => name === value)
                if (next) change({ type: "shaped", proportions: next })
              }}
            />
            <Sides
              messages={messages.sides}
              picture={picture}
              proportions={chosen}
              area={area}
              draft={draft}
              unclear={unclear}
              onType={(side, text) => change({ type: "typed", side, text })}
              onLeave={() => dispatch({ type: "left" })}
            />
            <Notices messages={picture.lossy ? [messages.lossy] : []} />
          </>
        )}
        {active && (
          <Actions>
            {stalled && <Button onClick={retry}>{messages.retry}</Button>}
            <Button
              variant={outcome.step === "done" || stalled ? "outline" : "solid"}
              onClick={crop}
              disabled={picture === undefined || working || unclear}
              aria-describedby={status}
            >
              {messages.crop}
            </Button>
            {outcome.step === "done" && (
              <Button asChild>
                <a href={outcome.result.url} download={outcome.result.name}>
                  {messages.download}
                </a>
              </Button>
            )}
          </Actions>
        )}
        <Status id={status}>{news()}</Status>
        {working && <Progress label={messages.cropping} value={null} />}
      </Workspace>
    </LocaleProvider>
  )
}
