import { expect, test } from '@jest/globals'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as GetTests from '../src/parts/GetTests/GetTests.ts'

const testFileNames = ['a.ts', 'b.electron.ts', 'c.js', 'd.electron.js', '_helper.ts', 'readme.md']

const createTestSrc = async (): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), 'twp-get-tests-'))
  for (const name of testFileNames) {
    await writeFile(join(dir, name), '')
  }
  return dir
}

test('getTests excludes electron-only tests by default', async () => {
  const testSrc = await createTestSrc()
  try {
    const tests = await GetTests.getTests(testSrc)
    expect(tests.toSorted((a, b) => a.localeCompare(b))).toStrictEqual(['a.ts', 'c.js'])
  } finally {
    await rm(testSrc, { force: true, recursive: true })
  }
})

test('getTests includes electron-only tests for electron runs', async () => {
  const testSrc = await createTestSrc()
  try {
    const tests = await GetTests.getTests(testSrc, true)
    expect(tests.toSorted((a, b) => a.localeCompare(b))).toStrictEqual(['a.ts', 'b.electron.ts', 'c.js', 'd.electron.js'])
  } finally {
    await rm(testSrc, { force: true, recursive: true })
  }
})
