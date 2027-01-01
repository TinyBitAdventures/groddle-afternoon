/**
 * COMMUNITY MAPS: visit a map as your online character (scratchpad maps-visit.md, Austin 2026-11-29:
 * visit only, nothing saves back). The seed (js/map-visit.js), the reads it makes (GETs only), the
 * refusals, and the banner and play addresses.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  VISIT_COPY,
  bootMapVisit,
  cameFromMaps,
  clearMapVisit,
  freshPlayHref,
  mapVisit,
  mapVisitParams,
  readOnlineCharacter,
  seedVisit,
  visitBackHref,
  visitEntries,
} from '../public/js/map-visit.js?v=258d6ccd';
import { SAVE_KEYS, createBrowserSaveStore } from '../public/js/save-store.js?v=26cb01ad';
import { mapBannerWords } from '../public/js/builder/draft-play.js?v=2c8a5d41';
import { mapPlayUrl } from '../public/js/builder/player-mode.js?v=09232b5a';
import { sharedPlayUrl } from '../public/js/builder/shared-maps.js?v=55c66404';

const ONLINE_SAVE = {
  version: 41,
  updatedAt: '2026-11-29T18:00:00Z',
  data: {
    kind: 'groddle-multiplayer',
    format: 1,
    entries: {
      playerState: JSON.stringify({ v: 7, pc: { level: 9, xp: 1234, energy: 77, mood: 60, imaginationUpgrades: ['jump_1', 'jump_2', 'jump_3'] } }),
      location: JSON.stringify({ tsid: 'GIF1G7Q75312T8B', x: 10, y: 20 }),
      appearance: '{"style":"vector","v":3}',
      lastNewDayKey: 'd-123',
      bogus: 'never copied',
    },
  },
};

function memoryStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

/** A site that answers the three reads; every request is logged as "METHOD path". */
function fakeSite({ nonce = { status: 200, text: '0123456789' }, me = { signedIn: true, player: { id: 77, name: 'Zz Visitor' } }, save = ONLINE_SAVE, saveStatus = 200, meStatus = 200 } = {}) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const u = new URL(url);
    calls.push(`${init.method || 'GET'} ${u.pathname}${u.search}`);
    const res = (status, body, text) => ({ status, ok: status >= 200 && status < 300, headers: { get: () => null }, json: async () => body, text: async () => text ?? JSON.stringify(body) });
    if (u.pathname.endsWith('/admin-ajax.php')) return res(nonce.status, null, nonce.text);
    if (u.pathname.endsWith('/groddle/v1/me')) return res(meStatus, me);
    if (u.pathname.endsWith('/groddle/v1/save')) return res(saveStatus, save);
    return res(404, { code: 'rest_no_route' });
  };
  return { fetch, calls };
}

describe('map visit: the address', () => {
  it('asks for a visit only with as=online on a map play, never on a builder draft', () => {
    assert.deepEqual(mapVisitParams('?mapdraft=m7-a1b2c3&as=online'), { kind: 'mapdraft', map: 'm7-a1b2c3' });
    assert.deepEqual(mapVisitParams('?map=mount-ashomel&as=online&street=a'), { kind: 'map', map: 'mount-ashomel' });
    assert.equal(mapVisitParams('?mapdraft=m7-a1b2c3'), null);
    assert.equal(mapVisitParams('?mapdraft=m7-a1b2c3&as=fresh'), null);
    assert.equal(mapVisitParams('?draft=gz-test&as=online'), null);
    assert.equal(mapVisitParams('?as=online'), null);
    assert.equal(mapVisitParams('?mapdraft=../x&as=online'), null);
  });

  it('offers the same play address with a fresh character', () => {
    assert.equal(freshPlayHref('https://groddle.localhost/play/?mapdraft=m7-a1b2c3&as=online&street=lane'), '/play/?mapdraft=m7-a1b2c3&street=lane');
  });

  it('the maker and the shared list play as the character, or fresh', () => {
    assert.equal(mapPlayUrl({ draft: 'm7-a1b2c3', street: 'lane', as: 'online' }), '/play/?mapdraft=m7-a1b2c3&street=lane&as=online');
    assert.equal(mapPlayUrl({ draft: 'm7-a1b2c3', street: 'lane' }), '/play/?mapdraft=m7-a1b2c3&street=lane');
    assert.equal(sharedPlayUrl('m7-a1b2c3', { as: 'online' }), '/play/?mapdraft=m7-a1b2c3&as=online');
    assert.equal(sharedPlayUrl('m7-a1b2c3'), '/play/?mapdraft=m7-a1b2c3');
  });

  it('goes back to the /creations/ or /maps/ page the player came from, same site only', () => {
    assert.equal(cameFromMaps('https://groddle.localhost/creations/', 'https://groddle.localhost'), '/creations/');
    assert.equal(cameFromMaps('https://groddle.localhost/creations/?sort=top', 'https://groddle.localhost'), '/creations/?sort=top');
    assert.equal(cameFromMaps('https://groddle.localhost/maps/?tab=new', 'https://groddle.localhost'), '/maps/?tab=new');
    assert.equal(cameFromMaps('https://groddle.localhost/maps/make/?draft=m7-a1b2c3', 'https://groddle.localhost'), '/maps/make/?draft=m7-a1b2c3');
    assert.equal(cameFromMaps('https://elsewhere.example/creations/', 'https://groddle.localhost'), '');
    assert.equal(cameFromMaps('https://elsewhere.example/maps/', 'https://groddle.localhost'), '');
    assert.equal(cameFromMaps('', 'https://groddle.localhost'), '');
    assert.equal(visitBackHref('https://groddle.localhost/creations/?sort=top', 'https://groddle.localhost'), '/creations/?sort=top');
    assert.equal(visitBackHref('', 'https://groddle.localhost'), '/creations/');
  });
});

describe('map visit: the banner', () => {
  it('says it is a visit and nothing saves, in plain words', () => {
    assert.equal(VISIT_COPY.banner('Zz Visitor'), "You're visiting as Zz Visitor. Nothing here is saved to your character.");
    assert.equal(mapBannerWords({ title: 'Mount Ashomel', author: 'admin', visitAs: 'Zz Visitor' }), "You're visiting as Zz Visitor. Nothing here is saved to your character.");
    assert.equal(mapBannerWords({ title: 'Mossy Hollow', rev: 7 }), 'Your map: Mossy Hollow (rev 7)');
    const words = [VISIT_COPY.banner('x'), VISIT_COPY.badge, VISIT_COPY.title, ...Object.values(VISIT_COPY.why), VISIT_COPY.fresh];
    for (const w of words) assert.doesNotMatch(w, /—/, 'no em dashes');
  });
});

describe('map visit: the seed', () => {
  it('copies only the entries the game knows, under the solo keys', () => {
    const entries = visitEntries(ONLINE_SAVE);
    assert.deepEqual(Object.keys(entries).sort(), ['appearance', 'lastNewDayKey', 'location', 'playerState']);
    const store = memoryStorage({ [SAVE_KEYS.droppedItems]: 'left from an earlier map' });
    const written = seedVisit(createBrowserSaveStore({ storage: store }), entries);
    assert.deepEqual(written.sort(), ['appearance', 'lastNewDayKey', 'location', 'playerState']);
    assert.equal(store.getItem(SAVE_KEYS.playerState), ONLINE_SAVE.data.entries.playerState);
    assert.equal(store.getItem(SAVE_KEYS.appearance), ONLINE_SAVE.data.entries.appearance);
    assert.equal(store.getItem(SAVE_KEYS.droppedItems), null, 'an entry the save lacks is cleared');
    assert.equal(store.getItem('bogus'), null);
  });

  it('a save without a look still never reads through to the browser\'s solo look', () => {
    const entries = visitEntries({ data: { entries: { playerState: '{}' } } });
    const store = memoryStorage();
    seedVisit(createBrowserSaveStore({ storage: store }), entries);
    assert.equal(store.getItem(SAVE_KEYS.appearance), '');
  });

  it('a save with no player state is no character', () => {
    assert.equal(visitEntries({ version: 0, data: null }), null);
    assert.equal(visitEntries({ data: { entries: { appearance: '{}' } } }), null);
  });
});

describe('map visit: reading the character (GETs only, nothing written)', () => {
  it('reads the nonce, who is signed in and the save with peek, every call a GET', async () => {
    const site = fakeSite();
    const got = await readOnlineCharacter({ baseUri: 'https://groddle.localhost/', fetch: site.fetch });
    assert.equal(got.ok, true);
    assert.deepEqual(got.player, { id: 77, name: 'Zz Visitor' });
    assert.equal(got.version, 41);
    assert.deepEqual(site.calls, [
      'GET /wp-admin/admin-ajax.php?action=rest-nonce',
      'GET /wp-json/groddle/v1/me',
      'GET /wp-json/groddle/v1/save?peek=1',
    ]);
  });

  it('says why when it cannot: signed out, no character, refused, down', async () => {
    const base = 'https://groddle.localhost/';
    assert.equal((await readOnlineCharacter({ baseUri: base, fetch: fakeSite({ nonce: { status: 400, text: '0' } }).fetch })).why, 'signed-out');
    assert.equal((await readOnlineCharacter({ baseUri: base, fetch: fakeSite({ me: { signedIn: false } }).fetch })).why, 'signed-out');
    assert.equal((await readOnlineCharacter({ baseUri: base, fetch: fakeSite({ save: { version: 0, updatedAt: null, data: null } }).fetch })).why, 'no-character');
    assert.equal((await readOnlineCharacter({ baseUri: base, fetch: fakeSite({ saveStatus: 403, save: { code: 'groddle_suspended' } }).fetch })).why, 'refused');
    assert.equal((await readOnlineCharacter({ baseUri: base, fetch: fakeSite({ saveStatus: 502, save: null }).fetch })).why, 'down');
    assert.equal((await readOnlineCharacter({ baseUri: base, fetch: async () => { throw new TypeError('offline'); } })).why, 'down');
  });

  it('boots a visit into the map play\'s practice store only', async () => {
    clearMapVisit();
    const site = fakeSite();
    const storage = memoryStorage();
    const attrs = {};
    const win = {
      location: new URL('https://groddle.localhost/play/?mapdraft=m7-a1b2c3&as=online'),
      groddlePractice: true,
      localStorage: storage,
      document: { documentElement: { setAttribute: (k, v) => { attrs[k] = v; } } },
    };
    const visit = await bootMapVisit({ win, doc: { baseURI: 'https://groddle.localhost/', referrer: '' }, fetch: site.fetch, store: createBrowserSaveStore({ storage: storage }) });
    assert.equal(visit.name, 'Zz Visitor');
    assert.equal(mapVisit(), visit);
    assert.equal(attrs['data-map-visit'], 'on');
    assert.equal(storage.getItem(SAVE_KEYS.playerState), ONLINE_SAVE.data.entries.playerState);
    assert.ok(site.calls.every((c) => c.startsWith('GET ')), site.calls.join('\n'));
    clearMapVisit();
  });

  it('refuses (and never resolves) where there is no practice store to keep it apart, or no character', async () => {
    const pending = Symbol('pending');
    for (const [practice, site, why] of [[false, fakeSite(), 'apart'], [true, fakeSite({ me: { signedIn: false } }), 'signed-out']]) {
      const storage = memoryStorage({ [SAVE_KEYS.playerState]: 'the solo save' });
      const attrs = {};
      const win = {
        location: new URL('https://groddle.localhost/play/?mapdraft=m7-a1b2c3&as=online'),
        groddlePractice: practice,
        localStorage: storage,
        document: { documentElement: { setAttribute: (k, v) => { attrs[k] = v; } } },
      };
      const out = await Promise.race([bootMapVisit({ win, doc: { baseURI: 'https://groddle.localhost/' }, fetch: site.fetch, store: createBrowserSaveStore({ storage }) }), new Promise((r) => setTimeout(() => r(pending), 50))]);
      assert.equal(out, pending, 'the game does not start');
      assert.equal(attrs['data-map-visit'], `refused:${why}`);
      assert.equal(storage.getItem(SAVE_KEYS.playerState), 'the solo save', 'nothing written');
      assert.equal(mapVisit(), null);
    }
  });

  it('is nothing on an ordinary page', async () => {
    const win = { location: new URL('https://groddle.localhost/play/?mapdraft=m7-a1b2c3'), groddlePractice: true };
    assert.equal(await bootMapVisit({ win, doc: {}, fetch: () => { throw new Error('no fetch'); } }), null);
  });
});
