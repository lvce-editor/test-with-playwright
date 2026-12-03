import type { Page } from '@playwright/test'
import { expect, jest, test } from '@jest/globals'
import * as RunTestsWithReusedPage from '../src/parts/RunTestsWithReusedPage/RunTestsWithReusedPage.ts'
import * as TestState from '../src/parts/TestState/TestState.ts'

type Listener = (value: unknown) => void

interface MockPage {
  emit: (event: string, value: unknown) => void
  evaluate: jest.Mock<() => Promise<object>>
  exposeBinding: () => Promise<void>
  goto: jest.Mock<(...args: Parameters<Page['goto']>) => Promise<void>>
  locator: jest.Mock<
    (...args: Parameters<Page['locator']>) => {
      textContent: jest.Mock<() => Promise<string>>
      waitFor: jest.Mock<() => Promise<void>>
    }
  >
  off: jest.Mock<(event: string, listener: Listener) => boolean | undefined>
  on: jest.Mock<(event: string, listener: Listener) => void>
  waitForFunction: jest.Mock<(callback: (selector: string) => boolean, selector: string) => Promise<void>>
}

const createPage = (text: string): MockPage => {
  const listeners = new Map<string, Set<(value: unknown) => void>>()
  const testResults = {
    textContent: jest.fn(async (): Promise<string> => text),
    waitFor: jest.fn(async (): Promise<void> => {}),
  }
  return {
    emit: (event: string, value: unknown): void => {
      const eventListeners = listeners.get(event) || []
      for (const listener of eventListeners) {
        listener(value)
      }
    },
    evaluate: jest.fn(async (): Promise<object> => ({ text: undefined, timeline: undefined })),
    exposeBinding: async (): Promise<void> => {},
    goto: jest.fn<(...args: Parameters<Page['goto']>) => Promise<void>>(async () => {}),
    locator: jest.fn<(...args: Parameters<Page['locator']>) => typeof testResults>(() => testResults),
    off: jest.fn((event: string, listener: (value: unknown) => void) => listeners.get(event)?.delete(listener)),
    on: jest.fn((event: string, listener: (value: unknown) => void) => {
      let eventListeners = listeners.get(event)
      if (!eventListeners) {
        eventListeners = new Set()
        listeners.set(event, eventListeners)
      }
      eventListeners.add(listener)
    }),
    waitForFunction: jest.fn(async (callback: (selector: string) => boolean, selector: string): Promise<void> => {
      const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
      try {
        for (const element of [undefined, { textContent: '' }, { textContent: text }]) {
          Object.defineProperty(globalThis, 'document', {
            configurable: true,
            value: {
              querySelector: (): typeof element => element,
            },
          })
          callback(selector)
        }
      } finally {
        if (originalDocument) {
          Object.defineProperty(globalThis, 'document', originalDocument)
        } else {
          delete (globalThis as Partial<typeof globalThis>).document
        }
      }
    }),
  }
}

test('runTestsWithReusedPage reports console messages as an aggregate failure', async () => {
  const page = createPage(JSON.stringify([{ end: 5, name: 'test-A.js', start: 1, status: 'pass' }]))
  page.goto.mockImplementation(async () => {
    page.emit('console', {
      location: () => ({ columnNumber: 4, lineNumber: 2, url: 'http://127.0.0.1/test.js' }),
      text: () => 'warning from reused page',
      type: () => 'warning',
    })
  })
  const onResult = jest.fn(async (_result: unknown): Promise<void> => {})
  const onFinalResult = jest.fn(async (_result: unknown): Promise<void> => {})

  await RunTestsWithReusedPage.runTestsWithReusedPage({
    failOnConsoleMessages: true,
    onFinalResult,
    onResult,
    page: page as unknown as Page,
    port: 1234,
    testPath: '/test/e2e',
    timeout: 1000,
  })

  expect(onResult.mock.calls).toHaveLength(2)
  expect(onResult.mock.calls.at(0)?.[0]).toMatchObject({ name: 'test-A.js', status: TestState.Pass })
  expect(onResult.mock.calls.at(1)?.[0]).toMatchObject({
    error: expect.stringContaining('console warning: warning from reused page'),
    name: '_all.html (console messages)',
    status: TestState.Fail,
  })
  expect(onFinalResult.mock.calls.at(0)?.[0]).toMatchObject({ failed: 1, passed: 1 })
  expect(page.off).toHaveBeenCalledTimes(2)
})

test('runTestsWithReusedPage navigates once and reports parsed results', async () => {
  const page = createPage(
    JSON.stringify([
      {
        end: 5,
        name: 'test-A.js',
        start: 1,
        status: 'pass',
      },
      {
        end: 10,
        error: 'nope',
        name: 'test-B.js',
        start: 6,
        status: 'fail',
      },
      {
        end: 12,
        name: 'test-C.js',
        start: 11,
        status: 'skip',
      },
    ]),
  )
  const onResult = jest.fn(async (_result: unknown): Promise<void> => {})
  const onFinalResult = jest.fn(async (_result: unknown): Promise<void> => {})

  await RunTestsWithReusedPage.runTestsWithReusedPage({
    filter: 'A',
    onFinalResult,
    onResult,
    page: page as unknown as Page,
    port: 1234,
    testPath: '/test/e2e',
    timeout: 1000,
    traceFocus: true,
  })

  expect(page.goto).toHaveBeenCalledTimes(1)
  expect(page.goto).toHaveBeenCalledWith('http://127.0.0.1:1234/tests/_all.html?traceFocus=true&filter=A', {
    timeout: 1000,
    waitUntil: 'domcontentloaded',
  })
  expect(page.locator).toHaveBeenCalledWith('.TestResults')
  expect(page.waitForFunction).toHaveBeenCalledTimes(1)
  expect(onResult.mock.calls).toHaveLength(3)
  expect(onResult.mock.calls.at(0)?.[0]).toMatchObject({
    error: '',
    name: 'test-A.js',
    status: TestState.Pass,
  })
  expect(onResult.mock.calls.at(1)?.[0]).toMatchObject({
    error: 'nope',
    name: 'test-B.js',
    status: TestState.Fail,
  })
  expect(onResult.mock.calls.at(2)?.[0]).toMatchObject({
    error: '',
    name: 'test-C.js',
    status: TestState.Skip,
  })
  expect(onFinalResult.mock.calls.at(0)?.[0]).toMatchObject({
    failed: 1,
    passed: 1,
    skipped: 1,
  })
})

test('runTestsWithReusedPage enables renderer worker tracing and requests export', async () => {
  const page = createPage(
    JSON.stringify([
      {
        end: 5,
        name: 'test-A.js',
        start: 1,
        status: 'pass',
      },
    ]),
  )
  const onResult = jest.fn(async (_result: unknown): Promise<void> => {})
  const onFinalResult = jest.fn(async (_result: unknown): Promise<void> => {})

  await RunTestsWithReusedPage.runTestsWithReusedPage({
    onFinalResult,
    onResult,
    page: page as unknown as Page,
    port: 1234,
    rendererWorkerTraceDirectory: '/tmp/renderer-worker-traces',
    testPath: '/test/e2e',
    timeout: 1000,
  })

  expect(page.goto).toHaveBeenCalledWith(
    'http://127.0.0.1:1234/tests/_all.html?traceRendererWorker=true',
    expect.anything(),
  )
  expect(page.evaluate).toHaveBeenCalledTimes(1)
})

test('runTestsWithReusedPage reports invalid json as _all.html failure', async () => {
  const page = createPage('{')
  const onResult = jest.fn(async (_result: unknown): Promise<void> => {})
  const onFinalResult = jest.fn(async (_result: unknown): Promise<void> => {})

  await RunTestsWithReusedPage.runTestsWithReusedPage({
    onFinalResult,
    onResult,
    page: page as unknown as Page,
    port: 1234,
    testPath: '/test/e2e',
    timeout: 1000,
  })

  expect(page.goto).toHaveBeenCalledTimes(1)
  expect(page.goto).toHaveBeenCalledWith('http://127.0.0.1:1234/tests/_all.html', {
    timeout: 1000,
    waitUntil: 'domcontentloaded',
  })
  expect(onResult.mock.calls).toHaveLength(1)
  expect(onResult.mock.calls.at(0)?.[0]).toMatchObject({
    name: '_all.html',
    status: TestState.Fail,
  })
  expect(onFinalResult.mock.calls.at(0)?.[0]).toMatchObject({
    failed: 1,
    passed: 0,
    skipped: 0,
  })
})

test.each([
  ['a non-array result', '{}'],
  ['a non-object test result', '[null]'],
  ['an invalid test status', '[{"end":2,"name":"test.js","start":1,"status":"running"}]'],
  ['a non-string test name', '[{"end":2,"name":1,"start":1,"status":"pass"}]'],
  ['a non-number end time', '[{"end":"2","name":"test.js","start":1,"status":"pass"}]'],
  ['a non-finite end time', '[{"end":1e999,"name":"test.js","start":1,"status":"pass"}]'],
])('runTestsWithReusedPage reports %s as _all.html failure', async (_name, text) => {
  const page = createPage(text)
  const onResult = jest.fn(async (_result: unknown): Promise<void> => {})
  const onFinalResult = jest.fn(async (_result: unknown): Promise<void> => {})

  await RunTestsWithReusedPage.runTestsWithReusedPage({
    onFinalResult,
    onResult,
    page: page as unknown as Page,
    port: 1234,
    testPath: '/test/e2e',
    timeout: 1000,
  })

  expect(onResult.mock.calls.at(0)?.[0]).toMatchObject({
    name: '_all.html',
    status: TestState.Fail,
  })
})

test('runTestsWithReusedPage reports empty test results', async () => {
  const page = createPage('')
  const onResult = jest.fn(async (_result: unknown): Promise<void> => {})
  const onFinalResult = jest.fn(async (_result: unknown): Promise<void> => {})

  await RunTestsWithReusedPage.runTestsWithReusedPage({
    onFinalResult,
    onResult,
    page: page as unknown as Page,
    port: 1234,
    testPath: '/test/e2e',
    timeout: 1000,
  })

  expect(onResult.mock.calls.at(0)?.[0]).toMatchObject({
    error: 'TestResults is empty',
    status: TestState.Fail,
  })
})

test('runTestsWithReusedPage stringifies non-error navigation failures', async () => {
  const page = createPage('[]')
  page.goto.mockRejectedValue('navigation failed')
  const onResult = jest.fn(async (_result: unknown): Promise<void> => {})
  const onFinalResult = jest.fn(async (_result: unknown): Promise<void> => {})

  await RunTestsWithReusedPage.runTestsWithReusedPage({
    onFinalResult,
    onResult,
    page: page as unknown as Page,
    port: 1234,
    testPath: '/test/e2e',
    timeout: 1000,
  })

  expect(onResult.mock.calls.at(0)?.[0]).toMatchObject({
    error: 'navigation failed',
    status: TestState.Fail,
  })
})

test('WebKit reused page waits for commit and reads completed results', async () => {
  const page = createPage(
    JSON.stringify([{ end: 2, error: 'scenario failed', name: 'test.js', start: 1, status: 'fail' }]),
  )
  const onResult = jest.fn(async (_result: unknown): Promise<void> => {})
  const onFinalResult = jest.fn(async (_result: unknown): Promise<void> => {})

  await RunTestsWithReusedPage.runTestsWithReusedPage({
    browser: 'webkit',
    onFinalResult,
    onResult,
    page: page as unknown as Page,
    port: 1234,
    testPath: '/test/e2e',
    timeout: 1000,
  })

  expect(page.goto).toHaveBeenCalledWith('http://127.0.0.1:1234/tests/_all.html', {
    timeout: 1000,
    waitUntil: 'commit',
  })
  expect(page.waitForFunction).toHaveBeenCalledTimes(1)
  expect(onResult).toHaveBeenCalledWith(expect.objectContaining({ error: 'scenario failed', status: TestState.Fail }))
  expect(onFinalResult).toHaveBeenCalledWith(expect.objectContaining({ failed: 1, passed: 0 }))
})
