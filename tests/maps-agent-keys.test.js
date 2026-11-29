/**
 * COMMUNITY MAPS, agent access (scratchpad maps-agent-keys.md; Austin 2026-11-29: testers point
 * their AI agents at a readme and let them build their own streets with a key). The game's half:
 *
 * - docs/maps/agents.md, the readme for agents: its build into public/assets/content/maps-agents.md
 *   (what the site serves as /maps/agents.md and draws /maps/agents/ from), plain words with no em
 *   dashes, every route it names one the site has (src/PlayerMaps.php) and the stand-in answers,
 *   every CLI command it shows one the CLI knows, the art rules and the worked loop;
 * - tools/builder/cli.mjs maps mode (--site, the key from GRODDLE_MAP_KEY): an agent-style run with
 *   a key against a stand-in site (tests/fixtures/maps/mock-maps-site.mjs) makes a two-street map,
 *   uploads one picture, validates it and gets a play link; the key is sent as a bearer and never
 *   kept; what a map may not do is refused before anything is sent;
 * - tools/builder/maps-client.mjs: the bearer, a 429's Retry-After;
 * - tools/maps/prepare-art.mjs: a flat magenta background keyed out, a checkerboard refused, 2x size;
 * - js/builder/editor-agent-access.js: the key routes, the panel's words (made, last used, shown once).
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SITE_DIR } from '../tools/repos.mjs';
import { run, HELP } from '../tools/builder/cli.mjs';
import { createMapsClient, isMapKey, mapsSettings, maskKey } from '../tools/builder/maps-client.mjs';
import { mapsArtBody, mapsPlayLink, MAPS_REFUSED } from '../tools/builder/cli-maps.mjs';
import { main as buildReadme, SOURCE, BUILT } from '../tools/maps/build-agents-readme.mjs';
import { preparePiece, fileSize } from '../tools/maps/prepare-art.mjs';
import { createMockMapsSite, MOCK_KEY, MOCK_ROUTES } from './fixtures/maps/mock-maps-site.mjs';
import { activeKey, agoWords, keyApi, keyWords, tokenOf, whenMs, README_MD, README_PAGE } from '../public/js/builder/editor-agent-access.js?v=90292261';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const README = read(SOURCE);

/** The routes the readme documents: its "### METHOD /wp-json/groddle/v1/maps/..." headings, as "METHOD /path" with {id}. */
function readmeRoutes(text) {
  return [...text.matchAll(/^### (GET|POST) \/wp-json\/groddle\/v1\/maps(\/\S+)$/gm)].map((m) => `${m[1]} ${m[2]}`);
}

describe('the readme for agents (docs/maps/agents.md)', () => {
  it('is built byte for byte into public/assets/content/maps-agents.md, where the site reads it', () => {
    assert.equal(buildReadme(['--check']), 0, `run node tools/maps/build-agents-readme.mjs (${BUILT})`);
    assert.equal(read(BUILT), README);
  });

  it('is plain words: no em or en dashes, no "Glitch" as a name, nothing past the site\'s markdown subset', () => {
    assert.doesNotMatch(README, /[—–]/);
    for (const line of README.split('\n').filter((l) => /glitch/i.test(l))) assert.match(line, /"glitch"/, line);
    // MapsAgentsPage draws # to #### headings, fences, lists, quotes, rules, tables: no HTML, no nested lists, no images.
    assert.doesNotMatch(README, /<\/?(div|span|br|p|a|img|table|tr|td|script|style|details|summary)\b/i);
    assert.doesNotMatch(README, /^ {2,}[-*] |^ {2,}\d+\. /m);
    assert.doesNotMatch(README, /!\[/);
    assert.doesNotMatch(README, /^#{5,} /m);
  });

  it('names every route a key reaches, each with an example request and answer', () => {
    const routes = readmeRoutes(README);
    assert.deepEqual([...routes].sort(), [...MOCK_ROUTES].sort());
    for (const r of routes) {
      const [method, path] = r.split(' ');
      const at = README.indexOf(`### ${method} /wp-json/groddle/v1/maps${path}`);
      const next = README.indexOf('\n### ', at + 4);
      const section = README.slice(at, next < 0 ? undefined : next);
      assert.match(section, /```sh\n(?:[^\n]*\n)*?curl /, `${r}: a curl example`);
      if (r !== 'GET /drafts/{id}') assert.match(section, /```json\n/, `${r}: an answer`);
      assert.match(section, /CLI: |cli validate/, `${r}: the CLI beside it`);
    }
  });

  it('every route it names is one of the site\'s keyed routes (groddle-afternoon-site src/PlayerMaps.php)', { skip: !existsSync(join(SITE_DIR, 'src/PlayerMaps.php')) && 'no site repo' }, (t) => {
    const php = readFileSync(join(SITE_DIR, 'src/PlayerMaps.php'), 'utf8');
    const site = new Set([...php.matchAll(/#\[Route\(Method::(\w+), self::BASE \. '([^']+)'/g)].map((m) => `${m[1].toUpperCase()} ${m[2].replace(/\{id:[^}]+\}/, '{id}')}`));
    if (!site.has('GET /guide')) return t.skip('this site has no agent routes yet (lane mapkey-site)');
    for (const r of readmeRoutes(README)) assert.ok(site.has(r), `${r} is not a route in PlayerMaps.php`);
    // And the readme's file is what MapsAgentsPage serves.
    const page = existsSync(join(SITE_DIR, 'src/MapsAgentsPage.php')) ? readFileSync(join(SITE_DIR, 'src/MapsAgentsPage.php'), 'utf8') : '';
    if (page) assert.match(page, new RegExp(`FILE = '${BUILT.replace(/^public\//, '').replace(/\./g, '\\.')}'`));
  });

  it('every CLI command it shows is one the CLI knows in maps mode', () => {
    const commands = new Set([...README.matchAll(/^cli ([a-z-]+)/gm), ...README.matchAll(/`cli ([a-z-]+)/g)].map((m) => m[1]));
    assert.ok(commands.size >= 15, [...commands].join(' '));
    for (const c of commands) {
      assert.ok(!Object.prototype.hasOwnProperty.call(MAPS_REFUSED, c), `${c} is refused in maps mode`);
      assert.match(HELP, new RegExp(`(^|\\s)${c}( |\\n|$)`), `${c} is not in the CLI's help`);
    }
  });

  it('teaches what /groddle-make learned: grounded streets, one piece per picture, the kinds, sizes, the art rules', () => {
    for (const piece of ['the floor', 'supports', 'a wall or cliff face', 'a background strip', 'particles, 3 to 6']) assert.ok(README.includes(piece), piece);
    for (const kind of ['object', 'strip', 'topper', 'ground', 'support', 'wall', 'stream', 'particle']) assert.match(README, new RegExp(`\\b${kind}\\b`));
    assert.match(README, /Stand it on the ground/);
    assert.match(README, /flat magenta/);
    assert.match(README, /checkerboard/);
    assert.match(README, /twice the size it is drawn at/);
    assert.match(README, /CC0 1\.0/);
    assert.match(README, /Never give an image model other games' art, screenshots, footage/);
    assert.match(README, /Tiny Speck's CC0 decos may be shown to an image model as style references/);
    assert.match(README, /"dedicateCC0": true/);
    assert.match(README, /134 px/);
  });

  it('walks the loop: create, placeholders, validate, art, upload, swap, validate, play link', () => {
    const steps = ['**1. Create.**', '**2. Lay out with placeholders.**', '**3. Validate.**', '**4. Generate the art.**', '**5. Upload.**', '**6. Swap the placeholders.**', '**7. Validate again.**', '**8. The play link.**'];
    let at = README.indexOf('## 10. The worked loop');
    assert.ok(at > 0);
    for (const s of steps) {
      const next = README.indexOf(s, at);
      assert.ok(next > at, `${s} in order`);
      at = next;
    }
  });
});

describe('the CLI\'s maps mode, an agent with a key (tools/builder/cli.mjs --site)', () => {
  let site;
  let url;
  let home;
  before(async () => {
    site = createMockMapsSite();
    url = await site.start();
    home = mkdtempSync(join(tmpdir(), 'maps-agent-'));
  });
  after(() => site.stop());
  const env = () => ({ GRODDLE_MAP_KEY: MOCK_KEY, GRODDLE_BUILDER_HOME: home });
  const cli = (...argv) => run(['--site', url, ...argv], { env: env() });

  it('makes a two-street map, uploads one picture, places it, validates and gets a play link', async () => {
    const me = await cli('me');
    assert.equal(me.out.allowed, true);
    const made = await cli('new', '--title', 'Mossy Hollow');
    const id = made.out.id;
    assert.match(id, /^m7-[0-9a-f]{6}$/);
    await cli('street', 'add', '--key', 'lane', '--label', 'Mossy Lane', '--template', 'meadow', '--width', '3000');
    await cli('street', 'add', '--key', 'end', '--label', 'Hollow End', '--template', 'forest', '--width', '2000');
    const joined = await cli('connect', 'lane', 'end');
    assert.deepEqual(joined.out.posts, ['lane/signpost_1', 'end/signpost_1']);
    const art = await cli('asset', 'add', join(root, 'tests/fixtures/builder/gz_moss_mound.webp'), '--name', 'moss mound', '--dedicate-cc0', '--tool', 'a drawing app', '--prompt', 'a mossy mound');
    assert.equal(art.out.assets[0].name, 'gz_u7_moss_mound');
    const placed = await cli('place', '--street', 'lane', '--sprite', 'gz_u7_moss_mound', '--x', '300', '--y', '-60');
    assert.match(placed.out.id, /^lane\/d_\d+$/);
    const v = await cli('validate');
    assert.equal(v.exit, 0, v.text);
    assert.equal(v.out.checkedBy, 'local');
    assert.equal(v.out.counts.error + v.out.counts.fatal, 0);
    const play = await cli('play', '--street', 'lane');
    assert.equal(play.out.url, `${url}/play/?mapdraft=${id}&street=lane`);
    assert.equal(play.out.art, 1);

    const zone = site.drafts.get(id);
    assert.deepEqual(zone.streets.map((s) => s.key), ['lane', 'end']);
    assert.equal(zone.assets.gz_u7_moss_mound.origin, 'player');
    assert.equal(zone.assets.gz_u7_moss_mound.licence, 'CC0-1.0');
    assert.ok(zone.streets[0].street.layers.find((l) => l.id === 'middleground').decos.some((d) => d.sprite === 'gz_u7_moss_mound'));
    // Every call carried the key as a bearer; ops carried If-Match; the upload said dedicateCC0.
    assert.ok(site.seen.every((s) => s.auth === `Bearer ${MOCK_KEY}`));
    assert.ok(site.seen.filter((s) => s.path.endsWith('/ops')).every((s) => /^"\d+"$/.test(s.ifMatch)));
    const upload = site.seen.find((s) => s.method === 'POST' && s.path.endsWith('/art'));
    assert.deepEqual([upload.body.name, upload.body.dedicateCC0, upload.body.tool, 'cc0' in upload.body], ['moss_mound', true, 'a drawing app', false]);
    // The key was never written down; the map was remembered.
    for (const f of readdirSync(home)) assert.doesNotMatch(readFileSync(join(home, f), 'utf8'), /gmk_/);
    assert.equal(JSON.parse(readFileSync(join(home, 'maps-state.json'), 'utf8')).draft, id);
  });

  it('refuses what a map may not do before sending it, and names what to do instead', async () => {
    const before = site.seen.length;
    await assert.rejects(cli('link-world', 'lane', '--from', 'GLI2V0UN7RD1T2J'), /way in on the world/);
    await assert.rejects(cli('publish', '--dry-run'), /not part of community maps/);
    await assert.rejects(cli('street', 'fork', 'GLI2V0UN7RD1T2J', '--key', 'k', '--label', 'L'), /new --title T --fork/);
    await assert.rejects(cli('asset', 'add', join(root, 'tests/fixtures/builder/gz_moss_mound.webp'), '--name', 'x'), /--dedicate-cc0/);
    assert.equal(site.seen.length, before);
    // A signpost arm out of the map: the allowlist, checked here (playerRefusal) after reading the map only.
    await assert.rejects(cli('ops', join(root, 'tests/fixtures/maps/arm-out.json')), (e) => e.code === 'maps_op_not_allowed' && /lead only to the map's own streets/.test(e.message));
    assert.ok(site.seen.slice(before).every((s) => s.method === 'GET'));
  });

  it('a key that is not a map key, or none, is refused here; a dead one is the site\'s 401', async () => {
    await assert.rejects(run(['--site', url, 'me'], { env: { GRODDLE_BUILDER_HOME: home } }), /No map key/);
    await assert.rejects(run(['--site', url, 'me'], { env: { GRODDLE_MAP_KEY: 'abc', GRODDLE_BUILDER_HOME: home } }), /does not hold a map key/);
    await assert.rejects(run(['--site', url, 'me'], { env: { GRODDLE_MAP_KEY: `gmk_${'0'.repeat(16)}_${'x'.repeat(43)}`, GRODDLE_BUILDER_HOME: home } }), (e) => e.code === 'maps_key_refused' && e.status === 401);
    // --map-key-env names another variable.
    const r = await run(['--site', url, '--map-key-env', 'MY_KEY', 'me'], { env: { MY_KEY: MOCK_KEY, GRODDLE_BUILDER_HOME: home } });
    assert.equal(r.out.allowed, true);
  });
});

describe('the maps client (tools/builder/maps-client.mjs)', () => {
  it('maps mode is on with --site or GRODDLE_MAP_SITE; the key comes from the environment', () => {
    assert.equal(mapsSettings({}, {}), null);
    assert.deepEqual(mapsSettings({ site: 'https://x.test/' }, { GRODDLE_MAP_KEY: ' k ' }), { url: 'https://x.test', key: 'k', keyEnv: 'GRODDLE_MAP_KEY' });
    assert.equal(mapsSettings({}, { GRODDLE_MAP_SITE: 'https://y.test' }).url, 'https://y.test');
    assert.ok(isMapKey(MOCK_KEY));
    assert.equal(isMapKey('gz_ai_x'), false);
    assert.equal(maskKey(MOCK_KEY).includes(MOCK_KEY.slice(12, 30)), false);
  });

  it('waits out a 429 (Retry-After) and tries again', async () => {
    let n = 0;
    const waits = [];
    const fetchImpl = async (u, init) => {
      n += 1;
      assert.equal(init.headers.Authorization, `Bearer ${MOCK_KEY}`);
      if (n === 1) return { ok: false, status: 429, headers: new Map([['retry-after', '7']]), json: async () => ({ code: 'maps_rate', message: 'Slow down.', data: { status: 429, retryAfter: 7 } }) };
      return { ok: true, status: 200, headers: new Map(), json: async () => ({ ok: 1 }) };
    };
    const c = createMapsClient({ url: 'https://x.test', key: MOCK_KEY, fetchImpl, wait: async (s) => waits.push(s), makeError: (m, e) => Object.assign(new Error(m), e) });
    const { data } = await c.call('GET', '/me');
    assert.deepEqual([data, n, waits], [{ ok: 1 }, 2, [7]]);
  });

  it('the art body says dedicateCC0, and the play link is the maker\'s', () => {
    const b = mapsArtBody({ name: 'stump', file2: Buffer.from('abc'), tool: ' A model ', prompt: '', inputs: 'deco:bush_3, deco:rock_1' });
    assert.deepEqual(b, { name: 'stump', file2: 'YWJj', dedicateCC0: true, tool: 'A model', inputs: ['deco:bush_3', 'deco:rock_1'] });
    assert.equal(mapsPlayLink('https://g.test/', 'm7-a1b2c3', 'lane'), 'https://g.test/play/?mapdraft=m7-a1b2c3&street=lane');
  });
});

describe('preparing a picture for upload (tools/maps/prepare-art.mjs)', () => {
  const picture = (w, h, paint) => {
    const px = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) px.set(paint(x, y), (y * w + x) * 4);
    return { w, h, px };
  };
  it('keys out a flat magenta background, trims and scales to twice the drawn size', () => {
    const img = picture(200, 160, (x, y) => (Math.hypot(x - 100, y - 90) < 50 ? [106, 143, 58, 255] : [255, 0, 255, 255]));
    const r = preparePiece(img, { kind: 'object', w: 50, h: 50 });
    assert.equal(r.refused, undefined, r.report.refused);
    assert.equal(r.report.background, 'magenta');
    assert.deepEqual([r.img.w, r.img.h], [100, 100]);
    assert.deepEqual(fileSize(120, 90), { w: 240, h: 180 });
  });
  it('refuses a painted checkerboard (fake transparency)', () => {
    const img = picture(160, 160, (x, y) => (Math.hypot(x - 80, y - 80) < 40 ? [80, 60, 40, 255] : ((x >> 3) + (y >> 3)) % 2 ? [204, 204, 204, 255] : [238, 238, 238, 255]));
    const r = preparePiece(img, { kind: 'object', w: 40, h: 40 });
    assert.equal(r.refused, true);
    assert.match(r.report.refused, /checkerboard/);
  });
});

describe('the Agent access panel\'s rules (js/builder/editor-agent-access.js)', () => {
  it('calls the session\'s key routes: list, make, revoke', async () => {
    const calls = [];
    const api = { call: async (path, init = {}) => { calls.push(`${init.method || 'GET'} ${path}`); return {}; } };
    const k = keyApi(api);
    await k.list();
    await k.make();
    await k.revoke('0123456789abcdef');
    assert.deepEqual(calls, ['GET maps/keys', 'POST maps/keys', 'POST maps/keys/0123456789abcdef/revoke']);
  });

  it('finds the active key and words it: made, last used, never used', () => {
    const key = { id: '0123456789abcdef', createdAt: '2026-11-29T10:00:00Z', lastUsedAt: null, revokedAt: null, state: 'active' };
    assert.equal(activeKey({ keys: [key], active: key }), key);
    assert.equal(activeKey({ keys: [{ ...key, state: 'revoked', revokedAt: '2026-11-29T11:00:00Z' }], active: null }), null);
    assert.equal(activeKey({ keys: [key] }), key);
    const now = Date.parse('2026-11-29T12:00:00Z');
    assert.equal(keyWords(key, now), 'Made 29 Nov 2026. Never used yet.');
    assert.equal(keyWords({ ...key, lastUsedAt: '2026-11-29T11:55:00Z' }, now), 'Made 29 Nov 2026. Last used 5 minutes ago.');
    assert.equal(keyWords({ ...key, lastUsedAt: Date.parse('2026-11-29T10:00:00Z') / 1000 }, now), 'Made 29 Nov 2026. Last used 2 hours ago.');
    assert.match(keyWords(null), /No key yet/);
    assert.equal(agoWords(now - 40 * 86400000, now), 'on 20 Oct 2026');
    assert.equal(whenMs('nope'), null);
  });

  it('shows only a well-formed token, and points at the readme', () => {
    assert.equal(tokenOf({ token: MOCK_KEY }), MOCK_KEY);
    assert.equal(tokenOf({ token: 'gmk_short' }), '');
    assert.equal(tokenOf({}), '');
    assert.equal(README_MD, '/maps/agents.md');
    assert.equal(README_PAGE, '/maps/agents/');
  });

  it('the editor mounts it in player mode only, with its own module (a small hook in editor.js)', () => {
    const editor = read('public/js/builder/editor.js');
    assert.match(editor, /import \{ mountAgentAccess \} from '\.\/editor-agent-access\.js(\?v=[0-9a-f]{8})?';/);
    const at = editor.indexOf('mountAgentAccess({');
    assert.ok(at > editor.indexOf('if (player) {\n    forkBtn.textContent'), 'inside the player branch');
    assert.ok(at < editor.indexOf('function onPlayerSession'));
  });
});
