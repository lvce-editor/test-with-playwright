import { expect, test } from '@jest/globals'
import { join } from 'node:path'
import { runFixture } from '../src/_runFixture.ts'
import { root } from '../src/root.ts'

const resultRegex = /1 test passed, 1 test skipped in \d+(\.\d+)?ms/

// First Lvce release whose Electron app serves `/tests/<name>.html`.
const electronVersion = 'LVCE_VERSION_PLACEHOLDER'

const getElectronArgs = (): readonly string[] => {
  const electronPath = process.env['TEST_WITH_PLAYWRIGHT_ELECTRON_PATH']
  if (electronPath) {
    return [`--electron-path=${electronPath}`]
  }
  return [
    `--electron-version=${electronVersion}`,
    `--electron-cache-dir=${join(root, '.test-with-playwright', 'electron')}`,
  ]
}

if (process.env['TEST_WITH_PLAYWRIGHT_ELECTRON'] === '1') {
  test('sample.electron-test-worker', async (): Promise<void> => {
    const { exitCode, stdout } = await runFixture('sample.electron-test-worker', [
      '--runtime=electron',
      '--electron-test-runner=test-worker',
      ...getElectronArgs(),
    ])
    expect(exitCode).toBe(0)
    expect(stdout).toMatch(resultRegex)
  }, 180_000)
} else {
  test.todo('sample.electron-test-worker disabled')
}
