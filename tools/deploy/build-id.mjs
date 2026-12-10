#!/usr/bin/env node
/**
 * The build id of a built game (Update ready, 2026-10-31): open clients learn a new version is out
 * and offer to save and reload (js/update-check.js, js/features/update-ready-feature.js), instead of
 * a message to everyone before a deploy.
 *
 * The id is the first 12 hex of the sha256 of the two play pages (play/index.html and
 * play/online/index.html) as built. Every ?v= content key the game loads is in their text (game.js's
 * Merkle key over every module, data-versions.js's key over every data and art file, the style
 * sheets, online-boot.js, tools/module-keys and tools/data-versions write them), so a change to any
 * code, data, art or style the game loads, or to the pages themselves, is a new id, and a rebuild
 * with nothing changed keeps it. A local sync of changed code counts as a new build too.
 *
 * Written into the built copy only, never the repo (like tools/deploy/fathom.mjs and social.mjs):
 * - each play page gets <meta name="groddle-build" content="<id>" data-at="<time>">, so the loaded page
 *   knows its own. data-at (G737) is the build's commit time in seconds (`git log -1 --format=%ct`):
 *   the order of builds, which ids alone do not have. Each save names the build that wrote it, and a
 *   page of a different, older build never writes over a save a newer one stored (js/save-build.js,
 *   the site's SaveShape::olderBuild). A rebuild of the same commit keeps it, like the id;
 * - play/build.json is { "build": "<id>", "version": "<release>", "at": <time> }, the file clients fetch
 *   (uncached, with a ?t= buster, so neither the browser nor Kinsta's CDN hands back an old one).
 * Run it last, after everything else that writes into the pages (site-nav, Fathom, social tags):
 * tools/deploy/kinsta.sh before the upload, and the local sync-to-cove.sh after the site menu.
 *
 *   node tools/deploy/build-id.mjs <built public/ dir> [--version=<tag>] [--at=<seconds>]
 *                                  [--reload-old | --reload-before=<tag|seconds>]
 *
 * --version defaults to `git describe --tags --always` of this repo (the tag itself at a release).
 * Idempotent: a stamped page is read without its stamp, so a second run writes the same id.
 *
 * Marked releases (Austin 2026-12-10, R80). By default a build is unmarked: open pages of older builds
 * get the soft Update ready pill and nothing reloads by itself. A release that changes data old pages
 * read (a route's or a realtime message's shape, saved world data) can be marked, and build.json then
 * carries "reloadBefore": <seconds>, a build time: an open page whose own stamp's data-at is older than
 * that saves and reloads at its next street change (js/update-check.js reloadRequired,
 * createStreetChangeReload), with a line saying why.
 * - --reload-old marks this build: reloadBefore is its own build time (every page older than it reloads).
 * - --reload-before=<tag|seconds> carries an earlier marked release forward: the commit time of that
 *   game tag (or the seconds given). A later unmarked release must keep the mark, or a page asleep
 *   through the marked release would wake to the next one with only the soft pill.
 * - The same from the environment: GRODDLE_RELOAD_OLD=1, GRODDLE_RELOAD_BEFORE=<tag|seconds> (the local
 *   sync passes no flags: `GRODDLE_RELOAD_OLD=1 sync-to-cove.sh` marks a local build).
 * - A deploy marks through tools/deploy/live.json: "reloadOld": "<game tag>" names the marked release,
 *   and kinsta.sh passes it as --reload-before. Set it to the game tag being released to mark that
 *   release; leave it in for later releases (it is harmless to pages built after it); change it only
 *   to mark a newer release. Absent, every release is unmarked.
 * A reloadBefore later than this build's own time (a rollback past the marked release) is written as
 * this build's time, so the pages it serves never reload in a loop.
 * Why a time and not a build id: ids are hashes with no order, so a page could not tell whether it is
 * older than a named id; the stamp's data-at already orders builds for saves (G737), every stamped
 * page knows its own, and one number covers every older build without a list that grows. Glitch's
 * force_reload carried a revision range the same way (glitch-client EnvironmentUtil.as clientVersionIsBetween).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The pages that run the game (solo and multiplayer), relative to the built public/ folder. */
export const PLAY_PAGES = Object.freeze(['play/index.html', 'play/online/index.html']);
/** The file clients fetch to learn the newest build. */
export const BUILD_FILE = 'play/build.json';
export const META_NAME = 'groddle-build';

const META_LINE = /^[ \t]*<meta name="groddle-build" content="[^"]*"(?: data-at="\d*")? \/>\r?\n/m;

/** A page as built, without its stamp. */
export function unstamp(html) {
  return String(html).replace(META_LINE, '');
}

/** The build id of these page texts (stamped or not). */
export function buildIdOf(pages) {
  const h = createHash('sha256');
  for (const html of pages) h.update(unstamp(html)).update('\0');
  return h.digest('hex').slice(0, 12);
}

/** The page with its stamp: the meta right after <meta charset>, or first in <head>. Null when it has no head. */
export function stamp(html, id, builtAt = 0) {
  const text = unstamp(html);
  const when = Number.isInteger(builtAt) && builtAt > 0 ? ` data-at="${builtAt}"` : '';
  const line = `  <meta name="${META_NAME}" content="${id}"${when} />\n`;
  const charset = /<meta charset="[^"]*"\s*\/?>[ \t]*\r?\n/i.exec(text);
  if (charset) {
    const at = charset.index + charset[0].length;
    return text.slice(0, at) + line + text.slice(at);
  }
  const head = /<head[^>]*>[ \t]*\r?\n?/i.exec(text);
  if (!head) return null;
  const at = head.index + head[0].length;
  return text.slice(0, at) + line + text.slice(at);
}

/** The id a stamped page carries ('' when it has none). */
export function pageBuildId(html) {
  return /<meta name="groddle-build" content="([^"]*)"/.exec(String(html))?.[1] || '';
}

/** The commit time (seconds) of this repo's HEAD, the order of builds (0 when git cannot say). */
export function gitCommitTime(root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')) {
  try {
    const t = Number(execFileSync('git', ['log', '-1', '--format=%ct'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
    return Number.isInteger(t) && t > 0 ? t : 0;
  } catch {
    return 0;
  }
}

/** The release this repo is at: the tag at a release, else tag-count-hash (or a short hash). */
export function gitVersion(root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')) {
  try {
    return execFileSync('git', ['describe', '--tags', '--always'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

/**
 * R80: the reloadBefore a flag asks for, in seconds (0: unmarked). `old` (--reload-old) is this build's
 * own time; `before` (--reload-before) is seconds, or a game tag whose commit time is read from git.
 * Throws when `before` names nothing git knows, so a deploy never ships a mark it could not read.
 */
export function resolveReloadBefore({ old = false, before = '', at = 0, root = join(dirname(fileURLToPath(import.meta.url)), '..', '..') } = {}) {
  const want = String(before || '').trim();
  if (want) {
    if (/^\d+$/.test(want)) return Number(want);
    let t = 0;
    try {
      t = Number(execFileSync('git', ['log', '-1', '--format=%ct', `${want}^{commit}`], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
    } catch { /* below */ }
    if (!Number.isInteger(t) || t <= 0) throw new Error(`--reload-before=${want}: no such tag or commit in this repo`);
    return t;
  }
  if (old) {
    if (!(Number.isInteger(at) && at > 0)) throw new Error('--reload-old: this build has no build time (git could not say)');
    return at;
  }
  return 0;
}

/**
 * Stamps the built game in `dir`: both play pages and play/build.json. Returns { build, version, at,
 * reloadBefore } (the last two only when set). `reloadBefore` (seconds, 0 for an unmarked build) marks a
 * release whose older pages must reload (R80, header); it is held to this build's own time.
 * Throws when a play page is missing or has no head.
 */
export function stampBuild(dir, { version = gitVersion(), at = gitCommitTime(), reloadBefore = 0 } = {}) {
  const texts = PLAY_PAGES.map((p) => {
    const file = join(dir, p);
    if (!existsSync(file)) throw new Error(`${file} is missing: is ${dir} a built game?`);
    return readFileSync(file, 'utf8');
  });
  const build = buildIdOf(texts);
  PLAY_PAGES.forEach((p, i) => {
    const next = stamp(texts[i], build, at);
    if (next === null) throw new Error(`${p} has no <head> to stamp`);
    if (next !== texts[i]) writeFileSync(join(dir, p), next);
  });
  const hasAt = Number.isInteger(at) && at > 0;
  let floor = Number.isInteger(reloadBefore) && reloadBefore > 0 ? reloadBefore : 0;
  if (floor && hasAt && floor > at) floor = at;
  const body = { build, version: String(version || ''), ...(hasAt ? { at } : {}), ...(floor ? { reloadBefore: floor } : {}) };
  writeFileSync(join(dir, BUILD_FILE), `${JSON.stringify(body)}\n`);
  return body;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith('--'));
  const v = args.find((a) => a.startsWith('--version='));
  const t = args.find((a) => a.startsWith('--at='));
  const rb = args.find((a) => a.startsWith('--reload-before='));
  if (!dir) {
    console.error('usage: node tools/deploy/build-id.mjs <built public/ dir> [--version=<tag>] [--at=<seconds>] [--reload-old | --reload-before=<tag|seconds>]');
    process.exit(2);
  }
  try {
    const at = t ? Number(t.slice('--at='.length)) || 0 : gitCommitTime();
    const reloadBefore = resolveReloadBefore({
      old: args.includes('--reload-old') || process.env.GRODDLE_RELOAD_OLD === '1',
      before: rb ? rb.slice('--reload-before='.length) : (process.env.GRODDLE_RELOAD_BEFORE || ''),
      at,
    });
    const out = stampBuild(dir, { ...(v ? { version: v.slice('--version='.length) } : {}), at, reloadBefore });
    console.log(`build id: ${out.build}${out.version ? ` (${out.version})` : ''}`);
    if (out.reloadBefore) console.log(`build id: marked, pages built before ${new Date(out.reloadBefore * 1000).toISOString()} save and reload at their next street change`);
  } catch (err) {
    console.error(`build id: ${err.message}`);
    process.exit(1);
  }
}
