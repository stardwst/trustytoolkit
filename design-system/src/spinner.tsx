import { cn } from "@trustytoolkit/utils/cn"
import { LoaderCircle } from "lucide-react"

/** Shows that something is going on. Say what in text beside it, as this has no name of its own. */
export const Spinner = ({ className }: { className?: string }) => (
  <LoaderCircle aria-hidden="true" className={cn("size-5 shrink-0 animate-spin", className)} />
)
