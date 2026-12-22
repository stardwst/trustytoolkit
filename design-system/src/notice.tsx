import { cn } from "@trustytoolkit/utils/cn"
import { CircleCheck, Info, OctagonAlert, TriangleAlert } from "lucide-react"
import type { ComponentProps } from "react"

const tones = {
  info: { Icon: Info, box: "border-line bg-surface", icon: "text-brand" },
  success: { Icon: CircleCheck, box: "border-brand/30 bg-brand-soft", icon: "text-brand" },
  warning: { Icon: TriangleAlert, box: "border-signal bg-signal-soft", icon: "text-ink" },
  danger: { Icon: OctagonAlert, box: "border-danger/30 bg-danger-soft", icon: "text-danger" },
}

export type NoticeProps = ComponentProps<"span"> & { tone?: keyof typeof tones }

/**
 * Something that people should know. Put it in an `<output>` if it appears while they work, so that
 * screen readers read it out. It is a `span` because that is all an `<output>` may hold.
 */
export const Notice = ({ tone = "info", className, children, ...props }: NoticeProps) => {
  const { Icon, box, icon } = tones[tone]

  return (
    <span
      className={cn("flex items-start gap-2.5 rounded-md border px-3.5 py-2.5", box, className)}
      {...props}
    >
      <Icon aria-hidden="true" className={cn("mt-0.5 size-5 shrink-0", icon)} />
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </span>
  )
}
