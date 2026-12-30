import type { Dirent } from 'node:fs'
import { VError } from '@lvce-editor/verror'
import { readdir } from 'node:fs/promises'
import * as IsElectronOnlyTest from '../IsElectronOnlyTest/IsElectronOnlyTest.ts'
import * as IsEnoentError from '../IsEnoentError/IsEnoentError.ts'
import * as IsTestFile from '../IsTestFile/IsTestFile.ts'
import { NoTestFilesFoundError } from '../NoTestFilesFoundError/NoTestFilesFoundError.ts'

const getName = (dirent: Dirent): string => {
  return dirent.name
}

const isRunnableInBrowser = (name: string): boolean => {
  return !IsElectronOnlyTest.isElectronOnlyTest(name)
}

/**
@param {string} testSrc
@param {boolean} includeElectronOnly
*/
export const getTests = async (testSrc: string, includeElectronOnly: boolean = false): Promise<string[]> => {
  try {
    const dirents = await readdir(testSrc, {
      withFileTypes: true,
    })
    const names = dirents.filter(IsTestFile.isTestFile).map(getName)
    return includeElectronOnly ? names : names.filter(isRunnableInBrowser)
  } catch (error) {
    if (IsEnoentError.isEnoentError(error)) {
      throw new NoTestFilesFoundError(testSrc)
    }
    throw new VError(error, `Failed to get test files`)
  }
}
