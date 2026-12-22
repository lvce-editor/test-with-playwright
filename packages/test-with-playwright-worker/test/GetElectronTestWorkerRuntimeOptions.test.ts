import { expect, test } from '@jest/globals'
import { resolve } from 'node:path'
import { getElectronTestWorkerRuntimeOptions } from '../src/parts/GetElectronTestWorkerRuntimeOptions/GetElectronTestWorkerRuntimeOptions.ts'

const runtimeOptions = {
  args: ['--flag'],
  env: { CUSTOM: '1', TEST_PATH: '/ignored' },
  executablePath: '/app/lvce',
  testRunner: 'test-worker',
  type: 'electron',
} as const

test('passes the test and extension paths to the app', () => {
  expect(
    getElectronTestWorkerRuntimeOptions({
      cwd: '/project/e2e',
      extensionPath: '../extension',
      runtimeOptions,
      testPath: '.',
    }),
  ).toStrictEqual({
    ...runtimeOptions,
    env: {
      CUSTOM: '1',
      ONLY_EXTENSION: resolve('/project/e2e', '../extension'),
      TEST_PATH: resolve('/project/e2e', '.'),
    },
  })
})

test('keeps a configured extension path when no extension is under test', () => {
  const result = getElectronTestWorkerRuntimeOptions({
    cwd: '/project/e2e',
    extensionPath: '',
    runtimeOptions: { ...runtimeOptions, env: { ONLY_EXTENSION: '/configured' } },
    testPath: '/project/e2e',
  })
  expect(result.env).toStrictEqual({ ONLY_EXTENSION: '/configured', TEST_PATH: resolve('/project/e2e') })
})
