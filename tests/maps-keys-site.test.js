/**
 * COMMUNITY MAPS, AGENT ACCESS (scratchpad maps-agent-keys.md, Austin 2026-11-29: testers point their
 * AI agents at a readme and let them build streets through the API with a key that never expires):
 * the site's half (groddle-afternoon-site src/MapKeys.php, PlayerMaps' bearer gate, maps/guide and
 * maps/drafts/{id}/validate, MapsGuide, MapsAgentsPage). The route shapes are in PlayerMaps' header.
 *
 * - Source checks: the routes and their gate, the additive table (the smoke cleanup sweeps a
 *   throwaway's keys by owner_id), the header lines the agents' readme and the CLI read.
 * - On a throwaway MariaDB database (tests/fixtures/maps/map-keys.php): keys are made, listed and
 *   revoked with the session only, one active a player, stored hashed; a bearer key acts as its
 *   player on the player routes (never a cookie), behind the same gate at every call; it cannot
 *   share, unshare or touch keys; an upload takes dedicateCC0; writes are key:<id> in the revision
 *   log; reads, uploads and writes have their rates; the guide and the local-validator context;
 *   the readme as markdown and as a page, dark with the map maker.
 *
 * Run: GRODDLE_SITE_DIR=<site worktree> node --test tests/maps-keys-site.test.js (MariaDB as
 * tests/maps-phase-a-site.test.js finds it).
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { ID_COLUMN_REGEXP } from '../tools/qa/smoke-cleanup.mjs';
import { TEMPLATES } from '../public/js/builder/templates.js?v=ddef5953';
import { OP_NAMES } from '../public/js/builder/ops.js?v=c0151cf0';
import { PLAYER_LIMITS } from '../public/js/builder/limits.js?v=05ead113';

const HAS_KEYS = existsSync(join(SITE_DIR, 'src/MapKeys.php'));
const site = (f) => readFileSync(join(SITE_DIR, f), 'utf8');

describe('map keys and the agents\' helpers in the site\'s source', { skip: !HAS_KEYS && 'this site has no MapKeys.php (lane mapkey-site)' }, () => {
  it('php -l: the new and changed files parse', { skip: !HAS_PHP && 'no php' }, () => {
    for (const f of ['MapKeys', 'MapsGuide', 'MapsAgentsPage', 'PlayerMaps', 'MapsPages', 'Extension']) {
      const r = spawnSync(PHP, ['-l', join(SITE_DIR, 'src', `${f}.php`)], { encoding: 'utf8' });
      assert.equal(r.status, 0, `${f}: ${r.stdout}${r.stderr}`);
    }
  });

  it('the key routes are the session\'s; the player routes judge a bearer key first; the readme pages are page routes', () => {
    const k = site('src/MapKeys.php');
    const routes = [...k.matchAll(/#\[Route\(Method::(\w+), self::BASE( \. '([^']+)')?, policy: new Policy\(Access::Public\)\)\]\s*public function (\w+)\(/g)].map((m) => `${m[1]} ${m[3] || '/'} ${m[4]}`);
    assert.deepEqual(routes, ['Get / list', 'Post / create', 'Post /{id:[0-9a-f]{16}}/revoke revokeRoute']);
    assert.match(k, /private const BASE = '\/groddle\/v1\/maps\/keys';/);
    assert.match(k, /public const PREFIX = 'gmk_';/);
    assert.match(k, /maps_key_scope/);
    // Keys never expire (Austin 2026-11-29): no expiry column or check.
    assert.doesNotMatch(k, /expires_at|EXPIRE|expired/);
    const p = site('src/PlayerMaps.php');
    for (const fn of ['me', 'drafts', 'create', 'draft', 'ops', 'archive', 'play', 'upload', 'art', 'shared', 'guide', 'validate']) {
      const body = p.slice(p.indexOf(`public function ${fn}(`));
      assert.match(body.slice(0, body.indexOf('{') + 80), /\$this->(gate\(\$request\)|status\(\$request\)|looker\(\$request\))/, `${fn} gates first, keys included`);
    }
    // looker() (play and shared: open to anyone) still sends a keyed request through the testers' gate.
    const looker = p.slice(p.indexOf('private function looker('));
    assert.match(looker.slice(0, 400), /MapKeys::tokenOf\(\$request\) !== null\) \{\s*return \[\$this->gate\(\$request\), 'key'\];/);
    for (const fn of ['share', 'unshare']) {
      const body = p.slice(p.indexOf(`public function ${fn}(`));
      assert.match(body.slice(0, body.indexOf('{') + 80), /\$this->gate\(\$request, false\)/, `${fn} refuses a key`);
    }
    // The header carries every route and rule the readme and the CLI read.
    for (const line of ['GET  maps/keys', 'POST maps/keys ', 'POST maps/keys/{id}/revoke', 'GET  maps/guide', 'POST maps/drafts/{id}/validate', 'GET  /maps/agents.md', 'GET  /maps/agents/']) {
      assert.ok(p.includes(` *   ${line}`), line);
    }
    assert.match(p, /Authorization: Bearer gmk_<id>_<secret>/);
    assert.match(p, /"dedicateCC0": true/);
    assert.match(p, /author "key:<id>"/);
    const a = site('src/MapsAgentsPage.php');
    assert.match(a, /#\[Route\(Method::Get, self::MD_PATH, policy: new Policy\(Access::Public\)\)\]/);
    assert.match(a, /#\[Route\(Method::Get, self::PATH, policy: new Policy\(Access::Public\)\)\]/);
    assert.match(a, /public const FILE = 'assets\/content\/maps-agents\.md';/);
    const ext = site('src/Extension.php');
    assert.match(ext, /new MapKeys\(\$minn\)/);
    assert.match(ext, /routes\(new MapsAgentsPage\(\$minn\)\)/);
    assert.ok(existsSync(join(SITE_DIR, 'maps/agents.css')));
    for (const f of ['src/MapKeys.php', 'src/PlayerMaps.php', 'src/MapsGuide.php', 'src/MapsAgentsPage.php']) {
      for (const m of site(f).matchAll(/new RestError\('[a-z_]+', '([^']*)'/g)) assert.ok(!m[1].includes('—'), m[1]);
      for (const m of site(f).matchAll(/'([^'\n]{12,})'/g)) assert.ok(!m[1].includes('—'), `${f}: ${m[1]}`);
    }
  });

  it('the guide\'s lists match the game\'s: every op the builder names, and the limits twin', () => {
    const g = site('src/MapsGuide.php');
    const named = JSON.parse(`[${g.match(/NAMED_OPS = \[([^\]]*)\]/)[1].replace(/'/g, '"')}]`);
    const later = JSON.parse(`[${g.match(/LATER_OPS = \[([^\]]*)\]/)[1].replace(/'/g, '"')}]`);
    const geometry = ['platform', 'barrier', 'ladder', 'signpost', 'emitter', 'creature', 'gadget'].flatMap((k) => ['add', 'remove', 'set'].map((v) => `${k}.${v}`));
    assert.deepEqual([...named, ...geometry, ...later], [...OP_NAMES]);
    assert.ok(PLAYER_LIMITS.writesPerMinute > 0);
  });

  it('the schema grows additively: groddle_map_keys keyed by owner_id (swept by the smoke cleanup), version moved on', () => {
    const manifest = JSON.parse(site('minn.json'));
    const t = manifest.tables.groddle_map_keys;
    assert.ok(t, 'groddle_map_keys');
    assert.deepEqual(t.map((l) => l.split(' ')[0]), ['key_id', 'owner_id', 'secret_hash', 'created_at', 'last_used_at', 'revoked_at', 'reads_minute', 'reads_n', 'PRIMARY', 'KEY']);
    assert.ok(t.includes('KEY owner (owner_id)'));
    assert.ok(new RegExp(ID_COLUMN_REGEXP).test('owner_id'));
    const [maj, min, patch] = manifest.version.split('.').map(Number);
    assert.ok(maj > 0 || min > 5 || (min === 5 && patch >= 71), manifest.version);
  });
});

function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_KEYS && 'this site has no MapKeys.php (lane mapkey-site)')
  || phpSkip('mysqli') || phpSkip('gd')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('map keys, the bearer and the agents\' helpers on a throwaway database', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/maps/map-keys.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 180000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('keys: made with the session, shown once, stored hashed; one active a player; a key never makes, lists or revokes keys', () => {
    const k = r.keys;
    assert.deepEqual(k.first, [201, [], 'active', 'no-store']);
    assert.equal(k.tokenShape, true);
    assert.deepEqual(k.secondRevokes, [201, true], 'making a new key revokes the one before');
    assert.deepEqual(k.keyShape, ['id', 'createdAt', 'lastUsedAt', 'revokedAt', 'state']);
    assert.deepEqual([k.list[0], k.list[2]], [200, true]);
    assert.deepEqual(k.list[1].slice().sort(), [['first', 'revoked'], ['second', 'active']]);
    assert.deepEqual(k.stored, [930, 64, true, true], 'owner_id, a sha256, never the secret');
    for (const x of ['keyedList', 'keyedMake', 'keyedRevoke']) assert.deepEqual(k[x], [403, 'maps_key_scope'], x);
    assert.deepEqual(k.cyMake, [403, 'maps_not_allowed']);
    assert.deepEqual(k.signedOutMake, [401, 'rest_not_logged_in']);
    assert.deepEqual(k.beaRevokesAdas, [404, 'maps_key_not_found']);
  });

  it('the bearer acts as its player (never the cookie) on the player routes, and nothing more', () => {
    const b = r.bearer;
    assert.deepEqual(b.me.slice(0, 2), [200, true]);
    assert.match(b.me[2].id, /^[0-9a-f]{16}$/);
    assert.equal(b.keyNotCookie[1], b.me[2].id, 'Bea\'s cookie with Ada\'s key is Ada');
    assert.deepEqual(b.badShape, ['shape']);
    assert.deepEqual(b.unknown, [401, 'maps_key_refused', 'unknown']);
    assert.equal(b.wrongSecret, 'unknown');
    assert.deepEqual(b.revoked, [401, 'maps_key_refused', 'revoked']);
    assert.equal(b.altHeader, 200, 'X-Groddle-Map-Key works too');
    assert.deepEqual(b.otherBearer, [401, 'rest_not_logged_in'], 'another kind of bearer is no key and no session');
    assert.deepEqual(b.create, [201, true]);
    assert.deepEqual(b.ops, [200, 2]);
    assert.deepEqual(b.authors, [[1, `key:${b.me[2].id}`], [2, `key:${b.me[2].id}`]], 'keyed writes are key:<id> in the revision log');
    assert.deepEqual(b.draftRow, [930, `key:${b.me[2].id}`], 'the owner stays the player');
    assert.deepEqual(b.sessionAuthor, [200, '930']);
    for (const x of ['get', 'play', 'shared', 'artList', 'sessionShare']) assert.deepEqual(b[x], [200, null], x);
    assert.deepEqual(b.list, [200]);
    for (const x of ['beasDraft', 'beasOps']) assert.deepEqual(b[x], [404, 'maps_not_found'], x);
    for (const x of ['share', 'unshare', 'shareWithCookieToo']) assert.deepEqual(b[x], [403, 'maps_key_scope'], x);
  });

  it('validate: 501 maps_validate_local with what the local validator needs', () => {
    const [status, code, ctx, how] = r.bearer.validate;
    assert.deepEqual([status, code, how], [501, 'maps_validate_local', true]);
    assert.deepEqual(ctx, { rev: 3, profile: 'community', owner: 930, artUsage: { pieces: 0, bytes: 0 }, basedOn: null, ownLabels: ['yard'] });
  });

  it('the guide: the player limits, the editor\'s templates, every op with the allowlist\'s refusals, the shipped bands, the routes', () => {
    const g = r.bearer.guide;
    assert.deepEqual([g.status, g.format, g.readme, g.limits, g.decoCatalog], [200, 'groddle-maps-guide/1', '/maps/agents.md', true, '/assets/content/deco-catalog.json']);
    assert.deepEqual(g.templates, TEMPLATES.map((t) => t.id));
    assert.equal(r.guideStatic, TEMPLATES.length, 'the parser reads the game\'s own templates.js');
    assert.deepEqual(g.ops, OP_NAMES.map((o) => (['hub.set', 'edit.add', 'edit.remove'].includes(o) ? `${o}!` : o)));
    assert.deepEqual(g.roles, ['sky', 'bg', 'middleground', 'middleplus', 'foreground']);
    assert.equal(g.bgZ.length, 3);
    assert.deepEqual(g.rates, { writesPerMinute: PLAYER_LIMITS.writesPerMinute, artPerMinute: 10, artPerHourByKey: 20, readsPerMinuteByKey: 120, over: '429 maps_rate {retryAfter} with Retry-After' });
    assert.ok(g.routes.includes('POST /wp-json/groddle/v1/maps/drafts/{id}/ops'));
    assert.ok(!g.routes.some((x) => /\/(share|unshare)$|\/keys/.test(x)), 'nothing a key cannot call');
    assert.deepEqual(r.bearer.guideSession, [200, null]);
    assert.deepEqual(r.bearer.guideCy, [403, 'maps_not_allowed']);
  });

  it('art through a key: "dedicateCC0": true in place of the tick, kept CC0 as the player\'s, created_by key:<id>', () => {
    const a = r.art;
    assert.deepEqual(a.tickOnly, [400, 'maps_art_cc0']);
    assert.deepEqual(a.dedicated, [201, 'gz_u930_agent_rock', 'CC0-1.0', 'player']);
    assert.equal(a.createdBy, `key:${r.bearer.me[2].id}`);
    assert.deepEqual(a.sessionNeedsTick, [400, 'maps_art_cc0'], 'the maker\'s form keeps its tick');
  });

  it('rates: a key\'s reads, uploads through keys an hour, and the player\'s writes shared with the session; 429 with Retry-After', () => {
    const t = r.rates;
    assert.deepEqual(t.readOver.slice(0, 2), [429, 'maps_rate']);
    assert.ok(Number(t.readOver[2]) >= 1 && Number(t.readOver[2]) <= 60);
    assert.equal(t.readOver[3], true);
    assert.equal(t.sessionRead, 200, 'the session is not counted');
    assert.equal(t.readAgain, 200);
    assert.deepEqual(t.artOver, [429, 'maps_rate', true]);
    assert.equal(t.artSession, 201, 'the hour\'s cap is for keys');
    assert.deepEqual(t.writeOver, [429, 'maps_rate', true]);
    assert.equal(t.lastUsed, true);
  });

  it('the gate at every call: off the testers or the maker off and the key stops; revoked is at once; the list keeps KEEP', () => {
    const g = r.gate;
    assert.deepEqual(g.leftTesters, [[403, 'maps_not_allowed'], false]);
    assert.deepEqual(g.back, [200, null]);
    assert.deepEqual(g.off, [[404, 'maps_disabled'], [404, 'maps_disabled']]);
    assert.deepEqual(g.archive, [200, null]);
    assert.deepEqual(g.revoke, [200, 'revoked', true]);
    assert.deepEqual(g.afterRevoke, [401, 'revoked']);
    assert.deepEqual(g.revokeAgain, [200, 'revoked']);
    assert.equal(g.activeNone, true);
    assert.deepEqual(r.keep, { listed: 11, active: 1, rows: 11 });
  });

  it('the readme: the file as markdown, the same text as a page (escaped, safe links), both dark with the map maker', () => {
    const m = r.readme;
    assert.deepEqual(m.noFile, [[404, 'route_miss'], [404, 'route_miss']]);
    assert.deepEqual(m.md, [200, 'text/markdown; charset=utf-8', true]);
    assert.equal(m.html[0], 200);
    assert.deepEqual(m.bare, [301, '/maps/agents/']);
    assert.deepEqual(m.dark, [[404, 'route_miss'], [404, 'route_miss']]);
    const p = m.page;
    assert.match(p, /<h1 id="build-a-map-with-an-agent">Build a map with an agent<\/h1>/);
    assert.match(p, /<a href="\/maps\/make\/">the maker<\/a>/);
    assert.match(p, /\[bad\]\(javascript:alert\(1\)\)/, 'a javascript: link stays words');
    assert.doesNotMatch(p, /href="javascript/);
    assert.match(p, /<td><code>GET maps\/me<\/code><\/td><td>who you are \| here<\/td>/);
    assert.match(p, /<pre><code class="language-json">\{&quot;ops&quot;: \[&quot;&lt;script&gt;&quot;\]\}<\/code><\/pre>/);
    assert.match(p, /<ul><li>one<\/li><li>two<\/li><\/ul>/);
    assert.match(p, /<ol><li>first<\/li><li>second<\/li><\/ol>/);
    assert.match(p, /<h2 id="routes-2">/);
    assert.match(p, /Again &lt;b&gt;bold&lt;\/b&gt;\./);
    assert.match(p, /<link rel="alternate" type="text\/markdown" href="\/maps\/agents\.md" \/>/);
    assert.match(p, /site-nav-theme/, 'the site\'s header with its theme button');
    assert.ok(!p.includes('—'));
    assert.equal(m.soonDefault, true);
    assert.equal(m.soonServed, false, 'no "coming soon" once the readme is served');
  });
});
