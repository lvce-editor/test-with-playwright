export const getHelpMessage = (): string => {
  return `Usage: test-with-playwright [options]

Options:
  --browser=<browser>       Browser to run tests in: chromium, firefox, or webkit
  --coverage                Collect JavaScript coverage and write Istanbul reports
  --fail-on-console-messages Fail tests with console warnings, errors, or uncaught page errors
  --coverage-target          Collect Chromium worker coverage for a matching script URL
  --coverage-threshold       Enforce the worker line coverage percentage (requires a target)
  --runtime=<runtime>       Runtime to run tests in: browser or electron
  --electron                Run tests in Electron and infer the matching Lvce version
  --filter=<pattern>        Only run tests matching the filter
  --headless                Run the browser in headless mode
  --reuse-page              Run browser tests through /tests/_all.html on one page
  --only-extension=<path>   Path to the extension under test
  --server-path=<path>      Path to the editor server entrypoint
  --svg-screenshot-dir=<p>  Compare SVG screenshots with snapshots in this directory
  --svg-screenshot-selector=<css>  Capture only the matching element
  --test-path=<path>        Path to the test files
  --timeout=<ms>            Test timeout in milliseconds
  --trace-focus             Log focus changes while tests run
  --trace-renderer-worker   Write renderer/worker command traces to renderer-worker-traces/
  --update-screenshots      Create or update expected locator screenshots (PNG or SVG)
  --update-svg-screenshots  Alias for --update-screenshots
  --electron-path=<path>    Path to an existing Electron app executable
  --electron-test-runner=<runner>
                            Electron test runner: playwright (default) or test-worker
  --electron-version=<ver>  Override the inferred Lvce release version
  --electron-cache-dir=<p>  Directory for downloaded Electron apps
  --electron-arg=<arg>      Extra Electron app argument, repeatable
  --electron-env=<env>      Electron environment variable as NAME=value, repeatable
  -h, --help                Show this help message

Configuration:
  Loads the nearest e2e.config.js from the current directory or its parents.
  Precedence: defaults < config < environment < CLI.
  Config paths are relative to the config file; CLI paths use the current directory.
  Use --no-<flag> to override a configured boolean with false.

Environment:
  ONLY_EXTENSION            Default extension path
  TEST_PATH                 Default test path`
}
