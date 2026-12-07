export const name = 'sample.electron-test-worker'

export const test = async ({ Editor, FileSystem, Locator, Main, expect }: FixtureContext) => {
  const tmpDir = await FileSystem.getTmpDir()
  const fileUri = `${tmpDir}/electron-test-worker.txt`
  await FileSystem.writeFile(fileUri, 'hello electron\n')
  await Main.openUri(fileUri)
  await Editor.shouldHaveText('hello electron\n')
  await expect(Locator('.SideBar:not(.SecondarySideBar)')).toBeVisible()
}
