/**
 * The apartment balcony's garden, tended with the apartment's key (Austin 2026-11-30: apartment keys,
 * and "Can we allow for a garden/tree and etc placements on the outside of the apartment?").
 *
 * Glitch's: a garden that is not public is tended by its place's owner or a holder of that place's key
 * (main.js doGardenAction 6513-6518, acl_keys_player_has_key; garden_new.js tend). Keys are per place
 * here, so the apartment's key tends the balcony (neighbours-mp.js mayTendBalcony = mayOpenApartment,
 * the site's HomeTending yard "balcony" with aptKey), and a visitor let in by a knock only looks
 * ("That belongs to <name>."). On the visit the balcony's beds (homes.apartment.balcony) are mapped with
 * yard 'balcony', so a key-holder's act goes to the site as one; a let-in visitor's never does.
 *
 * Run: node --test tests/apartment-balcony-keys-mp.test.js
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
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
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body, getElementById: () => null, querySelector: () => null };

const nmp = await import('../public/js/neighbours-mp.js?v=4bf4b407');
const { neighboursMpFeature } = await import('../public/js/features/neighbours-mp-feature.js?v=362fea24');
const { createBalconyState } = await import('../public/js/home-cultivation.js?v=4a7d551a');
const { createGarden } = await import('../public/js/garden.js?v=92a309f8');
const { visitGardenPlots } = await import('../public/js/home-live.js?v=c3741080');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** The owner's balcony as their save keeps it: the template's 2 x 2 garden, its plots dry and empty. */
function balcony() {
  const st = createBalconyState({});
  const item = st.items[0];
  st.gardens = { [item.id]: createGarden({ cols: 2, rows: 2, gardenType: 'default' }) };
  return JSON.parse(JSON.stringify(st));
}

describe("the balcony's garden rule (neighbours-mp.js mayTendBalcony)", () => {
  it('the owner and the apartment\'s key tend it; a let-in visitor, a house key or no one do not', () => {
    assert.equal(nmp.mayTendBalcony(7, 7), true, 'the owner');
    assert.equal(nmp.mayTendBalcony(9, 7, { aptKey: true }), true, 'the apartment\'s key-holder');
    assert.equal(nmp.mayTendBalcony(9, 7, { letIn: true }), false, 'let in at the door: look only');
    assert.equal(nmp.mayTendBalcony(9, 7), false);
    assert.equal(nmp.mayTendBalcony(null, 7), false);
    // The visit's scan sends a balcony act only with the apartment's key (a house key is the house's).
    assert.equal(nmp.mayTendYard('balcony', true, false), false);
    assert.equal(nmp.mayTendYard('balcony', false, true), true);
    assert.equal(nmp.mayTendYard('back', false, true), false);
    assert.equal(nmp.mayTendYard('street', false, false), true);
  });

  it('a home view\'s balcony plots are read from homes.apartment.balcony', () => {
    const b = balcony();
    const view = { homes: { cult: { items: [], gardens: {} }, apartment: { placed: [], balcony: b } } };
    assert.deepEqual(Object.keys(visitGardenPlots(view, 'balcony', String(b.items[0].id))).sort(), ['1-1', '1-2', '2-1', '2-2']);
    assert.equal(visitGardenPlots(view, 'street', String(b.items[0].id)), null);
  });
});

describe('a visit to the apartment: the key-holder tends the balcony, the let-in visitor only looks', () => {
  const posted = [];
  const sent = [];
  const listeners = new Map();
  const toasts = [];
  const spawned = [];
  let diReads = 0;
  const client = {
    state: 'online',
    me: { id: 9, name: 'Bo' },
    on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
    msg(m) { for (const fn of listeners.get(`msg:${m.t}`) || []) fn(m); },
    send(kind, payload = {}) { sent.push({ t: kind, ...payload }); return true; },
  };
  const view = (owner, name, extra) => ({
    owner: { id: owner, name },
    home: { owned: true, style: 'meadow' },
    homes: { decor: { placed: [] }, cult: { items: [] }, apartment: { placed: [], balcony: balcony() } },
    key: false,
    inside: false,
    pass: { token: 'pass.sig', expiresIn: 1800 },
    ...extra,
  });
  const before = { fetch: globalThis.fetch, boot: globalThis.GRODDLE_MP_BOOT, buddies: globalThis.groddleBuddies };
  globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
  globalThis.groddleBuddies = { list: { buddies: [] } };
  globalThis.fetch = async (url, init = {}) => {
    const method = init.method || 'GET';
    const full = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
    const path = full.split('?')[0];
    posted.push(`${method} ${path}${init.body ? ` ${init.body}` : ''}`);
    const ok = (out) => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => out });
    // Ada (7) gave me her apartment's key.
    if (method === 'GET' && path === 'homes/7') return ok(view(7, 'Ada', { aptKey: true, insideApartment: true }));
    // Di (12) gave me no key: her door is knocked on, and after she opens it I am let in.
    if (method === 'GET' && path === 'homes/12') {
      diReads += 1;
      return ok(view(12, 'Di', { aptKey: false, insideApartment: diReads > 1 }));
    }
    if (method === 'POST' && /^homes\/\d+\/tend$/.test(path)) {
      const acts = JSON.parse(init.body).acts;
      return ok({ acts: acts.map((a) => ({ ...a, ok: true, id: 'tend-1', at: Date.now() })), tell: 'tend.sig' });
    }
    if (path === 'homes/visitors') return ok({ allow: false, can: { ok: true } });
    return ok({ given: [], received: [{ id: 7, name: 'Ada', at: '', place: 'apartment' }], hasHouse: true, hasApartment: false });
  };
  const engine = new Proxy({
    mode: 'multiplayer',
    started: true,
    streetTsid: GT2,
    player: { x: 900, y: 500 },
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    inv: {},
    query: (hook) => (hook === 'realtimeClient' ? client : null),
    homeContext: () => ({ inHome: false, room: 'street', owned: true, style: 'meadow' }),
    homeOwned: () => true,
    transientInstance: () => false,
    setData() {},
    toast: (t) => toasts.push(t),
    pushActivity() {},
    playSound() {},
    prompt: () => 'uid1',
    removePrompt() {},
    enterScene: (s) => { engine.streetTsid = s.tsid; },
    register: (t) => t,
    unregister() {},
    redrawDroppedStacks() {},
    refreshGarden() {},
    // The balcony's garden drawn for real (game.js spawnGarden: its own copy of the owner's plots).
    spawnGarden: (opts) => {
      const e = { classId: 'garden_new', sprite: { x: opts.x, y: opts.y }, state: { garden: opts.garden || createGarden({ cols: opts.cols, rows: opts.rows }) }, opts };
      spawned.push(e);
      return e;
    },
    param: () => null,
    save() {},
    achievement() {},
    streetSlot: () => ({}),
  }, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });

  let clock = Date.now();
  const tick = () => { clock += 1000; neighboursMpFeature.onTick(16, clock, engine); };

  after(() => {
    globalThis.fetch = before.fetch;
    for (const [k, v] of [['GRODDLE_MP_BOOT', before.boot], ['groddleBuddies', before.buddies]]) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('an apartment key-holder tends the balcony garden, and the act goes to the site as yard "balcony"', async () => {
    tick();
    await wait(10);
    assert.equal(neighboursMpFeature.visitApartment(7, 'Ada', engine, { door: '240 Gregarious Towers' }), true);
    await wait(30);
    assert.equal(engine.streetTsid, 'MPH_7_APT', 'in Ada\'s apartment with her key');
    const bed = spawned.at(-1);
    assert.ok(bed, 'the balcony\'s garden is drawn');
    assert.equal(neighboursMpFeature.verbOverride(bed, engine), null, 'the garden\'s own verbs run (not "That belongs to Ada.")');
    // Water a dry plot (what the garden's Water verb does to the copy), then the visit's scan sends it.
    bed.state.garden.plots['1-1'].wet = true;
    tick();
    await wait(700);
    const tend = posted.find((p) => p.startsWith('POST homes/7/tend'));
    assert.ok(tend, posted.join('\n'));
    const [act] = JSON.parse(tend.slice('POST homes/7/tend '.length)).acts;
    assert.deepEqual({ yard: act.yard, plot: act.plot, act: act.act }, { yard: 'balcony', plot: '1-1', act: 'water' });
    assert.equal(act.garden, String(balcony().items[0].id));
    assert.ok(sent.some((m) => m.t === 'home_tend_tell' && m.token === 'tend.sig'), 'the owner hears of it (homes.go home_tend_tell)');
  });

  it('a visitor let in after a knock sees "That belongs to Di." and nothing goes to the site', async () => {
    // Back in the hall, at Di's door with no key: a knock, then she opens it.
    globalThis.groddleNeighbours?.goBack?.();
    engine.streetTsid = GT2;
    await wait(10);
    sent.splice(0);
    neighboursMpFeature.visitApartment(12, 'Di', engine, { door: '250 Gregarious Towers' });
    await wait(20);
    assert.equal(sent.filter((m) => m.t === 'home_knock').length, 1, 'no key: a knock');
    client.msg({ t: 'home_open', owner: 12 });
    await wait(30);
    assert.equal(engine.streetTsid, 'MPH_12_APT', 'let in to Di\'s apartment');
    const bed = spawned.at(-1);
    const verbs = neighboursMpFeature.verbOverride(bed, engine);
    assert.ok(Array.isArray(verbs), 'the garden\'s verbs are taken over');
    assert.deepEqual(verbs.map((v) => [v.id, v.enabled, v.reason]), [['neighbour_noop', false, 'That belongs to Di.']]);
    const before = posted.length;
    bed.state.garden.plots['1-1'].wet = true;
    tick();
    await wait(700);
    assert.equal(posted.slice(before).filter((p) => p.startsWith('POST homes/12/tend')).length, 0, 'a let-in visitor\'s change never reaches the site');
  });
});
