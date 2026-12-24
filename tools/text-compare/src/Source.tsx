import { confidential, Field, literal, Textarea } from "@trustytoolkit/design-system/field"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { useReturn, useTyped } from "@trustytoolkit/design-system/typed"
import { directionOf } from "@trustytoolkit/utils/direction"
import { isLong, joinedWith } from "@trustytoolkit/utils/paste"
import { useCallback, useMemo, useState, type ClipboardEvent } from "react"

import type { Side, Which } from "./comparison.ts"
import type { Messages } from "./tool.ts"

/** A file, or a long pasted text that is listed like one. The text stays, as a file can't hold it all. */
type Given = { file: File; text?: string }

/**
 * Every text gets a direction, also an empty one. In Chromium, a text area that gets its first one with
 * thousands of lines in it stands still for seconds.
 */
const wayOf = (text: string): "ltr" | "rtl" => directionOf(text) ?? "ltr"

/** Two text areas take twice as long as one, and Chromium is slow with many lines. */
const mostLines = 5000

/** One of the two texts: what is typed, or a file in its place. */
export const useSource = () => {
  const { area, text, setText, empty } = useTyped()
  const [given, setGiven] = useState<Given>()
  /** Why a file wasn't taken. */
  const [refusal, setRefusal] = useState<string>()

  useReturn(
    useCallback(() => {
      setGiven(undefined)
      setRefusal(undefined)
    }, []),
  )

  const side = useMemo(
    (): Side => (given && given.text === undefined ? given : { text: given?.text ?? text }),
    [given, text],
  )

  const take = useCallback((file: File | undefined) => {
    setGiven(file && { file })
    setRefusal(undefined)
  }, [])

  return {
    area,
    side,
    file: given?.file,
    isEmpty: given === undefined && text === "",
    /** Typed text, for which way it runs. */
    text,
    setText,
    take,
    /** Takes a long text as if it were a file. A text area would keep no other line ends either. */
    takeText: (all: string, name: string) => {
      const plain = all.replace(/\r\n?/g, "\n")
      setGiven({ file: new File([plain], name), text: plain })
      setRefusal(undefined)
    },
    refusal,
    setRefusal,
    clear: useCallback(() => {
      empty()
      take(undefined)
    }, [empty, take]),
  }
}

export type Source = ReturnType<typeof useSource>

type Props = {
  which: Which
  source: Source
  problem: string | undefined
  /** The largest file, in bytes, and what the page says of a larger one. */
  limit: { size: number; message: string }
  messages: Messages
}

export const SourceField = ({ which, source, problem, limit, messages }: Props) => {
  const { area, text, setText, file, take, takeText, refusal, setRefusal } = source

  const paste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const all = joinedWith(event.currentTarget, event.clipboardData.getData("text/plain"))
    if (!isLong(all, mostLines)) return
    event.preventDefault()
    takeText(all, messages.pasted)
  }

  return (
    <div data-side={which} className="flex min-w-0 flex-col gap-1">
      {/* It stays there below a file, so that the text is back when the file is taken away. */}
      <Field label={messages[which]} className={file && "hidden"}>
        {/* React doesn't hold the text, as it would write all of it back with every letter. */}
        <Textarea
          {...confidential}
          {...literal}
          ref={area}
          dir={wayOf(text)}
          placeholder={messages.placeholder}
          className="h-[clamp(8rem,26svh,16rem)] font-mono text-sm"
          onPaste={paste}
          onChange={({ target }) => {
            setText(target.value)
            setRefusal(undefined)
          }}
        />
      </Field>
      {file && <p className="font-medium">{messages[which]}</p>}
      <FileUpload
        isQuiet
        maxFiles={1}
        maxFileSize={limit.size}
        // The page takes files that are dropped anywhere on it.
        allowDrop={false}
        acceptedFiles={file === undefined ? [] : [file]}
        onFileAccept={({ files }) => take(files.at(-1))}
        messages={{
          ...messages.files,
          label: messages.files.label[which],
          reasons: { FILE_TOO_LARGE: limit.message },
        }}
        problems={[problem, refusal].filter((one) => one !== undefined)}
      />
    </div>
  )
}
