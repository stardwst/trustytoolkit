import { Progress as Ark } from "@ark-ui/react/progress"
import { cn } from "@trustytoolkit/utils/cn"
import { useId, type ReactNode } from "react"

export type ProgressProps = Omit<Ark.RootProps, "children"> & { label: ReactNode }

/** How far a job is, as a tape that is pulled out. A `value` of `null` means that it can't be told. */
export const Progress = ({ label, className, ...props }: ProgressProps) => {
  const id = useId()

  return (
    <Ark.Root className={cn("flex flex-col gap-1.5", className)} {...props}>
      <div className="flex justify-between gap-2">
        <Ark.Label className="font-semibold">
          <span id={id}>{label}</span>
        </Ark.Label>
        <Ark.ValueText className="font-semibold tabular-nums" />
      </div>
      {/* Ark names the track after its value, in English. The label names it better. */}
      <Ark.Track
        aria-labelledby={id}
        className="h-5 overflow-hidden rounded-sm border border-edge bg-surface"
      >
        <Ark.Range className="h-full border-r-2 border-ink tape transition-[width] duration-300 ease-snap data-[state=indeterminate]:w-1/3 data-[state=indeterminate]:animate-pulse" />
      </Ark.Track>
    </Ark.Root>
  )
}
