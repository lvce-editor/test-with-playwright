export interface E2eConfig {
  browser?: 'chromium' | 'firefox' | 'webkit'
  coverage?: boolean
  coverageInclude?: string
  coverageTarget?: string
  coverageThreshold?: number
  electronArgs?: string[]
  electronCacheDir?: string
  electronEnv?: string[]
  electronPath?: string
  electronTestRunner?: 'playwright' | 'test-worker'
  electronVersion?: string
  failOnConsoleMessages?: boolean
  filter?: string
  headless?: boolean
  link?: string[]
  onlyExtension?: string
  reusePage?: boolean
  runtime?: 'browser' | 'electron'
  serverPath?: string
  svgScreenshotDir?: string
  svgScreenshotSelector?: string
  testPath?: string
  timeout?: number
  traceFocus?: boolean
  traceRendererWorker?: boolean
  updateSvgScreenshots?: boolean
}
