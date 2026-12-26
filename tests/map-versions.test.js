/**
 * Versions of a community map, the game's half (Austin 2026-12-22): js/map-versions.js, its use in
 * js/builder/draft-play.js, the map maker's window (js/builder/editor-versions.js) and the import tool's --into.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VERSION_COPY, versionHref, versionName, versionParam, versionsFrom } from '../public/js/map-versions.js?v=98a098c9';
import { NOTE_MAX, keepRefusal, nameRefusal, versionWords } from '../public/js/builder/editor-versions.js?v=ccdb2b6e';
import { createMapPlayApi, mapBannerWords, mapDraftParams, startDraftPlay } from '../public/js/builder/draft-play.js?v=c5d17520';
import { communityMap, setCommunityMap } from '../public/js/community-map.js?v=d452f4a4';
import { mapPlayUrl } from '../public/js/builder/player-mode.js?v=8ca36967';
import { sharedByline } from '../public/js/builder/shared-maps.js?v=55c66404';
import { clearStreetCache, clearStreetIndex } from '../public/js/street-loader.js?v=d2ec8002';
import { importRequests, main } from '../tools/maps/import-map.mjs';
import { communityMapZone, playBundle, MAP_DRAFT_ID } from './fixtures/builder/community-map.mjs';

const LIST = [{ n: 2, note: 'Calmer', at: '2026-12-22T10:00:00Z', main: true, newest: true }, { n: 1, note: '', at: '2026-12-21T10:00:00Z', main: false, newest: false }];

describe('versions in the address and the bundle (js/map-versions.js)', () => {
  it('reads ?v= strictly: a number, the maker\'s draft, or bad (never a guess)', () => {
    assert.deepEqual(['', '?v=2', '?v=draft', '?v=', '?v=0', '?v=2x', '?v=-1', '?v=%3Cb%3E'].map(versionParam), ['', '2', 'draft', 'bad', 'bad', 'bad', 'bad', 'bad']);
    assert.deepEqual(mapDraftParams('?mapdraft=m7-3fa2c1'), { kind: 'map', draft: 'm7-3fa2c1', street: '' });
    assert.equal(mapDraftParams('?mapdraft=m7-3fa2c1&v=1').v, '1');
  });

  it('keeps the bundle\'s list tidy and names each', () => {
    assert.deepEqual(versionsFrom({ versions: [LIST[1], { n: 'x' }, null, LIST[0]] }).map((v) => v.n), [2, 1]);
    assert.deepEqual(versionsFrom(null), []);
    assert.deepEqual(LIST.map(versionName), ['v2, newest', 'v1']);
  });

  it('another version\'s address keeps the visit and the way back, and drops the spot, which may not be there', () => {
    const here = 'https://groddle.localhost/play/?mapdraft=m7-3fa2c1&autostart=1&as=online&gate=GLI1018LOKA18M6&street=lane&streetx=40&streety=9&v=2';
    assert.equal(versionHref(here, LIST[1]), '/play/?mapdraft=m7-3fa2c1&autostart=1&as=online&gate=GLI1018LOKA18M6&v=1');
    assert.equal(versionHref(here, LIST[0]), '/play/?mapdraft=m7-3fa2c1&autostart=1&as=online&gate=GLI1018LOKA18M6', 'the main one is the plain address');
  });

  it('plain words: no long dashes, never the old name', () => {
    const src = ['js/map-versions.js', 'js/builder/editor-versions.js'].map((f) => readFileSync(join(import.meta.dirname, '../public', f), 'utf8'));
    for (const s of src) { assert.ok(!/[\u2013\u2014]/.test(s)); assert.doesNotMatch(s, /innerHTML/); }
    for (const w of Object.values(VERSION_COPY)) assert.doesNotMatch(typeof w === 'function' ? w(2) : w, /glitch/i);
  });
});

describe('playing a version (js/builder/draft-play.js)', () => {
  const real = globalThis.location;
  afterEach(() => { setCommunityMap(null); clearStreetCache(); clearStreetIndex(); if (real === undefined) delete globalThis.location; else globalThis.location = real; });
  const bundleOf = (n) => { const b = playBundle(communityMapZone()); b.draft = { ...b.draft, shared: true, mine: false, author: { id: 9, name: 'Zz Ada' }, version: n, versions: LIST }; return b; };

  it('asks the site for that version and says which one is played', async () => {
    const asked = [];
    const info = await startDraftPlay(`?mapdraft=${MAP_DRAFT_ID}&v=1`, { api: { play: async (...a) => { asked.push(a); return bundleOf(1); } } });
    assert.deepEqual(asked, [[MAP_DRAFT_ID, '1']]);
    assert.equal(info.version, 1);
    assert.deepEqual(info.versions.map((v) => v.n), [2, 1]);
    assert.equal(communityMap().version, 1);
  });

  it('a version that is not there is refused with ways on, not played as another', async () => {
    globalThis.location = { href: `https://groddle.localhost/play/?mapdraft=${MAP_DRAFT_ID}&v=9`, origin: 'https://groddle.localhost', search: '' };
    const gone = await startDraftPlay(`?mapdraft=${MAP_DRAFT_ID}&v=9`, { api: { play: async () => { throw Object.assign(new Error('no'), { status: 404, code: 'maps_version_not_found' }); } } });
    assert.deepEqual(gone, { refused: VERSION_COPY.gone, gone: true });
    const game = readFileSync(join(import.meta.dirname, '../public/game.js'), 'utf8');
    assert.match(game, /if \(draftStart\?\.gone\) await versionGone\(document\);\n\s*if \(draftStart\) showDraftBanner/, 'the game never starts under it');
    let called = false;
    assert.equal((await startDraftPlay(`?mapdraft=${MAP_DRAFT_ID}&v=zz`, { api: { play: async () => { called = true; } } })).refused, VERSION_COPY.gone);
    assert.equal(called, false);
    assert.equal(communityMap(), null);
  });

  it('the route carries v, only when asked', async () => {
    globalThis.location = { origin: 'https://groddle.localhost' };
    const asked = [];
    const api = createMapPlayApi({ fetchImpl: async (url) => { asked.push(String(url).replace(/^.*\/v1\//, '')); return String(url).includes('rest-nonce') ? new Response('0123456789') : Response.json({}); } });
    await api.play('m7-3fa2c1');
    await api.play('m7-3fa2c1', '1');
    assert.deepEqual(asked.slice(1), ['maps/drafts/m7-3fa2c1/play', 'maps/drafts/m7-3fa2c1/play?v=1']);
  });

  it('the maker\'s own words and play-test: the draft by its rev, a version by its name', () => {
    assert.equal(mapBannerWords({ title: 'Zoo', rev: 4 }), 'Your map: Zoo (rev 4)');
    assert.equal(mapBannerWords({ title: 'Zoo', rev: 4, version: 1 }), 'Your map: Zoo');
    assert.equal(mapPlayUrl({ draft: 'm7-3fa2c1', street: 'lane' }), '/play/?mapdraft=m7-3fa2c1&street=lane');
    assert.equal(mapPlayUrl({ draft: 'm7-3fa2c1', street: 'lane', kept: true }), '/play/?mapdraft=m7-3fa2c1&street=lane&v=draft');
    assert.equal(sharedByline({ author: { name: 'Ada' }, streets: 2, versions: LIST }), 'by Ada, 2 streets, 2 versions');
  });
});

describe('the map maker\'s Versions window (js/builder/editor-versions.js)', () => {
  it('says what players see, and when a new version makes sense', () => {
    assert.match(versionWords({ versions: [] }).now, /^Players see this map as it is right now/);
    assert.equal(versionWords({ versions: LIST, changed: true }).now, 'Players see v2, newest, and can pick the others.');
    assert.match(versionWords({ versions: LIST, changed: true }).draft, /stays private/);
    assert.equal(versionWords({ versions: LIST.slice(1) }, { shared: false }).now, 'Once you share it, players see v1.');
    assert.equal(keepRefusal({ versions: [], changed: true }), '');
    assert.equal(keepRefusal({ versions: LIST, changed: false }), 'Nothing has changed since v2.');
    assert.match(keepRefusal({ versions: [1, 2, 3, 4, 5].map((n) => ({ n })), max: 5, changed: true }), /up to 5 versions/);
    assert.equal(NOTE_MAX, 120);
  });
});

describe('a version called 2.1', () => {
  const NAMED = [{ n: 3, name: '2.1', note: 'Both', main: false, newest: true }, { n: 2, name: '2', note: '', main: true, newest: false }, { n: 1, note: '', main: false, newest: false }];
  it('reads, links and refuses by name', () => {
    assert.deepEqual(['?v=2.1', '?v=0.9', '?v=2.0', '?v=02', '?v=2.', '?v=100', '?v=1.2.3'].map(versionParam), ['2.1', '0.9', 'bad', 'bad', 'bad', 'bad', 'bad']);
    assert.deepEqual(versionsFrom({ versions: NAMED }).map(versionName), ['v2.1, newest', 'v2', 'v1']);
    assert.match(versionHref('https://groddle.localhost/play/?mapdraft=m7-3fa2c1', NAMED[0]), /&v=2\.1$/);
    assert.equal(versionWords({ versions: NAMED, changed: false }).draft, 'Your map is the same as v2.1. Changes you make stay private until you keep a new version.');
    assert.equal(keepRefusal({ versions: NAMED, changed: false }), 'Nothing has changed since v2.1.');
    assert.deepEqual(['', ' 3 ', '2.2'].map((t) => nameRefusal({ versions: NAMED }, t)), ['', '', '']);
    assert.match(nameRefusal({ versions: NAMED }, '2.1'), /has a v2\.1 already/);
    for (const t of ['two', '2.0', 'v3', '100']) assert.equal(nameRefusal({ versions: NAMED }, t), 'Call it a number, like 3 or 2.1.');
  });
});

describe('importing a version (tools/maps/import-map.mjs --into)', () => {
  const pack = { format: 'groddle-map-pack/1', owner: 7, title: 'Zoo', zone: { streets: [], assets: {} }, art: {} };
  it('names the map and the notes, and never asks to share', () => {
    const { map } = importRequests(pack, { owner: 7, into: 'm7-3fa2c1', note: 'Calmer', firstNote: 'First', readFile: () => Buffer.from('x') });
    assert.deepEqual([map.into, map.note, map.firstNote, 'share' in map], ['m7-3fa2c1', 'Calmer', 'First', false]);
  });
  it('refuses a bad id, --share with --into, and notes without it', async () => {
    const run = (...a) => main(['--site', 'https://x.localhost', '--owner', '7', 'nowhere', ...a]);
    await assert.rejects(run('--into', 'zoo'), /map's id/);
    await assert.rejects(run('--into', 'm7-3fa2c1', '--share'), /leave --share out/);
    await assert.rejects(run('--note', 'x'), /go with --into/);
    await assert.rejects(run('--as', '2.1'), /go with --into/);
    await assert.rejects(run('--into', 'm7-3fa2c1', '--as', 'two'), /--as wants a number/);
    const { map } = importRequests(pack, { owner: 7, into: 'm7-3fa2c1', as: '2.1', readFile: () => Buffer.from('x') });
    assert.equal(map.as, '2.1');
  });
});
