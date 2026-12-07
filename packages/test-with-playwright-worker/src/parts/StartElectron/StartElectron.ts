import type { Page } from '@playwright/test'
import type { ChildProcess } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as GetElectronLaunchOptions from '../GetElectronLaunchOptions/GetElectronLaunchOptions.ts'
import * as GetElectronProcessArgs from '../GetElectronProcessArgs/GetElectronProcessArgs.ts'

const electronLaunchTimeout = 120_000
const defaultElectronCloseTimeout = 10_000

interface ElectronRuntimeOptions {
  readonly args: readonly string[]
  readonly env: Record<string, string>
  readonly executablePath: string
  readonly type: 'electron'
}

interface ElectronApp {
  readonly close: () => Promise<void>
  readonly evaluate: (
    pageFunction: (electron: { readonly app: { exit: (code: number) => void } }) => void,
  ) => Promise<void>
  readonly firstWindow: (options: { readonly timeout: number }) => Promise<Page>
  readonly process: () => ChildProcess
}

export interface ElectronLaunch extends AsyncDisposable {
  readonly electronApp: ElectronApp
  readonly page: Page
}

const waitForClose = async (closing: Promise<void>, timeout: number): Promise<boolean> => {
  let timer: NodeJS.Timeout | undefined
  const timedOut = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => {
      resolve(false)
    }, timeout)
  })
  const closed = (async (): Promise<boolean> => {
    await closing
    return true
  })()
  try {
    return await Promise.race([closed, timedOut])
  } finally {
    clearTimeout(timer)
  }
}

const closeElectronApp = async (electronApp: ElectronApp, timeout: number): Promise<void> => {
  const closing = (async (): Promise<void> => {
    try {
      await electronApp.close()
    } catch {
      // ignore close errors during cleanup
    }
  })()
  if (await waitForClose(closing, timeout)) {
    return
  }
  // The app can keep its window open, for example to confirm unsaved editor changes.
  try {
    await electronApp.evaluate(({ app }) => {
      app.exit(0)
    })
  } catch {
    // the connection closes when the app exits
  }
  if (await waitForClose(closing, timeout)) {
    return
  }
  electronApp.process().kill('SIGKILL')
  await waitForClose(closing, timeout)
}

const closeElectron = async ({
  closeTimeout,
  electronApp,
  userDataDir,
}: {
  readonly closeTimeout: number
  readonly electronApp: ElectronApp
  readonly userDataDir: string
}): Promise<void> => {
  await closeElectronApp(electronApp, closeTimeout)
  await rm(userDataDir, { force: true, recursive: true })
}

const createElectronLaunch = ({
  closeTimeout,
  electronApp,
  page,
  signal,
  userDataDir,
}: {
  readonly closeTimeout: number
  readonly electronApp: ElectronApp
  readonly page: Page
  readonly signal: AbortSignal
  readonly userDataDir: string
}): ElectronLaunch => {
  let disposal: Promise<void> | undefined
  const dispose = (): Promise<void> => {
    if (disposal) {
      return disposal
    }
    signal.removeEventListener('abort', handleAbort)
    process.off('SIGINT', handleSigint)
    process.off('SIGTERM', handleSigterm)
    disposal = closeElectron({ closeTimeout, electronApp, userDataDir })
    return disposal
  }
  const handleAbort = (): void => {
    void dispose()
  }
  const handleProcessSignal = (processSignal: NodeJS.Signals): void => {
    void (async (): Promise<void> => {
      try {
        await dispose()
      } finally {
        process.kill(process.pid, processSignal)
      }
    })()
  }
  const handleSigint = (): void => {
    handleProcessSignal('SIGINT')
  }
  const handleSigterm = (): void => {
    handleProcessSignal('SIGTERM')
  }
  signal.addEventListener('abort', handleAbort)
  process.once('SIGINT', handleSigint)
  process.once('SIGTERM', handleSigterm)
  return {
    electronApp,
    page,
    [Symbol.asyncDispose]: dispose,
  }
}

export const startElectron = async ({
  closeTimeout = defaultElectronCloseTimeout,
  runtimeOptions,
  signal,
}: {
  // Time to wait for each shutdown step before forcing the app to exit.
  readonly closeTimeout?: number
  readonly runtimeOptions: ElectronRuntimeOptions
  readonly signal: AbortSignal
}): Promise<ElectronLaunch> => {
  const userDataDir = await mkdtemp(join(tmpdir(), 'test-with-playwright-electron-'))
  let electronApp: ElectronApp | undefined
  try {
    signal.throwIfAborted()
    const launchOptions = GetElectronLaunchOptions.getElectronLaunchOptions(runtimeOptions, userDataDir)
    const args = GetElectronProcessArgs.getElectronProcessArgs({ args: launchOptions.args, userDataDir })
    const { _electron } = await import('@playwright/test')
    electronApp = await _electron.launch({
      args: [...args],
      env: launchOptions.env,
      executablePath: launchOptions.executablePath,
      timeout: electronLaunchTimeout,
    })
    signal.throwIfAborted()
    const page = await electronApp.firstWindow({ timeout: electronLaunchTimeout })
    signal.throwIfAborted()
    return createElectronLaunch({ closeTimeout, electronApp, page, signal, userDataDir })
  } catch (error) {
    if (electronApp) {
      await closeElectron({ closeTimeout, electronApp, userDataDir })
    } else {
      await rm(userDataDir, { force: true, recursive: true })
    }
    throw error
  }
}
