/**
 * The whole-file browser turn: `node --test --import ./tools/qa/browser-turn.mjs tests/*.test.js`.
 *
 * Why (2026-12-05): a browser test waited for the one-browser lock inside its own test or hook, so
 * the wait counted against that test's timeout. Under a full suite a test with 300 s to do 30 s of
 * work timed out after 300 s in the queue (favor-panel-sideways-g1374, webgl-loss-overlay,
 * map-home-fit-939 on 12-05), and the rest padded their timeouts with the 30-minute lock wait, so a
 * real hang took half an hour to show. node:test cannot stretch a running test's timeout, so the
 * wait moves out of the tests: in each test-file process this preload takes the browser lock before
 * the file loads (no test timer runs yet), when the file opens a browser (tools/qa/browser-tests.mjs).
 * The file's own openBrowser / acquireLock calls on that lock then answer at once and their close()
 * leaves the turn held; the lock is released when the file's process exits (or on a signal).
 *
 * Only in node --test's child processes (NODE_TEST_CONTEXT child), for a *.test.js file. The wait
 * gives up after $GRODDLE_BROWSER_TURN_WAIT seconds (default 21600: a whole suite's browser queue);
 * then the file fails at load with the lock's message. The release gate's marker holds the turn
 * back like any other caller (its own tests carry $GRODDLE_RELEASE_GATE).
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { acquireLock, holdTurn } from './browser-lock.mjs';
import { isBrowserTestSource } from './browser-tests.mjs';

const file = process.argv[1] || '';
const child = /^child/.test(process.env.NODE_TEST_CONTEXT || '');
let src = '';
if (child && /\.test\.[cm]?js$/.test(file)) {
  try { src = readFileSync(file, 'utf8'); } catch { /* not readable: no turn */ }
}
if (src && isBrowserTestSource(src)) {
  const waitS = Number(process.env.GRODDLE_BROWSER_TURN_WAIT || 21600);
  const started = Date.now();
  const lock = await acquireLock({
    label: `${basename(file)} (whole file)`,
    waitMs: Number.isFinite(waitS) && waitS > 0 ? waitS * 1000 : Infinity,
    log: (s) => console.error(`[browser turn ${basename(file)}] ${s}`),
  });
  holdTurn(lock);
  const waited = Math.round((Date.now() - started) / 1000);
  if (waited >= 5) console.error(`[browser turn ${basename(file)}] waited ${waited} s before the file started`);
}
