/**
 * COMMUNITY MAPS phase A (research/coverage/community-maps-plan-2026-11-29.md 2.6): playing a
 * player's own map draft, solo only, in a sandbox.
 *
 *   /play/?mapdraft=<id>&street=<key>   js/builder/draft-play.js (GET groddle/v1/maps/drafts/{id}/play)
 *   js/practice-mode.js                 a fresh practice copy under groddle-practice:map:
 *   features/community-map-feature.js   sealed travel, no quests, no Rook
 *
 * And the grep test (2.6 item 4): every feature that calls the site either checks
 * globalThis.groddlePractice or calls it only in multiplayer (practice mode never runs there).
 * The browser proof that the real save is untouched is tests/community-map-sandbox.test.js.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { DRAFT_REFUSED, MAP_REFUSED, mapDraftParams, draftParams, mapMakerUrl, mapBannerWords, startDraftPlay, showDraftBanner } from '../public/js/builder/draft-play.js?v=14cb4c73';
import { communityMap, setCommunityMap, travelAllowed, LEAVE_FROM_BANNER } from '../public/js/community-map.js?v=d452f4a4';
import { communityMapFeature } from '../public/js/features/community-map-feature.js?v=2b05ca06';
import { clearStreetCache, clearStreetIndex, isDraftStreet } from '../public/js/street-loader.js?v=d2ec8002';
import { getStreetEcologyCatalog, setStreetEcologyCatalog } from '../public/js/street-ecology.js?v=c5988860';
import { communityMapZone, playBundle, MAP_DRAFT_ID } from './fixtures/builder/community-map.mjs';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

function memoryStorage(seed = {}) {
  const m = new Map(Object.entries(seed));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
    dump: () => Object.fromEntries(m),
  };
}

describe('?mapdraft= (js/builder/draft-play.js)', () => {
  const realFetch = globalThis.fetch;
  const realLocation = globalThis.location;
  afterEach(() => {
    globalThis.fetch = realFetch;
    if (realLocation === undefined) delete globalThis.location; else globalThis.location = realLocation;
    clearStreetIndex();
    clearStreetCache();
    setCommunityMap(null);
  });

  it('reads the address: a player\'s draft id, the street; a ?draft= wins; a bad id is refused', () => {
    assert.deepEqual(mapDraftParams(`?mapdraft=${MAP_DRAFT_ID}&street=end`), { kind: 'map', draft: MAP_DRAFT_ID, street: 'end' });
    assert.equal(mapDraftParams('?autostart=1'), null);
    assert.equal(mapDraftParams('?draft=mossy-hollow&mapdraft=m7-a1b2c3'), null);
    assert.equal(draftParams(`?mapdraft=${MAP_DRAFT_ID}`), null, 'the admin play-test does not take a player\'s draft');
    assert.deepEqual(mapDraftParams('?mapdraft=../etc'), { kind: 'map', draft: '', street: '' });
    assert.equal(mapMakerUrl(MAP_DRAFT_ID), '/maps/make/?draft=m7-a1b2c3');
    assert.equal(mapBannerWords({ title: 'Mossy Hollow', rev: 12 }), 'Your map: Mossy Hollow (rev 12)');
    assert.equal(MAP_REFUSED, 'That map is not available.');
  });

  it('loads the owner\'s play route, registers only the map\'s streets, and seals travel to them', async () => {
    const asked = [];
    globalThis.location = { origin: 'https://groddle.localhost' };
    const bundle = playBundle(communityMapZone());
    // Sent anyway: a player's map ignores edits and art (a shipped street would be fetched for an edit).
    bundle.edits = [{ tsid: 'GLI2V0UN7RD1T2J', op: 'add-connect', signpost: 'signpost_3', connect: { tsid: 'GZ0000000000001', label: 'Mossy Lane' } }];
    bundle.art = { gz_moss: { sha256: 'a'.repeat(64) } };
    globalThis.fetch = async (url) => {
      asked.push(String(url));
      if (String(url).includes('rest-nonce')) return new Response('0123456789');
      if (String(url).endsWith(`/wp-json/groddle/v1/maps/drafts/${MAP_DRAFT_ID}/play`)) return Response.json(bundle);
      throw new Error(`unexpected ${url}`);
    };
    const before = getStreetEcologyCatalog();
    const r = await startDraftPlay(`?mapdraft=${MAP_DRAFT_ID}&street=end`);
    setStreetEcologyCatalog(before);
    assert.deepEqual({ ...r }, { id: MAP_DRAFT_ID, rev: 7, tsid: 'GZ0000000000002', key: 'end', label: 'Hollow End', title: 'Mossy Hollow', kind: 'map' });
    assert.deepEqual(asked, ['https://groddle.localhost/wp-admin/admin-ajax.php?action=rest-nonce', `https://groddle.localhost/wp-json/groddle/v1/maps/drafts/${MAP_DRAFT_ID}/play`]);
    assert.equal(isDraftStreet('GZ0000000000001'), true);
    assert.equal(isDraftStreet('GLI2V0UN7RD1T2J'), false, 'no edit put on a shipped street');
    const map = communityMap();
    assert.deepEqual({ ...map, tsids: [...map.tsids] }, { kind: 'mapdraft', id: MAP_DRAFT_ID, rev: 7, title: 'Mossy Hollow', tsids: ['GZ0000000000001', 'GZ0000000000002'], back: '/maps/make/?draft=m7-a1b2c3', wayOuts: {} });
  });

  it('refuses plainly: a multiplayer page, a bad id, a refused route', async () => {
    const api = { play: async () => { throw Object.assign(new Error('no'), { status: 403 }); } };
    assert.deepEqual(await startDraftPlay(`?mapdraft=${MAP_DRAFT_ID}`, { mode: 'multiplayer', api: { play: async () => playBundle(communityMapZone()) } }), { refused: MAP_REFUSED });
    assert.deepEqual(await startDraftPlay('?mapdraft=Nope', { api }), { refused: MAP_REFUSED });
    assert.deepEqual(await startDraftPlay(`?mapdraft=${MAP_DRAFT_ID}`, { api }), { refused: MAP_REFUSED });
    assert.deepEqual(await startDraftPlay('?draft=mossy-hollow', { api }), { refused: DRAFT_REFUSED }, 'the admin play-test keeps its words');
    assert.equal(communityMap(), null);
  });

  it('the banner names the map and its rev and leads back to the map maker', () => {
    const made = [];
    const el = (tag) => {
      const node = { tag, style: {}, children: [], attrs: {}, textContent: '', href: '', append(...k) { this.children.push(...k); }, setAttribute(k, v) { this.attrs[k] = v; }, remove() {} };
      made.push(node);
      return node;
    };
    const doc = { body: el('body'), getElementById: () => null, createElement: el };
    const note = showDraftBanner(doc, { kind: 'map', id: MAP_DRAFT_ID, rev: 12, title: 'Mossy Hollow', key: 'lane' });
    const text = note.children.map((c) => c.textContent).join(' ');
    assert.equal(text, 'Your map: Mossy Hollow (rev 12) · Back to the map maker');
    assert.equal(note.children.at(-1).href, '/maps/make/?draft=m7-a1b2c3');
    assert.ok(!/\u2014/.test(text));
  });
});

describe('sealed travel, no quests, no Rook (features/community-map-feature.js)', () => {
  afterEach(() => setCommunityMap(null));
  const sealed = () => setCommunityMap({ kind: 'mapdraft', id: MAP_DRAFT_ID, rev: 7, title: 'Mossy Hollow', tsids: ['GZ0000000000001', 'GZ0000000000002'] });

  it('has no opinion when no map plays', () => {
    assert.equal(communityMapFeature.travelGate('GLI2V0UN7RD1T2J', {}, { via: 'teleport' }), null);
    assert.equal(communityMapFeature.holdQuestOffers(), null);
    assert.equal(communityMapFeature.rookHold(), null);
    assert.equal(travelAllowed(null, 'anything'), true);
  });

  it('lets trips between the map\'s own streets through, and refuses every way out', () => {
    sealed();
    assert.equal(communityMapFeature.travelGate('GZ0000000000002', {}, { via: 'signpost' }), null);
    assert.equal(communityMapFeature.travelGate('GZ0000000000001', {}, { via: 'teleport' }), null);
    for (const [tsid, via] of [['GLI2V0UN7RD1T2J', 'teleport'], ['HOME_STREET', 'home'], ['GTJ101M7R9O1HTT', 'subway'], ['GDOBUP8IR8E2IPH', undefined], ['', 'door']]) {
      assert.deepEqual(communityMapFeature.travelGate(tsid, {}, { via }), { ok: false, msg: LEAVE_FROM_BANNER }, `${via} to ${tsid}`);
    }
    assert.equal(LEAVE_FROM_BANNER, 'Leave the map from the banner.');
    assert.equal(communityMapFeature.holdQuestOffers(), true);
    assert.equal(communityMapFeature.rookHold(), true);
  });

  it('is registered, and the Rook and the quest offers listen', () => {
    assert.match(read('public/js/features/index.js'), /import \{ communityMapFeature \} from '\.\/community-map-feature\.js(\?v=[0-9a-f]{8})?'; FEATURES\.push\(communityMapFeature\);/);
    assert.match(read('public/js/features/rook-attack-feature.js'), /engine\.query\?\.\('rookHold', engine\) !== true/);
    const offers = read('public/js/features/quest-offers-feature.js');
    assert.match(offers, /const map = Boolean\(engine\.param\('mapdraft'\) \|\| engine\.param\('map'\)\);\n\s*quiet = map \|\|/);
    // The admin play-test keeps its own hold (tests/builder-p7.test.js).
    assert.match(offers, /return engine\.param\?\.\('draft'\) && engine\.param\('questoffer'\) !== 'now' \? true : null;/);
  });
});

describe('a fresh practice copy for every map play (js/practice-mode.js)', () => {
  const source = read('public/js/practice-mode.js');
  const run = (search, { real = memoryStorage(), tab = memoryStorage(), extra = {} } = {}) => {
    const window = { location: { search }, localStorage: real, sessionStorage: tab, ...extra };
    const document = { documentElement: { dataset: {} }, body: null, getElementById: () => null, addEventListener() {} };
    vm.runInNewContext(source, { window, document, URLSearchParams });
    return { window, real, tab };
  };

  it('?mapdraft= is a practice copy under its own prefix; the real save never sees it', () => {
    const real = memoryStorage({ groddle_player_state_v1: '{"real":1}', 'groddle.avatar.appearance.v1': '{"look":1}' });
    const { window, tab } = run(`?mapdraft=${MAP_DRAFT_ID}&street=lane`, { real });
    assert.equal(window.groddlePractice, true);
    window.localStorage.setItem('groddle_player_state_v1', '{"practice":1}');
    assert.equal(real.getItem('groddle_player_state_v1'), '{"real":1}');
    assert.equal(tab.getItem('groddle-practice:map:groddle_player_state_v1'), '{"practice":1}');
    assert.equal(window.localStorage.getItem('groddle.avatar.appearance.v1'), '{"look":1}', 'the look still reads through');
  });

  it('starts fresh: what an earlier map left goes, a /restoration/ practice copy stays', () => {
    const tab = memoryStorage({ 'groddle-practice:map:groddle_player_state_v1': '{"old map":1}', 'groddle-practice:groddle_player_state_v1': '{"restoration":1}' });
    const { window } = run(`?mapdraft=${MAP_DRAFT_ID}`, { tab });
    assert.equal(window.localStorage.getItem('groddle_player_state_v1'), null);
    assert.equal(window.localStorage.length, 0);
    assert.deepEqual(tab.dump(), { 'groddle-practice:groddle_player_state_v1': '{"restoration":1}' });
    // ?map= (a published map, phase B) takes the same store.
    window.localStorage.setItem('x', '1');
    run('?map=m7-a1b2c3', { tab });
    assert.equal(tab.getItem('groddle-practice:map:x'), null);
  });

  it('a plain practice copy never lists a map play\'s keys; never on a multiplayer page', () => {
    const tab = memoryStorage({ 'groddle-practice:map:a': '1', 'groddle-practice:b': '2' });
    const { window } = run('?practice=1', { tab });
    assert.equal(window.localStorage.length, 1);
    assert.equal(window.localStorage.key(0), 'b');
    assert.equal(run(`?mapdraft=${MAP_DRAFT_ID}`, { extra: { GRODDLE_MODE: 'multiplayer' } }).window.groddlePractice, undefined);
  });
});

describe('no site writes from a practice copy (plan 2.6 item 4)', () => {
  // A call to the site: the REST root, a groddle/v1 route, or the Minn account helper.
  const CALLS_SITE = /wp-json|groddle\/v1|createMinnAccount|minnUrls|admin-ajax/;
  // Practice mode never runs on a multiplayer page (practice-mode.js returns when GRODDLE_MODE is
  // multiplayer), so a feature whose site calls are behind the multiplayer gate cannot reach the site from one.
  const MULTIPLAYER_GATE = /engine\??\.mode [!=]== 'multiplayer'|GRODDLE_MP_BOOT/;
  // The features that call the site in solo, and so stand down in a practice copy themselves.
  const SOLO_CALLERS = ['account-backup-feature.js', 'profiles-feature.js', 'snaps-feature.js'];
  const dir = join(root, 'public/js/features');
  const files = readdirSync(dir).filter((f) => f.endsWith('.js'));
  const src = (f) => readFileSync(join(dir, f), 'utf8');
  // A route named in a comment is no call (homes-feature's Staff plaque note names groddle/v1/me).
  const code = (f) => src(f).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');

  it('every feature that calls the site checks globalThis.groddlePractice, or calls it only in multiplayer', () => {
    const callers = files.filter((f) => CALLS_SITE.test(code(f)));
    assert.ok(callers.length >= 10, `found ${callers.length}`);
    const bad = callers.filter((f) => !/groddlePractice/.test(src(f)) && !MULTIPLAYER_GATE.test(src(f)));
    assert.deepEqual(bad, [], 'a new site-calling feature must check globalThis.groddlePractice (or call only in multiplayer)');
  });

  it('the solo callers check it', () => {
    for (const f of SOLO_CALLERS) assert.match(src(f), /globalThis\.groddlePractice|window\.groddlePractice/, f);
  });

  it('the community map feature calls nothing', () => {
    assert.ok(!CALLS_SITE.test(src('community-map-feature.js')));
  });
});

describe('landing: a map play stays in the map, and the map maker checks a map as a community map', () => {
  afterEach(() => setCommunityMap(null));

  it('a map play (or a level builder play-test) never offers the tutorial, which leaves the map for the clouds', async () => {
    const { wantsStartCard } = await import('../public/js/features/newxp-feature.js?v=dd86593d');
    const at = (params, more = {}) => wantsStartCard({ started: false, hadSave: false, param: (k) => params[k] ?? null, ...more });
    assert.equal(at({}), true, 'a brand-new solo save still gets the tutorial choice');
    assert.equal(at({ mapdraft: MAP_DRAFT_ID, street: 'lane' }), false);
    assert.equal(at({ draft: 'meadow-test', street: 'a' }), false);
    assert.equal(at({ autostart: '1' }), false);
    assert.equal(at({ newxp: 'clouds' }), false);
    assert.equal(at({}, { hadSave: true }), false);
    assert.equal(at({}, { started: true }), false);
  });

  it('a trip home is held while a map plays, owned home or not', () => {
    assert.equal(communityMapFeature.homeTripGate({}), null);
    setCommunityMap({ kind: 'mapdraft', id: MAP_DRAFT_ID, rev: 7, title: 'Mossy Hollow', tsids: ['GZ0000000000001'] });
    assert.deepEqual(communityMapFeature.homeTripGate({}), { ok: false, msg: LEAVE_FROM_BANNER });
  });

  it('the player editor validates with the community profile, the draft\'s basedOn and the other maps\' street names', async () => {
    const { communityValidation } = await import('../public/js/builder/player-mode.js?v=d432958b');
    const drafts = [
      { id: 'm7-aaaaaa', title: 'Hechey Remix', basedOn: { tsid: 'GLI2V0UN7RD1T2J', name: 'Hechey Track', street: 'GZFWF1FT852YY5A' }, streets: [{ key: 'hechey-remix', tsid: 'GZFWF1FT852YY5A', label: 'Hechey Remix' }] },
      { id: 'm7-bbbbbb', title: 'Mossy Hollow', basedOn: null, streets: [{ key: 'lane', tsid: 'GZ1', label: 'Mossy Lane' }, { key: 'dell', tsid: 'GZ2', label: 'Deep Dell' }] },
    ];
    assert.deepEqual(communityValidation({ drafts, id: 'm7-aaaaaa' }), {
      profile: 'community',
      basedOn: { tsid: 'GLI2V0UN7RD1T2J', name: 'Hechey Track', street: 'GZFWF1FT852YY5A' },
      ownLabels: ['mossy lane', 'deep dell'],
      owner: 7,
    });
    // Phase A+: the owner (its own art is gz_u7_...), from the row or the m<user id>- of the id.
    assert.deepEqual(communityValidation({ drafts, id: 'm7-bbbbbb' }), { profile: 'community', ownLabels: ['hechey remix'], owner: 7 });
    assert.deepEqual(communityValidation({ drafts: null, id: 'm7-cccccc' }), { profile: 'community', ownLabels: [], owner: 7 });
    assert.deepEqual(communityValidation({ drafts: null, id: 'zone-x' }), { profile: 'community', ownLabels: [] });
    // The editor sends it to the validator's worker in player mode only (the admin builder keeps its profile).
    const editor = read('public/js/builder/editor.js');
    assert.match(editor, /w\.postMessage\(\{ id: V\.id, zone: S\.session\.zone, urls, shipped, \.\.\.\(player \? communityValidation\(\{ drafts: S\.drafts, id: S\.session\.id \}\) : \{\}\) \}\);/);
  });
});
