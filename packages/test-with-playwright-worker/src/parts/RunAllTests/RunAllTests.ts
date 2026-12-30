import { get } from '@lvce-editor/rpc-registry'
import { join } from 'node:path'
import type { SvgScreenshotOptions } from '../SvgScreenshotOptions/SvgScreenshotOptions.ts'
import type { FinalResult, TestResult } from '../TestResult/TestResult.ts'
import * as Assert from '../Assert/Assert.ts'
import * as BrowserTraceTimeline from '../BrowserTraceTimeline/BrowserTraceTimeline.ts'
import * as CliCommandType from '../CliCommandType/CliCommandType.ts'
import * as GetElectronTestBaseUrl from '../GetElectronTestBaseUrl/GetElectronTestBaseUrl.ts'
import * as GetElectronTestWorkerRuntimeOptions from '../GetElectronTestWorkerRuntimeOptions/GetElectronTestWorkerRuntimeOptions.ts'
import * as GetTests from '../GetTests/GetTests.ts'
import * as RendererWorkerTrace from '../RendererWorkerTrace/RendererWorkerTrace.ts'
import * as RouteElectronOnlyTestLinks from '../RouteElectronOnlyTestLinks/RouteElectronOnlyTestLinks.ts'
import { Cli } from '../RpcId/RpcId.ts'
import * as RunElectronTests from '../RunElectronTests/RunElectronTests.ts'
import * as RunTests from '../RunTests/RunTests.ts'
import * as RunTestsWithReusedPage from '../RunTestsWithReusedPage/RunTestsWithReusedPage.ts'
import * as RunWithJavascriptCoverage from '../RunWithJavascriptCoverage/RunWithJavascriptCoverage.ts'
import * as SetupTests from '../SetupTests/SetupTests.ts'
import * as StartBrowser from '../StartBrowser/StartBrowser.ts'
import * as StartElectron from '../StartElectron/StartElectron.ts'
import * as TearDownTests from '../TearDownTests/TearDownTests.ts'

export interface BrowserRuntimeOptions {
  readonly link?: readonly string[]
  readonly serverPath?: string
  readonly type: 'browser'
}

const assertCoverageOptions = (
  coverageTarget: string | undefined,
  coverageInclude: string | undefined,
  coverageThreshold: number | undefined,
): void => {
  if (coverageTarget !== undefined) {
    Assert.string(coverageTarget)
  }
  if (coverageInclude !== undefined) {
    Assert.string(coverageInclude)
  }
  if (coverageThreshold !== undefined) {
    Assert.number(coverageThreshold)
  }
}

export interface ElectronRuntimeOptions {
  readonly args: readonly string[]
  readonly env: Record<string, string>
  readonly executablePath: string
  // `playwright` runs Node test modules; `test-worker` runs the browser test pages inside the app.
  readonly testRunner?: 'playwright' | 'test-worker'
  readonly type: 'electron'
}

const runElectronRuntime = async ({
  coverage,
  coverageInclude,
  coverageTarget,
  coverageThreshold,
  cwd,
  extensionPath,
  failOnConsoleMessages,
  filter,
  headless,
  onFinalResult,
  onResult,
  runtimeOptions,
  signal,
  svgScreenshotOptions,
  testPath,
  testSrc,
  timeout,
  updateSvgScreenshots,
}: {
  readonly coverage: boolean
  readonly coverageInclude: string | undefined
  readonly coverageTarget: string | undefined
  readonly coverageThreshold: number | undefined
  readonly cwd: string
  readonly extensionPath: string
  readonly failOnConsoleMessages: boolean
  readonly filter: string | undefined
  readonly headless: boolean
  readonly onFinalResult: (result: FinalResult) => Promise<void>
  readonly onResult: (result: TestResult) => Promise<void>
  readonly runtimeOptions: ElectronRuntimeOptions
  readonly signal: AbortSignal
  readonly svgScreenshotOptions: SvgScreenshotOptions | undefined
  readonly testPath: string
  readonly testSrc: string
  readonly timeout: number
  readonly updateSvgScreenshots: boolean
}): Promise<void> => {
  const tests = await GetTests.getTests(testSrc, true)
  const useTestWorker = runtimeOptions.testRunner === 'test-worker'
  await using electron = await StartElectron.startElectron({
    runtimeOptions: useTestWorker
      ? GetElectronTestWorkerRuntimeOptions.getElectronTestWorkerRuntimeOptions({
          cwd,
          extensionPath,
          runtimeOptions,
          testPath,
        })
      : runtimeOptions,
    signal,
  })
  const filterOption = filter === undefined ? undefined : { filter }
  await RunWithJavascriptCoverage.runWithJavascriptCoverage({
    coverage,
    ...(coverageTarget !== undefined && { coverageTarget }),
    ...(coverageInclude !== undefined && { coverageInclude }),
    ...(coverageThreshold !== undefined && { coverageThreshold }),
    cwd,
    page: electron.page,
    run: async () => {
      if (useTestWorker) {
        // Navigating before the initial workbench finishes loading closes the window.
        await electron.page.waitForLoadState('load')
        await RunTests.runTests({
          ...filterOption,
          baseUrl: GetElectronTestBaseUrl.getElectronTestBaseUrl(electron.page.url()),
          failOnConsoleMessages,
          headless,
          onFinalResult,
          onResult,
          page: electron.page,
          tests,
          testSrc,
          timeout,
          updateSvgScreenshots,
          ...(svgScreenshotOptions && { svgScreenshotOptions }),
        })
        return
      }
      await RunElectronTests.runElectronTests({
        ...filterOption,
        electronApp: electron.electronApp,
        failOnConsoleMessages,
        onFinalResult,
        onResult,
        page: electron.page,
        tests,
        testSrc,
        timeout,
        ...(svgScreenshotOptions && { svgScreenshotOptions }),
      })
    },
  })
}

/**
@param {string} extensionPath
@param {string} testPath
@param {string} cwd
@param {'chromium'|'firefox'|'webkit'} browser
@param {boolean} headless
@param {number} timeout
@param {string} serverPath
@param {boolean} traceFocus
@param {string} filter
@param {boolean} reusePage
@param {boolean} coverage
@param {boolean} traceRendererWorker
*/
export const runAllTests = async (
  extensionPath: string,
  testPath: string,
  cwd: string,
  browser: 'chromium' | 'firefox' | 'webkit',
  headless: boolean,
  timeout: number,
  runtimeOptions: BrowserRuntimeOptions | ElectronRuntimeOptions,
  traceFocus: boolean,
  filter: string | undefined,
  reusePage: boolean,
  svgScreenshotOptions: SvgScreenshotOptions | undefined,
  coverage: boolean,
  coverageInclude: string | undefined,
  coverageTarget: string | undefined,
  coverageThreshold: number | undefined,
  traceRendererWorker: boolean,
  failOnConsoleMessages: boolean,
  updateSvgScreenshots: boolean = false,
): Promise<void> => {
  Assert.string(extensionPath)
  Assert.string(testPath)
  Assert.string(cwd)
  Assert.string(browser)
  Assert.boolean(headless)
  Assert.number(timeout)
  Assert.object(runtimeOptions)
  Assert.boolean(reusePage)
  Assert.boolean(coverage)
  assertCoverageOptions(coverageTarget, coverageInclude, coverageThreshold)
  Assert.boolean(traceRendererWorker)
  Assert.boolean(failOnConsoleMessages)
  if (svgScreenshotOptions !== undefined) {
    Assert.object(svgScreenshotOptions)
  }
  const rpc = get(Cli)
  const controller = new AbortController()
  const { signal } = controller
  const testSrc = join(testPath, 'src')
  const rendererWorkerTraceDirectory = join(cwd, 'renderer-worker-traces')
  if (traceRendererWorker) {
    await RendererWorkerTrace.prepareDirectory(rendererWorkerTraceDirectory)
  }
  const onResult = async (result: TestResult): Promise<void> => {
    await rpc.invoke(CliCommandType.HandleResult, result)
  }
  const onFinalResult = async (finalResult: FinalResult): Promise<void> => {
    await rpc.invoke(CliCommandType.HandleFinalResult, finalResult)
  }
  if (runtimeOptions.type === 'electron') {
    await runElectronRuntime({
      coverage,
      coverageInclude,
      coverageTarget,
      coverageThreshold,
      cwd,
      extensionPath,
      failOnConsoleMessages,
      filter,
      headless,
      onFinalResult,
      onResult,
      runtimeOptions,
      signal,
      svgScreenshotOptions,
      testPath,
      testSrc,
      timeout,
      updateSvgScreenshots,
    })
    return
  }
  const filterOption = filter === undefined ? undefined : { filter }
  const { child, dispose, page, port } = await SetupTests.setupTests({
    browser,
    headless,
    onlyExtension: extensionPath,
    ...(runtimeOptions.serverPath && { serverPath: runtimeOptions.serverPath }),
    ...(runtimeOptions.link && runtimeOptions.link.length > 0 && { link: runtimeOptions.link }),
    signal,
    testPath,
  })
  try {
    if (traceRendererWorker) {
      await page.addInitScript(BrowserTraceTimeline.install)
    }
    if (reusePage) {
      await RouteElectronOnlyTestLinks.routeElectronOnlyTestLinks(page)
      await RunWithJavascriptCoverage.runWithJavascriptCoverage({
        coverage,
        ...(coverageTarget !== undefined && { coverageTarget }),
        ...(coverageInclude !== undefined && { coverageInclude }),
        ...(coverageThreshold !== undefined && { coverageThreshold }),
        cwd,
        page,
        run: async () => {
          await RunTestsWithReusedPage.runTestsWithReusedPage({
            browser,
            testPath,
            updateSvgScreenshots,
            ...filterOption,
            failOnConsoleMessages,
            onFinalResult,
            onResult,
            page,
            port,
            timeout,
            traceFocus,
            ...(traceRendererWorker && {
              rendererWorkerTraceDirectory,
            }),
          })
        },
      })
      return
    }
    const tests = await GetTests.getTests(testSrc)
    let initialBrowserAvailable = true
    // WebKit requires a fresh persistent context for each scenario.
    const createPage =
      browser === 'webkit'
        ? async (): Promise<RunTests.TestPage> => {
            signal.throwIfAborted()
            if (initialBrowserAvailable) {
              initialBrowserAvailable = false
              return { dispose, page }
            }
            const nextBrowser = await StartBrowser.startBrowser({ browser, headless, signal })
            try {
              if (traceRendererWorker) {
                await nextBrowser.page.addInitScript(BrowserTraceTimeline.install)
              }
              return nextBrowser
            } catch (error) {
              await nextBrowser.dispose()
              throw error
            }
          }
        : undefined
    await RunWithJavascriptCoverage.runWithJavascriptCoverage({
      coverage,
      cwd,
      page,
      run: async () => {
        await RunTests.runTests({
          browser,
          failOnConsoleMessages,
          updateSvgScreenshots,
          ...(createPage && { createPage }),
          ...filterOption,
          headless,
          onFinalResult,
          onResult,
          page,
          port,
          tests,
          testSrc,
          timeout,
          traceFocus,
          ...(traceRendererWorker && {
            rendererWorkerTraceDirectory,
          }),
          ...(svgScreenshotOptions && { svgScreenshotOptions }),
        })
      },
    })
  } finally {
    try {
      await TearDownTests.tearDownTests({
        child,
        controller,
      })
    } finally {
      await dispose()
    }
  }
}
