import type { ProcessEventMap } from 'node:process'

export const on = <Event extends keyof ProcessEventMap>(
  event: Event,
  listener: (...args: ProcessEventMap[Event]) => void,
): void => {
  process.on(event, listener)
}
