export const name = 'sample.electron-test-worker-skipped'

export const skip = 1

export const test = async () => {
  throw new Error('skipped tests must not run')
}
