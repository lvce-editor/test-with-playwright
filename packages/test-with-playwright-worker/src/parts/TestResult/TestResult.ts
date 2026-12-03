export interface TestResult {
  readonly end: number
  readonly error: string | null
  readonly name: string
  readonly start: number
  readonly status: number
}

export interface FinalResult {
  readonly end: number
  readonly failed: number
  readonly passed: number
  readonly skipped: number
  readonly start: number
}
