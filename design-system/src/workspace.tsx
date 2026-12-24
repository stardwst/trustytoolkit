import { cn } from "@trustytoolkit/utils/cn"
import type { ComponentProps, ReactNode } from "react"

type Props = ComponentProps<"div"> & { active?: boolean }

/** Reclaim the illustration's space while the user is working. */
export const Workspace = ({ active, className, ...props }: Props) => (
  <div
    data-workspace-active={active || undefined}
    className={cn("flex flex-col gap-5 text-left", className)}
    {...props}
  />
)

/** One row for the main action and any alternatives. */
export const Actions = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-center gap-4">{children}</div>
)

/** Consequences worth reading before continuing. A screen reader reads only those that are new. */
export const Notices = ({ messages }: { messages: readonly string[] }) => (
  <output aria-atomic="false" className="flex flex-col gap-2 empty:hidden">
    {messages.map((message) => (
      <span key={message} className="border-l-2 border-accent pl-3 text-muted">
        {message}
      </span>
    ))}
  </output>
)

export const Status = ({ id, children }: { id?: string; children: ReactNode }) => (
  <output id={id} className="text-center text-muted empty:hidden">
    {children}
  </output>
)
