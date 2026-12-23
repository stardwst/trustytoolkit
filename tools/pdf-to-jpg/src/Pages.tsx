import { format } from "@trustytoolkit/utils/i18n"

import { pageName } from "./names.ts"
import type { Page } from "./state.ts"
import type { Messages } from "./tool.ts"

type Props = { messages: Messages; file: string; pages: Page[] }

/** Every page as a small picture, which downloads the full image. */
export const Pages = ({ messages, file, pages }: Props) => (
  <ul aria-label={messages.pages} className="grid grid-cols-2 gap-4 sm:grid-cols-4">
    {pages.map(({ image, thumbnail }, index) => (
      <li key={image} className="[contain-intrinsic-size:auto_12rem] [content-visibility:auto]">
        <a
          href={image}
          download={pageName(file, index + 1, pages.length)}
          aria-label={format(messages.downloadPage, { number: index + 1 })}
          className="flex h-full flex-col items-center gap-2 border border-line p-3 hover:bg-line/40 focus-visible:-outline-offset-2"
        >
          <span className="flex h-36 w-full items-center justify-center">
            <img
              src={thumbnail}
              alt=""
              loading="lazy"
              className="max-h-full max-w-full border border-line bg-surface"
            />
          </span>
          <span className="text-sm text-accent tabular-nums">
            {format(messages.page, { number: index + 1 })}
          </span>
        </a>
      </li>
    ))}
  </ul>
)
