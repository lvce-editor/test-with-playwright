import type { Page } from '@playwright/test'
import { expect, jest, test } from '@jest/globals'
import { getTestUrl, getUrlFromTestFile, navigateToTest, runTest } from '../src/parts/RunTest/RunTest.ts'
import * as TestState from '../src/parts/TestState/TestState.ts'

// Mirrors the error name Playwright uses for timeouts.
class TimeoutError extends Error {
  override name = 'TimeoutError'
}

type Listener = (value: unknown) => void

interface MockPage {
  emit: (event: string, value: unknown) => void
  exposeBinding: () => Promise<void>
  goto: jest.Mock<(...args: Parameters<Page['goto']>) => Promise<void>>
  locator: jest.Mock<
    (...args: Parameters<Page['locator']>) => {
      getAttribute: jest.Mock<() => Promise<string>>
      textContent: jest.Mock<() => Promise<string | null>>
      waitFor: jest.Mock<() => Promise<void>>
    }
  >
  off: jest.Mock<(event: string, listener: Listener) => boolean | undefined>
  on: jest.Mock<(event: string, listener: Listener) => void>
}

const createPage = ({
  state = 'pass',
  text = '',
}: {
  readonly state?: string
  readonly text?: string | null
} = {}): MockPage => {
  const listeners = new Map<string, Set<(value: unknown) => void>>()
  const testOverlay = {
    getAttribute: jest.fn(async (): Promise<string> => state),
    textContent: jest.fn(async (): Promise<string | null> => text),
    waitFor: jest.fn(async (): Promise<void> => {}),
  }
  return {
    emit: (event: string, value: unknown): void => {
      const eventListeners = listeners.get(event) || []
      for (const listener of eventListeners) {
        listener(value)
      }
    },
    exposeBinding: async (): Promise<void> => {},
    goto: jest.fn<(...args: Parameters<Page['goto']>) => Promise<void>>(async () => {}),
    locator: jest.fn<(...args: Parameters<Page['locator']>) => typeof testOverlay>(() => testOverlay),
    off: jest.fn((event: string, listener: (value: unknown) => void) => listeners.get(event)?.delete(listener)),
    on: jest.fn((event: string, listener: (value: unknown) => void) => {
      let eventListeners = listeners.get(event)
      if (!eventListeners) {
        eventListeners = new Set()
        listeners.set(event, eventListeners)
      }
      eventListeners.add(listener)
    }),
  }
}

test('getUrlFromTestFile enables renderer worker tracing', () => {
  expect(getUrlFromTestFile('viewlet.explorer-open.js', 3000, false, true)).toBe(
    'http://127.0.0.1:3000/tests/viewlet.explorer-open.html?traceRendererWorker=true',
  )
})

test('getUrlFromTestFile combines tracing options', () => {
  expect(getUrlFromTestFile('viewlet.explorer-open.js', 3000, true, true)).toBe(
    'http://127.0.0.1:3000/tests/viewlet.explorer-open.html?traceFocus=true&traceRendererWorker=true',
  )
})

test('getUrlFromTestFile omits tracing options when disabled', () => {
  expect(getUrlFromTestFile('viewlet.explorer-open.js', 3000, false, false)).toBe('http://127.0.0.1:3000/tests/viewlet.explorer-open.html')
})

test.each(['example.js', 'example.ts'])('maps %s fixture modules to their HTML routes', (testFile) => {
  expect(getUrlFromTestFile(testFile, 3000, false, false)).toBe('http://127.0.0.1:3000/tests/example.html')
})

test('navigateToTest waits for the DOM instead of network idle', async () => {
  const goto = jest.fn(async (_url: string, _options: object): Promise<void> => {})
  const page = {
    goto,
  }

  await navigateToTest(page as unknown as Page, 'http://127.0.0.1:3000/tests/about.open.html')

  expect(goto).toHaveBeenCalledWith('http://127.0.0.1:3000/tests/about.open.html', {
    waitUntil: 'domcontentloaded',
  })
})

test('runTest reports SVG screenshot capture errors for a passing overlay', async () => {
  const page = createPage()
  const svgScreenshotOptions = {
    directory: '/tmp/screenshots',
    name: 'chromium',
    update: false,
  }

  const result = await runTest({
    page: page as unknown as Page,
    port: 3000,
    svgScreenshotOptions,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
    traceFocus: true,
    traceRendererWorker: true,
  })

  expect(result).toMatchObject({
    error: expect.stringContaining('Failed to capture SVG screenshot'),
    name: 'about.open.js',
    status: TestState.Fail,
  })
})

test('runTest reports a passing overlay without an SVG screenshot', async () => {
  const page = createPage({ text: null })

  const result = await runTest({
    page: page as unknown as Page,
    port: 3000,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })

  expect(result.status).toBe(TestState.Pass)
})

test('runTest fails on console warnings, errors, and uncaught page errors and removes listeners', async () => {
  const page = createPage()
  page.goto.mockImplementation(async () => {
    page.emit('console', {
      location: () => ({ columnNumber: 3, lineNumber: 2, url: 'http://127.0.0.1/test.js' }),
      text: () => 'warning text',
      type: () => 'warning',
    })
    page.emit('console', {
      location: () => ({ columnNumber: 0, lineNumber: 0, url: '' }),
      text: () => 'error text',
      type: () => 'error',
    })
    page.emit('pageerror', new Error('uncaught test error'))
    page.emit('pageerror', { message: 'uncaught error without stack' })
  })

  const result = await runTest({
    failOnConsoleMessages: true,
    page: page as unknown as Page,
    port: 3000,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })

  expect(result).toMatchObject({
    error: expect.stringContaining('Browser console messages:'),
    status: TestState.Fail,
  })
  expect(result.error).toContain('console warning: warning text (http://127.0.0.1/test.js:2:3)')
  expect(result.error).toContain('console error: error text')
  expect(result.error).toContain('uncaught page error: Error: uncaught test error')
  expect(result.error).toContain('uncaught page error: uncaught error without stack')
  expect(page.off).toHaveBeenCalledTimes(page.on.mock.calls.length)
  expect(page.emit).toBeDefined()
})

test('runTest ignores console events when failOnConsoleMessages is disabled', async () => {
  const page = createPage()
  page.goto.mockImplementation(async () => {
    page.emit('console', {
      location: () => ({ columnNumber: 0, lineNumber: 0, url: '' }),
      text: () => 'warning text',
      type: () => 'warning',
    })
  })

  const result = await runTest({
    page: page as unknown as Page,
    port: 3000,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })

  expect(result.status).toBe(TestState.Pass)
  expect(page.off).toHaveBeenCalledTimes(page.on.mock.calls.length)
})

test('runTest ignores ordinary console output when failOnConsoleMessages is enabled', async () => {
  const page = createPage()
  page.goto.mockImplementation(async () => {
    page.emit('console', {
      location: () => ({ columnNumber: 0, lineNumber: 0, url: '' }),
      text: () => 'ordinary log output',
      type: () => 'log',
    })
  })

  const result = await runTest({
    failOnConsoleMessages: true,
    page: page as unknown as Page,
    port: 3000,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })

  expect(result.status).toBe(TestState.Pass)
  expect(page.off).toHaveBeenCalledTimes(page.on.mock.calls.length)
})

test('runTest retains scenario failures alongside console diagnostics', async () => {
  const page = createPage({ state: 'fail', text: 'scenario failed' })
  page.goto.mockImplementation(async () => {
    page.emit('console', {
      location: () => ({ columnNumber: 0, lineNumber: 0, url: '' }),
      text: () => 'console failure',
      type: () => 'error',
    })
  })

  const result = await runTest({
    failOnConsoleMessages: true,
    page: page as unknown as Page,
    port: 3000,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })

  expect(result.error).toContain('scenario failed\nBrowser console messages:')
  expect(result.error).toContain('console error: console failure')
  expect(result.status).toBe(TestState.Fail)
})

test('runTest does not carry console messages into the next test', async () => {
  const page = createPage()
  page.goto.mockImplementationOnce(async () => {
    page.emit('console', {
      location: () => ({ columnNumber: 0, lineNumber: 0, url: '' }),
      text: () => 'first test warning',
      type: () => 'warning',
    })
  })

  const firstResult = await runTest({
    failOnConsoleMessages: true,
    page: page as unknown as Page,
    port: 3000,
    test: 'first.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })
  const secondResult = await runTest({
    failOnConsoleMessages: true,
    page: page as unknown as Page,
    port: 3000,
    test: 'second.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })

  expect(firstResult).toMatchObject({ error: expect.stringContaining('first test warning'), status: TestState.Fail })
  expect(secondResult).toMatchObject({ error: '', status: TestState.Pass })
})

test('runTest reports a failed overlay without capturing a screenshot', async () => {
  const page = createPage({
    state: 'fail',
    text: 'expected true to be false',
  })

  const result = await runTest({
    page: page as unknown as Page,
    port: 3000,
    svgScreenshotOptions: {
      directory: '/tmp/screenshots',
      name: 'chromium',
      update: false,
    },
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })

  expect(result).toMatchObject({
    error: 'expected true to be false',
    status: TestState.Fail,
  })
})

test('runTest reports navigation errors', async () => {
  const page = createPage()
  page.goto.mockRejectedValue(new Error('navigation failed'))

  const result = await runTest({
    page: page as unknown as Page,
    port: 3000,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })

  expect(result).toMatchObject({
    error: 'navigation failed',
    status: TestState.Fail,
  })
})

test('runTest marks navigation timeouts', async () => {
  const page = createPage()
  const error = new TimeoutError('page.goto: Timeout 30000ms exceeded.')
  page.goto.mockRejectedValue(error)

  const result = await runTest({
    browser: 'webkit',
    page: page as unknown as Page,
    port: 3000,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })

  expect(result).toMatchObject({
    error: 'page.goto: Timeout 30000ms exceeded.',
    navigationTimedOut: true,
    status: TestState.Fail,
  })
})

test('runTest does not mark other navigation errors or test timeouts as navigation timeouts', async () => {
  const page = createPage()
  page.goto.mockRejectedValue(new Error('navigation failed'))
  const navigationError = await runTest({
    page: page as unknown as Page,
    port: 3000,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })
  expect(navigationError).not.toHaveProperty('navigationTimedOut')

  const hungPage = createPage()
  const overlayTimeout = new TimeoutError('locator.waitFor: Timeout 1000ms exceeded.')
  hungPage.locator('#TestOverlay').waitFor.mockRejectedValue(overlayTimeout)
  const testTimeout = await runTest({
    page: hungPage as unknown as Page,
    port: 3000,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })
  expect(testTimeout).toMatchObject({ status: TestState.Fail })
  expect(testTimeout).not.toHaveProperty('navigationTimedOut')
})

test('runTest stringifies non-error failures', async () => {
  const page = createPage()
  page.goto.mockRejectedValue('navigation failed')

  const result = await runTest({
    page: page as unknown as Page,
    port: 3000,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })

  expect(result).toMatchObject({
    error: 'navigation failed',
    status: TestState.Fail,
  })
})

test.each(['chromium', 'firefox', 'webkit'])('runTest waits for %s navigation and still reports scenario failure', async (browser) => {
  const page = createPage({ state: 'fail', text: 'scenario failed' })

  const result = await runTest({
    browser,
    page: page as unknown as Page,
    port: 3000,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })

  expect(page.goto).toHaveBeenCalledWith('http://127.0.0.1:3000/tests/about.open.html', {
    waitUntil: browser === 'webkit' ? 'commit' : 'domcontentloaded',
  })
  expect(page.locator).toHaveBeenCalledWith('#TestOverlay')
  expect(result).toMatchObject({ error: 'scenario failed', status: TestState.Fail })
})

test('WebKit commit still fails when the completion overlay cannot be read', async () => {
  const page = createPage()
  page.locator('#TestOverlay').textContent.mockRejectedValue(new Error('completion overlay unavailable'))

  const result = await runTest({
    browser: 'webkit',
    page: page as unknown as Page,
    port: 3000,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })

  expect(result).toMatchObject({ error: 'completion overlay unavailable', status: TestState.Fail })
})

test('getTestUrl resolves test pages against an Electron application origin', () => {
  expect(getTestUrl('sample.hello-world.ts', 'lvce://-/', false, false)).toBe('lvce://-/tests/sample.hello-world.html')
  expect(getTestUrl('sample.hello-world.ts', 'lvce-oss://-/', true, false)).toBe('lvce-oss://-/tests/sample.hello-world.html?traceFocus=true')
})

test('runTest fails fast when an application does not serve test pages', async () => {
  const page = createPage()
  page.goto.mockImplementation(async () => ({ ok: () => false, status: () => 404 }) as never)
  const result = await runTest({
    baseUrl: 'lvce://-/',
    page: page as unknown as Page,
    test: 'sample.hello-world.ts',
    testSrc: '/tmp/e2e/src',
    timeout: 30_000,
  })
  expect(result.status).toBe(TestState.Fail)
  expect(result.error).toBe(
    '[test-with-playwright] lvce://-/tests/sample.hello-world.html returned status 404; the application does not serve test pages',
  )
})

const createTimeoutPage = (): MockPage => {
  const page = createPage()
  page.locator('#TestOverlay').waitFor.mockRejectedValue(new Error("locator.waitFor: Timeout 1000ms exceeded.\nwaiting for locator('#TestOverlay')"))
  return page
}

test('runTest explains a #TestOverlay timeout with failed requests and page errors', async () => {
  const page = createTimeoutPage()
  page.goto.mockImplementation(async () => {
    page.emit('requestfailed', {
      failure: () => ({ errorText: 'net::ERR_CONNECTION_REFUSED' }),
      method: () => 'GET',
      url: () => 'http://127.0.0.1:3000/packages/renderer-worker/dist/rendererWorkerMain.js',
    })
    page.emit('console', {
      location: () => ({ columnNumber: 1, lineNumber: 2, url: 'http://127.0.0.1:3000/test.js' }),
      text: () => 'worker failed to start',
      type: () => 'error',
    })
    page.emit('console', {
      location: () => ({ columnNumber: 0, lineNumber: 0, url: '' }),
      text: () => 'ordinary warning',
      type: () => 'warning',
    })
    page.emit('pageerror', new Error('uncaught startup error'))
    page.emit('crash', page)
  })

  const result = await runTest({
    page: page as unknown as Page,
    port: 3000,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })

  expect(result.status).toBe(TestState.Fail)
  expect(result.error).toContain("waiting for locator('#TestOverlay')\nPage diagnostics while waiting for #TestOverlay:")
  expect(result.error).toContain(
    'request failed: GET http://127.0.0.1:3000/packages/renderer-worker/dist/rendererWorkerMain.js net::ERR_CONNECTION_REFUSED',
  )
  expect(result.error).toContain('console error: worker failed to start (http://127.0.0.1:3000/test.js:2:1)')
  expect(result.error).toContain('uncaught page error: Error: uncaught startup error')
  expect(result.error).toContain('page crashed')
  expect(result.error).not.toContain('ordinary warning')
  expect(page.off).toHaveBeenCalledTimes(page.on.mock.calls.length)
})

test('runTest reports that no page diagnostics were observed for a hung test', async () => {
  const page = createTimeoutPage()

  const result = await runTest({
    page: page as unknown as Page,
    port: 3000,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })

  expect(result).toMatchObject({
    error: expect.stringContaining('No page diagnostics were observed while waiting for #TestOverlay.'),
    status: TestState.Fail,
  })
})

test('runTest bounds timeout diagnostics', async () => {
  const page = createTimeoutPage()
  page.goto.mockImplementation(async () => {
    for (let i = 0; i < 25; i++) {
      page.emit('requestfailed', {
        failure: () => null,
        method: () => 'GET',
        url: () => `http://127.0.0.1:3000/${i}.js`,
      })
    }
  })

  const result = await runTest({
    page: page as unknown as Page,
    port: 3000,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })

  expect(result.error).toContain('request failed: GET http://127.0.0.1:3000/19.js unknown error')
  expect(result.error).not.toContain('http://127.0.0.1:3000/20.js')
  expect(result.error).toContain('5 more diagnostic entries omitted')
})

test('runTest leaves console diagnostics to failOnConsoleMessages on a #TestOverlay timeout', async () => {
  const page = createTimeoutPage()
  page.goto.mockImplementation(async () => {
    page.emit('console', {
      location: () => ({ columnNumber: 0, lineNumber: 0, url: '' }),
      text: () => 'startup error',
      type: () => 'error',
    })
  })

  const result = await runTest({
    failOnConsoleMessages: true,
    page: page as unknown as Page,
    port: 3000,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })

  expect(result.error).toContain('No page diagnostics were observed while waiting for #TestOverlay.')
  expect(result.error?.split('console error: startup error')).toHaveLength(2)
})

test('runTest does not report diagnostics for a test that reports a result', async () => {
  const page = createPage({ state: 'fail', text: 'scenario failed' })
  page.goto.mockImplementation(async () => {
    page.emit('requestfailed', {
      failure: () => ({ errorText: 'net::ERR_ABORTED' }),
      method: () => 'GET',
      url: () => 'http://127.0.0.1:3000/favicon.ico',
    })
  })

  const result = await runTest({
    page: page as unknown as Page,
    port: 3000,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })

  expect(result).toMatchObject({ error: 'scenario failed', status: TestState.Fail })
})

test('runTest reports a non-error #TestOverlay timeout with console errors without a location', async () => {
  const page = createPage()
  page.locator('#TestOverlay').waitFor.mockRejectedValue('overlay wait failed')
  page.goto.mockImplementation(async () => {
    page.emit('console', {
      location: () => ({ columnNumber: 0, lineNumber: 0, url: '' }),
      text: () => 'startup error',
      type: () => 'error',
    })
    page.emit('pageerror', { message: 'uncaught error without stack' })
  })

  const result = await runTest({
    page: page as unknown as Page,
    port: 3000,
    test: 'about.open.js',
    testSrc: '/tmp/tests',
    timeout: 1000,
  })

  expect(result.error).toBe(
    'overlay wait failed\nPage diagnostics while waiting for #TestOverlay:\n  console error: startup error\n  uncaught page error: uncaught error without stack',
  )
})
