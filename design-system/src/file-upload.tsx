import { FileUpload as Ark } from "@ark-ui/react/file-upload"
import { cn } from "@trustytoolkit/utils/cn"
import { format } from "@trustytoolkit/utils/i18n"
import { useRef, type KeyboardEvent } from "react"

export type FileUploadMessages = {
  label: string
  /** Inside the area that files are dropped on or picked from. */
  prompt: string
  remove: string
  /** Names the remove button for screen readers: `Remove {file}`. */
  removeFile: string
  /** Shown for a file that `accept`, `maxFiles` or `maxFileSize` turned away: `{file} can't be used`. */
  rejected: string
}

export type FileUploadProps = Omit<Ark.RootProps, "children" | "translations"> & {
  messages: FileUploadMessages
}

/** A held key would go on to press whatever gets focus next. */
const ignoreHeld = (event: KeyboardEvent) => {
  if (!event.repeat || (event.key !== "Enter" && event.key !== " ")) return
  event.preventDefault()
  event.stopPropagation()
}

/** A place to drop or pick files, and the list of those picked. */
export const FileUpload = ({ messages, className, ...props }: FileUploadProps) => {
  const dropzone = useRef<HTMLDivElement>(null)
  const removes = useRef<(HTMLButtonElement | null)[]>([])

  /** The button goes with its file, so focus moves to a neighbor's, or to where files are picked. */
  const leave = (index: number) =>
    (removes.current[index + 1] ?? removes.current[index - 1] ?? dropzone.current)?.focus()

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
      <Ark.Label className="font-medium">{messages.label}</Ark.Label>
      <Ark.Dropzone
        ref={dropzone}
        className="flex min-h-40 cursor-pointer items-center justify-center border border-dashed p-4 text-center data-disabled:cursor-not-allowed data-disabled:text-muted data-dragging:border-2 data-dragging:border-solid"
      >
        {messages.prompt}
      </Ark.Dropzone>
      <Ark.Context>
        {({ acceptedFiles, rejectedFiles }) => (
          <>
            {acceptedFiles.length > 0 && (
              <Ark.ItemGroup className="border">
                {acceptedFiles.map((file, index) => (
                  <Ark.Item
                    key={`${file.name}-${file.size}-${file.lastModified}`}
                    file={file}
                    className="flex min-h-11 items-center gap-2 border-b pl-3 last:border-b-0"
                  >
                    <Ark.ItemName className="min-w-0 flex-1 truncate" />
                    <Ark.ItemSizeText className="text-sm text-muted" />
                    <Ark.ItemDeleteTrigger
                      ref={(button) => {
                        removes.current[index] = button
                      }}
                      onClick={() => leave(index)}
                      className="min-h-11 cursor-pointer border-l px-3"
                    >
                      {messages.remove}
                    </Ark.ItemDeleteTrigger>
                  </Ark.Item>
                ))}
              </Ark.ItemGroup>
            )}
            <output className="flex flex-col">
              {rejectedFiles.map(({ file }) => (
                <span
                  key={`${file.name}-${file.size}-${file.lastModified}`}
                  className="text-sm font-medium"
                >
                  {format(messages.rejected, { file: file.name })}
                </span>
              ))}
            </output>
          </>
        )}
      </Ark.Context>
      <Ark.HiddenInput />
    </Ark.Root>
  )
}
