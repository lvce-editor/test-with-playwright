// Test modules named `<name>.electron.js` or `<name>.electron.ts` run only in Electron runs.
const electronOnlyTestRegex = /\.electron\.(js|ts)$/

export const isElectronOnlyTest = (name: string): boolean => {
  return electronOnlyTestRegex.test(name)
}
