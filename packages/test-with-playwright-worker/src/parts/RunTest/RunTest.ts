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

/**
@param {string} absolutePath
@param {number} port
@param {boolean} traceFocus
*/
export const getUrlFromTestFile = (
  absolutePath: string,
  port: number,
  traceFocus: boolean,
  traceRendererWorker: boolean,
): string => {
  const baseName = basename(absolutePath)
  const htmlFileName = baseName.slice(0, -'.js'.length) + '.html'
  const url = new URL(`http://${TestServerHost.testServerHost}:${port}/tests/${htmlFileName}`)
  if (traceFocus) {
    url.searchParams.set('traceFocus', 'true')
  }
  if (traceRendererWorker) {
    url.searchParams.set('traceRendererWorker', 'true')
  }
  return url.href
}

export const navigateToTest = async (page: Page, url: string, browser?: string): Promise<void> => {
  await page.goto(url, {
    waitUntil: browser === 'webkit' ? 'commit' : 'domcontentloaded',
  })
}

export const runTest = async ({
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
  readonly browser?: string
  readonly test: string
  readonly page: Page
  readonly testSrc: string
  readonly port: number
  readonly timeout: number
  readonly traceFocus?: boolean
  readonly traceRendererWorker?: boolean
  readonly failOnConsoleMessages?: boolean
  readonly svgScreenshotOptions?: SvgScreenshotOptions
}): Promise<TestResult> => {
  const start = performance.now()
  const pageMessages = failOnConsoleMessages ? PageMessages.createPageMessages(page) : undefined
  let result: TestResult
  try {
    await ScreenshotMatcher.install(page, dirname(testSrc), updateSvgScreenshots)
    const url = getUrlFromTestFile(test, port, traceFocus, traceRendererWorker)
    await navigateToTest(page, url, browser)
    const testOverlay = page.locator('#TestOverlay')
    await testOverlay.waitFor({
      state: 'visible',
      timeout,
    })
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
