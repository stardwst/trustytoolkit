/** Saves a file that was only just made, as a link for it would. */
export const save = (blob: Blob, name: string): void => {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  // The browser reads the file after the click, and doesn't say when it is done.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
