import type { ChildProcess } from 'node:child_process'
import * as Signal from '../Signal/Signal.ts'

export const tearDownTests = async ({
  child,
  controller,
  kill,
}: {
  readonly controller: AbortController
  readonly child?: ChildProcess
  readonly kill?: () => Promise<void>
}): Promise<void> => {
  controller.abort()
  if (kill) {
    await kill()
    return
  }
  if (child) {
    child.kill(Signal.SIGINT)
  }
}
