import { expect, test } from '@jest/globals'
import * as IsElectronOnlyTest from '../src/parts/IsElectronOnlyTest/IsElectronOnlyTest.ts'

test.each(['media-preview-copy.electron.ts', 'media-preview-copy.electron.js'])('detects electron-only test %s', (name) => {
  expect(IsElectronOnlyTest.isElectronOnlyTest(name)).toBe(true)
})

test.each(['example.ts', 'example.js', 'electron.ts', 'example.electron.md', 'example.electron.tsx', 'example-electron.ts'])(
  'does not treat %s as electron-only',
  (name) => {
    expect(IsElectronOnlyTest.isElectronOnlyTest(name)).toBe(false)
  },
)
