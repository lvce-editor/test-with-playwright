import { expect, test } from '@jest/globals'
import * as ParseCliArgs from '../src/parts/ParseCliArgs/ParseCliArgs.ts'

test('parseCliArgs parses electron runtime flags', () => {
  const result = ParseCliArgs.parseCliArgs([
    '--runtime=electron',
    '--electron-path=/tmp/lvce',
    '--electron-version=v0.84.0',
    '--electron-cache-dir=/tmp/cache',
    '--electron-arg=--user-data-dir=/tmp/user-data',
    '--electron-arg=--disable-gpu',
    '--electron-env=DEV=1',
    '--electron-env=LVCE_TEST=1',
  ])

  expect({ ...result }).toStrictEqual({
    electronArgs: ['--user-data-dir=/tmp/user-data', '--disable-gpu'],
    electronCacheDir: '/tmp/cache',
    electronEnv: ['DEV=1', 'LVCE_TEST=1'],
    electronPath: '/tmp/lvce',
    electronVersion: 'v0.84.0',
    runtime: 'electron',
  })
})

test('parseCliArgs converts repeatable electron options to arrays', () => {
  const result = ParseCliArgs.parseCliArgs(['--electron-arg=--disable-gpu', '--electron-env=DEV=1'])

  expect({ ...result }).toStrictEqual({
    electronArgs: ['--disable-gpu'],
    electronEnv: ['DEV=1'],
  })
})

test('parseCliArgs reads electron shorthand', () => {
  const result = ParseCliArgs.parseCliArgs(['--electron'])

  expect({ ...result }).toStrictEqual({
    runtime: 'electron',
  })
})

test('parseCliArgs reads reuse page flag', () => {
  const result = ParseCliArgs.parseCliArgs(['--reuse-page'])

  expect({ ...result }).toStrictEqual({
    reusePage: true,
  })
})

test('parseCliArgs reads fail on console messages flag', () => {
  expect({ ...ParseCliArgs.parseCliArgs(['--fail-on-console-messages']) }).toStrictEqual({
    failOnConsoleMessages: true,
  })
  expect({ ...ParseCliArgs.parseCliArgs(['--no-fail-on-console-messages']) }).toStrictEqual({
    failOnConsoleMessages: false,
  })
})

test('parseCliArgs reads renderer worker trace flag', () => {
  const result = ParseCliArgs.parseCliArgs(['--trace-renderer-worker'])

  expect({ ...result }).toStrictEqual({
    traceRendererWorker: true,
  })
})

test('parseCliArgs reads coverage flag', () => {
  const result = ParseCliArgs.parseCliArgs(['--coverage'])

  expect({ ...result }).toStrictEqual({
    coverage: true,
  })
})

test('parseCliArgs reads timeout', () => {
  const result = ParseCliArgs.parseCliArgs(['--timeout=600000'])

  expect({ ...result }).toStrictEqual({
    timeout: 600_000,
  })
})

test('parseCliArgs reads SVG screenshot options', () => {
  const result = ParseCliArgs.parseCliArgs(['--svg-screenshot-dir=./snapshots', '--svg-screenshot-selector=.Explorer', '--update-svg-screenshots'])

  expect({ ...result }).toStrictEqual({
    svgScreenshotDir: './snapshots',
    svgScreenshotSelector: '.Explorer',
    updateSvgScreenshots: true,
  })
})

test('parseCliArgs rejects invalid timeout', () => {
  expect(() => ParseCliArgs.parseCliArgs(['--timeout=invalid'])).toThrow(new TypeError('expected --timeout to be a positive number'))
})

test('parseCliArgs supports screenshot update alias including explicit disable', () => {
  expect({ ...ParseCliArgs.parseCliArgs(['--update-screenshots']) }).toStrictEqual({ updateSvgScreenshots: true })
  expect({ ...ParseCliArgs.parseCliArgs(['--no-update-screenshots']) }).toStrictEqual({ updateSvgScreenshots: false })
})

test('parseCliArgs parses the electron test runner', () => {
  expect(ParseCliArgs.parseCliArgs(['--electron', '--electron-test-runner=test-worker'])).toMatchObject({
    electronTestRunner: 'test-worker',
    runtime: 'electron',
  })
})
