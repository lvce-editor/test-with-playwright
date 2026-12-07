import { expect, test } from '@jest/globals'
import { getElectronTestBaseUrl } from '../src/parts/GetElectronTestBaseUrl/GetElectronTestBaseUrl.ts'

test('uses the packaged application origin', () => {
  expect(getElectronTestBaseUrl('lvce://-/')).toBe('lvce://-/')
})

test('uses the development application origin and drops the path', () => {
  expect(getElectronTestBaseUrl('lvce-oss://-/?workspace=file%3A%2F%2F%2Ftmp#chat')).toBe('lvce-oss://-/')
})

test('rejects windows without an application origin', () => {
  expect(() => getElectronTestBaseUrl('about:blank')).toThrow(
    '[test-with-playwright] cannot run test-worker tests from Electron window url about:blank',
  )
})
