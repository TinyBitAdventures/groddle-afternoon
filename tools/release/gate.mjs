#!/usr/bin/env node
/**
 * The release gate (2026-12-05): every fast test, and the browser tests a release touches.
 *
 * The full suite took 3 to 4 hours before a release: about 3,450 non-browser tests ran in 11 minutes,
 * and the browser tests took the rest, mostly waiting one by one for the one-browser lock. The gate
 * runs in two tiers from the root of a checkout (a worktree of the commit to tag):
 *
 *   Tier 1  every test file that opens no browser (tools/qa/browser-tests.mjs), `nice node --test`
 *           at node's normal concurrency, under the heavy lock (~/.cache/groddle/locks/heavy).
 *   Tier 2  the browser test files the release touches, one file at a time:
 *           - added or changed between --base and --head (a change of ?v= module keys alone is no change);
 *           - whose own text names a changed source file by its name without the extension
 *             (`enter-chooser` for public/js/enter-chooser.js, `homes-feature`), or imports one;
 *           - the smoke set in tools/release/gate-smoke.json (both interfaces, a phone in WebKit, the
 *             loading card, the pack and verb menu, a house, the online page).
 *           While tier 2 runs the gate owns the browser: a marker beside the browser lock makes every
 *           other caller wait (tools/qa/browser-lock.mjs); its own tests pass with $GRODDLE_RELEASE_GATE.
 *           Each file takes the lock before it starts (tools/qa/browser-turn.mjs), so no test's
 *           timeout counts a wait for the lock.
 *
 * The whole browser suite still runs nightly on main; the gate is what a release waits for.
 *
 * Before either tier it runs the lanes check (tools/release/lanes-check.mjs, the stranded-lanes audit of
 * 2026-12-11): every unmerged lane branch in the game, server and site younger than 21 days must be
 * running, held (ruling, target) or dropped (ruling) in tools/release/lanes.json, no lane may be half
 * landed across the repos, and no held lane may target this release. A failure stops the gate before
 * the tests (with --dry-run it is only printed).
 *
 *   node tools/release/gate.mjs [--base <ref>] [--head <ref>] [--dry-run] [--tier=1|2] [--out=<dir>] [--release=vX.Y.Z]
 *     --base     default: the last v* tag reachable from --head (the last game release)
 *     --head     default: HEAD. The tests run from this checkout: --head only chooses the diff
 *     --dry-run  print the selection, run nothing
 *     --tier     run only tier 1 or tier 2
 *     --smoke    another smoke list (default tools/release/gate-smoke.json)
 *     --out      where the logs go (default ~/.cache/groddle/gate/<time>)
 *     --release  the version being cut, for the lanes check's held targets (default: the next version
 *                from the commits since --base, tools/release/notes.mjs nextVersion)
 * GRODDLE_SITE_DIR and GRODDLE_SERVER_DIR pass through to the tests as they are.
 * Exit 0 when every test passed, 1 on any failure, 2 on bad usage, 3 when it could not start.
 */
import { spawn, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir, hostname } from 'node:os';
import { basename, dirname, extname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isBrowserTestSource } from '../qa/browser-tests.mjs';
import { runLanesCheck } from './lanes-check.mjs';
import { nextVersion, since } from './notes.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

/** Changes under these never select a browser test by name: built pages, art and data the builders write. */
export const GENERATED_PREFIXES = ['public/encyclopedia/', 'public/assets/', 'public/restoration/', 'public/codebase/', 'public/changelog/', 'docs/', 'research/'];
/** File names too common to say which test a change concerns. */
export const STOP_KEYS = new Set(['game', 'index', 'style', 'main', 'data', 'util', 'utils', 'build', 'config', 'app', 'common', 'shared', 'test', 'tests', 'readme', 'package', 'types', 'constants', 'helpers', 'history', 'content', 'render', 'check', 'build-data', 'manifest', 'schema',
  // written by builders on most releases: a new key or line, not a change a browser test follows
  'data-versions', 'module-keys', 'whats-new', 'whats-new-all', 'changes', 'highlights', 'live']);
/** The browser machinery itself: every browser test runs it, and the smoke set covers a change to it. */
export const INFRA = new Set(['tools/qa/browser.mjs', 'tools/qa/browser-lock.mjs', 'tools/qa/browser-turn.mjs', 'tools/qa/browser-tests.mjs', 'tools/qa/playwright-env.mjs', 'tools/qa/serve.mjs', 'tools/serve-static.mjs', 'tools/qa/setup-webkit.sh']);
const SOURCE_EXT = new Set(['.js', '.mjs', '.cjs', '.css', '.html', '.json']);

/** A line with its ?v= module keys taken out (tools/module-keys/build.mjs rewrites them in every importer). */
export function withoutKeys(line) {
  return line.replace(/\?v=[0-9a-f]{8}\b/g, '?v=');
}

/** `git diff -U0` text to { path: { minus: [], plus: [], binary } }. */
export function parseDiff(text) {
  const files = {};
  let cur = null;
  for (const line of text.split('\n')) {
    const head = /^diff --git a\/(.+) b\/(.+)$/.exec(line);
    if (head) { cur = files[head[2]] = { minus: [], plus: [], binary: false }; continue; }
    if (!cur) continue;
    if (/^Binary files /.test(line)) cur.binary = true;
    else if (line.startsWith('--- ') || line.startsWith('+++ ')) continue;
    else if (line.startsWith('-')) cur.minus.push(line.slice(1));
    else if (line.startsWith('+')) cur.plus.push(line.slice(1));
  }
  return files;
}

/** Whether a file's change is only new ?v= keys (no change of its own). */
export function keyOnly(change) {
  if (!change || change.binary || !change.minus.length || change.minus.length !== change.plus.length) return false;
  const a = change.minus.map(withoutKeys).sort();
  const b = change.plus.map(withoutKeys).sort();
  return a.every((x, i) => x === b[i]);
}

/**
 * What a changed path means for the browser tests: { key } (the name tests would write), { infra },
 * or null (a test file, generated output, or a name too common to mean anything).
 */
export function sourceKey(path) {
  if (INFRA.has(path)) return { infra: true };
  if (/^tests\/.*\.test\.[cm]?js$/.test(path)) return null;
  if (GENERATED_PREFIXES.some((p) => path.startsWith(p))) return null;
  const ext = extname(path);
  if (!SOURCE_EXT.has(ext)) return null;
  const key = basename(path, ext);
  if (key.length < 4 || STOP_KEYS.has(key)) return null;
  return { key };
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Whether a test's text names a changed file. A name of several parts (`enter-chooser`, `homes-feature`,
 * `r741`) counts as a whole name anywhere (not `chooser` inside `enter-chooser`); a one-word name
 * (`apartment`, `live`) is an everyday word, so only the file itself counts (`apartment.js`).
 */
export function namesKey(src, key) {
  const k = escapeRe(key);
  const re = /[-_0-9]/.test(key)
    ? new RegExp(`(?<![A-Za-z0-9_-])${k}(?![A-Za-z0-9_-])`)
    : new RegExp(`(?<![A-Za-z0-9_-])${k}\\.(?:m?js|cjs|css|json|html)\\b`);
  return re.test(src);
}

/** The repo paths a test file imports by a relative specifier (static, re-export or literal import()). */
export function importsOf(src, testPath) {
  const out = new Set();
  const re = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"?#]+)(?:[?#][^'"]*)?\1/g;
  for (const m of src.matchAll(re)) out.add(posix.normalize(posix.join(posix.dirname(testPath), m[2])));
  return out;
}

/**
 * The browser tests to run (pure).
 *   tests    [{ path, src }]                    every browser test file at the checkout
 *   changed  [{ path, status, keyOnly }]        git's changes between base and head
 *   smoke    [path]                             the fixed smoke set
 * Returns { selected: [{ path, reasons }], infra: [path], keys: Map(key -> [path]) }.
 */
export function selectBrowserTests({ tests, changed, smoke = [] }) {
  const real = changed.filter((c) => c.status !== 'D' && !c.keyOnly);
  const realPaths = new Set(real.map((c) => c.path));
  const status = new Map(real.map((c) => [c.path, c.status]));
  const keys = new Map();
  const infra = [];
  for (const c of real) {
    const k = sourceKey(c.path);
    if (!k) continue;
    if (k.infra) { infra.push(c.path); continue; }
    if (!keys.has(k.key)) keys.set(k.key, []);
    keys.get(k.key).push(c.path);
  }
  const smokeSet = new Set(smoke);
  const selected = [];
  for (const t of tests) {
    const reasons = [];
    if (realPaths.has(t.path)) reasons.push(status.get(t.path) === 'A' ? 'added' : 'changed');
    const imported = [...importsOf(t.src, t.path)].filter((p) => realPaths.has(p) && p !== t.path && !INFRA.has(p));
    if (imported.length) reasons.push(`imports ${imported.join(', ')}`);
    const named = [];
    for (const [key, paths] of keys) {
      if (paths.every((p) => imported.includes(p))) continue;
      if (namesKey(t.src, key)) named.push(key);
    }
    if (named.length) reasons.push(`names ${named.slice(0, 4).join(', ')}${named.length > 4 ? ` (+${named.length - 4} more)` : ''}`);
    if (smokeSet.has(t.path)) reasons.push('smoke');
    if (reasons.length) selected.push({ path: t.path, reasons });
  }
  return { selected, infra, keys };
}

/** Every tests/*.test.js at root, split into browser and not. */
export function classifyTests(root) {
  const files = readdirSync(join(root, 'tests')).filter((f) => /\.test\.[cm]?js$/.test(f)).sort();
  const browser = [];
  const plain = [];
  for (const f of files) {
    const path = `tests/${f}`;
    const src = readFileSync(join(root, path), 'utf8');
    (isBrowserTestSource(src) ? browser : plain).push({ path, src });
  }
  return { browser, plain };
}

/**
 * Counts a tier's results from gate-reporter.mjs lines (pure). Leaf tests are counted; a file fails
 * when anything in it failed, and its failures are its failing tests (or its failing suites, or the
 * file itself when it failed to load).
 */
export function summarize(lines) {
  const events = lines.filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const counts = { tests: 0, pass: 0, fail: 0, skipped: 0 };
  const byFile = new Map();
  for (const e of events) {
    const file = e.file || e.name;
    if (!byFile.has(file)) byFile.set(file, { leafFails: [], otherFails: [] });
    const f = byFile.get(file);
    if (e.type === 'suite') { if (!e.ok) f.otherFails.push(e); continue; }
    counts.tests++;
    if (e.skip || e.todo) counts.skipped++;
    else if (e.ok) counts.pass++;
    else { counts.fail++; f.leafFails.push(e); }
  }
  const failures = [];
  for (const [file, f] of byFile) {
    for (const e of (f.leafFails.length ? f.leafFails : f.otherFails)) failures.push({ file, name: e.name, error: e.error });
  }
  const failedFiles = new Set(failures.map((x) => x.file));
  return { ...counts, files: byFile.size, failedFiles: failedFiles.size, failures };
}

// ---------------------------------------------------------------------------------------------- CLI

function parseArgs(argv) {
  const opts = { dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const m = /^--([a-z-]+)(?:=(.*))?$/.exec(a);
    if (!m) throw new Error(`unknown argument ${a}`);
    const [, name, inline] = m;
    const value = () => inline ?? argv[++i];
    if (name === 'dry-run') opts.dryRun = true;
    else if (['base', 'head', 'tier', 'smoke', 'out', 'release'].includes(name)) {
      opts[name] = value();
      if (!opts[name]) throw new Error(`--${name} needs a value`);
    } else throw new Error(`unknown option --${name}`);
  }
  if (opts.tier && !['1', '2'].includes(opts.tier)) throw new Error('--tier is 1 or 2');
  if (opts.release && !/^v\d+\.\d+\.\d+$/.test(opts.release)) throw new Error('--release is vX.Y.Z');
  return opts;
}

const git = (root, args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 }).trim();
const memGb = () => { try { return Math.floor(Number(/MemAvailable:\s+(\d+)/.exec(readFileSync('/proc/meminfo', 'utf8'))[1]) / 1048576); } catch { return Infinity; } };
const pidAlive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const minutes = (ms) => `${(ms / 60000).toFixed(1)} min`;

/** Waits until MemAvailable is at least 10 GB (the machine ran out twice on 2026-12-04). */
async function waitForMemory(what) {
  const started = Date.now();
  for (;;) {
    const gb = memGb();
    if (gb >= 10) return;
    if (Date.now() - started > 15 * 60_000) throw new Error(`MemAvailable stayed at ${gb} GB (< 10) for 15 min; ${what} not started`);
    console.log(`  waiting for memory before ${what}: MemAvailable ${gb} GB (< 10)`);
    await sleep(30_000);
  }
}

/** Takes the heavy lock folder (mkdir), waiting for another holder; returns its release. */
async function takeHeavy() {
  const path = resolve(process.env.GRODDLE_HEAVY_LOCK || join(homedir(), '.cache', 'groddle', 'locks', 'heavy'));
  mkdirSync(dirname(path), { recursive: true });
  const started = Date.now();
  let said = 0;
  for (;;) {
    try {
      mkdirSync(path);
      writeFileSync(join(path, 'owner'), `release gate pid ${process.pid} ${new Date().toISOString()}\n`);
      let held = true;
      return () => { if (!held) return; held = false; try { unlinkSync(join(path, 'owner')); } catch {} try { rmdirSync(path); } catch {} };
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
    let owner = '';
    try { owner = readFileSync(join(path, 'owner'), 'utf8').trim(); } catch {}
    if (Date.now() - started > 60 * 60_000) throw new Error(`the heavy lock ${path} stayed held for an hour (${owner || 'no owner file'})`);
    if (Date.now() - said > 120_000) { said = Date.now(); console.log(`  waiting for the heavy lock ${path}: ${owner || 'no owner file'}`); }
    await sleep(10_000);
  }
}

/** Writes the release gate's marker beside the browser lock; returns { token, release }. */
async function takeMarker(label) {
  const { lockPath, releaseMarkerPath, readReleaseMarker } = await import('../qa/browser-lock.mjs');
  const path = releaseMarkerPath(lockPath());
  mkdirSync(dirname(path), { recursive: true });
  const old = readReleaseMarker(path);
  if (old && old.pid !== process.pid && (old.host !== hostname() || pidAlive(old.pid))) {
    throw new Error(`another release gate owns the browser (${path}: pid ${old.pid} on ${old.host}, ${old.label || ''})`);
  }
  const token = randomBytes(12).toString('hex');
  writeFileSync(path, `${JSON.stringify({ pid: process.pid, host: hostname(), token, label, since: new Date().toISOString() })}\n`);
  let held = true;
  return {
    token,
    path,
    release() {
      if (!held) return;
      held = false;
      if (readReleaseMarker(path)?.token === token) { try { rmSync(path, { force: true }); } catch {} }
    },
  };
}

let child = null;
const cleanups = [];
const cleanup = () => { while (cleanups.length) { try { cleanups.pop()(); } catch {} } };

/** Runs node --test over files with the gate reporter; resolves { code, lines, ms }. */
function runTier({ root, files, outDir, name, extraArgs = [], env = process.env }) {
  const spec = join(outDir, `${name}.log`);
  const jsonl = join(outDir, `${name}.jsonl`);
  const args = ['-n', '10', process.execPath, '--test', ...extraArgs,
    '--test-reporter=spec', `--test-reporter-destination=${spec}`,
    `--test-reporter=${join(HERE, 'gate-reporter.mjs')}`, `--test-reporter-destination=${jsonl}`,
    ...files];
  const started = Date.now();
  const childEnv = { ...env };
  delete childEnv.NODE_TEST_CONTEXT; // a gate started from inside a test run is still a runner of its own
  return new Promise((resolveRun) => {
    child = spawn('nice', args, { cwd: root, env: childEnv, stdio: ['ignore', 'inherit', 'inherit'] });
    child.on('exit', (code, signal) => {
      child = null;
      const lines = existsSync(jsonl) ? readFileSync(jsonl, 'utf8').split('\n') : [];
      resolveRun({ code: code ?? (signal ? 128 : 1), lines, ms: Date.now() - started, spec });
    });
  });
}

async function main() {
  let opts;
  try { opts = parseArgs(process.argv.slice(2)); } catch (e) { console.error(`${e.message}\nusage: node tools/release/gate.mjs [--base <ref>] [--head <ref>] [--dry-run] [--tier=1|2] [--smoke=<file>] [--out=<dir>] [--release=vX.Y.Z]`); return 2; }
  const root = process.cwd();
  if (!existsSync(join(root, 'tests')) || !existsSync(join(root, 'package.json'))) { console.error(`run it from the root of a game checkout (no tests/ in ${root})`); return 2; }
  const head = opts.head || 'HEAD';
  let base = opts.base;
  try {
    if (!base) base = git(root, ['describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*', head]);
    git(root, ['rev-parse', '--verify', `${base}^{commit}`]);
    git(root, ['rev-parse', '--verify', `${head}^{commit}`]);
  } catch (e) { console.error(`cannot resolve --base/--head: ${e.message.split('\n')[0]}`); return 2; }
  const headSha = git(root, ['rev-parse', '--short=11', head]);
  const checkout = git(root, ['rev-parse', '--short=11', 'HEAD']);
  const started = Date.now();

  // Classify and select.
  const { browser, plain } = classifyTests(root);
  const nameStatus = git(root, ['diff', '--name-status', '--no-renames', base, head]).split('\n').filter(Boolean).map((l) => { const [s, p] = l.split('\t'); return { status: s[0], path: p }; });
  const diff = parseDiff(git(root, ['diff', '-U0', '--no-renames', '--no-color', '--no-ext-diff', base, head, '--', 'tests', 'public', 'tools',
    ...GENERATED_PREFIXES.filter((p) => p.startsWith('public/')).map((p) => `:(exclude)${p}`)]));
  const changed = nameStatus.map((c) => ({ ...c, keyOnly: c.status === 'M' && keyOnly(diff[c.path]) }));
  const smokeFile = resolve(root, opts.smoke || join(HERE, 'gate-smoke.json'));
  const smoke = JSON.parse(readFileSync(smokeFile, 'utf8')).tests.map((t) => t.file);
  const missing = smoke.filter((p) => !browser.some((t) => t.path === p));
  const { selected, infra, keys } = selectBrowserTests({ tests: browser, changed, smoke });

  const real = changed.filter((c) => c.status !== 'D' && !c.keyOnly).length;
  console.log(`release gate ${base}..${head} (${headSha}) in ${root}${headSha !== checkout ? `\n  NOTE: the tests run from this checkout at ${checkout}, not ${headSha}` : ''}`);
  console.log(`  changed files: ${changed.length} (${changed.length - real} only new ?v= keys or deleted); source names to look for: ${keys.size}`);
  for (const v of ['GRODDLE_SITE_DIR', 'GRODDLE_SERVER_DIR']) if (process.env[v]) console.log(`  ${v}=${process.env[v]}`);
  console.log(`  tier 1: ${plain.length} test files without a browser`);
  console.log(`  tier 2: ${selected.length} of ${browser.length} browser test files`);
  for (const s of selected) console.log(`    ${s.path}: ${s.reasons.join('; ')}`);
  if (infra.length) console.log(`  the browser machinery changed (${infra.join(', ')}): the smoke set covers it`);
  if (missing.length) console.log(`  WARNING: smoke tests that are not browser tests here: ${missing.join(', ')}`);

  // The lanes check: no approved lane left behind, no half-landed pair (tools/release/lanes-check.mjs).
  const release = opts.release || nextVersion(base, since(root, base, head));
  console.log('');
  // Judged at the commit to tag: the game at --head, the server and the site at their checkouts' HEAD.
  const lanesCode = await runLanesCheck({ release, main: head, others: 'HEAD', gameDir: root, log: (l) => console.log(`  ${l}`) });
  if (opts.dryRun) return 0;
  if (lanesCode !== 0) {
    console.log(`\nrelease gate ${base}..${headSha}: FAILED before the tests: a lane is unaccounted for or half landed (node tools/release/lanes-check.mjs --release=${release})`);
    return 1;
  }

  const outDir = resolve(opts.out || join(homedir(), '.cache', 'groddle', 'gate', new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)));
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'selection.json'), `${JSON.stringify({ base, head, headSha, checkout, tier1: plain.map((t) => t.path), tier2: selected }, null, 2)}\n`);
  console.log(`  logs: ${outDir}`);
  const results = {};

  if (opts.tier !== '2') {
    await waitForMemory('tier 1');
    const releaseHeavy = await takeHeavy();
    cleanups.push(releaseHeavy);
    console.log(`\ntier 1: ${plain.length} files (${new Date().toLocaleTimeString()})`);
    results.tier1 = await runTier({ root, files: plain.map((t) => t.path), outDir, name: 'tier1' });
    releaseHeavy();
  }
  if (opts.tier !== '1' && selected.length) {
    await waitForMemory('tier 2 (browsers)');
    const marker = await takeMarker(`release gate ${base}..${headSha}`);
    cleanups.push(marker.release);
    const turn = join(root, 'tools/qa/browser-turn.mjs');
    const extraArgs = ['--test-concurrency=1'];
    if (existsSync(turn)) extraArgs.push(`--import=${turn}`);
    else console.log('  NOTE: this checkout has no tools/qa/browser-turn.mjs: its tests wait for the lock inside their timeouts');
    console.log(`\ntier 2: ${selected.length} browser files, one at a time; the gate owns the browser (${marker.path}) (${new Date().toLocaleTimeString()})`);
    results.tier2 = await runTier({ root, files: selected.map((s) => s.path), outDir, name: 'tier2', extraArgs, env: { ...process.env, GRODDLE_RELEASE_GATE: marker.token } });
    marker.release();
  }

  // Summary.
  let failed = false;
  const lines = [`\nrelease gate ${base}..${headSha}: ${minutes(Date.now() - started)}`];
  const allFailures = [];
  for (const [name, r] of Object.entries(results)) {
    const s = summarize(r.lines);
    const bad = s.fail > 0 || s.failedFiles > 0 || r.code !== 0;
    failed ||= bad;
    lines.push(`  ${name === 'tier1' ? 'tier 1' : 'tier 2'}: ${name === 'tier2' ? `${selected.length} selected, ` : ''}${s.files} files, ${s.tests} tests: ${s.pass} pass, ${s.fail} fail, ${s.skipped} skipped (${minutes(r.ms)})${r.code !== 0 && !s.fail ? `; node --test exited ${r.code}` : ''}  [${r.spec}]`);
    allFailures.push(...s.failures);
  }
  lines.push(failed ? 'FAILED' : 'PASSED');
  for (const f of allFailures) lines.push(`  ${f.file.replace(`${root}/`, '')} › ${f.name}${f.error ? `\n      ${f.error.split('\n')[0]}` : ''}`);
  console.log(lines.join('\n'));
  writeFileSync(join(outDir, 'summary.txt'), `${lines.join('\n').trim()}\n`);
  return failed ? 1 : 0;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) {
    process.on(sig, () => { if (child) child.kill('SIGTERM'); cleanup(); process.exit(code); });
  }
  process.on('exit', cleanup);
  main().then((code) => { cleanup(); process.exit(code); }, (e) => { console.error(e.stack || e.message); cleanup(); process.exit(3); });
}
