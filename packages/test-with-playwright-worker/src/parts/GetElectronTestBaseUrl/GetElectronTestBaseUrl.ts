// Packaged and development Electron builds use different application schemes,
// so test pages are resolved against the origin of the initial window.
export const getElectronTestBaseUrl = (pageUrl: string): string => {
  const url = new URL(pageUrl)
  if (!url.host) {
    throw new Error(`[test-with-playwright] cannot run test-worker tests from Electron window url ${pageUrl}`)
  }
  return `${url.protocol}//${url.host}/`
}
