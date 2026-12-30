import type { Page, Route } from '@playwright/test'
import * as RemoveElectronOnlyTestLinks from '../RemoveElectronOnlyTestLinks/RemoveElectronOnlyTestLinks.ts'

const isTestOverviewUrl = (url: URL): boolean => {
  return url.pathname === '/tests/'
}

const handleTestOverview = async (route: Route): Promise<void> => {
  const response = await route.fetch()
  const body = await response.text()
  await route.fulfill({
    body: RemoveElectronOnlyTestLinks.removeElectronOnlyTestLinks(body),
    response,
  })
}

// `--reuse-page` loads the server's `/tests/_all.html`, which reads its test list from the overview.
// Removing Electron-only links there keeps them out of browser runs without changing the app.
export const routeElectronOnlyTestLinks = async (page: Page): Promise<void> => {
  await page.route(isTestOverviewUrl, handleTestOverview)
}
