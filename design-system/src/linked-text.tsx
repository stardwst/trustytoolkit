import { format } from "@trustytoolkit/utils/i18n"
import { Fragment } from "react"

type Props = {
  /** A sentence, with or without links: `{file} is a JPG. <link>JPG to PDF</link> takes it.` */
  message: string
  values: Record<string, string | number>
  /** Where each link leads, in the order of the sentence. */
  href: readonly string[]
  /** Says to screen readers what the arrow says to others: `opens in a new tab`. */
  newTab: string
}

/**
 * A translated sentence with links in it, wherever its language puts them. They open in a new tab, as
 * leaving a tool's page would clear what a person has added there.
 */
export const LinkedText = ({ message, values, href, newTab }: Props) => {
  // The values are filled in last, so that a file's name is never taken for a link.
  const [before = "", ...rest] = message.split(/<link>(.*?)<\/link>/)
  // After the first part come links and what follows each of them, in turns.
  const links = href.slice(0, rest.length / 2)
  return (
    <>
      {format(before, values)}
      {links.map((address, index) => {
        const link = format(rest[index * 2] ?? "", values)
        return (
          <Fragment key={address}>
            <a
              href={address}
              target="_blank"
              rel="noopener"
              aria-label={`${link} (${newTab})`}
              className="font-semibold text-accent underline hover:no-underline"
            >
              {link}
              {/* The space before it doesn't break, so that the arrow stays with the last word. */}
              {"\u00a0↗"}
            </a>
            {format(rest[index * 2 + 1] ?? "", values)}
          </Fragment>
        )
      })}
    </>
  )
}
