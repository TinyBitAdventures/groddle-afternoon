/**
 * Austin 2026-12-01 (Groddle Calls): "Hidden name plate hides hover too." An owner who hides their name
 * (an apartment door's name plaque, #854: Hide my name on the door; a Quarter lot's sign, #807:
 * show_name off) is named nowhere in the game to other players: not on the door's hover ("Owned by
 * <name>" copied the lot's line), not in its verbs and tooltips, not in the knock and its answers, not
 * in the visit the door leads to (its labels and lines say "Someone" or "the owner"). The owner still
 * reads their own name. No exception for key-holders or buddies (they know the name from their own
 * keyring and buddy list anyway).
 * features/quarter-feature.js (shownOwner), js/quarter-lot-look.js (ownerNameShown, HIDDEN_OWNER),
 * features/neighbours-mp-feature.js (hideName on a visit), js/neighbours-mp.js (hiddenRefusalText).
 *
 * Run: node --test tests/hidden-owner-name.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeSprite extends Display { constructor(texture) { super(); this.texture = texture; this.visible = true; } }
class FakeText extends Display { constructor(o = {}) { super(); this.text = o.text; this.style = o.style; this.width = String(o.text || '').length * 8; this.anchor = { set() {} }; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeSprite, Text: FakeText, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

const saved = {};
for (const k of ['document', 'fetch', 'GRODDLE_MP_BOOT', 'PIXI', 'groddleBuddies']) saved[k] = globalThis[k];
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const body = new FakeEl('body');
globalThis.document = { baseURI: 'https://groddle.localhost/play/online/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body, getElementById: () => null, querySelector: () => null };

const { HIDDEN_OWNER, ownerNameShown } = await import('../public/js/quarter-lot-look.js?v=673c6d7d');
const { NEIGHBOURS_TEXT, hiddenRefusalText, doorVerbs } = await import('../public/js/neighbours-mp.js?v=ab59da7e');
const { quarterFeature, _resetQuarter } = await import('../public/js/features/quarter-feature.js?v=a2d44782');
const { neighboursMpFeature } = await import('../public/js/features/neighbours-mp-feature.js?v=db3a34aa');

after(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete globalThis[k];
    else globalThis[k] = v;
  }
});

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2
const BLOCK = 'GQRMM1200BLOCK1'; // Marylpole Mount's Quarter, the 1200 block
const settle = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const ok = (out) => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => out });

describe('the rule: who reads the owner\'s name (js/quarter-lot-look.js)', () => {
  it('the owner always; anyone else only while it is shown', () => {
    const shown = { owner: { id: 7, name: 'Ada' } };
    const hidden = { owner: { id: 8, name: 'Bo' }, showName: false };
    assert.equal(ownerNameShown(shown), 'Ada');
    assert.equal(ownerNameShown(hidden), '');
    assert.equal(ownerNameShown(hidden, { mine: true }), 'Bo');
    assert.equal(ownerNameShown({ owner: { id: 8, name: 'Bo' }, show_name: 0 }), '', 'the site\'s column as sent');
    assert.equal(HIDDEN_OWNER.owned, 'Already owned');
  });

  it('the visit\'s lines say "the owner" for a hidden name, and the server\'s refusals lose it', () => {
    assert.equal(NEIGHBOURS_TEXT.noAnswer(''), "The owner didn't answer the door.");
    assert.equal(NEIGHBOURS_TEXT.letYouIn(''), 'The owner has let you into their house.');
    assert.equal(NEIGHBOURS_TEXT.asked(''), "You've already asked the owner if you can enter - be patient!");
    assert.equal(NEIGHBOURS_TEXT.asked('Ada'), "You've already asked Ada if you can enter - be patient!");
    assert.equal(NEIGHBOURS_TEXT.outOwnerLeft(''), 'The owner went offline, so you are outside again.');
    assert.equal(NEIGHBOURS_TEXT.belongs(''), 'That belongs to the owner.');
    assert.equal(hiddenRefusalText('away', 'The owner of this location (Hal) is not at home right now'), 'The owner of this location is not at home right now');
    assert.equal(hiddenRefusalText('offline', 'The owner of this location (Hal) is currently offline'), 'The owner of this location is currently offline');
    assert.equal(hiddenRefusalText('asked', "You've already asked Hal if you can enter - be patient!"), "You've already asked the owner if you can enter - be patient!");
    assert.equal(hiddenRefusalText('blocked', 'Hal is blocking you.'), 'The owner is blocking you.');
    assert.equal(hiddenRefusalText('door', 'Knock at their door.'), 'Knock at their door.', 'a line with no name stays');
    assert.equal(doorVerbs({ ownerName: '' })[0].tooltip, 'See if they will let you in');
  });
});

/* The doors: the quarter feature (an apartment hall, a Quarter block), online as player 9. */

function hallEngine(tsid, query) {
  const s = street(tsid);
  const decoViews = new Map();
  for (const d of (s.layers || []).flatMap((l) => l.decos || [])) {
    if (!String(d.id || '').startsWith('apt_')) continue;
    decoViews.set(d.id, new FakeSprite());
  }
  const targets = new Set();
  const log = { toasts: [], data: {}, calls: [] };
  return {
    log, targets, mode: 'multiplayer', started: true, PIXI: testPixi, entityLayer: new Display(), platforms: [], decoViews, street: s, streetTsid: tsid,
    pc: { name: 'Ur', currants: 100000 },
    setData: (k, v) => { log.data[k] = v; },
    param: () => null,
    save() {},
    toast: (t) => log.toasts.push(t),
    pushActivity() {},
    playSound() {},
    homeContext: () => ({ owned: true, style: 'meadow' }),
    homeTravel: () => Promise.resolve(true),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: (hook, ...args) => {
      log.calls.push([hook, ...args.filter((a) => !(a && a.targets))]);
      return query(hook, ...args);
    },
  };
}
const target = (engine, lot) => [...engine.targets].find((t) => t.quarterLot === lot);
const allWords = (v) => JSON.stringify(v);

describe('the door names no hidden owner (features/quarter-feature.js)', () => {
  const client = { me: { id: 9 }, on: () => () => {}, send: () => true, emote() {} };
  let fetchSaved;
  beforeEach(() => {
    _resetQuarter();
    globalThis.GRODDLE_MP_BOOT = { player: { id: 9 }, nonce: '' };
    fetchSaved = globalThis.fetch;
  });

  async function enter(tsid, body) {
    globalThis.fetch = async () => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    const engine = hallEngine(tsid, (hook) => {
      if (hook === 'realtimeClient') return client;
      if (hook === 'apartmentDoorVerbs') return [{ id: 'knock', label: 'Knock on the door', tooltip: 'See if they will let you in', enabled: true, reason: '' }];
      if (hook === 'visitApartment' || hook === 'visitHome') return true;
      return null;
    });
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    await settle();
    globalThis.fetch = fetchSaved;
    return engine;
  }

  it('an apartment door: a hidden name is off the hover, the door\'s verbs and the knock; a shown one stays; the owner reads their own', async () => {
    const engine = await enter(GT2, {
      street: GT2,
      signKinds: ['lot', 'apartment'],
      lots: [
        { lot: 220, owner: { id: 7, name: 'Ada' }, showName: true },
        { lot: 260, owner: { id: 8, name: 'Bo' }, showName: false },
        { lot: 240, owner: { id: 9, name: 'Ur' }, showName: false },
      ],
      mine: { street: GT2, lot: 240 },
    });
    // The hover: "Owned by <name>" only where the name shows (or for its owner).
    assert.equal(target(engine, 220).subtitle, 'Owned by Ada');
    assert.equal(target(engine, 260).subtitle, 'Already owned');
    assert.equal(target(engine, 240).subtitle, 'Owned by Ur', 'the owner still reads their own');
    // The door's verbs and the knock never pass the hidden name on.
    engine.log.calls.length = 0;
    const verbs = quarterFeature.verbsFor(target(engine, 260), engine);
    quarterFeature.runVerb(target(engine, 260), verbs[0].id, engine);
    const asked = engine.log.calls.filter((c) => c[0] === 'apartmentDoorVerbs' || c[0] === 'visitApartment');
    assert.deepEqual(asked.map((c) => c[0]), ['apartmentDoorVerbs', 'visitApartment']);
    assert.doesNotMatch(allWords(asked), /Bo/);
    assert.deepEqual(asked[1][3], { door: '260 Gregarious Towers', hideName: true });
    // A shown name: as before.
    engine.log.calls.length = 0;
    quarterFeature.runVerb(target(engine, 220), quarterFeature.verbsFor(target(engine, 220), engine)[0].id, engine);
    const shown = engine.log.calls.find((c) => c[0] === 'visitApartment');
    assert.equal(shown[2], 'Ada');
    assert.deepEqual(shown[3], { door: '220 Gregarious Towers', hideName: false });
  });

  it('a Quarter lot with its sign\'s name off: no name on the hover, the Visit verb or the visit', async () => {
    const engine = await enter(BLOCK, {
      street: BLOCK,
      lots: [{ lot: 1205, owner: { id: 7, name: 'Ada' }, house: null, style: 'meadow', look: 'own', showName: false, name: 'The Burrow' }],
      mine: null,
    });
    const t = target(engine, 1205);
    assert.equal(t.subtitle, 'The Burrow. Already owned', 'the lot\'s own name stays, the owner\'s goes');
    const verbs = quarterFeature.verbsFor(t, engine);
    assert.deepEqual(verbs.map((v) => v.label), ['Visit Home Street']);
    assert.doesNotMatch(allWords(verbs), /Ada/);
    engine.log.calls.length = 0;
    quarterFeature.runVerb(t, 'quarter_visit', engine);
    const v = engine.log.calls.find((c) => c[0] === 'visitHome');
    assert.equal(v[1], 7);
    assert.equal(v[2], '');
    assert.equal(v[3].hideName, true);
  });
});

/* The visit and knock (features/neighbours-mp-feature.js), as player 9 in Gregarious Towers. */

describe('the knock and the visit through a hidden-name door never name the owner (features/neighbours-mp-feature.js)', () => {
  const sent = [];
  const listeners = new Map();
  const scenes = [];
  const prompts = [];
  const toasts = [];
  const storage = [];
  const client = {
    state: 'online',
    me: { id: 9, name: 'Ur' },
    on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
    msg(m) { for (const fn of listeners.get(`msg:${m.t}`) || []) fn(m); },
    send(kind, payload = {}) { sent.push({ t: kind, ...payload }); return true; },
  };
  const take = (kind) => sent.splice(0).filter((m) => m.t === kind);
  let letIn = false;
  const view = (owner, name, extra) => ({ owner: { id: owner, name }, home: { owned: true, style: 'meadow' }, homes: { decor: { placed: [] }, cult: { items: [] }, apartment: { placed: [] } }, key: false, inside: false, pass: { token: 'pass.sig', expiresIn: 1800 }, ...extra });
  const engine = new Proxy({
    mode: 'multiplayer',
    started: true,
    streetTsid: GT2,
    street: { label: 'Gregarious Towers', hubName: 'Groddle Meadow' },
    player: { x: 900, y: 500 },
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    inv: {},
    query: (hook, ...args) => {
      if (hook === 'realtimeClient') return client;
      if (hook === 'homeStorageVisit' || hook === 'homeStreetVisit') storage.push(args[0]);
      return null;
    },
    homeContext: () => ({ inHome: false, room: 'street', owned: true, style: 'meadow' }),
    homeOwned: () => true,
    transientInstance: () => false,
    setData() {},
    toast: (t) => toasts.push(t),
    pushActivity() {},
    playSound() {},
    achievement() {},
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

  before(() => {
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.document.baseURI = 'https://groddle.localhost/';
    globalThis.groddleBuddies = { list: { buddies: [] } };
    globalThis.fetch = async (url, init = {}) => {
      if (!String(url).startsWith('https://groddle.localhost/wp-json/')) return { status: 404, ok: false, headers: { get: () => null }, json: async () => null };
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '').split('?')[0];
      if (path === 'homes/13') return ok(view(13, 'Hal', letIn ? { insideApartment: true } : {}));
      if (path === 'homes/14') return ok(view(14, 'Ivy'));
      if (path === 'homes/8') return { status: 403, ok: false, headers: { get: () => null }, json: async () => ({ code: 'groddle_home_blocked', message: 'You are blocked by that player.' }) };
      if (path === 'homes/visitors') return ok({ allow: false, can: { ok: true } });
      return ok({ given: [], received: [], hasHouse: true, hasApartment: false });
    };
    neighboursMpFeature.onTick(16, 0, engine);
  });

  it('the apartment door\'s verbs, the knock, its answers, being let in and walked out: "the owner", never the name', async () => {
    await settle(10);
    const verbs = neighboursMpFeature.apartmentDoorVerbs(13, '', engine);
    assert.deepEqual(verbs.map((v) => v.tooltip), ['See if they will let you in']);
    sent.splice(0);
    assert.equal(neighboursMpFeature.visitApartment(13, '', engine, { door: '230 Gregarious Towers', hideName: true }), true);
    await settle(10);
    assert.equal(take('home_knock').length, 1, 'no key: a knock');
    neighboursMpFeature.visitApartment(13, '', engine, { door: '230 Gregarious Towers', hideName: true });
    await settle(10);
    assert.equal(toasts.at(-1), "You've already asked the owner if you can enter - be patient!");
    // The server's refusal names the owner (homes.go): the game says it without.
    client.msg({ t: 'home_refused', owner: 13, why: 'away', text: 'The owner of this location (Hal) is not at home right now' });
    assert.equal(toasts.at(-1), 'The owner of this location is not at home right now');
    // Knock again; no answer.
    neighboursMpFeature.visitApartment(13, '', engine, { door: '230 Gregarious Towers', hideName: true });
    await settle(10);
    client.msg({ t: 'home_answered', owner: 13, allow: false });
    assert.equal(toasts.at(-1), "The owner didn't answer the door.");
    // Knock again; let in.
    neighboursMpFeature.visitApartment(13, '', engine, { door: '230 Gregarious Towers', hideName: true });
    await settle(10);
    letIn = true;
    client.msg({ t: 'home_let_in', owner: { id: 13, name: 'Hal' }, text: 'Hal has let you into their house.' });
    assert.equal(prompts.at(-1).text, 'The owner has let you into their house.');
    prompts.at(-1).onChoice('ok');
    await settle(20);
    assert.equal(scenes.at(-1)?.tsid, 'MPH_13_APT');
    assert.equal(scenes.at(-1)?.label, '230 Gregarious Towers', 'the door\'s own words name the room');
    assert.equal(storage.at(-1)?.name, HIDDEN_OWNER.name, 'the cabinets\' words say Someone');
    // The owner gives it up: walked out, unnamed.
    client.msg({ t: 'home_out', owner: 13, at: 'apartment', why: 'gone' });
    assert.equal(toasts.at(-1), 'The owner gave up their apartment, so you are outside again.');
    assert.doesNotMatch(allWords([toasts, prompts.map((p) => p.text), scenes.map((s) => s.label), storage.map((s) => s?.name)]), /Hal/);
  });

  it('a blocked visitor at a hidden-name door hears "The owner is blocking you."', async () => {
    engine.streetTsid = GT2;
    neighboursMpFeature.visitApartment(8, '', engine, { door: '250 Gregarious Towers', hideName: true });
    await settle(10);
    assert.equal(toasts.at(-1), 'The owner is blocking you.');
  });

  it('a Quarter lot\'s visit to the home street says Someone\'s Home Street, and the reload keeps it hidden', async () => {
    engine.streetTsid = BLOCK;
    assert.equal(neighboursMpFeature.visitHome(14, '', engine, { door: '1205 Marylpole Mount', hideName: true }), true);
    await settle(30);
    assert.equal(scenes.at(-1)?.tsid, 'MPH_14');
    assert.equal(scenes.at(-1)?.label, "Someone's Home Street");
    assert.equal(toasts.at(-1), "You visited Someone's Home Street.");
    assert.doesNotMatch(allWords([toasts.slice(-1), scenes.at(-1)?.label]), /Ivy/);
    assert.equal(neighboursMpFeature.save(engine)?.visit?.hideName, true, 'kept for a reload\'s visit');
  });
});
