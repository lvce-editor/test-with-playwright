import type { Page } from '@playwright/test'
import { basename } from 'node:path'
import type { SvgScreenshotOptions } from '../SvgScreenshotOptions/SvgScreenshotOptions.ts'
import type { FinalResult, TestResult } from '../TestResult/TestResult.ts'
import * as RendererWorkerTrace from '../RendererWorkerTrace/RendererWorkerTrace.ts'
import * as RunTest from '../RunTest/RunTest.ts'
import * as TestState from '../TestState/TestState.ts'

export interface TestPage {
  readonly dispose: () => Promise<void>
  readonly page: Page
}

const getResultCounts = (status: number): { failed: number; passed: number; skipped: number } => {
  switch (status) {
    case TestState.Fail:
      return { failed: 1, passed: 0, skipped: 0 }
    case TestState.Pass:
      return { failed: 0, passed: 1, skipped: 0 }
    case TestState.Skip:
      return { failed: 0, passed: 0, skipped: 1 }
    default:
      return { failed: 0, passed: 0, skipped: 0 }
  }
}

/**
@param {{testSrc:string, tests:string[], filter?: string, headless:boolean, page: import('@playwright/test').Page, port:number, timeout:number, onResult:any, onFinalResult:any}} param0
*/
export const runTests = async ({
  baseUrl,
  browser = 'chromium',
  createPage,
  failOnConsoleMessages,
  filter,
  headless,
  onFinalResult,
  onResult,
  page,
  port,
  rendererWorkerTraceDirectory,
  svgScreenshotOptions,
  tests,
  testSrc,
  timeout,
  traceFocus = false,
  updateSvgScreenshots = false,
}: {
  readonly baseUrl?: string
  readonly browser?: string
  readonly createPage?: () => Promise<TestPage>
  readonly updateSvgScreenshots?: boolean
  readonly testSrc: string
  readonly tests: readonly string[]
  readonly filter?: string
  readonly failOnConsoleMessages: boolean
  readonly headless: boolean
  readonly page: Page
  readonly port?: number
  readonly rendererWorkerTraceDirectory?: string
  readonly timeout: number
  readonly onResult: (result: TestResult) => Promise<void>
  readonly onFinalResult: (result: FinalResult) => Promise<void>
  readonly traceFocus?: boolean
  readonly svgScreenshotOptions?: SvgScreenshotOptions
}): Promise<void> => {
  let failed = 0
  let skipped = 0
  let passed = 0
  const start = performance.now()
  // Filter tests if a filter is provided
  const filteredTests = filter ? tests.filter((test) => test.includes(filter)) : tests
  for (const test of filteredTests) {
    let testPage = await createPage?.()
    try {
      const runTestOnPage = (currentPage: Page): Promise<RunTest.RunTestResult> => {
        return RunTest.runTest({
          ...(baseUrl !== undefined && { baseUrl }),
          browser,
          failOnConsoleMessages,
          page: currentPage,
          ...(port !== undefined && { port }),
          test,
          testSrc,
          timeout,
          traceFocus,
          traceRendererWorker: rendererWorkerTraceDirectory !== undefined,
          updateSvgScreenshots,
          ...(svgScreenshotOptions && { svgScreenshotOptions }),
        })
      }
      let runResult = await runTestOnPage(testPage?.page ?? page)
      if (createPage && runResult.navigationTimedOut) {
        // A browser that never commits navigation to the test page has not started the
        // scenario, so retrying once in a fresh browser cannot hide a test failure.
        console.info(`[test-with-playwright] navigation to ${basename(test)} timed out in ${browser}; retrying once in a fresh browser`)
        const timedOutPage = testPage
        testPage = undefined
        await timedOutPage?.dispose()
        testPage = await createPage()
        runResult = await runTestOnPage(testPage.page)
      }
      const { navigationTimedOut: _navigationTimedOut, ...result } = runResult
      if (rendererWorkerTraceDirectory) {
        await RendererWorkerTrace.exportTrace({
          directory: rendererWorkerTraceDirectory,
          page: testPage?.page ?? page,
          test,
        })
      }
      await onResult(result)
      const resultCounts = getResultCounts(result.status)
      failed += resultCounts.failed
      passed += resultCounts.passed
      skipped += resultCounts.skipped
    } finally {
      await testPage?.dispose()
    }
  }
  const end = performance.now()
  await onFinalResult({
    end,
    failed,
    passed,
    skipped,
    start,
  })
}
