import type { ConsoleMessage, Page, Request } from '@playwright/test'

// Keep a hung test's report readable when a page emits many failures.
const maxEntries = 20

export interface TimeoutDiagnostics {
  readonly dispose: () => void
  readonly entries: readonly string[]
}

const formatConsoleMessage = (message: ConsoleMessage): string => {
  const { columnNumber, lineNumber, url } = message.location()
  const location = url ? ` (${url}:${lineNumber}:${columnNumber})` : ''
  return `console error: ${message.text()}${location}`
}

// Records page events that explain why a test never reported a result.
// Passing and failing tests are unaffected; entries are only reported on a #TestOverlay timeout.
// Console messages and page errors are left to PageMessages when it is enabled.
export const createTimeoutDiagnostics = (page: Page, includeConsoleMessages: boolean): TimeoutDiagnostics => {
  const entries: string[] = []
  let omitted = 0
  let disposed = false
  const add = (entry: string): void => {
    if (entries.length < maxEntries) {
      entries.push(entry)
    } else {
      omitted++
    }
  }
  const onRequestFailed = (request: Request): void => {
    add(`request failed: ${request.method()} ${request.url()} ${request.failure()?.errorText || 'unknown error'}`)
  }
  const onCrash = (): void => {
    add('page crashed')
  }
  const onConsole = (message: ConsoleMessage): void => {
    if (message.type() === 'error') {
      add(formatConsoleMessage(message))
    }
  }
  const onPageError = (error: Error): void => {
    add('uncaught page error: ' + (error.stack || error.message))
  }
  page.on('requestfailed', onRequestFailed)
  page.on('crash', onCrash)
  if (includeConsoleMessages) {
    page.on('console', onConsole)
    page.on('pageerror', onPageError)
  }
  return {
    dispose: (): void => {
      if (disposed) {
        return
      }
      disposed = true
      page.off('requestfailed', onRequestFailed)
      page.off('crash', onCrash)
      if (includeConsoleMessages) {
        page.off('console', onConsole)
        page.off('pageerror', onPageError)
      }
      if (omitted > 0) {
        entries.push(`${omitted} more diagnostic entries omitted`)
      }
    },
    entries,
  }
}

export const formatTimeoutDiagnostics = (entries: readonly string[]): string => {
  if (entries.length === 0) {
    return 'No page diagnostics were observed while waiting for #TestOverlay.'
  }
  const formattedEntries = entries.map((entry) => '  ' + entry).join('\n')
  return `Page diagnostics while waiting for #TestOverlay:\n${formattedEntries}`
}
