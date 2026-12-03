import * as ErrorCodes from '../ErrorCodes/ErrorCodes.ts'

/**
@param {unknown} error
*/
export const isEnoentError = (error: unknown): boolean => {
  return !!error && typeof error === 'object' && 'code' in error && error.code === ErrorCodes.ENOENT
}
