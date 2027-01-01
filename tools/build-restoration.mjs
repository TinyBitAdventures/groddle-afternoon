/**
 * Writes public/restoration/data.json for the restoration walkthrough page
 * (public/restoration/index.html, served at /restoration/).
 *
 * The hand-kept part is tools/restoration/checklist.mjs. Everything else is
 * computed from the repo so the page stays honest: quests that can be played
 * solo, quest rooms built, badges with original art, the skills audit,
 * streets imported, recovered sounds, recipes, Imagination cards, street
 * projects, the seasons (tools/restoration/seasons.mjs), and the latest
 * additions from the git log.
 *
 *   node tools/build-restoration.mjs          write data.json
 *   node tools/build-restoration.mjs --check  exit 1 if data.json is stale
 *   --release=<live.json>                     the release file to name (default tools/deploy/live.json)
 */
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

import { CHECKLIST, GROUPS, STATUS, archivedStreets } from './restoration/checklist.mjs';
import { QUEST_ROOMS, BUILT_ROOMS } from '../public/js/quest-rooms/catalog.js?v=c1d5dc9c';
import { skillAuditTable } from '../public/js/skill-tree.js?v=f4ab8452';
import { HUB_MAP_STREETS } from '../public/js/hub-maps-data.js?v=ffe222f1';
import { IMAGINATION_UPGRADES } from '../public/js/imagination-data.js?v=97e742bd';
import { remakeStatus } from '../public/js/imagination-remake.js?v=6355d529';
import { SHOTS } from './restoration/shots.mjs';
import { playFor, playHref } from './restoration/play-links.mjs';
import { DESIGNERS, DESIGNER_LEVELS, TEXT_LEVELS } from './restoration/designer-levels.mjs';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=6ec1e780';
import { ROOM_NOTES } from './restoration/rooms.mjs';
import { parseQuestConversation } from '../public/js/quests.js?v=72aff2c7';
import { seasonsData } from './restoration/seasons.mjs';
import { HAS_SERVER, HAS_SITE, SERVER_DIR, SITE_DIR } from './repos.mjs';
import { loadPlayerNames, scrubChange } from './restoration/player-names.mjs';
import { heldBack } from './release/notes.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const json = (p) => JSON.parse(readFileSync(join(pub, p), 'utf8'));
const out = join(pub, 'restoration', 'data.json');

/** Page-relative path of a captured screenshot, or null until capture.mjs has run. */
export function shotPath(key) {
  return `shots/${key.replace(/^(room|level):/, '$1-')}.webp`;
}
function shotFile(key) {
  if (!SHOTS[key]) return null;
  return existsSync(join(pub, 'restoration', shotPath(key))) ? shotPath(key) : null;
}

/* ------------------------------------------------------------------ */
/* Quests                                                               */
/* ------------------------------------------------------------------ */

// soloReason -> how the page explains it.
const QUEST_BUCKETS = {
  playable: { label: 'Playable', note: 'Offered and finishable in the remake.' },
  job: { label: 'Street projects', note: 'Build-a-street jobs: counted under Street projects.' },
  building: { label: 'Still being rebuilt', note: 'Their rooms or systems are on the workbench.' },
  players: { label: 'Needed other players', note: 'Multiplayer races and favours between players.' },
  retired: { label: 'Retired before shutdown', note: 'Tests, removed features, broken or unreachable in the original.' },
  tutorial: { label: 'Tutorial island', note: 'The new-player experience, being rebuilt.' },
};
const REASON_BUCKET = {
  job: 'job',
  instance_unbuilt: 'building',
  feature_unbuilt: 'building',
  multiplayer: 'players',
  needs_other_players: 'players',
  newxp_tutorial: 'tutorial',
  removed_or_test: 'retired',
  removed_feature: 'retired',
  incomplete_in_source: 'retired',
  broken_in_source: 'retired',
  unreachable_in_source: 'retired',
};

function questStats() {
  const catalog = Object.values(json('assets/content/quests.json'));
  const buckets = Object.fromEntries(Object.keys(QUEST_BUCKETS).map((k) => [k, 0]));
  for (const q of catalog) {
    const bucket = q.solo ? 'playable' : REASON_BUCKET[q.soloReason] || 'retired';
    buckets[bucket] += 1;
  }
  const nonJob = catalog.filter((q) => !q.isJob);
  return {
    total: catalog.length,
    story: nonJob.length,
    playable: buckets.playable,
    buckets: Object.entries(QUEST_BUCKETS).map(([id, b]) => ({ id, ...b, count: buckets[id] })),
  };
}

/* ------------------------------------------------------------------ */
/* Quest rooms                                                          */
/* ------------------------------------------------------------------ */

const ROOM_TITLES = {
  rainbow_run: 'Rainbow Run', top_of_tree: 'The High Jumper', juju_camp: 'Carry That Weight',
  vision_quest: 'Vision Quest', le_miserable: 'Le Misérable', kids_room: "Mr. Block's playroom",
  an_autumn_day: 'An Autumn Day', esquibeth: 'The Last Pilgrimage of Esquibeth', being_watched: 'Being Watched',
  back_alley: "We're Off to See the Lizard", rube_yard: 'The Wrizzards and The Rube', mental_block: 'Mental Block',
  color_unblocking: 'Color Unblocking', light_perspective: 'Walk Toward the Light', radiant_glare: 'Radiant Glare',
  picto_pattern: 'Picto-Pattern', tile_puzzle: 'An Old Fashioned B&E', clubhouse: 'Join the Club',
  operation_grow: 'Operation: Grow', gwendolyn: "Gwendolyn's Task", penalty: 'Smuggle the Smuggler',
  firefly_whistle: 'Firefly Whistle',
};

function roomStats() {
  const quests = json('assets/content/quests.json');
  const rooms = new Map();
  for (const [questId, roomId] of Object.entries(QUEST_ROOMS)) {
    // A room without a title of its own takes its first quest's (GSJS quests/<id>.js `title`), never its code name.
    if (!rooms.has(roomId)) rooms.set(roomId, { id: roomId, title: ROOM_TITLES[roomId] || quests[questId]?.title || roomId, quests: [] });
    rooms.get(roomId).quests.push(quests[questId]?.title || questId);
  }
  const firstQuest = Object.fromEntries(Object.entries(QUEST_ROOMS).reverse().map(([q, room]) => [room, q]));
  const list = [...rooms.values()].map((r) => {
    // The original offer's opening line, as the quest-giver said it.
    const offer = parseQuestConversation(quests[firstQuest[r.id]]?.offer || '')[0]?.text || '';
    const hd = `shots/hd/room-${r.id}.webp`;
    return {
      ...r,
      quests: [...new Set(r.quests)],
      built: BUILT_ROOMS.includes(r.id),
      shot: shotFile(`room:${r.id}`),
      play: BUILT_ROOMS.includes(r.id) ? playFor(`room:${r.id}`) : null,
      hd: existsSync(join(pub, 'restoration', hd)) ? hd : null,
      offer: offer.length > 420 ? `${offer.slice(0, 417).replace(/\s+\S*$/, '')}…` : offer,
      note: ROOM_NOTES[r.id] || null,
    };
  });
  list.sort((a, b) => Number(b.built) - Number(a.built) || a.title.localeCompare(b.title));
  return { total: list.length, built: list.filter((r) => r.built).length, rooms: list };
}

/* ------------------------------------------------------------------ */
/* Everything else                                                      */
/* ------------------------------------------------------------------ */

function badgeStats() {
  const catalog = Object.keys(json('assets/content/achievements.json'));
  const official = Object.keys(json('assets/content/badge-icons.json')).length;
  const reimagined = Object.keys(json('assets/content/badge-icons-generated.json')).length;
  return { total: catalog.length, officialArt: official, reimaginedArt: reimagined };
}

function skillStats() {
  const table = skillAuditTable();
  const counts = {};
  for (const row of table) counts[row.status] = (counts[row.status] || 0) + 1;
  return { total: table.length, counts };
}

function streetStats() {
  const index = json('assets/streets/index.json').streets;
  // Rebuilt rooms (js/tower-rooms.js) sit in the index but are not archive imports.
  // Tiny Speck's streets: a published zone's (level builder, index rows with `zone`) are new content.
  const imported = archivedStreets(index);
  const mapped = new Set(Object.values(HUB_MAP_STREETS).flat());
  return {
    imported: imported.length,
    onMaps: mapped.size,
    onMapsImported: imported.filter((t) => mapped.has(t)).length,
    hubs: new Set(imported.map((t) => index[t].hubId).filter(Boolean)).size,
  };
}

/** Where each playable sound key's recording comes from, by the catalog's origin (build-sound-keys.mjs). */
export const SOUND_SOURCES = Object.freeze([
  ['soundsZip', 'sounds-zip'],
  ['archiveorgSfx', 'archiveorg-sfx'],
  ['recoveredWayback', 'wayback-c2'],
  ['downloadsBestFit', 'downloads-best-fit'],
]);

export function soundStats() {
  const { counts, keys } = json('assets/content/sound-keys.json');
  const rows = Object.values(keys);
  const own = rows.filter((r) => r.file);
  const byOrigin = (origin) => own.filter((r) => r.origin === origin).length;
  const sources = Object.fromEntries(SOUND_SOURCES.map(([name, origin]) => [name, byOrigin(origin)]));
  // Every other origin with a file (Esquibeth's overlay sources, the Slack mirror).
  const otherFiles = own.filter((r) => !SOUND_SOURCES.some(([, origin]) => origin === r.origin)).length;
  // Keys with no file of their own that play another key's recording.
  const aliases = rows.filter((r) => !r.file && r.alias && keys[r.alias]?.file).length;
  // Music recordings the game ships: every music key's own file and the published tracks in
  // assets/audio/ambient (soundtrack, ringtones, Musicblocks), counted once per distinct recording.
  const ambientDir = join(pub, 'assets/audio/ambient');
  const ambient = readdirSync(ambientDir).filter((f) => f.endsWith('.mp3')).map((f) => `assets/audio/ambient/${f}`);
  const musicFiles = new Set([...own.filter((r) => r.category === 'music').map((r) => r.file), ...ambient]);
  const recordings = new Set([...musicFiles].map((f) => createHash('sha256').update(readFileSync(join(pub, f))).digest('hex')));
  return {
    // Keys the final client could play: those whose every call site is commented
    // out (trumpet, TALK_FROG, CRAFTYBOT_IDLE_1) are not counted (build-sound-keys.mjs).
    keys: counts.live ?? counts.keys,
    deadKeys: counts.dead || 0,
    withFile: counts.withFile,
    playable: counts.playable,
    ...sources,
    otherFiles,
    aliases,
    ambientTracks: ambient.length,
    musicTracks: recordings.size,
  };
}

function recipeStats() {
  const recipes = Object.keys(json('assets/content/recipes.json')).length;
  const skipped = json('assets/content/recipes-skipped.json').skipped.length;
  return { imported: recipes, skipped };
}

function iconStats() {
  const files = readdirSync(join(pub, 'assets/sprites/icons')).filter((f) => /\.(png|webp)$/.test(f));
  return { items: files.filter((f) => !f.includes('@3x')).length, sharp: files.filter((f) => f.includes('@3x')).length };
}

function imaginationStats() {
  const ids = Object.keys(IMAGINATION_UPGRADES);
  const counts = {};
  for (const id of ids) {
    const s = remakeStatus(id).status;
    counts[s] = (counts[s] || 0) + 1;
  }
  return { total: ids.length, counts };
}

function jobStats() {
  const { counts } = json('assets/content/street-jobs.json');
  return { sourceJobs: counts.sourceJobs, playableJobs: counts.playableJobs, offeringStreets: counts.offeringStreets };
}

/** The git log of the commits "Recently restored" may list: those that change public/ (the game and the built site). */
export const RECENT_LOG_ARGS = Object.freeze(['log', '-60', '--format=%cs\t%s', '--', 'public']);

function gitStats() {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  try {
    const commits = Number(git('rev-list', '--count', 'HEAD'));
    const first = git('log', '--reverse', '--format=%cs', '--max-parents=0', 'HEAD').split('\n')[0];
    // Player-visible additions and fixes, newest first: commits that change the game or the built site
    // (public/). A fix to a tool, a schema or a test alone is not news to a player (lane sitecopy
    // 2026-12-13: the list led with "The zone schema takes a room's own end shade").
    const recent = git(...RECENT_LOG_ARGS)
      .split('\n')
      .map((line) => line.split('\t'))
      .map(([date, subject]) => {
        if (heldBack(subject)) return null;
        const parsed = parseHistoryChange(subject);
        return parsed ? { date, kind: parsed.kind, text: parsed.text } : null;
      })
      .filter(Boolean)
      .slice(0, 24);
    return { commits, since: first, recent };
  } catch {
    return { commits: 0, since: '', recent: [] };
  }
}

/**
 * Every player-visible change (📦 NEW, 👌 IMPROVE, 🐛 FIX commits), newest first, with each commit's
 * "- " bullets, plus `activity`: every commit of the three repos counted by
 * day. Written to history.json beside data.json, for the Numbers page (research/social/numbers.mjs); the page that
 * drew it gave way to What's New (Austin 2026-12-30). It is all git metadata, so --check
 * ignores it like the git block (tests check the per-day counts against the changes instead).
 * `refs` names the site and server revisions to count (a deploy passes the release's tags; default HEAD).
 */
export function historyLog({ refs = {}, playerNames = undefined } = {}) {
  try {
    const raw = execFileSync('git', ['log', '--format=%h%x1f%cs%x1f%aI%x1f%s%x1f%b%x1e'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const names = playerNames === undefined ? loadPlayerNames() : playerNames;
    const changes = [];
    // A hotfix's cherry-pick keeps the author time and subject of the commit on main: listed once,
    // under the same key the heatmap counts it once by (dayActivity).
    const seen = new Set();
    for (const rec of raw.split('\x1e')) {
      const [hash, date, at, subject, body = ''] = rec.replace(/^\n+/, '').split('\x1f');
      const parsed = parseHistoryChange(subject || '');
      if (!parsed) continue;
      // Work held back from players behind a switch waits for its release (tools/release/held-back.json).
      if (heldBack(subject)) continue;
      const key = `${at}\x1f${subject}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const details = body.split('\n').filter((l) => /^- /.test(l)).map((l) => l.slice(2).trim()).filter(Boolean);
      // No player names in a public file (tools/restoration/player-names.mjs: the private list).
      changes.push(scrubChange({ hash, date, kind: parsed.kind, text: parsed.text, details }, names));
    }
    return { since: changes.length ? changes[changes.length - 1].date : '', changes, activity: activityLog(refs) };
  } catch {
    return { since: '', changes: [], activity: null };
  }
}

/** Explicit non-player-facing prefixes and internal test/preview/release subjects. */
const INTERNAL_COMMIT_RE = /^(?:🔧|🚀|🧹|🧪|🤖|📖|🔥|🗑️|🔀|Merge\b|Revert\b|Release v\d|Update \d+ Tier \d|Fix final Tier \d|Add throwaway-DB tests\b|Include \w+ in previewStreetBoot\b|Let .* preview links\b|Add .* preview (?:param|route)\b)/u;

/**
 * Parse a commit subject into a player-visible history change `{ kind: 'new'|'improve'|'fix', text }`,
 * or null for internal/doc/test/release/other commits. Shared by historyLog, gitStats, and commitKind
 * so the heatmap's per-day listed counts always equal history.changes.
 */
export function parseHistoryChange(subject = '') {
  const s = String(subject || '').trim();
  if (!s || INTERNAL_COMMIT_RE.test(s)) return null;
  const emoji = /^(📦 NEW|✨ NEW|🔒 NEW|👌 IMPROVE|✨ IMP|✨ IMPROVE|⚡ PERF|💄 IMPROVE|🐛 FIX):\s*(.+)$/u.exec(s);
  if (emoji) {
    const tag = emoji[1];
    const kind = tag.endsWith('NEW') ? 'new' : tag.endsWith('FIX') ? 'fix' : 'improve';
    return { kind, text: emoji[2].trim() };
  }
  if (/^(?:Fix|Prevent|Guard|Pre-release(?: QA)? fixes:|Release prep: fix)\b/i.test(s)) return { kind: 'fix', text: s };
  if (/^(?:Add|Build|Implement|Wire|Open)\b/i.test(s)) return { kind: 'new', text: s };
  if (/^(?:Improve|Extend|Clarify|Polish|Render|Remove|Warn|Yield|Clamp|Show|Use|Dec \d+ morning calls)\b/i.test(s)) return { kind: 'improve', text: s };
  return null;
}

export const ACTIVITY_KINDS = ['new', 'improve', 'fix', 'doc', 'test', 'other'];

/** A commit subject's heatmap kind. */
export function commitKind(subject = '') {
  if (/^📖 DOCS?:/u.test(subject)) return 'doc';
  if (/^(?:🤖|🧪) TESTS?:/u.test(subject)) return 'test';
  const parsed = parseHistoryChange(subject);
  if (parsed) return parsed.kind;
  return 'other';
}

/**
 * Per-day activity from each repo's commits and release tags (pure):
 * repos = [{ name, commits: [{ date, key, subject }], tags: [{ date, tag }] }], the game first.
 * The site and server were split out of the game repo with their history, so a commit whose key
 * (author time + subject) an earlier repo already counted is counted once, under that repo.
 * Returns { repos, days: { <date>: { <repo>: { <kind>: n } } }, releases: { <date>: ['game v0.1.0'] } },
 * days and releases oldest first.
 */
export function dayActivity(repos) {
  const seen = new Set();
  const days = {};
  const releases = {};
  for (const { name, commits = [], tags = [] } of repos) {
    for (const c of commits) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(c.date || '')) continue;
      if (c.key) {
        if (seen.has(c.key)) continue;
        seen.add(c.key);
      }
      // Held-back work (tools/release/held-back.json) counts as a commit, not as a listed change.
      const kind = heldBack(c.subject) ? 'other' : commitKind(c.subject);
      const day = (days[c.date] ||= {});
      const repo = (day[name] ||= {});
      repo[kind] = (repo[kind] || 0) + 1;
    }
    for (const t of tags) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(t.date || '')) continue;
      (releases[t.date] ||= []).push(`${name} ${t.tag}`);
    }
  }
  const sorted = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
  return { repos: repos.map((r) => r.name), days: sorted(days), releases: sorted(releases) };
}

/** One repo's commits and v<semver> release tags at `ref`, or null when it is not checked out. */
function repoHistory(name, dir, ref = 'HEAD') {
  try {
    const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
    const commits = git('log', '--format=%cs%x1f%aI%x1f%s', ref, '--').split('\n').filter(Boolean).map((line) => {
      const [date, at, subject = ''] = line.split('\x1f');
      return { date, key: `${at}\x1f${subject}`, subject };
    });
    const tags = git('tag', '--merged', ref, '--format=%(creatordate:short)%09%(refname:short)').split('\n')
      .map((line) => line.split('\t'))
      .filter(([, tag]) => /^v\d+\.\d+\.\d+$/.test(tag || ''))
      .map(([date, tag]) => ({ date, tag }))
      .sort((a, b) => a.date.localeCompare(b.date) || a.tag.localeCompare(b.tag, 'en', { numeric: true }));
    return { name, commits, tags };
  } catch {
    return null;
  }
}

/** Every commit of the game, site and server (those checked out), by day. */
export function activityLog(refs = {}) {
  const repos = [
    repoHistory('game', root),
    HAS_SITE ? repoHistory('site', SITE_DIR, refs.site || 'HEAD') : null,
    HAS_SERVER ? repoHistory('server', SERVER_DIR, refs.server || 'HEAD') : null,
  ].filter(Boolean);
  return repos.length ? dayActivity(repos) : null;
}

/** The site and server tags a release file names (for a deploy's history), else {} (each repo's HEAD). */
function releaseRefs(file) {
  try {
    const live = JSON.parse(readFileSync(file, 'utf8'));
    const tag = (v) => (/^v\d+\.\d+\.\d+$/.test(v || '') ? v : undefined);
    return { site: tag(live.site), server: tag(live.server) };
  } catch {
    return {};
  }
}

/**
 * The game release production runs, from tools/deploy/live.json (or --release=<file>, a deploy's own
 * copy, as tools/deploy/kinsta.sh passes it): the version and the day it went live, for the Compare
 * page's Status line, so it never names an old version.
 */
export function releaseInfo(file = releaseFile()) {
  try {
    const live = JSON.parse(readFileSync(file, 'utf8'));
    if (!/^v\d+\.\d+\.\d+$/.test(live.game || '') || !/^\d{4}-\d{2}-\d{2}$/.test(live.deployed || '')) return null;
    return { game: live.game.slice(1), deployed: live.deployed };
  } catch {
    return null;
  }
}

function releaseFile() {
  const arg = process.argv.find((a) => a.startsWith('--release='));
  return arg ? arg.slice('--release='.length) : join(root, 'tools', 'deploy', 'live.json');
}

function testFileCount() {
  return readdirSync(join(root, 'tests')).filter((f) => f.endsWith('.test.js')).length;
}

/* ------------------------------------------------------------------ */
/* Checklist                                                            */
/* ------------------------------------------------------------------ */

function checklist() {
  return CHECKLIST.map((item) => ({
    id: item.id,
    group: item.group,
    name: item.name,
    status: item.status,
    blurb: item.blurb,
    // What works between real players in multiplayer (Track M), or null.
    multiplayer: item.multiplayer || null,
    spot: item.spot || null,
    evidence: item.evidence.filter((p) => existsSync(join(root, p))),
    shot: shotFile(item.id),
    play: item.status === 'lost' ? null : playFor(item.id),
  }));
}

/**
 * G910: the Gone for good list (the report's What can't come back band): checklist items that can't
 * come back, then the Known gaps marked Not possible (public/restoration/gaps.json, from
 * tools/gaps/build-data.mjs), each under its area's name. The checklist's last lost item came back
 * with the Snaps, which had left the list empty.
 */
export function lostList(items, gaps) {
  const rows = items.filter((it) => it.status === 'lost').map((it) => ({ name: it.name, blurb: it.blurb }));
  for (const area of gaps?.areas || []) {
    for (const g of area.items || []) if (g.state === 'lost') rows.push({ name: area.name, blurb: g.text });
  }
  return rows;
}

function knownGaps() {
  const file = join(pub, 'restoration', 'gaps.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
}

/** Levels Tiny Speck's designers recorded, plus the text-only courses, with play links. */
function designerLevels() {
  const row = (l) => ({ ...l, route: undefined, play: playHref(l.route), shot: shotFile(l.shot) });
  return { designers: DESIGNERS, levels: DESIGNER_LEVELS.map(row), text: TEXT_LEVELS.map(row) };
}

export async function buildRestorationData() {
  await loadContentCatalogsFromDir(join(pub, 'assets/content'));
  const items = checklist();
  const tally = {};
  for (const it of items) tally[it.status] = (tally[it.status] || 0) + 1;
  // A checklist item counts as "back" when it is playable in any form.
  const back = items.filter((it) => ['source', 'rebuilt', 'reimagined', 'solo'].includes(it.status)).length;
  const possible = items.filter((it) => it.status !== 'lost').length;
  // Systems that work between real players in multiplayer (the checklist's multiplayer field).
  const multiplayer = items.filter((it) => it.multiplayer).length;
  return {
    status: STATUS,
    groups: GROUPS,
    items,
    lost: lostList(items, knownGaps()),
    tally,
    back,
    possible,
    multiplayer,
    quests: questStats(),
    rooms: roomStats(),
    designers: designerLevels(),
    badges: badgeStats(),
    skills: skillStats(),
    streets: streetStats(),
    sounds: soundStats(),
    recipes: recipeStats(),
    icons: iconStats(),
    imagination: imaginationStats(),
    jobs: jobStats(),
    seasons: seasonsData(),
    release: releaseInfo(),
    git: gitStats(),
    tests: testFileCount(),
  };
}

/** Stable text, without the git block (that changes on every commit). */
export function comparable(data) {
  const { git, generatedAt, ...rest } = data;
  return JSON.stringify(rest);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = await buildRestorationData();
  if (process.argv.includes('--check')) {
    const current = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : {};
    if (comparable(current) !== comparable(data)) {
      console.error('public/restoration/data.json is stale: run node tools/build-restoration.mjs');
      process.exit(1);
    }
    console.log('restoration data is current');
  } else {
    mkdirSync(dirname(out), { recursive: true });
    const now = new Date();
    data.generatedAt = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    writeFileSync(out, `${JSON.stringify(data, null, 1)}\n`);
    // A deploy (--release=<file>) counts the site and server at the tags it ships; a plain run, each repo's HEAD.
    const history = historyLog({ refs: process.argv.some((a) => a.startsWith('--release=')) ? releaseRefs(releaseFile()) : {} });
    writeFileSync(join(pub, 'restoration', 'history.json'), `${JSON.stringify({ generatedAt: data.generatedAt, ...history })}\n`);
    console.log(`${data.back}/${data.possible} systems back · ${data.quests.playable} playable quests · ${data.rooms.built}/${data.rooms.total} rooms -> ${out}`);
    // The item catalog reads the same game data and the coverage inventory, so it is rebuilt with the report.
    execFileSync(process.execPath, [fileURLToPath(new URL('./catalog/build.mjs', import.meta.url))], { stdio: 'inherit' });
    // So does the encyclopedia (docs/encyclopedia.md), whose links the item pages share.
    execFileSync(process.execPath, [fileURLToPath(new URL('./encyclopedia/build.mjs', import.meta.url))], { stdio: 'inherit' });
  }
}
