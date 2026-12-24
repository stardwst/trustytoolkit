import type { Pointer } from "./neighbors.ts"
import { Pointed } from "./refusal.tsx"

type Props = { about: Pointer | undefined; newTab: string; locale: string }

const none = {}

/** What a tool is good for, and which other one may suit better. Shown until there are files. */
export const About = ({ about, newTab, locale }: Props) =>
  about && (
    <p className="mx-auto max-w-prose text-center text-sm text-muted">
      <Pointed pointer={about} newTab={newTab} locale={locale} values={none} />
    </p>
  )
