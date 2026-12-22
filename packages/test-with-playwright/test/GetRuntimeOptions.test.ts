import { expect, test } from '@jest/globals'
import { resolve } from 'node:path'
import * as GetRuntimeOptions from '../src/parts/GetRuntimeOptions/GetRuntimeOptions.ts'

test('getRuntimeOptions returns browser runtime by default', async () => {
  const result = await GetRuntimeOptions.getRuntimeOptions({
    cwd: '/workspace/e2e',
    serverPath: '/workspace/server.js',
  })

  expect(result).toStrictEqual({
    serverPath: '/workspace/server.js',
    type: 'browser',
  })
})

test('getRuntimeOptions passes configured links to the browser runtime', async () => {
  const result = await GetRuntimeOptions.getRuntimeOptions({
    cwd: '/workspace/e2e',
    link: ['/workspace/extension', '/workspace/linked extension'],
  })

  expect(result).toStrictEqual({
    link: ['/workspace/extension', '/workspace/linked extension'],
    type: 'browser',
  })
})

test('getRuntimeOptions returns electron runtime with path override', async () => {
  const result = await GetRuntimeOptions.getRuntimeOptions({
    cwd: '/workspace/e2e',
    electronArgs: ['--disable-gpu'],
    electronEnv: ['DEV=1', 'EMPTY'],
    electronPath: './Lvce',
    runtime: 'electron',
  })

  // env is created without a prototype
  const { env } = result as { readonly env?: Readonly<Record<string, string>> }
  expect({ ...result, env: { ...env } }).toStrictEqual({
    args: ['--disable-gpu'],
    env: {
      DEV: '1',
      EMPTY: '',
    },
    executablePath: resolve('/workspace/e2e/Lvce'),
    testRunner: 'playwright',
    type: 'electron',
  })
})

test('getRuntimeOptions passes configured links to the electron app', async () => {
  const result = await GetRuntimeOptions.getRuntimeOptions({
    cwd: '/workspace/e2e',
    electronArgs: ['--disable-gpu'],
    electronPath: './Lvce',
    link: ['/workspace/workers-view/.tmp/dist', '../linked extension'],
    runtime: 'electron',
  })

  expect(result).toMatchObject({
    args: [`--link=${resolve('/workspace/workers-view/.tmp/dist')}`, `--link=${resolve('/workspace/linked extension')}`, '--disable-gpu'],
    type: 'electron',
  })
})

test('getRuntimeOptions selects the electron test-worker runner', async () => {
  const result = await GetRuntimeOptions.getRuntimeOptions({
    cwd: '/workspace/e2e',
    electronPath: './Lvce',
    electronTestRunner: 'test-worker',
    runtime: 'electron',
  })

  expect(result).toMatchObject({ testRunner: 'test-worker', type: 'electron' })
})

test('getRuntimeOptions requires an installed server when no version or path is provided', async () => {
  await expect(
    GetRuntimeOptions.getRuntimeOptions({
      cwd: '/workspace/e2e',
      runtime: 'electron',
    }),
  ).rejects.toThrow(
    new Error('[test-with-playwright] Electron version could not be inferred from @lvce-editor/server; use --electron-version or --electron-path'),
  )
})
