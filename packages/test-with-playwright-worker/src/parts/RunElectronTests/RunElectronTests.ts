import type { Page } from '@playwright/test'
import type { ElectronLaunch } from '../StartElectron/StartElectron.ts'
import type { SvgScreenshotOptions } from '../SvgScreenshotOptions/SvgScreenshotOptions.ts'
import type { FinalResult, TestResult } from '../TestResult/TestResult.ts'
import * as RunElectronTest from '../RunElectronTest/RunElectronTest.ts'
import * as TestState from '../TestState/TestState.ts'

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

export const runElectronTests = async ({
  electronApp,
  failOnConsoleMessages,
  filter,
  onFinalResult,
  onResult,
  page,
  svgScreenshotOptions,
  tests,
  testSrc,
  timeout,
}: {
  readonly electronApp: ElectronLaunch['electronApp']
  readonly filter?: string
  readonly failOnConsoleMessages: boolean
  readonly onFinalResult: (result: FinalResult) => Promise<void>
  readonly onResult: (result: TestResult) => Promise<void>
  readonly page: Page
  readonly tests: readonly string[]
  readonly testSrc: string
  readonly timeout: number
  readonly svgScreenshotOptions?: SvgScreenshotOptions
}): Promise<void> => {
  let failed = 0
  let skipped = 0
  let passed = 0
  const start = performance.now()
  const filteredTests = filter ? tests.filter((test) => test.includes(filter)) : tests
  for (const test of filteredTests) {
    const result = await RunElectronTest.runElectronTest({
      electronApp,
      failOnConsoleMessages,
      page,
      test,
      testSrc,
      timeout,
      ...(svgScreenshotOptions && { svgScreenshotOptions }),
    })
    await onResult(result)
    const resultCounts = getResultCounts(result.status)
    failed += resultCounts.failed
    passed += resultCounts.passed
    skipped += resultCounts.skipped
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
