/**
 * Apartment keys in the game (Austin 2026-11-30; research/apartments-2026-11-30.md "Keys"): the keyring
 * at the Magic Rock gives a key to the house or (only to one holding an apartment) to the apartment, with
 * Glitch's roommate warning (ACLCreateKeyUI.as 81-82, its "house" saying "apartment" for an apartment key);
 * an apartment key-holder walks into the apartment ("Go inside") and opens its cabinets; a key taken back
 * or the apartment given up walks them out. With them: a blocked visitor at the apartment door hears
 * "<Name> is blocking you." (inc_houses.js 452-457), every lift move between an apartment tower's floors
 * plays ELEVATOR_MUSIC (groups/quarter.js 765, 777), and the apartment lobbies stay off the map
 * (location.js 4124-4140).
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
const body = new FakeEl('body');
const menu = new FakeEl('div');
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body, getElementById: (id) => (id === 'more-list' ? menu : null), querySelector: () => null };

const nmp = await import('../public/js/neighbours-mp.js?v=72fc7790');
const { neighboursMpFeature } = await import('../public/js/features/neighbours-mp-feature.js?v=880ece96');
const { APARTMENT_BOX_UID_BASE, boxPlaceOf, boxSiteUid } = await import('../public/js/home-storage.js?v=a4a269bf');
const { towerLoadingMusic } = await import('../public/js/features/tower-floors-feature.js?v=dddfff35');
const { TOWERS } = await import('../public/js/tower-floors.js?v=f3c6975a');
const { QUARTERS } = await import('../public/js/quarter.js?v=4de23e97');

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

/** Every element under el (FakeEl), and their words. */
const all = (el) => [el, ...el.children.flatMap((c) => (c instanceof FakeEl ? all(c) : []))];
const find = (el, attr, value) => all(el).find((n) => attr in n.attrs && (value === undefined || n.attrs[attr] === String(value)));
const text = (el) => all(el).flatMap((n) => [n.textContent, ...n.children.filter((c) => c && typeof c.text === 'string').map((c) => c.text)]).join(' ');

describe('apartment keys: the rules (js/neighbours-mp.js)', () => {
  it('reads each key\'s place, and holds a key per place', () => {
    const keys = nmp.normalizeKeys({
      given: [{ id: 9, name: 'Bo', at: '', place: 'apartment' }, { id: 11, name: 'Cy', at: '' }],
      received: [{ id: 7, name: 'Ada', at: '', place: 'apartment' }],
      hasHouse: true,
      hasApartment: true,
    });
    assert.equal(keys.hasApartment, true);
    assert.deepEqual(keys.given.map((k) => [k.id, k.place]), [[9, 'apartment'], [11, 'house']], 'no place: the house (a site from before)');
    assert.equal(nmp.holdsKeyFrom(keys, 7, 'apartment'), true);
    assert.equal(nmp.holdsKeyFrom(keys, 7), false, 'an apartment key is no house key');
    assert.deepEqual(nmp.keysGivenTo(keys, 'apartment').map((k) => k.id), [9]);
    const buddies = [{ id: 9, name: 'Bo' }, { id: 11, name: 'Cy' }];
    assert.deepEqual(nmp.keyCandidates(buddies, keys, 'apartment').map((b) => b.id), [11]);
    assert.deepEqual(nmp.keyCandidates(buddies, keys, 'house').map((b) => b.id), [9]);
    assert.equal(nmp.normalizeKeys({}).hasApartment, false);
    assert.equal(nmp.normalizeHomeView({ owner: { id: 7, name: 'Ada' }, home: { owned: true }, aptKey: true }).aptKey, true);
  });

  it('mayOpenApartment: the owner or the apartment\'s key-holder; let in only when asked for', () => {
    assert.equal(nmp.mayOpenApartment({ me: 7, owner: 7 }), true);
    assert.equal(nmp.mayOpenApartment({ me: 9, owner: 7, aptKey: true }), true);
    assert.equal(nmp.mayOpenApartment({ me: 9, owner: 7 }), false);
    assert.equal(nmp.mayOpenApartment({ me: 9, owner: 7, letIn: true }), true);
    assert.equal(nmp.mayOpenApartment({ me: 9, owner: 0, aptKey: true }), false);
  });

  it('a waiting tend act on the balcony reaches the apartment\'s gardens, never the home street\'s', () => {
    const st = { cult: { gardens: { g: 'street' } }, backCult: { gardens: { g: 'back' } }, aptCult: { gardens: { g: 'balcony' } } };
    assert.equal(nmp.tendGardensFor(st, 'balcony').gardens.g, 'balcony');
    assert.equal(nmp.tendGardensFor(st, 'back').gardens.g, 'back');
    assert.equal(nmp.tendGardensFor(st, 'street').gardens.g, 'street');
    assert.equal(nmp.normalizeTendActs([{ id: 't', yard: 'balcony', garden: 'g', plot: '1-1', act: 'water' }])[0].yard, 'balcony');
  });

  it('says the keyring\'s words for an apartment key', () => {
    const T = nmp.NEIGHBOURS_TEXT;
    assert.equal(T.roommate, 'Roommate alert! Your friend will have access to everything in your house, including your crops and cabinet.');
    assert.equal(T.roommateApartment, 'Roommate alert! Your friend will have access to everything in your apartment, including your crops and cabinet.');
    assert.equal(T.keyGiven('Ada', 'apartment'), 'Ada sent you a key to their apartment! (Keys can be found at your Magic Rock.)');
    assert.equal(T.revokeConfirm('Bo', 'apartment'), "Are you sure you want to revoke Bo's access to your apartment? If they're currently in your apartment, they'll be kicked out.");
    assert.equal(T.blocking('Ada'), 'Ada is blocking you.');
    assert.equal(nmp.outText('gone', 'Ada'), 'Ada gave up their apartment, so you are outside again.');
    assert.equal(nmp.outText('revoked', 'Ada', 'apartment'), "Your key to Ada's apartment was taken back, so you are outside again.");
  });

  it('keys an apartment cabinet past every Tower floor, as the site and the server do', () => {
    assert.equal(APARTMENT_BOX_UID_BASE, 100000000);
    assert.equal(boxSiteUid(5, null, { apartment: true }), 100000005);
    assert.deepEqual(boxPlaceOf(100000005), { tower: null, apartment: true, treehouse: false, id: 5 });
    assert.deepEqual(boxPlaceOf(5), { tower: null, apartment: false, treehouse: false, id: 5 });
    assert.equal(boxSiteUid(5), 5);
  });
});

describe('apartment keys online (features/neighbours-mp-feature.js)', () => {
  const posted = [];
  const sent = [];
  const listeners = new Map();
  const scenes = [];
  const prompts = [];
  const toasts = [];
  const storage = [];
  let keys = { given: [], received: [{ id: 7, name: 'Ada', at: '', place: 'apartment' }, { id: 12, name: 'Di', at: '' }], hasHouse: true, hasApartment: true };
  const client = {
    state: 'online',
    me: { id: 9, name: 'Bo' },
    on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
    msg(m) { for (const fn of listeners.get(`msg:${m.t}`) || []) fn(m); },
    send(kind, payload = {}) { sent.push({ t: kind, ...payload }); return true; },
  };
  const take = (kind) => sent.splice(0).filter((m) => m.t === kind);
  const view = (owner, name, extra) => ({ owner: { id: owner, name }, home: { owned: true, style: 'meadow' }, homes: { decor: { placed: [] }, cult: { items: [] }, apartment: { placed: [{ id: 5, classTsid: 'bag_cabinet_crap_2_3', slot: 'floor', x: 300, y: 620, facingRight: true, z: 1, on: null }] } }, key: false, inside: false, pass: { token: 'pass.sig', expiresIn: 1800 }, ...extra });
  const before = { fetch: globalThis.fetch, boot: globalThis.GRODDLE_MP_BOOT, buddies: globalThis.groddleBuddies };
  globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
  globalThis.groddleBuddies = { list: { buddies: [{ id: 9, name: 'Bo' }, { id: 11, name: 'Cy' }] } };
  globalThis.fetch = async (url, init = {}) => {
    const method = init.method || 'GET';
    const full = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
    const path = full.split('?')[0];
    posted.push(`${method} ${full}${init.body ? ` ${init.body}` : ''}`);
    const ok = (out) => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => out });
    // Ada (7) gave me her apartment's key: the site shows her apartment (aptKey), never her house.
    if (path === 'homes/7') return ok(view(7, 'Ada', { aptKey: true, insideApartment: true }));
    // Di (12) gave me her house's key only: her apartment stays shut (a knock).
    if (path === 'homes/12') return ok(view(12, 'Di', { key: true, inside: true, insideApartment: false, homes: { decor: { placed: [] }, cult: { items: [] } } }));
    if (path === 'homes/8') return { status: 403, ok: false, headers: { get: () => null }, json: async () => ({ code: 'groddle_home_blocked', message: 'You are blocked by that player.' }) };
    if (method === 'POST' && path === 'keys') {
      const b = JSON.parse(init.body);
      keys = { ...keys, given: [{ id: b.id, name: b.id === 11 ? 'Cy' : 'Bo', at: '', place: b.at === 'apartment' ? 'apartment' : 'house' }, ...keys.given] };
      return ok({ ...keys, told: 'key.sig' });
    }
    if (method === 'DELETE' && path.startsWith('keys/')) {
      const place = full.includes('at=apartment') ? 'apartment' : 'house';
      keys = { ...keys, given: keys.given.filter((k) => !(`keys/${k.id}` === path && k.place === place)) };
      return ok({ ...keys, told: 'off.sig' });
    }
    if (path === 'homes/visitors') return ok({ allow: false, can: { ok: true } });
    return ok(keys);
  };
  const GT2 = 'GDOBRNDMU2V2Q34';
  const engine = new Proxy({
    mode: 'multiplayer',
    started: true,
    streetTsid: GT2,
    player: { x: 900, y: 500 },
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    inv: {},
    query: (hook, ...args) => {
      if (hook === 'realtimeClient') return client;
      if (hook === 'homeStorageVisit') storage.push(args[0]);
      return null;
    },
    homeContext: () => ({ inHome: true, room: 'street', owned: true, style: 'meadow' }),
    homeOwned: () => true,
    transientInstance: () => false,
    setData() {},
    toast: (t) => toasts.push(t),
    pushActivity() {},
    playSound() {},
    prompt: (p) => { prompts.push(p); return `uid${prompts.length}`; },
    removePrompt() {},
    enterScene: (s) => { scenes.push(s); engine.streetTsid = s.tsid; },
    register: (t) => t,
    unregister() {},
    redrawDroppedStacks() {},
    param: () => null,
    save() {},
    streetSlot: () => ({}),
  }, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });

  after(() => {
    globalThis.fetch = before.fetch;
    for (const [k, v] of [['GRODDLE_MP_BOOT', before.boot], ['groddleBuddies', before.buddies]]) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('the keyring offers the house or the apartment, with the apartment\'s roommate words, and gives and takes back by place', async () => {
    neighboursMpFeature.onTick(16, 0, engine);
    await new Promise((r) => setTimeout(r, 10));
    const session = globalThis.groddleNeighbours;
    session.openKeys('house');
    await new Promise((r) => setTimeout(r, 10));
    const shade = body.children.find((c) => c.attrs?.['data-keys-shade'] !== undefined);
    assert.ok(find(shade, 'data-keys-place'), 'with an apartment: the choice of place');
    assert.deepEqual(['house', 'apartment'].map((id) => find(shade, 'data-keys-place-pick', id)?.children?.[0]?.text ?? find(shade, 'data-keys-place-pick', id)?.textContent), ['Your house', 'Apartment']);
    find(shade, 'data-keys-place-pick', 'apartment').fire('click');
    find(shade, 'data-keys-giveout').fire('click');
    assert.match(text(shade), /Roommate alert! Your friend will have access to everything in your apartment, including your crops and cabinet\./);
    assert.doesNotMatch(text(shade), /everything in your house/);
    find(shade, 'data-key-give', 11).fire('click');
    await new Promise((r) => setTimeout(r, 10));
    assert.ok(posted.includes('POST keys {"id":11,"at":"apartment","one":true}'), posted.join('\n'));
    assert.deepEqual(take('home_key_tell'), [{ t: 'home_key_tell', token: 'key.sig' }]);
    assert.match(text(shade), /Cy has a key to your apartment\./);
    // The house's list stays empty: keys are per place.
    find(shade, 'data-keys-place-pick', 'house').fire('click');
    assert.match(text(shade), /Keys that you give out will show up here/);
    find(shade, 'data-keys-place-pick', 'apartment').fire('click');
    find(shade, 'data-key-revoke', 11).fire('click');
    assert.equal(prompts.at(-1).text, "Are you sure you want to revoke Cy's access to your apartment? If they're currently in your apartment, they'll be kicked out.");
    prompts.at(-1).onChoice(true);
    await new Promise((r) => setTimeout(r, 10));
    assert.ok(posted.includes('DELETE keys/11?at=apartment&one=1'), posted.join('\n'));
    // Received: the apartment's key says so and has no Visit (its door is in the hall).
    session.openKeys('received');
    assert.match(text(shade), /A key to their apartment/);
    assert.equal(find(shade, 'data-key-visit', 7), undefined);
    assert.ok(find(shade, 'data-key-visit', 12));
    // No apartment: no choice, the house's keys only.
    keys = { ...keys, hasApartment: false };
    session.openKeys('house');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(find(shade, 'data-keys-place'), undefined);
    assert.match(text(shade), /everything in your house|Want to let your friends/);
  });

  it('an apartment key\'s door says Go inside and walks straight in, where a house key knocks', async () => {
    const verbsAda = neighboursMpFeature.apartmentDoorVerbs(7, 'Ada', engine);
    assert.deepEqual(verbsAda.map((v) => v.label), ['Go inside'], 'the apartment\'s key');
    const verbsDi = neighboursMpFeature.apartmentDoorVerbs(12, 'Di', engine);
    assert.deepEqual(verbsDi.map((v) => v.label), ['Knock on the door'], 'a house key is no key to the apartment');
    sent.splice(0);
    assert.equal(neighboursMpFeature.visitApartment(7, 'Ada', engine, { door: '240 Gregarious Towers' }), true);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(take('home_knock').length, 0, 'no knock with the key');
    assert.equal(scenes.at(-1)?.tsid, 'MPH_7_APT');
    assert.equal(neighboursMpFeature.mayOpenApartment(7, engine), true, 'the check the balcony and cabinets ask');
    assert.equal(neighboursMpFeature.mayOpenApartment(12, engine), false);
    const st = storage.at(-1);
    assert.equal(st?.room, 'apartment');
    assert.equal(st?.key, true, 'the apartment\'s cabinets open to its key-holder (home-storage-feature)');
    // The key taken back: out of the apartment at once.
    client.msg({ t: 'home_out', owner: 7, at: 'apartment', why: 'revoked' });
    assert.equal(toasts.at(-1), "Your key to Ada's apartment was taken back, so you are outside again.");
    assert.equal(neighboursMpFeature.mayOpenApartment(7, engine), true, 'the keyring still lists it until it reloads');
  });

  it('a blocked visitor at the apartment door hears who is blocking them', async () => {
    engine.streetTsid = GT2;
    neighboursMpFeature.visitApartment(8, 'Eve', engine, { door: '250 Gregarious Towers' });
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(toasts.at(-1), 'Eve is blocking you.');
  });

  it('I772: with several homes the keyring picks one by its address, and gives and takes back that one alone', async () => {
    const GT = 'GDOBRNDMU2V2Q34';
    const DW = 'GTRDW1200BLOCK1';
    keys = {
      given: [], received: [], hasHouse: true, hasApartment: true,
      homes: [{ place: 'house' }, { place: 'apartment:1', street: GT, lot: 240 }, { place: 'treehouse', street: DW, lot: 1215 }, { place: 'treehouse:1', street: DW, lot: 1225 }],
      homeKeys: { given: [{ id: 11, name: 'Cy', at: '', place: 'treehouse:1' }, { id: 11, name: 'Cy', at: '', place: 'apartment:1' }], received: [{ id: 7, name: 'Ada', at: '', place: 'treehouse:1', street: DW, lot: 1235 }, { id: 8, name: 'Eve', at: '', place: 'apartment', hidden: true }] },
    };
    const session = globalThis.groddleNeighbours;
    session.openKeys('house');
    await new Promise((r) => setTimeout(r, 10));
    const shade = body.children.find((c) => c.attrs?.['data-keys-shade'] !== undefined);
    const picks = all(shade).filter((n) => 'data-keys-place-pick' in n.attrs);
    assert.deepEqual(picks.map((n) => [n.attrs['data-keys-place-pick'], n.children?.[0]?.text ?? n.textContent]), [
      ['house', 'Your house'], ['apartment:1', '240 Gregarious Towers'], ['treehouse', '1215 Doon Way Treehouses'], ['treehouse:1', '1225 Doon Way Treehouses'],
    ]);
    find(shade, 'data-keys-place-pick', 'treehouse').fire('click');
    assert.equal(find(shade, 'data-key-revoke', 11), undefined, 'the key to the other treehouse is not listed here');
    find(shade, 'data-keys-giveout').fire('click');
    assert.match(text(shade), /everything in your treehouse/);
    find(shade, 'data-key-give', 11).fire('click');
    await new Promise((r) => setTimeout(r, 10));
    assert.ok(posted.includes('POST keys {"id":11,"at":"treehouse","one":true}'), posted.at(-1));
    assert.match(text(shade), /Cy has a key to your treehouse at 1215 Doon Way Treehouses\./);
    find(shade, 'data-keys-place-pick', 'treehouse:1').fire('click');
    find(shade, 'data-key-revoke', 11).fire('click');
    assert.equal(prompts.at(-1).text, "Are you sure you want to revoke Cy's access to your treehouse at 1225 Doon Way Treehouses? If they're currently in your treehouse, they'll be kicked out.");
    prompts.at(-1).onChoice(true);
    await new Promise((r) => setTimeout(r, 10));
    assert.ok(posted.includes('DELETE keys/11?at=treehouse%3A1&one=1'), posted.at(-1));
    session.openKeys('received');
    assert.match(text(shade), /A key to their treehouse, 1235 Doon Way Treehouses\./);
    assert.match(text(shade), /A key to their apartment\. They keep its address private\./);
    assert.deepEqual(neighboursMpFeature.treehouseDoorVerbs({ id: 7, name: 'Ada', room: 1 }, engine).map((v) => v.label), ['Go inside']);
    assert.deepEqual(neighboursMpFeature.treehouseDoorVerbs({ id: 7, name: 'Ada', room: 0 }, engine).map((v) => v.label), ['Knock on the door']);
    assert.deepEqual(neighboursMpFeature.apartmentDoorVerbs(8, 'Eve', engine, 0).map((v) => v.label), ['Go inside']);
    assert.deepEqual(neighboursMpFeature.apartmentDoorVerbs(8, 'Eve', engine, 1).map((v) => v.label), ['Knock on the door']);
  });
});

describe('the lift plays its music between every floor of an apartment tower', () => {
  it('ELEVATOR_MUSIC on every lift move between the lobby and the floors, and floor to floor (groups/quarter.js 765, 777)', () => {
    const want = 'assets/audio/ambient/elevator_music_1344997334.mp3';
    const apt = QUARTERS.filter((q) => q.style === 'apartment' && TOWERS.some((t) => t.id === q.tower)).map((q) => TOWERS.find((t) => t.id === q.tower));
    assert.deepEqual(apt.map((t) => t.id).sort(), ['egret', 'gregarious', 'sabudana']);
    let moves = 0;
    for (const t of apt) {
      const stops = [t.lobby, ...t.floors.map((f) => f.tsid)];
      for (const a of stops) {
        for (const b of stops) {
          if (a === b) continue;
          assert.equal(towerLoadingMusic(a, b), want, `${t.id}: ${a} -> ${b}`);
          moves += 1;
        }
      }
    }
    assert.ok(moves > 20);
    assert.match(read('public/game.js'), /features\.query\('loadingMusic', currentStreetTsid, plan\.toTsid, engine\)/, 'every trip asks the features for its loading music');
  });

  it('the apartment lobbies are hidden on the map, as Glitch\'s (location.js 4124-4140 is_apartment_lobby)', () => {
    for (const q of QUARTERS.filter((x) => x.style === 'apartment' && TOWERS.some((t) => t.id === x.tower))) {
      const t = TOWERS.find((x) => x.id === q.tower);
      const hub = JSON.parse(read(`public/assets/maps/hubs/hub-${t.hub.hubId}.json`));
      const rows = [];
      const walk = (o) => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') { if (o.tsid === `L${t.lobby.slice(1)}`) rows.push(o); Object.values(o).forEach(walk); } };
      walk(hub);
      assert.ok(rows.length >= 1, t.label);
      assert.ok(rows.every((r) => r.invisible_to_outsiders === true), `${t.label} is off the map`);
    }
    assert.match(read('public/js/map-graph.js'), /hidden: !!s\.invisible_to_outsiders && !isCurrent/);
  });
});
