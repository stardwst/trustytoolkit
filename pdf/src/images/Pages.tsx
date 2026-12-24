import { cn } from "@trustytoolkit/utils/cn"
import { format as fill } from "@trustytoolkit/utils/i18n"

import type { ImageMessages } from "./messages.ts"
import { pageName } from "./names.ts"
import type { Format } from "./settings.ts"
import type { Page } from "./state.ts"

type Props = {
  messages: ImageMessages
  file: string
  pages: Page[]
  format: Format
  isTransparent: boolean
}

/** Every page as a small picture, which downloads the full image. */
export const Pages = ({ messages, file, pages, format, isTransparent }: Props) => (
  <ul aria-label={messages.pages} className="grid grid-cols-2 gap-4 sm:grid-cols-4">
    {pages.map(({ image, thumbnail }, index) => (
      <li key={image} className="[contain-intrinsic-size:auto_12rem] [content-visibility:auto]">
        <a
          href={image}
          download={pageName(file, { page: index + 1, count: pages.length, format })}
          aria-label={fill(messages.downloadPage, { number: index + 1 })}
          className="flex h-full flex-col items-center gap-2 border border-line p-3 hover:bg-line/40 focus-visible:-outline-offset-2"
        >
          <span className="flex h-36 w-full items-center justify-center">
            <img
              src={thumbnail}
              alt=""
              loading="lazy"
              className={cn(
                "max-h-full max-w-full border border-line bg-surface",
                // A checkered pattern, as in programs for pictures.
                isTransparent &&
                  "bg-[repeating-conic-gradient(var(--color-line)_0_25%,transparent_0_50%)] bg-[length:16px_16px]",
              )}
            />
          </span>
          <span className="text-sm text-accent tabular-nums">
            {fill(messages.page, { number: index + 1 })}
          </span>
        </a>
      </li>
    ))}
  </ul>
)
