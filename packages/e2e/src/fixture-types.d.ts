import type { TestApi } from '@lvce-editor/test-worker'

declare global {
  type FixtureContext = TestApi
}

export interface ScenarioResult {
  readonly end: number
  readonly error: string | null
  readonly start: number
  readonly status: number
}
