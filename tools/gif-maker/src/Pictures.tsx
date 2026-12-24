import { Field, Input } from "@trustytoolkit/design-system/field"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { dimensions } from "@trustytoolkit/image/words"
import { format } from "@trustytoolkit/utils/i18n"
import { memo } from "react"

import { longest, shortest, timeOf } from "./settings.ts"
import type { State } from "./state.ts"
import type { Messages } from "./tool.ts"

type Props = Pick<State, "files" | "known" | "refusals" | "heic" | "times"> & {
  locale: string
  messages: Messages
  /** For pictures without a time of their own. Without it, they all show for the same time. */
  time: string | undefined
  onList: (files: File[]) => void
  onReject: (files: File[]) => void
  onTime: (file: File, time: string) => void
}

const accepted = {
  "image/jpeg": [".jpg", ".jpeg", ".jfif"],
  "image/png": [".png"],
  "image/webp": [".webp"],
}

const formats = { none: "format", some: "formatOrHeic", all: "heic" } as const

/**
 * The list of pictures. It is only drawn again when something in it changes, as that takes long for
 * hundreds of them, and the page changes with every step of the work.
 */
export const Pictures = memo((props: Props) => {
  const { locale, messages, files, known, refusals, heic, times, time } = props
  const { onList, onReject, onTime } = props

  const detail = (file: File) => {
    const picture = known.get(file)
    const { row, rowFor, error } = messages.timing
    const own = time === undefined ? undefined : (times.get(file) ?? time)
    return (
      <>
        {/* The line is there before the size is known, so that nothing below it moves. */}
        <p className="text-sm text-muted">
          {picture ? format(messages.now, { dimensions: dimensions(picture) }) : "\u00A0"}
        </p>
        {own !== undefined && (
          <Field
            label={row}
            error={format(error, {
              least: shortest.toLocaleString(locale),
              most: longest.toLocaleString(locale),
            })}
            invalid={timeOf(own) === undefined}
            className="text-sm"
          >
            <Input
              aria-label={format(rowFor, { file: file.name })}
              inputMode="decimal"
              autoComplete="off"
              className="max-w-28"
              value={own}
              onChange={({ target }) => onTime(file, target.value)}
            />
          </Field>
        )}
      </>
    )
  }

  return (
    <FileUpload
      accept={accepted}
      maxFiles={Number.POSITIVE_INFINITY}
      acceptedFiles={files}
      onFileAccept={({ files: next }) => onList(next)}
      onFileReject={({ files: rejected }) => onReject(rejected.map(({ file }) => file))}
      thumbnail={(file) => known.get(file)?.url}
      messages={{
        ...messages.files,
        summary: files.length === 1 ? messages.files.single : messages.files.multiple,
        reasons: {
          FILE_INVALID_TYPE: messages.problems[formats[heic]],
          FILE_EXISTS: messages.files.exists,
        },
      }}
      problems={refusals.map(({ file, problem }) => format(messages.problems[problem], { file }))}
      detail={detail}
    />
  )
})
