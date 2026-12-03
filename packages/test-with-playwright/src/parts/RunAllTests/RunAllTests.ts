import { NodeWorkerRpcParent } from '@lvce-editor/rpc'
import { fileURLToPath } from 'node:url'
import type { commandMap as defaultCommandMap } from '../CommandMap/CommandMap.ts'
import type { getRuntimeOptions } from '../GetRuntimeOptions/GetRuntimeOptions.ts'
import * as TestWorkerCommandType from '../TestWorkerCommandType/TestWorkerCommandType.ts'

interface RunAllTestsParams {
  browser: 'chromium' | 'firefox' | 'webkit'
  commandMap: typeof defaultCommandMap
  coverage: boolean
  coverageInclude?: string
  coverageTarget?: string
  coverageThreshold?: number
  cwd: string
  failOnConsoleMessages: boolean
  filter?: string
  headless: boolean
  onlyExtension: string
  reusePage: boolean
  runtimeOptions: Awaited<ReturnType<typeof getRuntimeOptions>>
  svgScreenshotOptions?: {
    readonly directory: string
    readonly name: string
    readonly selector?: string
    readonly update: boolean
  }
  testPath: string
  testWorkerUri: string
  timeout: number
  traceFocus?: boolean
  traceRendererWorker: boolean
  updateSvgScreenshots?: boolean
}

export const runAllTests = async ({
  browser,
  commandMap,
  coverage,
  coverageInclude,
  coverageTarget,
  coverageThreshold,
  cwd,
  failOnConsoleMessages,
  filter,
  headless,
  onlyExtension,
  reusePage,
  runtimeOptions,
  svgScreenshotOptions,
  testPath,
  testWorkerUri,
  timeout,
  traceFocus,
  traceRendererWorker,
  updateSvgScreenshots = false,
}: Readonly<RunAllTestsParams>): Promise<void> => {
  // TODO use `using` once supported
  const path = fileURLToPath(testWorkerUri)
  const rpc = await NodeWorkerRpcParent.create({
    argv: [`--browser=${browser}`],
    commandMap,
    path,
    stdio: 'inherit',
  })
  await rpc.invoke(
    TestWorkerCommandType.RunAllTests,
    onlyExtension,
    testPath,
    cwd,
    browser,
    headless,
    timeout,
    runtimeOptions,
    traceFocus,
    filter,
    reusePage,
    svgScreenshotOptions,
    coverage,
    coverageInclude,
    coverageTarget,
    coverageThreshold,
    traceRendererWorker,
    failOnConsoleMessages,
    updateSvgScreenshots,
  )
  await rpc.dispose()
}
