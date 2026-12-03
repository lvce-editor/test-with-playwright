import type { expect as PlaywrightExpect, Page } from '@playwright/test'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { ElectronLaunch } from '../StartElectron/StartElectron.ts'
import type { SvgScreenshotOptions } from '../SvgScreenshotOptions/SvgScreenshotOptions.ts'
import type { TestResult } from '../TestResult/TestResult.ts'
import * as CaptureSvgScreenshot from '../CaptureSvgScreenshot/CaptureSvgScreenshot.ts'
import * as PageMessages from '../PageMessages/PageMessages.ts'
import * as TestState from '../TestState/TestState.ts'

interface ElectronTestModule {
  readonly skip?: number
  readonly test: (context: {
    readonly Locator: (selector: string) => ReturnType<Page['locator']>
    readonly electronApp: ElectronLaunch['electronApp']
    readonly expect: typeof PlaywrightExpect
    readonly page: Page
  }) => Promise<void>
}

const importTestModule = async (testSrc: string, test: string): Promise<ElectronTestModule> => {
  const testPath = join(testSrc, test)
  const testModule = await import(pathToFileURL(testPath).toString())
  return testModule as ElectronTestModule
}

const withTimeout = async <T>(promise: Promise<T>, timeout: number): Promise<T> => {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Electron test timed out after ${timeout}ms`))
    }, timeout)
    void (async (): Promise<void> => {
      try {
        const value = await promise
        resolve(value)
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)))
      } finally {
        clearTimeout(timer)
      }
    })()
  })
}

export const runElectronTest = async ({
  electronApp,
  failOnConsoleMessages,
  page,
  svgScreenshotOptions,
  test,
  testSrc,
  timeout,
}: {
  readonly electronApp: ElectronLaunch['electronApp']
  readonly page: Page
  readonly test: string
  readonly testSrc: string
  readonly timeout: number
  readonly failOnConsoleMessages?: boolean
  readonly svgScreenshotOptions?: SvgScreenshotOptions
}): Promise<TestResult> => {
  const start = performance.now()
  const pageMessages = failOnConsoleMessages ? PageMessages.createPageMessages(page) : undefined
  let result: TestResult
  try {
    const testModule = await importTestModule(testSrc, test)
    if (testModule.skip) {
      const end = performance.now()
      result = {
        end,
        error: '',
        name: test,
        start,
        status: TestState.Skip,
      }
    } else {
      const { expect } = await import('@playwright/test')
      await withTimeout(
        testModule.test({
          electronApp,
          expect,
          Locator: page.locator.bind(page),
          page,
        }),
        timeout,
      )
      if (svgScreenshotOptions) {
        await CaptureSvgScreenshot.captureSvgScreenshot({
          options: svgScreenshotOptions,
          page,
          test,
        })
      }
      const end = performance.now()
      result = {
        end,
        error: '',
        name: test,
        start,
        status: TestState.Pass,
      }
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
