import { expect, test } from '@jest/globals'
import * as RemoveElectronOnlyTestLinks from '../src/parts/RemoveElectronOnlyTestLinks/RemoveElectronOnlyTestLinks.ts'

const overview = `<!DOCTYPE html>
<html lang="en">
  <head>
    <title>Tests</title>
  </head>
  <body>
    <h1>Tests</h1>
    <p>Available Tests</p>
    <ul>
      <li><a href="./example.html">example</a></li>
      <li><a href="./media-preview-copy.electron.html">media-preview-copy.electron</a></li>
      <li><a href="./zeta.html">zeta</a></li>
    </ul>
  </body>
</html>
`

test('removes electron-only links from the test overview', () => {
  const result = RemoveElectronOnlyTestLinks.removeElectronOnlyTestLinks(overview)
  expect(result).not.toContain('media-preview-copy.electron')
  expect(result).toContain('<li><a href="./example.html">example</a></li>\n')
  expect(result).toContain('<li><a href="./zeta.html">zeta</a></li>\n')
})

test('keeps the overview unchanged when no electron-only tests exist', () => {
  const html = `<ul>\n      <li><a href="./example.html">example</a></li>\n</ul>\n`
  expect(RemoveElectronOnlyTestLinks.removeElectronOnlyTestLinks(html)).toBe(html)
})

test('does not remove links whose name only contains electron', () => {
  const html = `<li><a href="./electron-window.html">electron-window</a></li>\n`
  expect(RemoveElectronOnlyTestLinks.removeElectronOnlyTestLinks(html)).toBe(html)
})
