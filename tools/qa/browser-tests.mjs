/**
 * Which test files open a browser (pure). Measured on 2026-12-05 over the 1,936 files in tests/:
 * 116 open one, and every one of them does it through one of these calls:
 *   openBrowser(...)                     tools/qa/browser.mjs, behind the one-browser lock (112 files)
 *   chromium/firefox/webkit.launch(...)  Playwright directly, after acquireLock (bfcache-realtime-689,
 *                                        street-load-art-818)
 *   createRenderer(...)                  tools/builder/render.mjs, which calls openBrowser (builder-render)
 *   launchBrowser(...)                   for code that already holds the lock
 * A file that only reads a tool's text (`assert.match(src, /openBrowser\(/)`) writes `\(`, so it is not
 * one; nor is tests/qa-tools.test.js, which takes a lock of its own in a temporary folder.
 * Used by tools/release/gate.mjs (the two tiers) and tools/qa/browser-turn.mjs (the whole-file turn).
 */
export const BROWSER_MARKERS = [
  /\bopenBrowser\(/,
  /\blaunchBrowser\(/,
  /\b(?:chromium|firefox|webkit)\.launch(?:PersistentContext)?\(/,
  /\bcreateRenderer\(/,
];

/** Whether a test file's text opens a browser. */
export function isBrowserTestSource(src) {
  return BROWSER_MARKERS.some((re) => re.test(src));
}
