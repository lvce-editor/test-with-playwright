// The browser test overview lists every test module. Reused-page runs must not
// execute Electron-only modules, so their links are removed before the page reads the list.
const testLinkRegex = /^[ \t]*<li><a href="\.\/([^"]+)\.html">[^<]*<\/a><\/li>\r?\n?/gm

export const removeElectronOnlyTestLinks = (html: string): string => {
  return html.replaceAll(testLinkRegex, (match, name: string) => {
    return name.endsWith('.electron') ? '' : match
  })
}
