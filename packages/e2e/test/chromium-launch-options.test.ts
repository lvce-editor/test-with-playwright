import { expect, test } from '@jest/globals'
import { chromium } from '@playwright/test'

const browserName = process.env['TEST_WITH_PLAYWRIGHT_BROWSER'] || 'chromium'
const testChromium = browserName === 'chromium' ? test : test.skip

testChromium('Playwright disables TCP port randomization by default in Chromium', async () => {
  const browser = await chromium.launch({ args: ['--enable-automation'], headless: true })
  try {
    const session = await browser.newBrowserCDPSession()
    const { arguments: commandLine } = await session.send('Browser.getBrowserCommandLine')
    const disabledFeaturesPrefix = '--disable-features='
    const argument = commandLine.findLast((value) => value.startsWith(disabledFeaturesPrefix))
    const disabledFeatures = argument?.slice(disabledFeaturesPrefix.length).split(',')
    expect(disabledFeatures).toContain('TcpPortRandomizationWin')
  } finally {
    await browser.close()
  }
})
