import * as ErrorCodes from '../ErrorCodes/ErrorCodes.ts'

export class NoTestFilesFoundError extends Error {
  readonly code = ErrorCodes.E_NO_TEST_FILES

  constructor(root: string) {
    super(`No test files found at ${root}`)
  }
}
