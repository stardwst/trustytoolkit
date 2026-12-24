import { Button } from "@trustytoolkit/design-system/button"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { useSettled } from "@trustytoolkit/design-system/timing"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { dimensions } from "@trustytoolkit/image/words"
import { format } from "@trustytoolkit/utils/i18n"
import { connect, Unloaded, type Client } from "@trustytoolkit/utils/worker"
import { useEffect, useEffectEvent, useReducer, useRef, useState } from "react"

import { codes } from "./color.ts"
import { copy } from "./copy.ts"
import { colorIn, type Jobs } from "./jobs.ts"
import { Palette } from "./Palette.tsx"
import { Picked } from "./Picked.tsx"
import { Picture, Place } from "./Picture.tsx"
import type { Point } from "./point.ts"
import { initial, isUnclear, reduce } from "./state.ts"
import type { Messages } from "./tool.ts"

type Props = { locale: string; messages: Messages }

/** What came of the last copying, and what to say about it. */
type Copying = { text: string; from: "color" | "palette"; said: string | undefined; count: number }

/** How long a button says that it copied, in milliseconds. By then the clipboard may hold something else. */
const brief = 3000

/** How long the mark has to rest until a screen reader says where it is. An arrow may be held down. */
const rest = 500

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

export const ColorPicker = ({ locale, messages }: Props) => {
  const [state, dispatch] = useReducer(reduce, initial)
  const { file, picture, stalled, refusal, heic, point, patch, draft, aloud } = state
  const [copying, setCopying] = useState<Copying>()
  const copied = copying?.said === undefined ? undefined : copying.text
  const failed = copying?.said === undefined ? copying?.from : undefined
  const active = file !== undefined
  const opening = active && picture === undefined && !stalled
  const color = patch && colorIn(patch)
  const there = patch?.left === point.left && patch.top === point.top
  const news =
    aloud && color && there
      ? format(messages.picture.moved, { color: codes.hex(color), ...point })
      : ""
  const spoken = useSettled(news, aloud === "typed" ? undefined : rest)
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

  useEffect(() => {
    // That it failed stays, as the image would jump under the finger.
    if (copying?.said === undefined) return
    const timer = setTimeout(() => setCopying(undefined), brief)
    return () => clearTimeout(timer)
  }, [copying])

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

  const move = (next: Point, isAloud: boolean) =>
    dispatch({ type: "moved", point: next, aloud: isAloud })

  const save = async (text: string, from: Copying["from"], done: string) => {
    const said = (await copy(text)) ? done : undefined
    setCopying((last) => ({ text, from, said, count: (last?.count ?? 0) + 1 }))
  }

  // The line is there before the size is known, so that nothing below it moves.
  const detail = () => (
    <p className="text-sm text-muted">
      {picture ? format(messages.now, { dimensions: dimensions(picture) }) : "\u00A0"}
    </p>
  )

  const status = () => {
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
          onFileReject={({ files: [first] }) =>
            first && dispatch({ type: "rejected", file: first.file })
          }
          messages={{
            ...messages.files,
            reasons: {
              FILE_INVALID_TYPE: messages.problems[heic ? "heic" : "format"],
              TOO_MANY_FILES: messages.files.many,
            },
          }}
          problems={refusal && [format(messages.problems[refusal.problem], { file: refusal.file })]}
          detail={detail}
        />
        {file && picture && patch && color && (
          <>
            {picture.adjusted && <Notices messages={[messages.adjusted]} />}
            <Picked
              messages={messages.color}
              picture={picture}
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
            <output className="sr-only">
              {/* A new element each time, as the same words twice wouldn't be read again. */}
              {copying?.said && <span key={copying.count}>{copying.said}</span>}
            </output>
            <output className="sr-only">{spoken}</output>
          </>
        )}
        {stalled && (
          <Actions>
            <Button onClick={retry}>{messages.retry}</Button>
          </Actions>
        )}
        <Status>{status()}</Status>
      </Workspace>
    </LocaleProvider>
  )
}
