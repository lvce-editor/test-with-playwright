import { resolve } from 'node:path'
import * as GetElectronVersion from '../GetElectronVersion/GetElectronVersion.ts'
import * as PrepareElectronApp from '../PrepareElectronApp/PrepareElectronApp.ts'

interface GetRuntimeOptionsOptions {
  readonly cwd: string
  readonly electronArgs?: readonly string[]
  readonly electronCacheDir?: string
  readonly electronEnv?: readonly string[]
  readonly electronPath?: string
  readonly electronTestRunner?: 'playwright' | 'test-worker'
  readonly electronVersion?: string
  readonly link?: readonly string[]
  readonly runtime?: string
  readonly serverPath?: string
}

interface BrowserRuntimeOptions {
  readonly link?: readonly string[]
  readonly serverPath?: string
  readonly type: 'browser'
}

interface ElectronRuntimeOptions {
  readonly args: readonly string[]
  readonly env: Record<string, string>
  readonly executablePath: string
  readonly testRunner: 'playwright' | 'test-worker'
  readonly type: 'electron'
}

const parseElectronEnv = (electronEnv: readonly string[] | undefined): Record<string, string> => {
  const env: Record<string, string> = Object.create(null)
  if (!electronEnv) {
    return env
  }
  for (const item of electronEnv) {
    const index = item.indexOf('=')
    if (index === -1) {
      env[item] = ''
      continue
    }
    const key = item.slice(0, index)
    const value = item.slice(index + 1)
    env[key] = value
  }
  return env
}

// The app loads linked extensions and worker builds, such as a local workers-view
// build, instead of their bundled versions.
const getElectronLinkArgs = (cwd: string, link: readonly string[] | undefined): readonly string[] => {
  return link?.map((path) => `--link=${resolve(cwd, path)}`) || []
}

const getElectronAppVersion = async ({
  cwd,
  electronPath,
  electronVersion,
  serverPath,
}: {
  readonly cwd: string
  readonly electronPath: string | undefined
  readonly electronVersion: string | undefined
  readonly serverPath: string | undefined
}): Promise<string | undefined> => {
  if (electronVersion) {
    return GetElectronVersion.normalizeVersion(electronVersion)
  }
  if (electronPath) {
    return undefined
  }
  return GetElectronVersion.getElectronVersion({
    cwd,
    ...(serverPath && { serverPath }),
  })
}

const getBrowserRuntimeOptions = (
  serverPath: string | undefined,
  link: readonly string[] | undefined,
): BrowserRuntimeOptions => {
  if (serverPath) {
    return {
      ...(link && link.length > 0 && { link }),
      serverPath,
      type: 'browser',
    }
  }
  if (link && link.length > 0) {
    return {
      link,
      type: 'browser',
    }
  }
  return {
    type: 'browser',
  }
}

export const getRuntimeOptions = async ({
  cwd,
  electronArgs,
  electronCacheDir,
  electronEnv,
  electronPath,
  electronTestRunner = 'playwright',
  electronVersion,
  link,
  runtime,
  serverPath,
}: GetRuntimeOptionsOptions): Promise<BrowserRuntimeOptions | ElectronRuntimeOptions> => {
  if (runtime !== undefined && runtime !== 'browser' && runtime !== 'electron') {
    throw new Error(`[test-with-playwright] unsupported runtime: ${runtime}`)
  }
  if (runtime !== 'electron') {
    return getBrowserRuntimeOptions(serverPath, link)
  }
  const cacheDir = resolve(cwd, electronCacheDir || '.test-with-playwright/electron')
  const version = await getElectronAppVersion({ cwd, electronPath, electronVersion, serverPath })
  const executablePath = await PrepareElectronApp.prepareElectronApp({
    cacheDir,
    ...(electronPath && { electronPath: resolve(cwd, electronPath) }),
    ...(version && { version }),
  })
  return {
    args: [...getElectronLinkArgs(cwd, link), ...(electronArgs || [])],
    env: parseElectronEnv(electronEnv),
    executablePath,
    testRunner: electronTestRunner,
    type: 'electron',
  }
}
