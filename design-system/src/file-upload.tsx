import {
  FileUpload as Ark,
  useFileUploadContext,
  type FileUploadFileError,
} from "@ark-ui/react/file-upload"
import { cn } from "@trustytoolkit/utils/cn"
import { format } from "@trustytoolkit/utils/i18n"
import { ArrowDown, ArrowUp, FileText, FileUp, X } from "lucide-react"
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react"

import { Button } from "./button.tsx"
import { Notice } from "./notice.tsx"

export type OrderMessages = {
  /** Names the button for screen readers: `Move {file} up`. */
  up: string
  down: string
  /** Read out after a move: `{file} is now number {position} of {count}`. */
  moved: string
}

export type FileUploadMessages = {
  label: string
  /** Inside the area that files are dropped on or picked from. */
  prompt: string
  remove: string
  /** Names the remove button for screen readers: `Remove {file}`. */
  removeFile: string
  /** Shown for a file that `accept`, `maxFiles` or `maxFileSize` turned away: `{file} can't be used`. */
  rejected: string
  /** Says more than `rejected` where the reason is known: `{file} is already in the list`. */
  reasons?: Partial<Record<FileUploadFileError, string>>
  /** Given when the files' order matters. Lets people change it. */
  order?: OrderMessages
}

export type FileUploadProps = Omit<Ark.RootProps, "children" | "translations"> & {
  messages: FileUploadMessages
  /** What turned out to be wrong with files after they were picked, in full sentences. */
  problems?: string[]
}

/** A held key would go on to press whatever gets focus next. */
const ignoreHeld = (event: KeyboardEvent) => {
  if (!event.repeat || (event.key !== "Enter" && event.key !== " ")) return
  event.preventDefault()
  event.stopPropagation()
}

const keyOf = (file: File) => `${file.name}-${file.size}-${file.lastModified}`

type Step = -1 | 1

const swap = (files: File[], index: number, step: Step): File[] => {
  const file = files[index]
  const other = files[index + step]
  return file && other ? files.with(index, other).with(index + step, file) : files
}

const reasonOf = (errors: FileUploadFileError[], { reasons, rejected }: FileUploadMessages) =>
  errors.map((error) => reasons?.[error]).find((reason) => reason !== undefined) ?? rejected

type FileListProps = { messages: FileUploadMessages; dropzone: RefObject<HTMLDivElement | null> }

const FileList = ({ messages, dropzone }: FileListProps) => {
  const { acceptedFiles: files, setFiles } = useFileUploadContext()
  const removes = useRef<(HTMLButtonElement | null)[]>([])
  const orders = useRef<(HTMLDivElement | null)[]>([])
  const moving = useRef<{ file: File; step: Step }>(null)
  /** The row that has focus. React keeps quiet about focus lost to a row's removal, so it stays. */
  const focused = useRef<number>(null)
  const [moved, setMoved] = useState("")

  /** The button goes with its file, so focus moves to a neighbor's, or to where files are picked. */
  const leave = (index: number) =>
    (removes.current[index + 1] ?? removes.current[index - 1] ?? dropzone.current)?.focus()

  const move = (file: File, index: number, step: Step, order: OrderMessages) => {
    moving.current = { file, step }
    setFiles(swap(files, index, step))
    setMoved(
      format(order.moved, { file: file.name, position: index + step + 1, count: files.length }),
    )
  }

  // A button that moves with its file loses focus, and at either end it is turned off. Focus then
  // goes to the one for the way back.
  useLayoutEffect(() => {
    if (moving.current === null) return
    const { file, step } = moving.current
    moving.current = null
    const [up, down] = orders.current[files.indexOf(file)]?.querySelectorAll("button") ?? []
    const [button, other] = step === -1 ? [up, down] : [down, up]
    ;(button?.disabled ? other : button)?.focus()
  }, [files, moving, orders])

  // The page may take a file off the list by itself, while a person is on it.
  useLayoutEffect(() => {
    if (focused.current === null || document.activeElement !== document.body) return
    const index = Math.min(focused.current, files.length - 1)
    focused.current = null
    ;(removes.current[index] ?? dropzone.current)?.focus()
  }, [files, focused, removes, dropzone])

  return (
    <>
      {files.length > 0 && (
        <Ark.ItemGroup className="overflow-hidden rounded-md border bg-surface">
          {files.map((file, index) => (
            <Ark.Item
              key={keyOf(file)}
              file={file}
              onFocus={() => {
                focused.current = index
              }}
              onBlur={() => {
                focused.current = null
              }}
              className="flex items-center gap-1 border-b py-1 pr-1 pl-3.5 last:border-b-0"
            >
              <FileText aria-hidden="true" className="size-5 shrink-0 text-brand" />
              <div className="flex min-w-0 flex-1 flex-col px-2 py-1.5 sm:flex-row sm:items-baseline sm:gap-3">
                <Ark.ItemName className="min-w-0 flex-1 font-medium wrap-anywhere" />
                <Ark.ItemSizeText className="shrink-0 text-sm text-muted tabular-nums" />
              </div>
              <div className="flex shrink-0">
                {messages.order && (
                  <div
                    ref={(buttons) => {
                      orders.current[index] = buttons
                    }}
                    className="flex"
                  >
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={format(messages.order.up, { file: file.name })}
                      disabled={index === 0}
                      onClick={() => messages.order && move(file, index, -1, messages.order)}
                    >
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={format(messages.order.down, { file: file.name })}
                      disabled={index === files.length - 1}
                      onClick={() => messages.order && move(file, index, 1, messages.order)}
                    >
                      <ArrowDown aria-hidden="true" />
                    </Button>
                  </div>
                )}
                <Ark.ItemDeleteTrigger
                  asChild
                  ref={(button) => {
                    removes.current[index] = button
                  }}
                  onClick={() => leave(index)}
                >
                  <Button variant="ghost" size="icon" title={messages.remove}>
                    <X aria-hidden="true" />
                  </Button>
                </Ark.ItemDeleteTrigger>
              </div>
            </Ark.Item>
          ))}
        </Ark.ItemGroup>
      )}
      {messages.order && <output className="sr-only">{moved}</output>}
    </>
  )
}

/** A place to drop or pick files, and the list of those picked. */
export const FileUpload = ({ messages, problems, className, ...props }: FileUploadProps) => {
  const dropzone = useRef<HTMLDivElement>(null)

  return (
    <Ark.Root
      className={cn("flex flex-col gap-3", className)}
      onKeyDownCapture={ignoreHeld}
      translations={{
        dropzone: messages.prompt,
        deleteFile: (file) => format(messages.removeFile, { file: file.name }),
      }}
      {...props}
    >
      <Ark.Label className="font-semibold">{messages.label}</Ark.Label>
      <Ark.Dropzone
        ref={dropzone}
        className={cn(
          "flex min-h-44 cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-edge bg-surface p-6 text-center font-medium focus-gap transition-colors duration-150 hover:border-brand hover:bg-brand-soft",
          "data-dragging:border-solid data-dragging:border-ink data-dragging:bg-signal-soft",
          "data-disabled:cursor-not-allowed data-disabled:border-line data-disabled:bg-sunken data-disabled:text-muted",
        )}
      >
        <span className="flex size-12 items-center justify-center rounded-md bg-brand text-on-brand shadow-key">
          <FileUp aria-hidden="true" className="size-6" />
        </span>
        {messages.prompt}
      </Ark.Dropzone>
      <FileList messages={messages} dropzone={dropzone} />
      <Ark.Context>
        {({ rejectedFiles }) => (
          <output className="flex flex-col gap-2 empty:-mt-3">
            {rejectedFiles.map(({ file, errors }) => (
              <Notice key={keyOf(file)} tone="danger">
                {format(reasonOf(errors, messages), { file: file.name })}
              </Notice>
            ))}
            {problems?.map((problem) => (
              <Notice key={problem} tone="danger">
                {problem}
              </Notice>
            ))}
          </output>
        )}
      </Ark.Context>
      <Ark.HiddenInput />
    </Ark.Root>
  )
}
