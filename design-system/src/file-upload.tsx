import {
  FileUpload as Ark,
  useFileUploadContext,
  type FileUploadFileError,
} from "@ark-ui/react/file-upload"
import { useLocaleContext } from "@ark-ui/react/locale"
import { cn } from "@trustytoolkit/utils/cn"
import { format } from "@trustytoolkit/utils/i18n"
import { fileSize } from "@trustytoolkit/utils/size"
import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react"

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
  /** The empty picker. Defaults to `prompt`. */
  choose?: string
  /** The picker once files are listed. Defaults to `choose` or `prompt`. */
  add?: string
  /** A summary above the list, such as `{count} files`. */
  summary?: string
  remove: string
  /** Names the remove button for screen readers: `Remove {file}`. */
  removeFile: string
  /** Shown for a file that `accept`, `maxFiles` or `maxFileSize` turned away: `{file} can't be used`. */
  rejected: string
  /**
   * Says more than `rejected` where the reason is known: `{file} is already in the list`. A function
   * can say something else for each file.
   */
  reasons?: Partial<Record<FileUploadFileError, string | ((file: File) => ReactNode)>>
  /** Given when the files' order matters. Lets people change it. */
  order?: OrderMessages
}

export type FileUploadProps = Omit<Ark.RootProps, "children" | "translations"> & {
  messages: FileUploadMessages
  /** What turned out to be wrong with files after they were picked, in full sentences. */
  problems?: ReactNode[]
  /** An image's address, to show in the list in place of the file icon. The tool makes it small. */
  thumbnail?: (file: File) => string | undefined
  /** What a file's row says or offers under its name and size, such as its result. */
  detail?: (file: File) => ReactNode
  /**
   * What the picker shows, as endings and types: `.png,image/png`. Unlike with `accept`, a file of
   * another kind is still taken when it is dropped, for a tool that looks inside of it.
   */
  offers?: string
  /** Shows the empty picker as small as the one for more files, next to something that matters more. */
  isQuiet?: boolean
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

const reasonOf = (
  file: File,
  errors: FileUploadFileError[],
  { reasons, rejected }: FileUploadMessages,
): ReactNode => {
  const reason =
    errors.map((error) => reasons?.[error]).find((known) => known !== undefined) ?? rejected
  return typeof reason === "string" ? format(reason, { file: file.name }) : reason(file)
}

type MoveButtonProps = { label: string; step: Step; disabled: boolean; onClick: () => void }

const MoveButton = ({ label, step, disabled, onClick }: MoveButtonProps) => (
  <button
    type="button"
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
    className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center hover:bg-line/40 disabled:cursor-not-allowed disabled:opacity-35"
  >
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path
        d={step === -1 ? "m5 15 7-7 7 7" : "m5 9 7 7 7-7"}
        stroke="currentColor"
        strokeWidth="1.7"
      />
    </svg>
  </button>
)

const FileIcon = ({ className }: { className?: string }) => (
  <svg
    aria-hidden="true"
    width="22"
    height="26"
    viewBox="0 0 22 26"
    fill="none"
    className={cn("shrink-0 text-accent", className)}
  >
    <path d="M3 2h10l6 6v16H3zM13 2v7h6M7 13h8M7 17h8" stroke="currentColor" strokeWidth="1.6" />
  </svg>
)

/** The icon stands in until there is a picture, so that the row keeps its size. */
const Thumbnail = ({ url }: { url: string | undefined }) => (
  <span className="mr-2 flex size-12 shrink-0 items-center justify-center">
    {url === undefined ? (
      <FileIcon />
    ) : (
      <img src={url} alt="" className="max-h-full max-w-full object-contain" />
    )}
  </span>
)

type PickerProps = { messages: FileUploadMessages; dropzone: RefObject<HTMLDivElement | null> }

type FileListProps = PickerProps & Pick<FileUploadProps, "thumbnail" | "detail">

const FileList = ({ messages, dropzone, thumbnail, detail }: FileListProps) => {
  const { acceptedFiles: files, setFiles } = useFileUploadContext()
  const { locale } = useLocaleContext()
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
      {files.length > 0 && messages.summary && (
        <p className="order-0 py-2 font-medium">
          {format(messages.summary, { count: files.length })}
        </p>
      )}
      {files.length > 0 && (
        <Ark.ItemGroup className="order-1 border-t border-line">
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
              className="flex flex-wrap items-center gap-1 border-b border-line py-3"
            >
              <span aria-hidden="true" className="shrink-0 pr-2 text-sm text-accent tabular-nums">
                {String(index + 1).padStart(2, "0")}
              </span>
              {thumbnail ? (
                <Thumbnail url={thumbnail(file)} />
              ) : (
                <FileIcon className="mr-2 hidden sm:block" />
              )}
              {/* With large text or little room, the buttons move below it. */}
              <div className="flex min-w-0 flex-1 basis-24 flex-col gap-1">
                <Ark.ItemName className="min-w-0 font-medium wrap-anywhere" />
                <Ark.ItemSizeText className="text-sm text-muted">
                  {fileSize(file.size, locale)}
                </Ark.ItemSizeText>
                {detail?.(file)}
              </div>
              <div className="ms-auto flex shrink-0 justify-end">
                {messages.order && (
                  <div
                    ref={(buttons) => {
                      orders.current[index] = buttons
                    }}
                    className="flex"
                  >
                    <MoveButton
                      label={format(messages.order.up, { file: file.name })}
                      step={-1}
                      disabled={index === 0}
                      onClick={() => messages.order && move(file, index, -1, messages.order)}
                    />
                    <MoveButton
                      label={format(messages.order.down, { file: file.name })}
                      step={1}
                      disabled={index === files.length - 1}
                      onClick={() => messages.order && move(file, index, 1, messages.order)}
                    />
                  </div>
                )}
                <Ark.ItemDeleteTrigger
                  ref={(button) => {
                    removes.current[index] = button
                  }}
                  onClick={() => leave(index)}
                  title={messages.remove}
                  className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center hover:bg-line/40"
                >
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none">
                    <path d="m5 5 14 14M19 5 5 19" stroke="currentColor" strokeWidth="1.7" />
                  </svg>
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

type Duplicate = { onReplace: (file: File) => void }

/** Where one file is taken, one with the same name and size as it takes its place too. */
const Replacer = ({ onReplace }: Duplicate) => {
  const { rejectedFiles, clearRejectedFiles } = useFileUploadContext()

  // Ark takes it for the file that is listed already, and turns it away.
  useLayoutEffect(() => {
    const same = rejectedFiles.find(({ errors }) => errors.includes("FILE_EXISTS"))
    if (same === undefined) return
    clearRejectedFiles()
    onReplace(same.file)
  }, [rejectedFiles, clearRejectedFiles, onReplace])

  return null
}

const Folder = () => (
  <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <path d="M2 23V5h9l3 3h10v15Z" fill="#11897e" stroke="#90f5df" strokeWidth="1.5" />
    <path
      className="motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5 motion-safe:group-focus-visible:-translate-y-0.5"
      d="M5 10 21 7l2 12-16 3z"
      fill="#fff"
    />
    <path d="M2 23 5 13h22l-3 10z" fill="#79e9cf" stroke="#bcfff0" strokeWidth="1.25" />
  </svg>
)

const Picker = ({ messages, dropzone, isQuiet }: PickerProps & { isQuiet: boolean }) => {
  const { acceptedFiles } = useFileUploadContext()
  const populated = acceptedFiles.length > 0
  const small = populated || isQuiet
  const label = populated
    ? (messages.add ?? messages.choose ?? messages.prompt)
    : (messages.choose ?? messages.prompt)

  return (
    <Ark.Dropzone
      ref={dropzone}
      aria-label={!populated && messages.choose ? `${label} ${messages.prompt}` : label}
      className={cn(
        "group flex cursor-pointer flex-col items-center justify-center gap-[18px] text-center outline-offset-4 data-disabled:cursor-not-allowed data-disabled:opacity-50 data-dragging:outline-2 data-dragging:outline-accent",
        small ? "order-2 min-h-11 py-2" : "order-0 py-2",
      )}
    >
      {small ? (
        <span className="inline-flex items-center gap-2 text-accent group-hover:underline">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path d="M12 4v16M4 12h16" stroke="currentColor" strokeWidth="1.7" />
          </svg>
          {label}
        </span>
      ) : (
        <>
          <span className="action-primary">
            <Folder />
            {label}
          </span>
          {messages.choose && (
            <span className="text-sm text-muted sm:text-[15px]"> {messages.prompt}</span>
          )}
        </>
      )}
    </Ark.Dropzone>
  )
}

/** A place to drop or pick files, and the list of those picked. */
export const FileUpload = ({
  messages,
  problems,
  thumbnail,
  detail,
  offers,
  isQuiet = false,
  className,
  ...props
}: FileUploadProps) => {
  const dropzone = useRef<HTMLDivElement>(null)
  const single = (props.maxFiles ?? 1) === 1
  const replace = (file: File) => props.onFileAccept?.({ files: [file] })

  return (
    <Ark.Root
      className={cn("flex flex-col gap-2", className)}
      onKeyDownCapture={ignoreHeld}
      translations={{
        dropzone: messages.prompt,
        deleteFile: (file) => format(messages.removeFile, { file: file.name }),
      }}
      {...props}
    >
      <Ark.Label className="sr-only">{messages.label}</Ark.Label>
      {single && <Replacer onReplace={replace} />}
      <FileList messages={messages} dropzone={dropzone} thumbnail={thumbnail} detail={detail} />
      <Picker messages={messages} dropzone={dropzone} isQuiet={isQuiet} />
      <Ark.Context>
        {({ rejectedFiles }) => (
          <output className="order-3 flex flex-col gap-2 empty:hidden">
            {rejectedFiles.map(({ file, errors }) => (
              <span key={keyOf(file)} className="text-sm font-medium text-danger">
                {reasonOf(file, errors, messages)}
              </span>
            ))}
            {problems?.map((problem, index) => (
              // Only a text says by itself which problem it is.
              <span
                key={typeof problem === "string" ? problem : index}
                className="text-sm font-medium text-danger"
              >
                {problem}
              </span>
            ))}
          </output>
        )}
      </Ark.Context>
      {/* Firefox would give it the last file back, for somebody who comes back or reloads. */}
      <Ark.HiddenInput accept={offers} autoComplete="off" />
    </Ark.Root>
  )
}
