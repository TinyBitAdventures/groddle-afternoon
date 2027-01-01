/**
 * Austin 2026-12-01 (Groddle Calls): "Hidden name plate hides hover too." An owner who hides their name
 * (an apartment door's name plaque, #854: Hide my name on the door; a Quarter lot's sign, #807:
 * show_name off) is named nowhere in the game to other players: not on the door's hover ("Owned by
 * <name>" copied the lot's line), not in its verbs and tooltips, not in the knock and its answers, not
 * in the visit the door leads to (its labels and lines say "Someone" or "the owner"). Only the owner still
 * reads their own name (Austin 2027-01-01, #2321; before, a holder of the place's key and a buddy did too). A key
 * still opens the door it is for: that row says `key`, never whose home it is. The site decides and
 * sends nobody else the name (groddle-afternoon-site src/Quarter.php nameShownTo: the block answer,
 * Neighbours::home with `via`, the realtime server's lots table); the game shows what it gets.
 * features/quarter-feature.js (shownOwner), js/quarter-lot-look.js (ownerNameShown, HIDDEN_OWNER),
 * features/neighbours-mp-feature.js (`via` on a visit), js/neighbours-mp.js (hiddenRefusalText).
 *
 * Run: node --test tests/hidden-owner-name.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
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

const { HIDDEN_OWNER, ownerNameShown } = await import('../public/js/quarter-lot-look.js?v=d3f1cff3');
const { NEIGHBOURS_TEXT, hiddenRefusalText, doorVerbs, normalizeHomeView } = await import('../public/js/neighbours-mp.js?v=72fc7790');
const { normalizeLots } = await import('../public/js/quarter.js?v=4de23e97');
const { quarterFeature, _resetQuarter } = await import('../public/js/features/quarter-feature.js?v=317c933f');
const { neighboursMpFeature } = await import('../public/js/features/neighbours-mp-feature.js?v=70f9baac');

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
  it('the name as the site gave it: none when it kept it back', () => {
    assert.equal(ownerNameShown({ owner: { id: 7, name: 'Ada' } }), 'Ada');
    assert.equal(ownerNameShown({ owner: { id: 8, name: '', hidden: true }, showName: false }), '');
    // The owner gets their name with the sign's own choice off: it shows to them.
    assert.equal(ownerNameShown({ owner: { id: 8, name: 'Bo' }, showName: false }), 'Bo');
    assert.equal(HIDDEN_OWNER.owned, 'Already owned');
  });

  it('the site\'s row without a name reads as hidden, not as "Someone" (js/quarter.js normalizeLots)', () => {
    const lots = normalizeLots([{ lot: 1205, owner: { id: 7, name: null, hidden: true } }, { lot: 1215, owner: { id: 11, name: 'Eve' } }], [1205, 1215]);
    assert.deepEqual(lots.get(1205).owner, { id: 7, name: '', hidden: true });
    assert.deepEqual(lots.get(1215).owner, { id: 11, name: 'Eve' });
    const v = normalizeHomeView({ owner: { id: 7, name: null, hidden: true }, home: { owned: true } });
    assert.deepEqual(v?.owner, { id: 7, name: '', hidden: true }, 'a visit answer without the name still opens');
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
        // The site kept Bo's name back from this viewer (src/Quarter.php withoutName).
        { lot: 260, owner: { id: 8, name: null, hidden: true }, showName: false },
        // Cy hides theirs, but this viewer holds Cy's apartment key: the site sends it.
        { lot: 230, owner: { id: 12, name: 'Cy' }, showName: false },
        { lot: 240, owner: { id: 9, name: 'Ur' }, showName: false },
      ],
      ownerNames: 'shown-only',
      mine: { street: GT2, lot: 240 },
    });
    // The hover: "Owned by <name>" only where the name shows (or for its owner).
    assert.equal(target(engine, 220).subtitle, 'Owned by Ada');
    assert.equal(target(engine, 260).subtitle, 'Already owned');
    assert.equal(target(engine, 240).subtitle, 'Owned by Ur', 'the owner still reads their own');
    assert.equal(target(engine, 230).subtitle, 'Owned by Cy', 'a key-holder or buddy reads what the site sent');
    assert.equal(engine.log.data.quarterPlates, '220:Ada', 'the plaque follows the owner\'s choice alone');
    // The door's verbs and the knock never pass the hidden name on.
    engine.log.calls.length = 0;
    const verbs = quarterFeature.verbsFor(target(engine, 260), engine);
    quarterFeature.runVerb(target(engine, 260), verbs[0].id, engine);
    const asked = engine.log.calls.filter((c) => c[0] === 'apartmentDoorVerbs' || c[0] === 'visitApartment');
    assert.deepEqual(asked.map((c) => c[0]), ['apartmentDoorVerbs', 'visitApartment']);
    assert.doesNotMatch(allWords(asked), /Bo/);
    assert.equal(asked[1][2], '');
    assert.deepEqual(asked[1][3], { door: '260 Gregarious Towers', lot: 260, roomNo: 0, via: 'apartment' });
    // A shown name: as before.
    engine.log.calls.length = 0;
    quarterFeature.runVerb(target(engine, 220), quarterFeature.verbsFor(target(engine, 220), engine)[0].id, engine);
    const shown = engine.log.calls.find((c) => c[0] === 'visitApartment');
    assert.equal(shown[2], 'Ada');
    assert.deepEqual(shown[3], { door: '220 Gregarious Towers', lot: 220, roomNo: 0, via: 'apartment' });
  });

  it('a Quarter lot with its sign\'s name off: no name on the hover, the Visit verb or the visit', async () => {
    const engine = await enter(BLOCK, {
      street: BLOCK,
      lots: [{ lot: 1205, owner: { id: 7, name: null, hidden: true }, house: null, style: 'meadow', look: 'own', showName: false, name: 'The Burrow' }],
      ownerNames: 'shown-only',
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
    assert.equal(v[3].via, 'lot');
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
  const HAL_DOOR = 135775531310230;
  const IVY_DOOR = 114987441181105;
  const asks = [];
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
      const full = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      const path = full.split('?')[0];
      const via = new URLSearchParams(full.split('?')[1] || '').get('via');
      asks.push(full);
      // Hal (13) and Ivy (14) hide their names: asked by the door (`via`), the site keeps them back.
      const named = (id, name) => (via ? { owner: { id, name: null, hidden: true } } : {});
      if (path === 'homes/13') return ok(view(13, 'Hal', { ...(letIn ? { insideApartment: true } : {}), ...named(13) }));
      // The hidden doors as the block's rows name them: the lot's stand-in number, which the site finds the owner by.
      if (path === `homes/${HAL_DOOR}`) return ok(view(13, 'Hal', { owner: { id: 13, name: null, hidden: true } }));
      if (path === `homes/${IVY_DOOR}`) return ok(view(14, 'Ivy', { owner: { id: 14, name: null, hidden: true } }));
      if (path === 'homes/14') return ok(view(14, 'Ivy', named(14)));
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
    assert.equal(neighboursMpFeature.visitApartment(13, '', engine, { door: '230 Gregarious Towers' }), true);
    await settle(10);
    assert.equal(take('home_knock').length, 1, 'no key: a knock');
    neighboursMpFeature.visitApartment(13, '', engine, { door: '230 Gregarious Towers' });
    await settle(10);
    assert.equal(toasts.at(-1), "You've already asked the owner if you can enter - be patient!");
    // The server's refusal names the owner (homes.go): the game says it without.
    client.msg({ t: 'home_refused', owner: 13, why: 'away', text: 'The owner of this location (Hal) is not at home right now' });
    assert.equal(toasts.at(-1), 'The owner of this location is not at home right now');
    // Knock again; no answer.
    neighboursMpFeature.visitApartment(13, '', engine, { door: '230 Gregarious Towers' });
    await settle(10);
    client.msg({ t: 'home_answered', owner: 13, allow: false });
    assert.equal(toasts.at(-1), "The owner didn't answer the door.");
    // Knock again; let in.
    neighboursMpFeature.visitApartment(13, '', engine, { door: '230 Gregarious Towers' });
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
    assert.ok(asks.filter((a) => a.startsWith('homes/13')).every((a) => a.includes('via=apartment')), `every ask by the door: ${asks.join(' ')}`);
  });

  it('a door known only by its lot: the site finds the owner, the knock is at theirs, and their answer opens it', async () => {
    engine.streetTsid = GT2;
    letIn = false;
    sent.splice(0);
    neighboursMpFeature.visitApartment(HAL_DOOR, '', engine, { door: '230 Gregarious Towers', lot: 230 });
    await settle(10);
    assert.deepEqual(take('home_knock'), [{ t: 'home_knock', owner: 13, lot: 230 }]);
    neighboursMpFeature.visitApartment(HAL_DOOR, '', engine, { door: '230 Gregarious Towers', lot: 230 });
    await settle(10);
    assert.equal(toasts.at(-1), "You've already asked the owner if you can enter - be patient!");
    client.msg({ t: 'home_answered', owner: 13, allow: false });
    assert.equal(toasts.at(-1), "The owner didn't answer the door.");
    sent.splice(0);
    neighboursMpFeature.visitTreehouse({ owner: { id: IVY_DOOR, name: '' }, lot: 1105 }, engine);
    await settle(10);
    assert.deepEqual(take('home_knock'), [{ t: 'home_knock', owner: 14, lot: 1105 }]);
    client.msg({ t: 'home_refused', owner: 14, why: 'away', text: 'Ivy is out' });
    assert.equal(toasts.at(-1), 'The owner of this location is not at home right now');
  });

  it('a blocked visitor at a hidden-name door hears "The owner is blocking you."', async () => {
    engine.streetTsid = GT2;
    neighboursMpFeature.visitApartment(8, '', engine, { door: '250 Gregarious Towers' });
    await settle(10);
    assert.equal(toasts.at(-1), 'The owner is blocking you.');
  });

  it('a Quarter lot\'s visit to the home street says Someone\'s Home Street, and the reload keeps it hidden', async () => {
    engine.streetTsid = BLOCK;
    assert.equal(neighboursMpFeature.visitHome(14, '', engine, { door: '1205 Marylpole Mount', via: 'lot' }), true);
    await settle(30);
    assert.equal(scenes.at(-1)?.tsid, 'MPH_14');
    assert.equal(scenes.at(-1)?.label, "Someone's Home Street");
    assert.equal(toasts.at(-1), "You visited Someone's Home Street.");
    assert.doesNotMatch(allWords([toasts.slice(-1), scenes.at(-1)?.label]), /Ivy/);
    assert.ok(asks.includes('homes/14?via=lot'), asks.join(' '));
    assert.equal(neighboursMpFeature.save(engine)?.visit?.via, 'lot', 'a reload\'s visit asks by the same door');
  });
});

/* The site (groddle-afternoon-site src/Quarter.php, src/Neighbours.php) on a throwaway database. */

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
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the site sends a hidden name to the owner only (src/Quarter.php nameShownTo)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(root, 'tests/fixtures/quarter/hidden-owner-name.php'), engineDir, SITE_DIR, join(root, 'public'), db.host, db.user, db.pass], { timeout: 60000 }).toString());
  });
  const hidden = { id: 7, name: null, hidden: true };
  const ada = { id: 7, name: 'Zz Ada' };
  /** A hidden lot's row: the lot's stand-in number (Quarter::standIn), never the player's. */
  const lotOnly = (id) => ({ id, name: null, hidden: true });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('the block answer: Ada\'s hidden name to herself alone; her house key\'s holder reads that it opens the lot', () => {
    assert.deepEqual(r.block[7].lot['1205'], ada, 'the owner');
    assert.deepEqual(r.block[8].lot['1205'], lotOnly(r.standIn.lot), 'a stranger (on whose buddy list he is not, though she has him on hers)');
    assert.deepEqual(r.block[8].apartment['260'], lotOnly(r.standIn.flat));
    assert.deepEqual(r.block[9].lot['1205'], { ...lotOnly(r.standIn.lot), key: true }, 'her house key: the lot leads to the house');
    assert.deepEqual(r.block[9].apartment['260'], lotOnly(r.standIn.flat), 'no key to the apartment');
    assert.deepEqual(r.block[10].lot['1205'], lotOnly(r.standIn.lot), 'Ada on her buddy list');
    assert.deepEqual(r.block[10].apartment['260'], lotOnly(r.standIn.flat));
    for (const as of [7, 8, 9, 10]) assert.deepEqual(r.block[as].lot['1215'], { id: 11, name: 'Zz Eve' }, 'a shown name to everyone');
    assert.equal(r.block[8].ownerNames, 'shown-only');
  });

  it('the visit answer by the door (`via`) keeps it back the same way; without one (a buddy\'s Visit, Find Sellers) as before', () => {
    assert.deepEqual(r.home[8].lot, hidden);
    assert.deepEqual(r.home[8].apartment, hidden);
    assert.deepEqual(r.home[8].plain, ada);
    assert.deepEqual(r.home[9].lot, hidden);
    assert.deepEqual(r.home[9].plain, ada);
    assert.deepEqual(r.home[9].apartment, hidden);
    assert.deepEqual(r.home[10].apartment, hidden);
    assert.deepEqual(r.home[10].plain, ada, 'a buddy\'s Visit from the buddy list');
    assert.deepEqual(r.home[7].apartment, ada);
  });

  it('a visit asked by the hidden lot\'s own number finds its owner and never names them, whatever the ask says', () => {
    for (const ask of ['lot', 'bare', 'wrong', 'flat']) assert.deepEqual(r.by[8][ask], { owner: hidden, named: false }, ask);
    assert.deepEqual(r.by[9].bare, { owner: hidden, named: false }, 'nor to her house key\'s holder');
    assert.deepEqual(r.by[9].flat, { owner: hidden, named: false }, 'and not at the apartment');
    assert.deepEqual(r.by[10].flat, { owner: hidden, named: false }, 'nor to a buddy');
    assert.deepEqual(r.byShown.owner, { id: 11, name: 'Zz Eve' });
    assert.deepEqual(r.bySold.owner, { id: 11, name: 'Zz Eve' }, 'the number is the lot\'s, so it means whoever holds it now');
  });

  it('a lot nobody holds, a street that is not one, and a made-up number: that player was not found, never an error', () => {
    for (const x of [r.byEmpty, r.byOther, r.byHuge]) assert.deepEqual([x.http, x.code], [404, 'groddle_home_player']);
    assert.deepEqual([r.byBlocked.http, r.byBlocked.code], [403, 'groddle_home_blocked']);
    assert.doesNotMatch(r.byBlocked.text, /Ada/);
  });

  it('the game reads the number exactly, and builds a scene name the realtime server takes', () => {
    for (const id of Object.values(r.standIn)) {
      assert.ok(Number.isSafeInteger(id));
      assert.match(`MPH_${id}`, /^MPH_[1-9]\d{0,17}$/);
      assert.ok(`HOUSE_${id}_12`.length <= 32);
    }
    const lots = normalizeLots([{ lot: 1205, owner: r.block[8].lot['1205'] }], [1205]);
    assert.deepEqual(lots.get(1205).owner, { id: r.standIn.lot, name: '', hidden: true }, 'an older game keeps the lot as held');
    assert.equal(normalizeLots([{ lot: 1205, owner: r.block[9].lot['1205'] }], [1205]).get(1205).owner.key, true, 'your key is kept');
    assert.equal(normalizeLots([{ lot: 1205, owner: { id: 7, name: 'Ada', key: true } }], [1205]).get(1205).owner.key, undefined, 'a shown name has the key ring');
  });

  it('the realtime server\'s lots table (told to everyone on the block) has no hidden name', () => {
    const byLot = Object.fromEntries(r.server.map(([lot, , name]) => [lot, name]));
    assert.deepEqual(byLot, { 1205: '', 1215: 'Zz Eve', 260: '' });
  });
});
