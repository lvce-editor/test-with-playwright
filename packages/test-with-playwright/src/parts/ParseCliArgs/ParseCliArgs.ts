import parseArgv from 'minimist'

interface ParsedCliArgs {
  browser?: string
  coverage?: boolean
  coverageInclude?: string
  coverageTarget?: string
  coverageThreshold?: number
  electronArgs?: string[]
  electronCacheDir?: string
  electronEnv?: string[]
  electronPath?: string
  electronTestRunner?: string
  electronVersion?: string
  failOnConsoleMessages?: boolean
  filter?: string
  headless?: boolean
  help?: boolean
  onlyExtension?: string
  reusePage?: boolean
  runtime?: string
  serverPath?: string
  svgScreenshotDir?: string
  svgScreenshotSelector?: string
  testPath?: string
  timeout?: number
  traceFocus?: boolean
  traceRendererWorker?: boolean
  updateSvgScreenshots?: boolean
}

const toCliString = (value: unknown): string => {
  if (typeof value === 'string') {
    return value
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  throw new TypeError('expected cli argument value to be a string, number, or boolean')
}

const toStringArray = (value: unknown): string[] | undefined => {
  if (value === undefined) {
    return undefined
  }
  if (Array.isArray(value)) {
    return value.map(toCliString)
  }
  return [toCliString(value)]
}

const toPositiveNumber = (value: unknown, name: string): number => {
  const number = Number(toCliString(value))
  if (!Number.isFinite(number) || number <= 0) {
    throw new TypeError(`expected ${name} to be a positive number`)
  }
  return number
}

const toPercentage = (value: unknown): number => {
  const number = Number(toCliString(value))
  if (!Number.isFinite(number) || number < 0 || number > 100) {
    throw new TypeError('expected --coverage-threshold to be a percentage from 0 to 100')
  }
  return number
}

const setOptionalPositiveNumber = (
  result: ParsedCliArgs,
  key: keyof ParsedCliArgs,
  value: unknown,
  name: string,
): void => {
  if (value !== undefined) {
    result[key] = toPositiveNumber(value, name) as never
  }
}

const setOptionalString = (result: ParsedCliArgs, key: keyof ParsedCliArgs, value: unknown): void => {
  if (value) {
    result[key] = toCliString(value) as never
  }
}

const setFlag = (result: ParsedCliArgs, key: keyof ParsedCliArgs, value: unknown): void => {
  if (value !== undefined) {
    result[key] = (value !== false && value !== 'false') as never
  }
}

const getRuntime = (parsed: Record<string, unknown>): string | undefined => {
  if (parsed.electron) {
    return 'electron'
  }
  if (parsed.runtime) {
    return toCliString(parsed.runtime)
  }
  return undefined
}

export const parseCliArgs = (argv: string[]): ParsedCliArgs => {
  const parsed = parseArgv(argv)
  const result: ParsedCliArgs = Object.create(null)
  if (parsed.browser) {
    result.browser = String(parsed.browser)
  }
  setFlag(result, 'coverage', parsed.coverage)
  setOptionalString(result, 'coverageTarget', parsed['coverage-target'])
  setOptionalString(result, 'coverageInclude', parsed['coverage-include'])
  if (parsed['coverage-threshold'] !== undefined) {
    result.coverageThreshold = toPercentage(parsed['coverage-threshold'])
  }
  const runtime = getRuntime(parsed)
  if (runtime) {
    result.runtime = runtime
  }
  if (parsed.filter !== undefined) {
    result.filter = String(parsed.filter)
  }
  if (parsed.help || parsed.h) {
    result.help = true
  }
  setFlag(result, 'headless', parsed.headless)
  setFlag(result, 'failOnConsoleMessages', parsed['fail-on-console-messages'])
  if (parsed['only-extension']) {
    result.onlyExtension = String(parsed['only-extension'])
  }
  setFlag(result, 'reusePage', parsed['reuse-page'])
  if (parsed['test-path']) {
    result.testPath = String(parsed['test-path'])
  }
  setOptionalPositiveNumber(result, 'timeout', parsed.timeout, '--timeout')
  if (parsed['server-path']) {
    result.serverPath = String(parsed['server-path'])
  }
  setOptionalString(result, 'svgScreenshotDir', parsed['svg-screenshot-dir'])
  setOptionalString(result, 'svgScreenshotSelector', parsed['svg-screenshot-selector'])
  if (parsed['electron-path']) {
    result.electronPath = String(parsed['electron-path'])
  }
  setOptionalString(result, 'electronTestRunner', parsed['electron-test-runner'])
  if (parsed['electron-version']) {
    result.electronVersion = String(parsed['electron-version'])
  }
  if (parsed['electron-cache-dir']) {
    result.electronCacheDir = String(parsed['electron-cache-dir'])
  }
  const electronArgs = toStringArray(parsed['electron-arg'])
  if (electronArgs) {
    result.electronArgs = electronArgs
  }
  const electronEnv = toStringArray(parsed['electron-env'])
  if (electronEnv) {
    result.electronEnv = electronEnv
  }
  setFlag(result, 'traceFocus', parsed['trace-focus'])
  setFlag(result, 'traceRendererWorker', parsed['trace-renderer-worker'])
  setFlag(result, 'updateSvgScreenshots', parsed['update-screenshots'] ?? parsed['update-svg-screenshots'])
  return result
}
