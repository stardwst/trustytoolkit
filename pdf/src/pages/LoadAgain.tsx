import { Button } from "@trustytoolkit/design-system/button"
import { Actions, Status } from "@trustytoolkit/design-system/workspace"
import { useSyncExternalStore } from "react"

import { assets } from "../reader/assets.ts"

type Props = { messages: { stopped: string; retry: string } }

/**
 * Lets people load the fonts and other files again, once the page has stopped trying. It shows whether
 * or not their PDF needs any, so that the server learns nothing if somebody presses it.
 */
export const LoadAgain = ({ messages }: Props) => {
  const hasStopped = useSyncExternalStore(assets.subscribe, assets.hasStopped, () => false)
  return (
    <>
      <Status>{hasStopped ? messages.stopped : ""}</Status>
      {hasStopped && (
        <Actions>
          <Button variant="outline" onClick={assets.start}>
            {messages.retry}
          </Button>
        </Actions>
      )}
    </>
  )
}
