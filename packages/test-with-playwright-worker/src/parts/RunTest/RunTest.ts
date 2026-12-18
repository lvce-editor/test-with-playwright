import type { Page } from '@playwright/test'
import { basename, dirname } from 'node:path'
import type { SvgScreenshotOptions } from '../SvgScreenshotOptions/SvgScreenshotOptions.ts'
import type { TestResult } from '../TestResult/TestResult.ts'
import * as CaptureSvgScreenshot from '../CaptureSvgScreenshot/CaptureSvgScreenshot.ts'
import * as GetTestState from '../GetTestState/GetTestState.ts'
import * as PageMessages from '../PageMessages/PageMessages.ts'
import * as ScreenshotMatcher from '../ScreenshotMatcher/ScreenshotMatcher.ts'
import * as TestServerHost from '../TestServerHost/TestServerHost.ts'
import * as TestState from '../TestState/TestState.ts'
import * as TimeoutDiagnostics from '../TimeoutDiagnostics/TimeoutDiagnostics.ts'

/**
@param {string} absolutePath
@param {number} port
@param {boolean} traceFocus
*/
export const getTestUrl = (absolutePath: string, baseUrl: string, traceFocus: boolean, traceRendererWorker: boolean): string => {
  const baseName = basename(absolutePath)
  const htmlFileName = baseName.slice(0, -'.js'.length) + '.html'
  const url = new URL(`/tests/${htmlFileName}`, baseUrl)
  if (traceFocus) {
    url.searchParams.set('traceFocus', 'true')
  }
  if (traceRendererWorker) {
    url.searchParams.set('traceRendererWorker', 'true')
  }
  return url.href
}

export const getUrlFromTestFile = (absolutePath: string, port: number, traceFocus: boolean, traceRendererWorker: boolean): string => {
  return getTestUrl(absolutePath, `http://${TestServerHost.testServerHost}:${port}/`, traceFocus, traceRendererWorker)
}

const getPort = (port: number | undefined): number => {
  if (port === undefined) {
    throw new Error('[test-with-playwright] expected a test server port or base url')
  }
  return port
}

export const navigateToTest = async (page: Page, url: string, browser?: string): Promise<void> => {
  await page.goto(url, {
    waitUntil: browser === 'webkit' ? 'commit' : 'domcontentloaded',
  })
}

// Electron apps without test page support answer with 404 instead of loading the workbench.
const navigateToApplicationTest = async (page: Page, url: string): Promise<void> => {
  const response = await page.goto(url, { waitUntil: 'domcontentloaded' })
  if (response && !response.ok()) {
    throw new Error(`[test-with-playwright] ${url} returned status ${response.status()}; the application does not serve test pages`)
  }
}

export const runTest = async ({
  baseUrl,
  browser,
  failOnConsoleMessages,
  page,
  port,
  svgScreenshotOptions,
  test,
  testSrc,
  timeout,
  traceFocus = false,
  traceRendererWorker = false,
  updateSvgScreenshots = false,
}: {
  readonly updateSvgScreenshots?: boolean
  // Application origin serving `/tests/<name>.html`; defaults to the local test server.
  readonly baseUrl?: string
  readonly browser?: string
  readonly test: string
  readonly page: Page
  readonly testSrc: string
  readonly port?: number
  readonly timeout: number
  readonly traceFocus?: boolean
  readonly traceRendererWorker?: boolean
  readonly failOnConsoleMessages?: boolean
  readonly svgScreenshotOptions?: SvgScreenshotOptions
}): Promise<TestResult> => {
  const start = performance.now()
  const pageMessages = failOnConsoleMessages ? PageMessages.createPageMessages(page) : undefined
  const timeoutDiagnostics = TimeoutDiagnostics.createTimeoutDiagnostics(page, !failOnConsoleMessages)
  let result: TestResult
  try {
    await ScreenshotMatcher.install(page, dirname(testSrc), updateSvgScreenshots)
    const url =
      baseUrl === undefined
        ? getUrlFromTestFile(test, getPort(port), traceFocus, traceRendererWorker)
        : getTestUrl(test, baseUrl, traceFocus, traceRendererWorker)
    await (baseUrl === undefined ? navigateToTest(page, url, browser) : navigateToApplicationTest(page, url))
    const testOverlay = page.locator('#TestOverlay')
    try {
      await testOverlay.waitFor({
        state: 'visible',
        timeout,
      })
    } catch (error) {
      timeoutDiagnostics.dispose()
      const message = error instanceof Error ? error.message : String(error)
      throw new Error(`${message}\n${TimeoutDiagnostics.formatTimeoutDiagnostics(timeoutDiagnostics.entries)}`)
    }
    const text = await testOverlay.textContent()
    const testOverlayState = await testOverlay.getAttribute('data-state')
    const { status } = GetTestState.getTestState(testOverlayState, text || '')
    if (svgScreenshotOptions && status === TestState.Pass) {
      await CaptureSvgScreenshot.captureSvgScreenshot({
        options: svgScreenshotOptions,
        page,
        test,
      })
    }
    const end = performance.now()
    result = {
      end,
      error: text,
      name: test,
      start,
      status,
    }
  } catch (error) {
    const end = performance.now()
    const message = error instanceof Error ? error.message : String(error)
    result = {
      end,
      error: message,
      name: test,
      start,
      status: TestState.Fail,
    }
  } finally {
    pageMessages?.dispose()
    timeoutDiagnostics.dispose()
  }
  if (pageMessages && pageMessages.messages.length > 0) {
    const messages = PageMessages.formatPageMessages(pageMessages.messages)
    result = {
      ...result,
      error: result.error ? `${result.error}\n${messages}` : messages,
      status: TestState.Fail,
    }
  }
  return result
}
