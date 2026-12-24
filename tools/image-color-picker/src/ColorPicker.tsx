import { Button } from "@trustytoolkit/design-system/button"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Actions, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { dimensions } from "@trustytoolkit/image/words"
import { format } from "@trustytoolkit/utils/i18n"
import { connect, Unloaded, type Client } from "@trustytoolkit/utils/worker"
import { useEffect, useEffectEvent, useReducer, useRef, useState } from "react"

import { codes } from "./color.ts"
import { copy } from "./copy.ts"
import type { Jobs } from "./jobs.ts"
import { Palette } from "./Palette.tsx"
import { Picked } from "./Picked.tsx"
import { Picture, Place } from "./Picture.tsx"
import type { Point } from "./point.ts"
import { colorIn, initial, isUnclear, reduce } from "./state.ts"
import type { Messages } from "./tool.ts"

type Props = { locale: string; messages: Messages }

/** What came of the last copying, and what to say about it. */
type Copying = { text: string; from: "color" | "palette"; said: string | undefined }

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

export const ColorPicker = ({ locale, messages }: Props) => {
  const [state, dispatch] = useReducer(reduce, initial)
  const { file, picture, stalled, refusal, point, patch, draft, aloud } = state
  const [copying, setCopying] = useState<Copying>()
  const copied = copying?.said === undefined ? undefined : copying.text
  const failed = copying?.said === undefined ? copying?.from : undefined
  const active = file !== undefined
  const opening = active && picture === undefined && !stalled
  const color = patch && colorIn(patch)
  const client = useRef<Client<Jobs>>(null)
  /** Where to look next. While the worker is busy, only the latest place counts. */
  const wanted = useRef<{ source: File; next: Point }>(undefined)
  const busy = useRef(false)

  const work = (): Client<Jobs> => {
    client.current ??= connect<Jobs>(start)
    return client.current
  }

  useEffect(() => () => client.current?.stop(), [])
  useEffect(() => () => picture?.preview.close(), [picture])

  const open = async (next: File) => {
    try {
      dispatch({ type: "opened", file: next, answer: await work().run("open", next) })
    } catch (error) {
      if (error instanceof Unloaded) dispatch({ type: "stalled", file: next })
      else dispatch({ type: "opened", file: next, answer: { problem: "unread" } })
    }
  }

  const pick = async (next: File | undefined) => {
    if (next === file) return
    // This also lets go of the picture that the worker holds.
    work().stop()
    wanted.current = undefined
    setCopying(undefined)
    dispatch({ type: "picked", file: next })
    if (next !== undefined) await open(next)
  }

  const retry = async () => {
    if (file === undefined) return
    dispatch({ type: "retried" })
    await open(file)
  }

  const look = async (): Promise<void> => {
    if (wanted.current === undefined || busy.current) return
    const { source, next } = wanted.current
    wanted.current = undefined
    busy.current = true
    try {
      dispatch({ type: "seen", file: source, patch: await work().run("look", next) })
    } catch {
      // Only a lack of memory ends a worker that has opened the picture.
      dispatch({ type: "opened", file: source, answer: { problem: "damaged" } })
    } finally {
      busy.current = false
    }
    await look()
  }

  const follow = useEffectEvent((source: File, next: Point) => {
    wanted.current = { source, next }
    void look()
  })

  useEffect(() => {
    if (file === undefined || patch === undefined) return
    if (patch.left !== point.left || patch.top !== point.top) follow(file, point)
  }, [file, patch, point])

  const move = (next: Point, spoken: boolean) =>
    dispatch({ type: "moved", point: next, aloud: spoken })

  const save = async (text: string, from: Copying["from"], done: string) =>
    setCopying({ text, from, said: (await copy(text)) ? done : undefined })

  const detail = () =>
    picture && (
      <p className="text-sm text-muted">
        {format(messages.now, { dimensions: dimensions(picture) })}
      </p>
    )

  const news = () => {
    if (opening) return messages.opening
    return stalled && messages.unloaded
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
        {file && picture && patch && color && (
          <>
            <Picked
              messages={messages.color}
              patch={patch}
              color={color}
              copied={copied}
              failed={failed === "color"}
              onCopy={(code) => void save(code, "color", format(messages.color.copied, { code }))}
            />
            <Picture
              messages={messages.picture}
              name={file.name}
              picture={picture}
              point={point}
              onMove={move}
            />
            <Place
              messages={messages.picture}
              picture={picture}
              point={point}
              draft={draft}
              unclear={isUnclear(state)}
              onType={(next) => dispatch({ type: "typed", draft: next })}
              onLeave={() => dispatch({ type: "left" })}
            />
            {picture.colors.length > 0 && (
              <Palette
                messages={messages.palette}
                colors={picture.colors}
                onPick={(next) => move(next, true)}
                copied={copied}
                failure={failed === "palette" ? messages.color.failed : undefined}
                onCopy={(all) => void save(all, "palette", messages.palette.copied)}
              />
            )}
            <output className="sr-only">{copying?.said}</output>
            <output className="sr-only">
              {aloud &&
                format(messages.picture.moved, {
                  color: codes.hex(color),
                  left: patch.left,
                  top: patch.top,
                })}
            </output>
          </>
        )}
        {stalled && (
          <Actions>
            <Button onClick={retry}>{messages.retry}</Button>
          </Actions>
        )}
        <Status>{news()}</Status>
      </Workspace>
    </LocaleProvider>
  )
}
