import { cn } from "@trustytoolkit/utils/cn"

export type Figure = { label: string; value: string; detail?: string }

/** As large as fits in one line. A digit is a little over half as wide as it is high. */
const sizeOf = (value: string): string =>
  `min(2.25rem, ${Math.floor(100 / (value.length * 0.6))}cqi)`

type Props = { main: readonly Figure[]; more: readonly Figure[]; busy: boolean }

/** The numbers, with the ones that most people come for above the others. */
export const Figures = ({ main, more, busy }: Props) => (
  <dl
    aria-busy={busy}
    className={cn(
      // Two columns, or one where large text needs the width.
      "grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(7.5rem,50%-0.5rem)),1fr))] gap-2 sm:grid-cols-4",
      busy && "text-muted",
    )}
  >
    {main.map(({ label, value, detail }) => (
      <div key={label} className="@container border border-line bg-surface px-4 py-3 sm:col-span-2">
        <dt className="font-medium">{label}</dt>
        <dd
          className="text-4xl font-semibold whitespace-nowrap tabular-nums"
          style={{ fontSize: sizeOf(value) }}
        >
          {value}
        </dd>
        {detail && <dd className="text-sm text-muted tabular-nums">{detail}</dd>}
      </div>
    ))}
    {more.map(({ label, value }) => (
      <div key={label} className="border border-line bg-surface px-4 py-3">
        <dt className="text-sm text-muted">{label}</dt>
        <dd className="font-semibold tabular-nums">{value}</dd>
      </div>
    ))}
  </dl>
)
