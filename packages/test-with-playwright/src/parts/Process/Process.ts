import type { ProcessEventMap } from 'node:process'

export const { argv } = process

export const { env } = process

export const on = (
  event: 'uncaughtExceptionMonitor',
  listener: (...args: ProcessEventMap['uncaughtExceptionMonitor']) => void,
): void => {
  process.on(event, listener)
}
