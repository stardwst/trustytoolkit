import { format } from "@trustytoolkit/utils/i18n"

type Props = {
  /** A sentence with at most one link: `{file} is a JPG. <link>JPG to PDF</link> takes it.` */
  message: string
  values: Record<string, string | number>
  href: string
  /** Says to screen readers what the arrow says to others: `opens in a new tab`. */
  newTab: string
}

/**
 * A translated sentence with a link in it, wherever its language puts it. It opens in a new tab, as
 * leaving a tool's page would clear what a person has added there.
 */
export const LinkedText = ({ message, values, href, newTab }: Props) => {
  // The values are filled in last, so that a file's name is never taken for a link.
  const [before = "", link, after = ""] = message.split(/<link>(.*?)<\/link>/)
  if (link === undefined) return format(message, values)
  return (
    <>
      {format(before, values)}
      <a
        href={href}
        target="_blank"
        rel="noopener"
        aria-label={`${format(link, values)} (${newTab})`}
        className="font-semibold text-accent underline hover:no-underline"
      >
        {format(link, values)}
        {/* The space before it doesn't break, so that the arrow stays with the last word. */}
        {"\u00a0↗"}
      </a>
      {format(after, values)}
    </>
  )
}
