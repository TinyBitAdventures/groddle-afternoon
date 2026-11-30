/**
 * COMMUNITY MAPS, phase A (research/coverage/community-maps-plan-2026-11-29.md 2.2-2.4): the level
 * builder in player mode. The players' REST client (js/builder/api.js createMapsApi, the
 * groddle/v1/maps/ routes with the admin routes' bodies and answers), and player mode's rules
 * (js/builder/player-mode.js): the ops a player map refuses, the street list for "Start from a
 * street", the quota words, the play address and the 10 s idle autosave with no polling.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createBuilderApi, createMapsApi } from '../public/js/builder/api.js?v=c91d917f';
import { newStreet, newStreetOps } from '../public/js/builder/templates.js?v=5066b43e';
import {
  PLAYER_HUB_ID, PLAYER_IDLE_MS, PLAYER_REFUSED_OPS, createIdleSaver, draftFromQuery, isPlayerMode, mapPlayUrl,
  mirrorHubName, notAllowedWords, playerRefusal, quotaFull, quotaWords, shippedStreetRows, titleRefusal,
} from '../public/js/builder/player-mode.js?v=45eb1024';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const fixture = () => JSON.parse(read('tests/fixtures/builder/mossy-hollow.zone.json'));

/** A fetch that records every call and answers from `answer(url, init)`. */
function mockFetch(answer) {
  const seen = [];
  const fetchImpl = async (url, init = {}) => {
    seen.push({ url: String(url), init });
    if (String(url).includes('rest-nonce')) return { ok: true, status: 200, text: async () => 'abcdef0123', headers: new Map() };
    const r = answer(String(url), init) || {};
    const status = r.status || 200;
    return { ok: status >= 200 && status < 300, status, json: async () => r.body ?? {}, headers: new Map(r.etag ? [['ETag', `"${r.etag}"`]] : []) };
  };
  return { seen, fetchImpl };
}
const site = (seen) => seen.filter((s) => !s.url.includes('rest-nonce'));

describe('the players\' REST client (js/builder/api.js createMapsApi)', () => {
  it('has the admin client\'s shape, plus me and archive', () => {
    const admin = Object.keys(createBuilderApi({ fetchImpl: async () => ({}) })).sort();
    const maps = Object.keys(createMapsApi({ fetchImpl: async () => ({}) }));
    for (const k of admin) assert.ok(maps.includes(k), `createMapsApi has ${k}`);
    assert.ok(maps.includes('me') && maps.includes('archive'));
  });

  it('asks maps/me and maps/drafts with the session\'s nonce, never an admin route', async () => {
    const { seen, fetchImpl } = mockFetch((url) => {
      if (url.endsWith('/maps/me')) return { body: { enabled: true, allowed: true, reason: null, drafts: [], maxDrafts: 5, limits: { streets: 3 }, hubId: '899' } };
      if (url.endsWith('/maps/drafts')) return { body: { drafts: [{ id: 'm7-a1b2c3', title: 'Mossy Hollow', rev: 4 }], maxDrafts: 5 } };
      return { status: 404 };
    });
    const api = createMapsApi({ fetchImpl });
    assert.deepEqual(await api.me(), { enabled: true, allowed: true, reason: null, drafts: [], maxDrafts: 5, limits: { streets: 3 }, hubId: '899' });
    assert.deepEqual(await api.drafts(), [{ id: 'm7-a1b2c3', title: 'Mossy Hollow', rev: 4 }]);
    for (const s of site(seen)) {
      assert.match(s.url, /\/wp-json\/groddle\/v1\/maps\//);
      assert.doesNotMatch(s.url, /\/admin\//);
      assert.equal(s.init.headers['X-WP-Nonce'], 'abcdef0123');
      assert.equal(s.init.credentials, 'same-origin');
    }
    assert.equal(site(seen).length, 2);
  });

  it('makes a draft with {title, template?, fork?}: the server picks the id', async () => {
    const { seen, fetchImpl } = mockFetch((url, init) => (init.method === 'POST' ? { status: 201, etag: 1, body: { format: 'groddle-zone/1', id: 'm7-a1b2c3', title: JSON.parse(init.body).title, rev: 1, streets: [] } } : null));
    const api = createMapsApi({ fetchImpl });
    const zone = await api.create({ title: 'Mossy Hollow', fork: 'GLI2V0UN7RD1T2J' });
    assert.equal(zone.id, 'm7-a1b2c3');
    await api.create('typed-id', 'Second map');
    await api.create({ title: 'Third', template: 'meadow' });
    const posts = site(seen).filter((s) => s.init.method === 'POST');
    assert.equal(posts.length, 3);
    for (const p of posts) assert.match(p.url, /\/groddle\/v1\/maps\/drafts$/);
    assert.deepEqual(JSON.parse(posts[0].init.body), { title: 'Mossy Hollow', fork: 'GLI2V0UN7RD1T2J' });
    assert.deepEqual(JSON.parse(posts[1].init.body), { title: 'Second map' }, 'an admin-style id is never sent');
    assert.deepEqual(JSON.parse(posts[2].init.body), { title: 'Third', template: 'meadow' });
    assert.equal(posts[0].init.headers['Content-Type'], 'application/json');
  });

  it('reads a draft (If-None-Match, 304 is null), sends ops with If-Match, keeps 409 and 428 as the admin client does', async () => {
    let conflict = 409;
    const { seen, fetchImpl } = mockFetch((url, init) => {
      if (init.headers?.['If-None-Match'] === '"7"') return { status: 304, etag: 7 };
      if (url.endsWith('/ops')) return conflict ? { status: conflict, body: { code: { 409: 'builder_rev_conflict', 428: 'builder_rev_required', 403: 'maps_op_not_allowed' }[conflict], message: 'no', data: { status: conflict, rev: 8, op: 0, reason: 'hub' } } } : { body: { rev: 8, changed: ['lane'] }, etag: 8 };
      if (url.endsWith('/archive')) return { body: { id: 'm7-a1b2c3', state: 'archived' } };
      if (url.endsWith('/play')) return { body: { draft: { id: 'm7-a1b2c3' }, streets: {}, art: {}, edits: [] } };
      return { body: { format: 'groddle-zone/1', id: 'm7-a1b2c3', rev: 7 }, etag: 7 };
    });
    const api = createMapsApi({ fetchImpl });
    assert.deepEqual(await api.draft('m7-a1b2c3'), { zone: { format: 'groddle-zone/1', id: 'm7-a1b2c3', rev: 7 }, rev: 7 });
    assert.equal(await api.draft('m7-a1b2c3', { etag: 7 }), null);
    const ops = [{ op: 'deco.set', street: 'lane', id: 'd_1', set: { x: 5 } }];
    await assert.rejects(api.ops('m7-a1b2c3', 7, ops), (e) => e.code === 'builder_rev_conflict' && e.status === 409 && e.data.rev === 8);
    conflict = 428;
    await assert.rejects(api.ops('m7-a1b2c3', 7, ops), (e) => e.status === 428);
    conflict = 403;
    // The player allowlist's 403 is a refusal for good: the session keeps the ops aside, as for a 422.
    await assert.rejects(api.ops('m7-a1b2c3', 7, ops), (e) => e.status === 422 && e.httpStatus === 403);
    conflict = 0;
    const done = await api.ops('m7-a1b2c3', 7, ops, 'moved a tree');
    assert.equal(done.rev, 8);
    assert.deepEqual(done.changed, ['lane']);
    const post = site(seen).filter((s) => s.url.endsWith('/ops')).pop();
    assert.match(post.url, /\/wp-json\/groddle\/v1\/maps\/drafts\/m7-a1b2c3\/ops$/);
    assert.equal(post.init.headers['If-Match'], '"7"');
    assert.deepEqual(JSON.parse(post.init.body), { ops, note: 'moved a tree' });
    assert.deepEqual(await api.archive('m7-a1b2c3'), { id: 'm7-a1b2c3', state: 'archived' });
    const arch = site(seen).find((s) => s.url.endsWith('/archive'));
    assert.equal(arch.init.method, 'POST');
    assert.match(arch.url, /\/maps\/drafts\/m7-a1b2c3\/archive$/);
    assert.deepEqual((await api.play('m7-a1b2c3')).edits, []);
    assert.match(site(seen).find((s) => s.url.endsWith('/play')).url, /\/maps\/drafts\/m7-a1b2c3\/play$/);
  });

  it('sends art only to the players\' upload route (phase A+), and lists shipped streets from assets/streets/index.json, not a site route', async () => {
    const { seen, fetchImpl } = mockFetch(() => ({ status: 500 }));
    const index = { streets: { GLI2V0UN7RD1T2J: { label: 'Hechey Track', file: 'assets/streets/GLI2V0UN7RD1T2J.json', hubId: '58', hubName: 'Groddle Meadow' }, GA5101HF7F429V5: { label: 'Empty Via 5', file: 'assets/streets/GA5101HF7F429V5.json', hubId: '86', hubName: 'Baqala' } } };
    const api = createMapsApi({ fetchImpl, streetIndex: async () => index });
    await assert.rejects(api.intake({ draft: 'm7-a1b2c3', name: 'x' }), (e) => e.status === 500);
    assert.deepEqual(site(seen).map((s) => s.url.replace(/^.*\/wp-json\/groddle\/v1\//, '')), ['maps/drafts/m7-a1b2c3/art']);
    assert.ok(!site(seen).some((s) => /admin\/builder/.test(s.url)), 'never the admin intake');
    seen.length = 0;
    assert.deepEqual(await api.streets(), [
      { tsid: 'GA5101HF7F429V5', label: 'Empty Via 5', hub: 'Baqala', hubId: '86' },
      { tsid: 'GLI2V0UN7RD1T2J', label: 'Hechey Track', hub: 'Groddle Meadow', hubId: '58' },
    ]);
    assert.equal(seen.length, 0, 'no request at all');
  });
});

describe('player mode (js/builder/player-mode.js)', () => {
  it('is on for the /maps/make/ shell or data-builder-mode="player", off for /console/builder/', () => {
    assert.equal(isPlayerMode({ dataset: { builderMode: 'player' } }, { pathname: '/somewhere/' }), true);
    assert.equal(isPlayerMode({ dataset: {} }, { pathname: '/maps/make/' }), true);
    assert.equal(isPlayerMode({ dataset: {} }, { pathname: '/console/builder/' }), false);
    assert.equal(isPlayerMode(null, null), false);
    assert.equal(draftFromQuery('?draft=m7-a1b2c3'), 'm7-a1b2c3');
    assert.equal(draftFromQuery('?draft=Bad Id'), '');
  });

  it('refuses ways in, hub and hub map edits, new art and roads out of the map', () => {
    const zone = fixture();
    assert.deepEqual([...PLAYER_REFUSED_OPS].sort(), ['edit.add', 'edit.remove', 'hub.set', 'hubmap.set']);
    for (const op of ['edit.add', 'edit.remove', 'hub.set', 'hubmap.set']) assert.ok(playerRefusal([{ op }], zone), op);
    assert.match(playerRefusal([{ op: 'asset.set', name: 'gz_moss', asset: { origin: 'new', licence: 'CC0-1.0' } }], zone), /library/);
    assert.equal(playerRefusal([{ op: 'asset.set', name: 'tree_1', asset: { origin: 'tinyspeck-cc0', licence: 'CC0-1.0', source: 'groddle1/tree_1' } }], zone), '');
    assert.equal(playerRefusal([{ op: 'asset.set', name: 'tree_1', asset: null }], zone), '');
    // Signpost arms only to the map's own streets.
    assert.match(playerRefusal([{ op: 'connect.add', street: 'end', signpost: 'signpost_1', connect: { tsid: 'GLI2V0UN7RD1T2J', label: 'Hechey Track' } }], zone), /out of the map/);
    assert.equal(playerRefusal([{ op: 'connect.add', street: 'end', signpost: 'signpost_1', connect: { tsid: 'GZ0000000000001', label: 'Mossy Lane' } }], zone), '');
    assert.match(playerRefusal([{ op: 'connect.set', street: 'end', signpost: 'signpost_1', at: 0, set: { tsid: 'GLI2V0UN7RD1T2J' } }], zone), /out of the map/);
    // A whole street brought in: Mossy Lane's second post leads to Hechey Track.
    const lane = zone.streets[0];
    assert.match(playerRefusal([{ op: 'street.add', street: 'lane2', draftStreet: { key: 'lane2', street: { ...lane.street, hubId: PLAYER_HUB_ID } } }], zone), /out of the map/);
    // A street added in the same batch counts as the map's own.
    const fresh = { key: 'nook', street: { tsid: 'GZ0000000000009', label: 'Nook', hubId: PLAYER_HUB_ID, signposts: [] } };
    assert.equal(playerRefusal([{ op: 'street.add', street: 'nook', draftStreet: fresh }, { op: 'connect.add', street: 'end', signpost: 'signpost_1', connect: { tsid: 'GZ0000000000009', label: 'Nook' } }], zone), '');
    // Everyday edits pass.
    assert.equal(playerRefusal([{ op: 'deco.set', street: 'lane', id: 'd_1', set: { x: 4 } }, { op: 'street.set', street: 'lane', set: { gradient: { top: '000000', bottom: 'FFFFFF' } } }], zone), '');
  });

  it('refuses what the site\'s allowlist refuses: gz_ art, another hub, a refused title', () => {
    const zone = fixture();
    assert.match(playerRefusal([{ op: 'deco.add', street: 'lane', layer: 'middleground', deco: { id: 'd_9', sprite: 'gz_moss' } }], zone), /library/);
    assert.match(playerRefusal([{ op: 'deco.set', street: 'lane', id: 'd_1', set: { sprite: 'gz_moss' } }], zone), /library/);
    assert.match(playerRefusal([{ op: 'asset.set', name: 'gz_moss', asset: { origin: 'tinyspeck-cc0' } }], zone), /library/);
    assert.match(playerRefusal([{ op: 'street.set', street: 'lane', set: { hubId: '58' } }], zone), /hub/);
    assert.match(playerRefusal([{ op: 'street.add', street: 'n', draftStreet: { key: 'n', street: { tsid: 'GZ0000000000009', hubId: '58', signposts: [] } } }], zone), /hub/);
    assert.equal(playerRefusal([{ op: 'street.add', street: 'n', draftStreet: { key: 'n', street: { tsid: 'GZ0000000000009', hubId: PLAYER_HUB_ID, signposts: [] } } }], zone), '');
    assert.match(playerRefusal([{ op: 'zone.set', set: { title: 'My Glitch Land' } }], zone), /title/);
    assert.equal(playerRefusal([{ op: 'zone.set', set: { title: 'Mossy Hollow Two' } }], zone), '');
    assert.equal(titleRefusal('Mossy Hollow'), '');
    for (const bad of ['', '   ', 'x'.repeat(49), 'Glitchy', 'Moss \u2014 Hollow']) assert.ok(titleRefusal(bad), JSON.stringify(bad));
  });

  it('lets a template street in: the New street dialog\'s ops pass the allowlist on a player map', () => {
    const zone = { id: 'm7-a1b2c3', title: 'Mossy Hollow', hub: { id: PLAYER_HUB_ID, name: 'Mossy Hollow' }, streets: [], assets: {} };
    const row = newStreet({ zoneId: zone.id, key: 'lane', label: 'Mossy Lane', template: 'meadow', width: 3000, height: 1000, hub: zone.hub, profiles: null, catalog: null });
    const ops = newStreetOps(zone, row, null);
    assert.equal(row.street.hubId, PLAYER_HUB_ID);
    assert.ok(!ops.some((o) => o.op === 'hubmap.set'));
    assert.equal(playerRefusal(ops, zone), '');
  });

  it('keeps the map\'s hub named after its title, as the site does', () => {
    const zone = { title: 'New Name', hub: { id: '899', name: 'Old Name' } };
    assert.equal(mirrorHubName(zone).hub.name, 'New Name');
    assert.equal(mirrorHubName(null), null);
  });

  it('says why the map maker is closed, from maps/me\'s reason', () => {
    assert.equal(notAllowedWords({ enabled: true, allowed: false, reason: 'not_allowed' }), "I've opened the map maker to everyone whose reports have helped the game. Send me a report from the game, and once it leads to a change, you're in.");
    assert.equal(notAllowedWords({ enabled: true, allowed: false, reason: 'signed_out' }), 'Sign in to make your own maps.');
    assert.equal(notAllowedWords({ error: { status: 401 } }), 'Sign in to make your own maps.');
    assert.match(notAllowedWords({ reason: 'not_player' }), /character/);
    for (const r of ['not_allowed', 'signed_out', 'not_player', 'suspended', 'disabled']) assert.doesNotMatch(notAllowedWords({ reason: r }), /\u2014/);
  });

  it('words the quota bar and the play address', () => {
    assert.equal(quotaWords({ drafts: 2, maxDrafts: 5 }), '2 of 5 maps');
    assert.equal(quotaWords({ drafts: [{ id: 'a' }, { id: 'b' }], maxDrafts: 5 }), '2 of 5 maps', 'maps/me lists the maps');
    assert.equal(quotaWords({ drafts: 1, maxDrafts: 5 }), '1 of 5 maps');
    assert.equal(quotaWords({}), '');
    assert.equal(quotaFull({ drafts: 5, maxDrafts: 5 }), true);
    assert.equal(quotaFull({ drafts: 4, maxDrafts: 5 }), false);
    assert.equal(quotaFull({ drafts: [1, 2, 3, 4, 5], maxDrafts: 5 }), true);
    assert.equal(mapPlayUrl({ draft: 'm7-a1b2c3', street: 'lane', x: 150.4, y: 940 }), '/play/?mapdraft=m7-a1b2c3&street=lane&streetx=150&streety=940');
    assert.equal(mapPlayUrl({ draft: 'm7-a1b2c3', street: 'lane' }), '/play/?mapdraft=m7-a1b2c3&street=lane');
  });

  it('lists shipped streets for "Start from a street" from the street index', () => {
    const rows = shippedStreetRows({ streets: { B: { label: 'Bee', file: 'b.json', hubName: 'Hub', hubId: '1' }, A: { label: 'Ay', file: 'a.json', hubName: 'Hub', hubId: '1' }, C: { label: 'No file' } } });
    assert.deepEqual(rows.map((r) => r.tsid), ['A', 'B']);
    assert.deepEqual(shippedStreetRows(null), []);
  });

  it('saves 10 s after the last change, at once on Save or Play, and never polls', async () => {
    assert.equal(PLAYER_IDLE_MS, 10000);
    const timers = new Map();
    let now = 0;
    let seq = 0;
    const clock = {
      setTimeout(fn, ms) { const id = ++seq; timers.set(id, { fn, at: now + ms }); return id; },
      clearTimeout(id) { timers.delete(id); },
    };
    const advance = (ms) => {
      now += ms;
      for (const [id, t] of [...timers]) if (t.at <= now) { timers.delete(id); t.fn(); }
    };
    let flushes = 0;
    const saver = createIdleSaver({ flush: async () => { flushes += 1; }, clock });
    saver.touch();
    advance(9000);
    assert.equal(flushes, 0);
    saver.touch();
    advance(9000);
    assert.equal(flushes, 0, 'a change restarts the wait');
    advance(1000);
    assert.equal(flushes, 1);
    saver.touch();
    await saver.now();
    assert.equal(flushes, 2);
    advance(20000);
    assert.equal(flushes, 2, 'Save cancels the waiting save');
    saver.hold(true);
    saver.touch();
    advance(10000);
    assert.equal(flushes, 2, 'not while a drag is in hand');
    saver.hold(false);
    advance(10000);
    assert.equal(flushes, 3);
    assert.equal(timers.size, 0);
  });
});

describe('the editor wires player mode (js/builder/editor.js)', () => {
  const src = read('public/js/builder/editor.js');
  it('talks to the maps routes and plays at /play/?mapdraft=', () => {
    assert.match(src, /player \? createMapsApi\(/);
    assert.match(src, /\(player \? mapPlayUrl : playTestUrl\)\(/);
  });
  it('hides new art, ways in, hub and hub map editing, and street keys', () => {
    assert.match(src, /upload: player \? null : uploadArt/);
    assert.match(src, /S\.mode === 'view' && S\.session && !player\) buildWaysIn/);
    assert.match(src, /if \(!player\) add\(zoneSection\(/);
    assert.match(src, /playerRefusal\(ops, S\.session\.zone\)/);
    assert.match(read('public/js/builder/editor-picker.js'), /uploadBtn\.hidden = !ctx\.upload/);
    assert.match(read('public/js/builder/editor-zone.js'), /ctx\.hideKey/);
  });
  it('polls and saves on a 2 s clock only for administrators', () => {
    assert.match(src, /if \(!player\) \{\s*setInterval\(\(\) => \{ if \(!S\.drag\) S\.session\?\.flush\(\); \}, SAVE_MS\);/);
  });
});
