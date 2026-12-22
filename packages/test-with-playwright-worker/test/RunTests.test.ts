import type { Page } from '@playwright/test'
import { expect, jest, test } from '@jest/globals'
import { runTests, type TestPage } from '../src/parts/RunTests/RunTests.ts'
import * as TestState from '../src/parts/TestState/TestState.ts'

// Mirrors the error name Playwright uses for timeouts.
class TimeoutError extends Error {
  override name = 'TimeoutError'
}

const createTestPage = (state: string): TestPage & { dispose: jest.Mock<() => Promise<void>> } => {
  let navigated = false
  const overlay = {
    getAttribute: jest.fn(async (): Promise<string> => state),
    textContent: jest.fn(async (): Promise<string> => 'scenario result'),
    waitFor: jest.fn(async (_result: unknown): Promise<void> => {}),
  }
  return {
    dispose: jest.fn(async (): Promise<void> => {}),
    page: {
      exposeBinding: async (): Promise<void> => {},
      goto: jest.fn(async (): Promise<void> => {
        if (navigated) throw new Error('previous renderer is unavailable')
        navigated = true
      }),
      locator: jest.fn(() => overlay),
      off: jest.fn(),
      on: jest.fn(),
    } as unknown as Page,
  }
}

test.each(['chromium', 'webkit'])('isolated %s pages preserve results without retries', async (browser) => {
  const first = createTestPage('fail')
  const second = createTestPage('pass')
  const third = createTestPage('skip')
  const disposedBeforeNext: boolean[] = []
  const createPage = jest.fn(async (): Promise<TestPage> => {
    if (createPage.mock.calls.length === 1) return first
    disposedBeforeNext.push(first.dispose.mock.calls.length === 1)
    if (createPage.mock.calls.length === 3) {
      disposedBeforeNext.push(second.dispose.mock.calls.length === 1)
      return third
    }
    return second
  })
  const onResult = jest.fn(async (_result: unknown): Promise<void> => {})
  const onFinalResult = jest.fn(async (_result: unknown): Promise<void> => {})

  await runTests({
    browser,
    createPage,
    failOnConsoleMessages: false,
    headless: true,
    onFinalResult,
    onResult,
    page: first.page,
    port: 1234,
    tests: ['first.js', 'second.js', 'third.js'],
    testSrc: '/tests',
    timeout: 1000,
  })

  expect(disposedBeforeNext).toStrictEqual([true, true, true])
  expect(createPage).toHaveBeenCalledTimes(3)
  expect(first.page.goto).toHaveBeenCalledTimes(1)
  expect(second.page.goto).toHaveBeenCalledTimes(1)
  expect(third.page.goto).toHaveBeenCalledTimes(1)
  expect(first.dispose).toHaveBeenCalledTimes(1)
  expect(second.dispose).toHaveBeenCalledTimes(1)
  expect(third.dispose).toHaveBeenCalledTimes(1)
  expect(onResult.mock.calls).toStrictEqual([
    [expect.objectContaining({ name: 'first.js', status: TestState.Fail })],
    [expect.objectContaining({ name: 'second.js', status: TestState.Pass })],
    [expect.objectContaining({ name: 'third.js', status: TestState.Skip })],
  ])
  expect(onFinalResult).toHaveBeenCalledWith(expect.objectContaining({ failed: 1, passed: 1, skipped: 1 }))
})

test('caller-owned page is preserved when no page factory is provided', async () => {
  const resource = createTestPage('pass')
  const onResult = jest.fn(async (_result: unknown): Promise<void> => {})
  await runTests({
    failOnConsoleMessages: false,
    headless: true,
    onFinalResult: async (): Promise<void> => {},
    onResult,
    page: resource.page,
    port: 1234,
    tests: ['first.js', 'second.js'],
    testSrc: '/tests',
    timeout: 1000,
  })
  expect(resource.page.goto).toHaveBeenCalledTimes(2)
  expect(resource.dispose).not.toHaveBeenCalled()
  expect(onResult.mock.calls).toStrictEqual([
    [expect.objectContaining({ status: TestState.Pass })],
    [expect.objectContaining({ error: 'previous renderer is unavailable', status: TestState.Fail })],
  ])
})

test('isolated page is disposed when reporting fails', async () => {
  const resource = createTestPage('pass')
  const error = new Error('reporter disconnected')
  await expect(
    runTests({
      createPage: async (): Promise<TestPage> => resource,
      failOnConsoleMessages: false,
      headless: true,
      onFinalResult: async (): Promise<void> => {},
      onResult: async (): Promise<void> => {
        throw error
      },
      page: resource.page,
      port: 1234,
      tests: ['first.js'],
      testSrc: '/tests',
      timeout: 1000,
    }),
  ).rejects.toBe(error)
  expect(resource.dispose).toHaveBeenCalledTimes(1)
})

const createTimedOutPage = (): TestPage & { dispose: jest.Mock<() => Promise<void>> } => {
  const resource = createTestPage('pass')
  const error = new TimeoutError('page.goto: Timeout 30000ms exceeded.')
  ;(resource.page.goto as jest.Mock).mockImplementation(async () => {
    throw error
  })
  return resource
}

test('WebKit navigation timeout is retried once in a fresh browser', async () => {
  const timedOut = createTimedOutPage()
  const fresh = createTestPage('pass')
  const disposedBeforeRetry: boolean[] = []
  const createPage = jest.fn(async (): Promise<TestPage> => {
    if (createPage.mock.calls.length === 1) return timedOut
    disposedBeforeRetry.push(timedOut.dispose.mock.calls.length === 1)
    return fresh
  })
  const onResult = jest.fn(async (_result: unknown): Promise<void> => {})
  const onFinalResult = jest.fn(async (_result: unknown): Promise<void> => {})
  const info = jest.spyOn(console, 'info').mockImplementation(() => {})
  try {
    await runTests({
      browser: 'webkit',
      createPage,
      failOnConsoleMessages: false,
      headless: true,
      onFinalResult,
      onResult,
      page: timedOut.page,
      port: 1234,
      tests: ['/tests/first.js'],
      testSrc: '/tests',
      timeout: 1000,
    })
    expect(info).toHaveBeenCalledWith('[test-with-playwright] navigation to first.js timed out in webkit; retrying once in a fresh browser')
  } finally {
    info.mockRestore()
  }

  expect(disposedBeforeRetry).toStrictEqual([true])
  expect(createPage).toHaveBeenCalledTimes(2)
  expect(timedOut.page.goto).toHaveBeenCalledTimes(1)
  expect(fresh.page.goto).toHaveBeenCalledTimes(1)
  expect(timedOut.dispose).toHaveBeenCalledTimes(1)
  expect(fresh.dispose).toHaveBeenCalledTimes(1)
  expect(onResult.mock.calls).toStrictEqual([[expect.objectContaining({ name: '/tests/first.js', status: TestState.Pass })]])
  expect(onResult.mock.calls[0][0]).not.toHaveProperty('navigationTimedOut')
  expect(onFinalResult).toHaveBeenCalledWith(expect.objectContaining({ failed: 0, passed: 1, skipped: 0 }))
})

test('WebKit navigation timeout is reported when the retry also times out', async () => {
  const first = createTimedOutPage()
  const second = createTimedOutPage()
  const createPage = jest.fn(async (): Promise<TestPage> => (createPage.mock.calls.length === 1 ? first : second))
  const onResult = jest.fn(async (_result: unknown): Promise<void> => {})
  const onFinalResult = jest.fn(async (_result: unknown): Promise<void> => {})
  const info = jest.spyOn(console, 'info').mockImplementation(() => {})
  try {
    await runTests({
      browser: 'webkit',
      createPage,
      failOnConsoleMessages: false,
      headless: true,
      onFinalResult,
      onResult,
      page: first.page,
      port: 1234,
      tests: ['first.js'],
      testSrc: '/tests',
      timeout: 1000,
    })
  } finally {
    info.mockRestore()
  }

  expect(createPage).toHaveBeenCalledTimes(2)
  expect(first.dispose).toHaveBeenCalledTimes(1)
  expect(second.dispose).toHaveBeenCalledTimes(1)
  expect(onResult.mock.calls).toStrictEqual([
    [expect.objectContaining({ error: 'page.goto: Timeout 30000ms exceeded.', name: 'first.js', status: TestState.Fail })],
  ])
  expect(onResult.mock.calls[0][0]).not.toHaveProperty('navigationTimedOut')
  expect(onFinalResult).toHaveBeenCalledWith(expect.objectContaining({ failed: 1, passed: 0, skipped: 0 }))
})

test('navigation timeout on a caller-owned page is not retried', async () => {
  const resource = createTimedOutPage()
  const onResult = jest.fn(async (_result: unknown): Promise<void> => {})
  await runTests({
    failOnConsoleMessages: false,
    headless: true,
    onFinalResult: async (): Promise<void> => {},
    onResult,
    page: resource.page,
    port: 1234,
    tests: ['first.js'],
    testSrc: '/tests',
    timeout: 1000,
  })
  expect(resource.page.goto).toHaveBeenCalledTimes(1)
  expect(onResult.mock.calls).toStrictEqual([[expect.objectContaining({ status: TestState.Fail })]])
})
