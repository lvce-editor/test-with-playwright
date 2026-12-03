import type { Page } from '@playwright/test'
import type { ChildProcess } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as GetElectronLaunchOptions from '../GetElectronLaunchOptions/GetElectronLaunchOptions.ts'
import * as GetElectronProcessArgs from '../GetElectronProcessArgs/GetElectronProcessArgs.ts'

const electronLaunchTimeout = 120_000

interface ElectronRuntimeOptions {
  readonly args: readonly string[]
  readonly env: Record<string, string>
  readonly executablePath: string
  readonly type: 'electron'
}

interface ElectronApp {
  readonly close: () => Promise<void>
  readonly firstWindow: (options: { readonly timeout: number }) => Promise<Page>
  readonly process: () => ChildProcess
}

export interface ElectronLaunch extends AsyncDisposable {
  readonly electronApp: ElectronApp
  readonly page: Page
}

const closeElectron = async ({
  electronApp,
  userDataDir,
}: {
  readonly electronApp: ElectronApp
  readonly userDataDir: string
}): Promise<void> => {
  try {
    await electronApp.close()
  } catch {
    // ignore close errors during cleanup
  }
  await rm(userDataDir, { force: true, recursive: true })
}

const createElectronLaunch = ({
  electronApp,
  page,
  signal,
  userDataDir,
}: {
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
    disposal = closeElectron({ electronApp, userDataDir })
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
  runtimeOptions,
  signal,
}: {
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
    return createElectronLaunch({ electronApp, page, signal, userDataDir })
  } catch (error) {
    if (electronApp) {
      await closeElectron({ electronApp, userDataDir })
    } else {
      await rm(userDataDir, { force: true, recursive: true })
    }
    throw error
  }
}
