import { afterEach, expect, jest, test } from '@jest/globals'
import { _electron, type ElectronApplication } from '@playwright/test'
import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { startElectron } from '../src/parts/StartElectron/StartElectron.ts'

const launch = jest.spyOn(_electron, 'launch')
const profiles: string[] = []
afterEach(async () => {
  await Promise.all(profiles.map((profile) => rm(profile, { force: true, recursive: true })))
  profiles.length = 0
  launch.mockReset()
})

const prepareLaunch = (
  mode: string,
): {
  close: jest.Mock<() => Promise<void>>
  controller: AbortController
  page: object
  pending: ReturnType<typeof startElectron>
  state: { profile: string }
} => {
  const controller = new AbortController()
  const page = {}
  const close = jest.fn(async () => {})
  const state = { profile: '' }
  launch.mockImplementation(async (options): Promise<ElectronApplication> => {
    const userDataArg = options?.args?.find((arg) => arg.startsWith('--user-data-dir='))
    const env = options?.env
    if (!userDataArg || !env?.XDG_CONFIG_HOME) {
      throw new Error('Missing isolated Electron profile')
    }
    state.profile = userDataArg.slice('--user-data-dir='.length)
    profiles.push(state.profile)
    expect(env.XDG_CONFIG_HOME).toBe(join(state.profile, 'config'))
    expect(env.XDG_DATA_HOME).toBe(join(state.profile, 'data'))
    expect(env.XDG_CACHE_HOME).toBe(join(state.profile, 'cache'))
    expect(env.XDG_STATE_HOME).toBe(join(state.profile, 'state'))
    await mkdir(env.XDG_CONFIG_HOME, { recursive: true })
    await writeFile(join(env.XDG_CONFIG_HOME, 'settings.json'), '{"test":true}')
    if (mode === 'launch failure') throw new Error('launch failed')
    if (mode === 'cancel during launch') controller.abort(new Error('launch cancelled'))
    return {
      close,
      firstWindow: async (): Promise<object> => {
        if (mode === 'first window failure') throw new Error('window failed')
        return page
      },
    } as unknown as ElectronApplication
  })
  const pending = startElectron({
    runtimeOptions: {
      args: [],
      env: { XDG_CONFIG_HOME: '/real/config' },
      executablePath: '/app/lvce',
      type: 'electron',
    },
    signal: controller.signal,
  })
  return { close, controller, page, pending, state }
}

test('keeps settings during the scenario and removes the isolated profile on disposal', async () => {
  const { close, page, pending, state } = prepareLaunch('success')
  const app = await pending
  expect(app.page).toBe(page)
  expect(await readFile(join(state.profile, 'config', 'settings.json'), 'utf8')).toBe('{"test":true}')
  await app[Symbol.asyncDispose]()
  await app[Symbol.asyncDispose]()
  expect(close).toHaveBeenCalledTimes(1)
  await expect(access(state.profile)).rejects.toThrow('ENOENT')
})

test.each([
  ['launch failure', 'launch failed'],
  ['first window failure', 'window failed'],
  ['cancel during launch', 'launch cancelled'],
])('%s cleans the isolated LVCE profile', async (mode, message) => {
  const { close, pending, state } = prepareLaunch(mode)
  await expect(pending).rejects.toThrow(message)
  expect(close).toHaveBeenCalledTimes(mode === 'launch failure' ? 0 : 1)
  await expect(access(state.profile)).rejects.toThrow('ENOENT')
})

test('disposal awaits cleanup already started by cancellation', async () => {
  const { close, controller, pending, state } = prepareLaunch('success')
  const app = await pending
  const closing = Promise.withResolvers<void>()
  close.mockImplementation(() => closing.promise)
  controller.abort()
  const disposal = app[Symbol.asyncDispose]()
  let settled = false
  const observedDisposal = (async (): Promise<void> => {
    await disposal
    settled = true
  })()
  await Promise.resolve()
  expect(settled).toBe(false)
  closing.resolve()
  await observedDisposal
  expect(close).toHaveBeenCalledTimes(1)
  await expect(access(state.profile)).rejects.toThrow('ENOENT')
})

test('forces the app to exit when closing is blocked', async () => {
  const controller = new AbortController()
  const closing = Promise.withResolvers<void>()
  const close = jest.fn(() => closing.promise)
  const evaluate = jest.fn(async (): Promise<void> => {
    closing.resolve()
  })
  const kill = jest.fn()
  launch.mockImplementation(async (options): Promise<ElectronApplication> => {
    const userDataArg = options?.args?.find((arg) => arg.startsWith('--user-data-dir='))
    if (userDataArg) {
      profiles.push(userDataArg.slice('--user-data-dir='.length))
    }
    return {
      close,
      evaluate,
      firstWindow: async (): Promise<object> => ({}),
      process: () => ({ kill }),
    } as unknown as ElectronApplication
  })
  const app = await startElectron({
    closeTimeout: 1,
    runtimeOptions: { args: [], env: {}, executablePath: '/app/lvce', type: 'electron' },
    signal: controller.signal,
  })
  await app[Symbol.asyncDispose]()
  expect(close).toHaveBeenCalledTimes(1)
  expect(evaluate).toHaveBeenCalledTimes(1)
  expect(kill).not.toHaveBeenCalled()
  await expect(access(profiles[0] ?? '')).rejects.toThrow('ENOENT')
})

test('kills the app when it does not exit', async () => {
  const controller = new AbortController()
  const closing = Promise.withResolvers<void>()
  const close = jest.fn(() => closing.promise)
  const evaluate = jest.fn(async (): Promise<void> => {
    throw new Error('connection closed')
  })
  const kill = jest.fn((_signal: string) => {
    closing.resolve()
  })
  launch.mockImplementation(async (options): Promise<ElectronApplication> => {
    const userDataArg = options?.args?.find((arg) => arg.startsWith('--user-data-dir='))
    if (userDataArg) {
      profiles.push(userDataArg.slice('--user-data-dir='.length))
    }
    return {
      close,
      evaluate,
      firstWindow: async (): Promise<object> => ({}),
      process: () => ({ kill }),
    } as unknown as ElectronApplication
  })
  const app = await startElectron({
    closeTimeout: 1,
    runtimeOptions: { args: [], env: {}, executablePath: '/app/lvce', type: 'electron' },
    signal: controller.signal,
  })
  await app[Symbol.asyncDispose]()
  expect(kill).toHaveBeenCalledWith('SIGKILL')
  await expect(access(profiles[0] ?? '')).rejects.toThrow('ENOENT')
})
