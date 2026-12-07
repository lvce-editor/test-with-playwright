import { resolve } from 'node:path'

interface ElectronRuntimeOptions {
  readonly args: readonly string[]
  readonly env: Record<string, string>
  readonly executablePath: string
  readonly type: 'electron'
}

// The Electron shared process serves test modules from TEST_PATH and loads
// the extension under test from ONLY_EXTENSION, like the browser test server.
export const getElectronTestWorkerRuntimeOptions = <T extends ElectronRuntimeOptions>({
  cwd,
  extensionPath,
  runtimeOptions,
  testPath,
}: {
  readonly cwd: string
  readonly extensionPath: string
  readonly runtimeOptions: T
  readonly testPath: string
}): T => {
  return {
    ...runtimeOptions,
    env: {
      ...runtimeOptions.env,
      ...(extensionPath && { ONLY_EXTENSION: resolve(cwd, extensionPath) }),
      TEST_PATH: resolve(cwd, testPath),
    },
  }
}
