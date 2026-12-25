import { Button } from "@trustytoolkit/design-system/button"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { LinkedText } from "@trustytoolkit/design-system/linked-text"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Progress } from "@trustytoolkit/design-system/progress"
import { Select } from "@trustytoolkit/design-system/select"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { rename } from "@trustytoolkit/image/names"
import { dimensions } from "@trustytoolkit/image/words"
import { format, localePath } from "@trustytoolkit/utils/i18n"
import { fileSize } from "@trustytoolkit/utils/size"
import { connect, Unloaded, type Client } from "@trustytoolkit/utils/worker"
import { useEffect, useId, useMemo, useReducer, useRef } from "react"

import type { Area } from "./frame.ts"
import { Frame } from "./Frame.tsx"
import type { Jobs } from "./jobs.ts"
import { Sides } from "./Sides.tsx"
import {
  initial,
  proportions,
  reduce,
  type Action,
  type Outcome,
  type Proportions,
  unclear,
} from "./state.ts"
import type { Messages } from "./tool.ts"

type Props = { locale: string; messages: Messages }

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

const names = Object.keys(proportions) as Proportions[]

export const CropImage = ({ locale, messages }: Props) => {
  const [state, dispatch] = useReducer(reduce, initial)
  const { file, picture, next, stalled, refusal, area, drafts, outcome } = state
  /** The first one is listed while it is being looked at. Later ones wait for the answer. */
  const listed = file ?? next
  const active = listed !== undefined
  const opening = next !== undefined && !stalled
  const working = outcome.step === "working"
  const wrong = unclear(state)
  const chosen = proportions[state.proportions]
  const client = useRef<Client<Jobs>>(null)
  /** The latest cropping. One that a change has ended finds another here, or none. */
  const current = useRef<symbol>(null)
  const status = useId()
  const cropButton = useRef<HTMLButtonElement>(null)
  const downloadLink = useRef<HTMLAnchorElement>(null)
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

  // The button is off while it works, and a button that is off loses the focus. Browsers only take it
  // when they draw the page again, which can be after a small picture is cropped.
  useEffect(() => {
    const { activeElement, body } = document
    if (activeElement !== body && activeElement !== cropButton.current) return
    if (outcome.step === "done") downloadLink.current?.focus()
    if (outcome.step === "failed") cropButton.current?.focus()
  }, [outcome])

  /** For everything that makes a result outdated. */
  const change = (action: Action) => {
    current.current = null
    if (working) work().stop()
    dispatch(action)
  }

  const look = async (added: File) => {
    try {
      dispatch({ type: "opened", file: added, answer: await work().run("open", added) })
    } catch (error) {
      if (error instanceof Unloaded) dispatch({ type: "stalled", file: added })
      else dispatch({ type: "opened", file: added, answer: { problem: "unread" } })
    }
  }

  const pick = async (added: File | undefined) => {
    if (added === listed) return
    if (opening) work().stop()
    change({ type: "picked", file: added })
    if (added !== undefined) await look(added)
  }

  const retry = async () => {
    if (next === undefined) return
    dispatch({ type: "retried" })
    await look(next)
  }

  const make = async (source: File, part: Area): Promise<Outcome> => {
    try {
      const made = await work().run("crop", { file: source, area: part })
      if ("failed" in made) {
        // What ran out of memory can't be used again, so the next try gets a new worker.
        work().stop()
        return { step: "failed", reason: made.failed }
      }
      const { blob, width, height, quality, dimmed, renewed, veiled, format: type } = made
      const name = rename(source.name, "cropped", type)
      const url = URL.createObjectURL(blob)
      return {
        step: "done",
        result: { url, bytes: blob.size, name, quality, dimmed, renewed, veiled, width, height },
      }
    } catch (error) {
      return { step: "failed", reason: error instanceof Unloaded ? "load" : "device" }
    }
  }

  const crop = async () => {
    if (file === undefined || working) return
    const run = Symbol("run")
    current.current = run
    dispatch({ type: "went", outcome: { step: "working" } })
    const made = await make(file, area)
    if (current.current === run) dispatch({ type: "went", outcome: made })
    else if (made.step === "done") URL.revokeObjectURL(made.result.url)
  }

  // The line is there before the size is known, so that nothing below it moves.
  const detail = () => (
    <p className="text-sm text-muted">
      {picture ? format(messages.now, { dimensions: dimensions(picture) }) : "\u00A0"}
    </p>
  )

  const news = () => {
    if (opening) return messages.opening
    if (stalled) return messages.unloaded
    if (outcome.step === "failed") return messages.failures[outcome.reason]
    if (outcome.step !== "done") return ""
    const { result } = outcome
    const { bytes, quality, dimmed, renewed } = result
    return [
      format(messages.done, { dimensions: dimensions(result), size: fileSize(bytes, locale) }),
      ...(renewed ? [messages.renewed] : []),
      ...(quality === undefined ? [] : [format(messages.quality, { quality })]),
      ...(file && bytes > file.size ? [messages.larger] : []),
      ...(dimmed ? [messages.dimmed] : []),
    ].join(" ")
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
          acceptedFiles={listed ? [listed] : []}
          onFileAccept={({ files: [added] }) => void pick(added)}
          onFileReject={({ files: [first] }) =>
            first && dispatch({ type: "rejected", file: first.file })
          }
          messages={{
            ...messages.files,
            reasons: {
              FILE_INVALID_TYPE: messages.problems[state.heic ? "heic" : "format"],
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
              onChange={(moved) => change({ type: "framed", area: moved })}
            />
            <Select
              label={messages.proportions.label}
              items={items}
              value={[state.proportions]}
              onValueChange={({ value: [value] }) => {
                const wanted = names.find((name) => name === value)
                if (wanted) change({ type: "shaped", proportions: wanted })
              }}
            />
            <Sides
              messages={messages.sides}
              picture={picture}
              proportions={chosen}
              area={area}
              drafts={drafts}
              unclear={wrong}
              onType={(side, text) => change({ type: "typed", side, text })}
              onLeave={() => dispatch({ type: "left" })}
            />
            <Notices
              messages={[
                ...(picture.lossy ? [messages.lossy] : []),
                ...(picture.rich ? [messages.rich] : []),
                ...(picture.adjusted ? [messages.adjusted] : []),
              ]}
            >
              {outcome.step === "done" && outcome.result.veiled && (
                <LinkedText
                  message={messages.veiled}
                  values={{}}
                  href={[localePath(locale, "webp-to-png")]}
                  newTab={messages.newTab}
                />
              )}
            </Notices>
          </>
        )}
        {active && (
          <Actions>
            {stalled && <Button onClick={retry}>{messages.retry}</Button>}
            <Button
              ref={cropButton}
              variant={outcome.step === "done" || stalled ? "outline" : "solid"}
              onClick={crop}
              disabled={
                picture === undefined || opening || working || Object.keys(wrong).length > 0
              }
              aria-describedby={status}
            >
              {messages.crop}
            </Button>
            {outcome.step === "done" && (
              <Button asChild>
                <a ref={downloadLink} href={outcome.result.url} download={outcome.result.name}>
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
