// The release gate (tools/release/gate.mjs): which tests it runs and why, the release gate's marker on
// the browser lock, and the whole-file browser turn that keeps lock waits out of test timeouts.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { isBrowserTestSource } from '../tools/qa/browser-tests.mjs';
import { acquireLock, heldTurn, holdTurn, judgeReleaseMarker, lockStatus, releaseMarkerPath } from '../tools/qa/browser-lock.mjs';
import { classifyTests, importsOf, keyOnly, namesKey, parseDiff, selectBrowserTests, sourceKey, summarize, withoutKeys } from '../tools/release/gate.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const tmp = () => mkdtempSync(join(tmpdir(), 'groddle-gate-'));
const silent = () => {};
// Written in pieces: this file opens no browser, and tools/qa/browser-tests.mjs reads the calls' text.
const OB = ['open', 'Browser('].join('');
const deadPid = () => Number(spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8' }).stdout);

describe('which test files open a browser', () => {
  it('the calls that open one count; a test that only reads a tool for them does not', () => {
    assert.equal(isBrowserTestSource(`const { browser } = await ${OB}{ label: 'x' });`), true);
    assert.equal(isBrowserTestSource(`browser = await firefox.${'launch('}{ headless: true });`), true);
    assert.equal(isBrowserTestSource(`browser = await chromium.${'launch('}{ channel: 'chrome' });`), true);
    assert.equal(isBrowserTestSource(`const renderer = ${'create'}Renderer({ idleMs: 1 });`), true);
    assert.equal(isBrowserTestSource('assert.match(tool, /openBrowser\\(/);'), false);
    assert.equal(isBrowserTestSource("import { browserArgs } from '../tools/qa/browser.mjs';"), false);
  });

  it('in this checkout: the known edge cases land where they belong, and every smoke test is a browser test', () => {
    const { browser, plain } = classifyTests(ROOT);
    const b = new Set(browser.map((t) => t.path));
    const p = new Set(plain.map((t) => t.path));
    for (const f of ['tests/bfcache-realtime-689.test.js', 'tests/street-load-art-818.test.js', 'tests/builder-render.test.js', 'tests/loading-card-wide.test.js', 'tests/landing-viewer.test.js']) assert.ok(b.has(f), f);
    for (const f of ['tests/qa-tools.test.js', 'tests/builder-p7.test.js', 'tests/release-gate.test.js']) assert.ok(p.has(f), f);
    assert.ok(browser.length >= 100 && browser.length < 200, `${browser.length} browser files`);
    const smoke = JSON.parse(readFileSync(join(ROOT, 'tools/release/gate-smoke.json'), 'utf8')).tests;
    assert.ok(smoke.length >= 8 && smoke.length <= 12, 'about ten');
    for (const s of smoke) assert.ok(b.has(s.file), `${s.file} is a browser test`);
  });
});

describe('what counts as a change', () => {
  const DIFF = [
    'diff --git a/public/game.js b/public/game.js',
    '--- a/public/game.js',
    '+++ b/public/game.js',
    '@@ -1 +1 @@',
    "-import { x } from './js/a.js?v=0123abcd';",
    "+import { x } from './js/a.js?v=89abcdef';",
    'diff --git a/public/js/enter-chooser.js b/public/js/enter-chooser.js',
    '@@ -5 +5 @@',
    '-const n = 1;',
    '+const n = 2;',
    'diff --git a/public/assets/x.png b/public/assets/x.png',
    'Binary files a/public/assets/x.png and b/public/assets/x.png differ',
  ].join('\n');

  it('new ?v= module keys alone are no change; a line of its own or a binary file is', () => {
    assert.equal(withoutKeys("import('./x.js?v=0123abcd')"), "import('./x.js?v=')");
    const d = parseDiff(DIFF);
    assert.equal(keyOnly(d['public/game.js']), true);
    assert.equal(keyOnly(d['public/js/enter-chooser.js']), false);
    assert.equal(keyOnly(d['public/assets/x.png']), false);
    assert.equal(keyOnly(undefined), false);
  });

  it('the name a changed file goes by: tests, built output and common names have none; the browser machinery is its own', () => {
    assert.deepEqual(sourceKey('public/js/enter-chooser.js'), { key: 'enter-chooser' });
    assert.deepEqual(sourceKey('public/js/features/homes-feature.js'), { key: 'homes-feature' });
    assert.deepEqual(sourceKey('tests/report-window-harness.js'), { key: 'report-window-harness' });
    assert.equal(sourceKey('tests/r741-site-pages.test.js'), null);
    assert.equal(sourceKey('public/encyclopedia/items/apple/index.html'), null);
    assert.equal(sourceKey('public/game.js'), null);
    assert.equal(sourceKey('public/js/data-versions.js'), null);
    assert.equal(sourceKey('public/assets/sprites/x.png'), null);
    assert.deepEqual(sourceKey('tools/qa/browser.mjs'), { infra: true });
  });

  it('a test names a file by its whole name; a one-word name only as the file itself', () => {
    assert.equal(namesKey("import('../public/js/enter-chooser.js?v=1')", 'enter-chooser'), true);
    assert.equal(namesKey('the homes-feature draws it', 'homes-feature'), true);
    assert.equal(namesKey('enter-chooser-extra', 'enter-chooser'), false);
    assert.equal(namesKey('see enter-chooser', 'chooser'), false);
    assert.equal(namesKey('inside your apartment', 'apartment'), false);
    assert.equal(namesKey("read('public/js/apartment.js')", 'apartment'), true);
  });

  it('imports: static, re-exported and literal dynamic, without their keys', () => {
    const src = [
      "import { a } from '../public/js/a.js?v=0123abcd';",
      "export { b } from '../tools/b.mjs';",
      "const { c } = await import('../public/js/features/c-feature.js?v=89abcdef');",
      "import './side.js';",
      "import fs from 'node:fs';",
    ].join('\n');
    assert.deepEqual([...importsOf(src, 'tests/x.test.js')].sort(), ['public/js/a.js', 'public/js/features/c-feature.js', 'tests/side.js', 'tools/b.mjs']);
  });
});

describe('the browser tests a release runs', () => {
  const tests = [
    { path: 'tests/new-thing.test.js', src: `await ${OB}{});` },
    { path: 'tests/edited.test.js', src: `await ${OB}{});` },
    { path: 'tests/keys-only.test.js', src: `await import('../public/js/b.js?v=1'); await ${OB}{});` },
    { path: 'tests/uses-chooser.test.js', src: `await ${OB}{}); // the enter-chooser's hover words` },
    { path: 'tests/imports-it.test.js', src: `import { x } from '../public/js/enter-chooser.js?v=0123abcd'; await ${OB}{});` },
    { path: 'tests/smoke.test.js', src: `await ${OB}{});` },
    { path: 'tests/quiet.test.js', src: `await ${OB}{}); // the apartment, Classic and live` },
  ];
  const changed = [
    { path: 'tests/new-thing.test.js', status: 'A', keyOnly: false },
    { path: 'tests/edited.test.js', status: 'M', keyOnly: false },
    { path: 'tests/keys-only.test.js', status: 'M', keyOnly: true },
    { path: 'public/js/enter-chooser.js', status: 'M', keyOnly: false },
    { path: 'public/js/b.js', status: 'M', keyOnly: true },
    { path: 'public/js/apartment.js', status: 'M', keyOnly: false },
    { path: 'tools/qa/browser.mjs', status: 'M', keyOnly: false },
    { path: 'public/js/gone-feature.js', status: 'D', keyOnly: false },
  ];

  it('added, changed, naming or importing a changed file, and the smoke set; each with its reasons', () => {
    const { selected, infra, keys } = selectBrowserTests({ tests, changed, smoke: ['tests/smoke.test.js'] });
    const why = Object.fromEntries(selected.map((s) => [s.path, s.reasons.join('; ')]));
    assert.deepEqual(why, {
      'tests/new-thing.test.js': 'added',
      'tests/edited.test.js': 'changed',
      'tests/uses-chooser.test.js': 'names enter-chooser',
      'tests/imports-it.test.js': 'imports public/js/enter-chooser.js',
      'tests/smoke.test.js': 'smoke',
    });
    assert.deepEqual(infra, ['tools/qa/browser.mjs'], 'the machinery is the smoke set\'s, not every test\'s');
    assert.deepEqual([...keys.keys()].sort(), ['apartment', 'enter-chooser'], 'no key-only or deleted file');
  });

  it('no change: only the smoke set', () => {
    const { selected } = selectBrowserTests({ tests, changed: [], smoke: ['tests/smoke.test.js'] });
    assert.deepEqual(selected, [{ path: 'tests/smoke.test.js', reasons: ['smoke'] }]);
  });
});

describe('the summary', () => {
  it('counts leaf tests and names each failure by file and test', () => {
    const lines = [
      { file: '/r/tests/a.test.js', name: 'one', type: 'test', ok: true },
      { file: '/r/tests/a.test.js', name: 'two', type: 'test', ok: false, error: 'expected 1' },
      { file: '/r/tests/a.test.js', name: 'suite a', type: 'suite', ok: false },
      { file: '/r/tests/b.test.js', name: 'skipped', type: 'test', ok: true, skip: true },
      { file: '/r/tests/c.test.js', name: 'hooked', type: 'suite', ok: false, error: 'before failed' },
      { file: null, name: '/r/tests/d.test.js', type: 'test', ok: false, error: 'SyntaxError' },
    ].map((l) => JSON.stringify(l));
    const s = summarize([...lines, '', 'not json']);
    assert.equal(s.tests, 4);
    assert.equal(s.pass, 1);
    assert.equal(s.fail, 2);
    assert.equal(s.skipped, 1);
    assert.equal(s.files, 4);
    assert.equal(s.failedFiles, 3);
    assert.deepEqual(s.failures.map((f) => `${f.file} › ${f.name}`), ['/r/tests/a.test.js › two', '/r/tests/c.test.js › hooked', '/r/tests/d.test.js › /r/tests/d.test.js']);
  });
});

describe('the release gate owns the browser', () => {
  const HOST = hostname();
  const alive = (pids) => (pid) => pids.includes(pid);

  it('a live marker holds others back; its own token, a dead pid or no marker does not', () => {
    const marker = { pid: 42, host: HOST, token: 'gate-token' };
    assert.equal(judgeReleaseMarker({ marker, token: undefined, host: HOST, alive: alive([42]) }).blocks, true);
    assert.equal(judgeReleaseMarker({ marker, token: 'other', host: HOST, alive: alive([42]) }).blocks, true);
    assert.equal(judgeReleaseMarker({ marker, token: 'gate-token', host: HOST, alive: alive([42]) }).blocks, false);
    assert.equal(judgeReleaseMarker({ marker, token: undefined, host: HOST, alive: alive([]) }).blocks, false, 'stale: ignored');
    assert.equal(judgeReleaseMarker({ marker: null, token: undefined, host: HOST, alive: alive([]) }).blocks, false);
    assert.equal(judgeReleaseMarker({ marker: { ...marker, host: 'elsewhere' }, token: undefined, host: HOST, alive: alive([]) }).blocks, true);
  });

  it('acquireLock waits behind a live marker, passes with the token, and ignores a dead one', async () => {
    const dir = tmp();
    const path = join(dir, 'locks', 'browser');
    mkdirSync(join(dir, 'locks'), { recursive: true });
    const markerPath = releaseMarkerPath(path, {});
    assert.equal(markerPath, join(dir, 'locks', 'release-gate'), 'beside the lock it guards');
    try {
      writeFileSync(markerPath, JSON.stringify({ pid: process.pid, host: HOST, token: 'tok' }));
      await assert.rejects(acquireLock({ path, waitMs: 300, pollMs: 50, handleSignals: false, log: silent, gateToken: undefined }), (e) => e.code === 'ELOCKWAIT');
      assert.equal(lockStatus({ path }).releaseGate.blocks, true, 'status shows the gate');
      const mine = await acquireLock({ path, waitMs: 300, pollMs: 50, handleSignals: false, log: silent, gateToken: 'tok' });
      assert.equal(mine.release(), true);
      writeFileSync(markerPath, JSON.stringify({ pid: deadPid(), host: HOST, token: 'tok' }));
      const anyone = await acquireLock({ path, waitMs: 300, pollMs: 50, handleSignals: false, log: silent, gateToken: undefined });
      assert.equal(anyone.release(), true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the whole-file browser turn (tools/qa/browser-turn.mjs)', () => {
  it('inside a turn, acquireLock on its path answers at once and its release keeps the turn', async () => {
    const dir = tmp();
    const path = join(dir, 'browser');
    try {
      const turn = holdTurn(await acquireLock({ path, handleSignals: false, log: silent }));
      assert.equal(heldTurn(path), turn);
      const inner = await acquireLock({ path, waitMs: 100, pollMs: 20, handleSignals: false, log: silent });
      assert.equal(inner.turn, true);
      assert.equal(inner.release(), false);
      assert.equal(lockStatus({ path }).held, true, 'still held by the turn');
      const other = await acquireLock({ path: join(dir, 'other'), waitMs: 100, pollMs: 20, handleSignals: false, log: silent });
      assert.equal(other.turn, undefined, 'another lock is no turn');
      assert.equal(other.release(), true);
      assert.equal(turn.release(), true);
      assert.equal(heldTurn(path), null);
    } finally {
      holdTurn(null);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('a lock wait longer than a test\'s timeout: fails inside the test, passes when the turn waits before the file', { timeout: 60_000 }, async () => {
    const dir = tmp();
    const lockPath = join(dir, 'locks', 'browser');
    const lockUrl = pathToFileURL(join(ROOT, 'tools/qa/browser-lock.mjs')).href;
    // A browser test as the suite has them (the call it would make is named so the turn knows it):
    // the lock taken inside a test with a 1 s timeout; the comment names the call tools/qa/browser-tests.mjs looks for.
    writeFileSync(join(dir, 'waits.test.js'), [
      "import { it } from 'node:test';",
      `import { acquireLock } from '${lockUrl}';`,
      `// stands in for ${OB}) behind the one-browser lock`,
      "it('works for 0.1 s once it has the lock', { timeout: 1000 }, async () => {",
      "  const lock = await acquireLock({ pollMs: 50, log: () => {} });",
      '  await new Promise((r) => setTimeout(r, 100));',
      '  lock.release();',
      '});',
      '',
    ].join('\n'));
    const env = { ...process.env, GRODDLE_BROWSER_LOCK: lockPath };
    delete env.NODE_TEST_CONTEXT;
    delete env.GRODDLE_RELEASE_GATE;
    const run = async (withTurn) => {
      const holder = await acquireLock({ path: lockPath, handleSignals: false, log: silent });
      const freed = new Promise((r) => setTimeout(() => { holder.release(); r(); }, 2500));
      const args = ['--test', ...(withTurn ? [`--import=${join(ROOT, 'tools/qa/browser-turn.mjs')}`] : []), join(dir, 'waits.test.js')];
      const out = await new Promise((done) => {
        const c = spawn(process.execPath, args, { cwd: dir, env });
        let text = '';
        c.stdout.on('data', (d) => { text += d; });
        c.stderr.on('data', (d) => { text += d; });
        c.on('exit', (code) => done({ code, text }));
      });
      await freed;
      return out;
    };
    try {
      const before = await run(false);
      assert.notEqual(before.code, 0, 'the wait counted against the 1 s timeout');
      assert.match(before.text, /timed out after 1000ms/);
      const after = await run(true);
      assert.equal(after.code, 0, after.text);
      assert.match(after.text, /ℹ pass 1/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('a whole gate run on a small checkout', () => {
  it('tier 1 at full speed, tier 2 one file at a time in its turn and as the gate; failures by file and test; exit 1', { timeout: 120_000 }, () => {
    const dir = tmp();
    const git = (...args) => spawnSync('git', ['-c', 'user.email=gate@example.com', '-c', 'user.name=gate', ...args], { cwd: dir, encoding: 'utf8' });
    const write = (path, text) => { mkdirSync(join(dir, path, '..'), { recursive: true }); writeFileSync(join(dir, path), text); };
    try {
      git('init', '-q');
      write('package.json', '{"type":"module"}\n');
      for (const f of ['browser-turn.mjs', 'browser-lock.mjs', 'browser-tests.mjs']) write(`tools/qa/${f}`, readFileSync(join(ROOT, 'tools/qa', f), 'utf8'));
      write('tests/plain.test.js', "import { it } from 'node:test';\nit('adds', () => {});\n");
      const browserTest = [
        "import { it } from 'node:test';",
        "import assert from 'node:assert/strict';",
        "import { heldTurn } from '../tools/qa/browser-lock.mjs';",
        `// ${OB}) stands in for the browser`,
        "it('runs in its turn, as the gate', () => { assert.ok(heldTurn()); assert.ok(process.env.GRODDLE_RELEASE_GATE); });",
        '',
      ].join('\n');
      write('tests/browser-a.test.js', browserTest);
      write('tests/browser-quiet.test.js', browserTest);
      git('add', '-A');
      git('commit', '-qm', 'base');
      git('tag', 'v0.1.0');
      write('tests/plain-b.test.js', "import { describe, it } from 'node:test';\ndescribe('group', () => { it('breaks', () => { throw new Error('boom here'); }); });\n");
      write('tests/browser-b.test.js', browserTest);
      write('tests/browser-a.test.js', `${browserTest}// changed\n`);
      git('add', '-A');
      git('commit', '-qm', 'next');
      write('smoke.json', '{"tests":[]}\n');
      // The lanes check judges this scratch checkout alone: an empty lanes list and no server or site
      // checkout, so the live repos' lanes (rows, branches in flight) never decide this test.
      write('lanes.json', '{"lanes":{}}\n');
      const env = { ...process.env, GRODDLE_BROWSER_LOCK: join(dir, 'locks', 'browser'), GRODDLE_HEAVY_LOCK: join(dir, 'locks', 'heavy'), GRODDLE_LANES_PATH: join(dir, 'lanes.json'), GRODDLE_SERVER_DIR: join(dir, 'no-server'), GRODDLE_SITE_DIR: join(dir, 'no-site') };
      delete env.NODE_TEST_CONTEXT;
      delete env.GRODDLE_RELEASE_GATE;
      delete env.GRODDLE_RELEASE_MARKER;
      const dry = spawnSync(process.execPath, [join(ROOT, 'tools/release/gate.mjs'), '--dry-run', `--smoke=${join(dir, 'smoke.json')}`], { cwd: dir, env, encoding: 'utf8' });
      assert.equal(dry.status, 0, dry.stderr);
      assert.match(dry.stdout, /release gate v0\.1\.0\.\.HEAD/);
      assert.match(dry.stdout, /tier 1: 2 test files without a browser/);
      assert.match(dry.stdout, /tier 2: 2 of 3 browser test files\n {4}tests\/browser-a\.test\.js: changed\n {4}tests\/browser-b\.test\.js: added\n/);
      const run = spawnSync(process.execPath, [join(ROOT, 'tools/release/gate.mjs'), `--smoke=${join(dir, 'smoke.json')}`, `--out=${join(dir, 'out')}`], { cwd: dir, env, encoding: 'utf8' });
      assert.equal(run.status, 1, run.stdout + run.stderr);
      assert.match(run.stdout, /tier 1: 2 files, 2 tests: 1 pass, 1 fail, 0 skipped/);
      assert.match(run.stdout, /tier 2: 2 selected, 2 files, 2 tests: 2 pass, 0 fail, 0 skipped/);
      assert.match(run.stdout, /FAILED\n {2}tests\/plain-b\.test\.js › breaks\n {6}boom here/);
      assert.deepEqual(spawnSync('ls', ['-A', join(dir, 'locks')], { encoding: 'utf8' }).stdout, '', 'the heavy lock, the browser lock and the marker are gone');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
