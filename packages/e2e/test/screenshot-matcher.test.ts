import { expect, test } from '@jest/globals'
import { chromium, firefox, webkit } from '@playwright/test'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ScenarioResult } from '../src/fixture-types.d.ts'
// Import worker internals at runtime: these integration tests exercise a separate
// workspace, whose private modules are not part of the published runner API.
const workerParts = new URL('../../test-with-playwright-worker/src/parts/', import.meta.url)
const { runTest } = await import(new URL('RunTest/RunTest.ts', workerParts).href)
const { runTestsWithReusedPage } = await import(
  new URL('RunTestsWithReusedPage/RunTestsWithReusedPage.ts', workerParts).href
)
const TestState = await import(new URL('TestState/TestState.ts', workerParts).href)

// Serve the renderer-side protocol in a small document so capture and filesystem
// failures are exercised through the real Playwright binding, before final results.
const html = (reused: boolean, changed: boolean, format: string): string => `<!doctype html>
<style>button { width: ${changed && format === 'svg' ? 150 : 100}px; height: 30px; }button::before { content: ''; display: inline-block; width: 20px; height: 20px; background: red;
mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20'%3E%3Crect width='20' height='${changed ? 10 : 20}'/%3E%3C/svg%3E"); }
</style><button>About</button>
<script>
(async () => {
  let status = 'pass', error = '';
  globalThis.lvceScreenshotTargets = new Map([['target', document.querySelector('button')]]);
  try { await globalThis.lvceMatchScreenshot('about.${format}', 'target'); }
  catch (e) { status = 'fail'; error = e.message; }
  const output = document.createElement('div');
  output.id = 'TestOverlay'; output.dataset.state = status;
  output.textContent = error || 'passed';
  document.body.append(output);
  if (${reused}) {
    const results = document.createElement('div'); results.className = 'TestResults';
    results.textContent = JSON.stringify([{ name: 'about.js', status, error, start: 0, end: 1 }]);
    document.body.append(results);
  }
})();
</script>`

test.each([
  [false, 'svg'],
  [true, 'svg'],
  [false, 'png'],
  [true, 'png'],
] as const)('awaitable %s capture with format=%s', async (reused, format) => {
  const directory = await mkdtemp(join(tmpdir(), 'matcher-e2e-'))
  const browserName = process.env['TEST_WITH_PLAYWRIGHT_BROWSER'] || 'chromium'
  const browserType = { chromium, firefox, webkit }[browserName]
  if (!browserType) {
    throw new Error(`Unsupported browser: ${browserName}`)
  }
  const browser = await browserType.launch({ headless: true })
  try {
    let changed = false
    const execute = async (update: boolean): Promise<ScenarioResult[]> => {
      const page = await browser.newPage()
      try {
        await page.route('**/*', (route) =>
          route.fulfill({ body: html(reused, changed, format), contentType: 'text/html' }),
        )
        if (!reused) {
          return [
            await runTest({
              browser: browserName,
              page,
              port: 3000,
              test: 'about.js',
              testSrc: join(directory, 'src'),
              timeout: 10_000,
              updateSvgScreenshots: update,
            }),
          ]
        }
        const results: ScenarioResult[] = []
        await runTestsWithReusedPage({
          browser: browserName,
          onFinalResult: async () => {},
          onResult: async (result: ScenarioResult) => {
            results.push(result)
          },
          page,
          port: 3000,
          testPath: directory,
          timeout: 10_000,
          updateSvgScreenshots: update,
        })
        return results
      } finally {
        await page.close()
      }
    }
    const missing = await execute(false)
    expect(missing[0].status).toBe(TestState.Fail)
    expect(missing[0].error).toContain('screenshot is missing:')
    const result1 = await execute(true)
    expect(result1[0].status).toBe(TestState.Pass)
    const fixture = join(directory, `fixtures/about.${format}`)
    const baseline = await readFile(fixture)
    expect(baseline.length).toBeLessThan(100_000)
    const result2 = await execute(false)
    expect(result2[0].status).toBe(TestState.Pass)
    const result3 = await execute(false)
    expect(result3[0].status).toBe(TestState.Pass)
    changed = true
    const mismatch = await execute(false)
    expect(mismatch[0].status).toBe(TestState.Fail)
    expect(mismatch[0].error).toContain('screenshot differs:')
    expect(await readFile(fixture)).toEqual(baseline)
    const result4 = await execute(true)
    expect(result4[0].status).toBe(TestState.Pass)
    expect(await readFile(fixture)).not.toEqual(baseline)
    const result5 = await execute(false)
    expect(result5[0].status).toBe(TestState.Pass)
  } finally {
    await browser.close()
    await rm(directory, { force: true, recursive: true })
  }
})
