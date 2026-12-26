/**
 * The staff pet cat (Austin 2026-12-06: "I want a pet cat on my home street. I assume that wasn't possible in
 * Glitch. Can we do that, but just as a staff feature? I also want to name my cat."; inventions staff-pet-cat).
 * An administrator's character keeps one Heli Kitty on their home street, online only:
 * - the site alone decides who (groddle-afternoon-site src/PetCat.php: the team; given and taken away in the
 *   console's Players menu, an administrator's row only; a player refused, one per character, kept in user meta);
 * - everyone on the street sees the same cat with the same name, about in the same place (kittyWalkAt from the
 *   owner's seed and the clock), and may pet it as a Heli Kitty; a pet curls it up for the others too;
 * - only its owner names and renames it, with no Animal Kinship V; a visitor never, Animal Kinship V or not.
 * js/pet-cat.js, features/pet-cat-feature.js.
 *
 * Run: node --test tests/pet-cat.test.js
 */
import assert from 'node:assert/strict';
import { before, beforeEach, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { Display } from './fake-scene.js';
import { KITTY_PET, kittyLabel, sanitizeKittyName } from '../public/js/heli-kitties.js?v=741e5bfd';
import { OVERLAY_EMOTES } from '../public/js/realtime-client.js?v=fd0f7a47';
import {
  PET_CAT_NAME_WORD,
  PET_CAT_SKINS,
  PET_CAT_TEXT,
  PET_CAT_WORD,
  normalizePetCat,
  petCatLabel,
  petCatMayRun,
  petCatPlace,
  petCatSeed,
  petCatSpotX,
  petCatVerbs,
  sanitizePetCatSkin,
} from '../public/js/pet-cat.js?v=c675e241';
import { HIRES_SPRITES } from '../public/js/sprite-hires.js?v=b95b42c2';
import { TIGGER_KITTY_SHEETS, petCatFeature as ownerCopy } from '../public/js/features/pet-cat-feature.js?fresh=owner';
import { petCatFeature as visitorCopy } from '../public/js/features/pet-cat-feature.js?fresh=visitor';

const root = join(import.meta.dirname, '..');
const OWNER = 7;
const VISITOR = 10;
const HOUSE_X = 900;
const settle = async () => {
  for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 5));
};

describe('who may name it, and what the menu offers (js/pet-cat.js)', () => {
  it('the owner names an unnamed cat, renames a named one, and may toggle the Tigger coat', () => {
    assert.deepEqual(petCatVerbs(null, { own: true }).map((v) => [v.id, v.enabled]), [['pet', true], ['name', true], ['skin', true]]);
    assert.deepEqual(petCatVerbs({ name: 'Biscuit' }, { own: true }).map((v) => [v.id, v.enabled]), [['pet', true], ['rename', true], ['skin', true]]);
    assert.equal(petCatVerbs({ name: 'Biscuit', skin: '' }, { own: true }).find((v) => v.id === 'skin').label, 'tigger coat');
    assert.equal(petCatVerbs({ name: 'Tigger', skin: 'tigger' }, { own: true }).find((v) => v.id === 'skin').label, 'classic coat');
    assert.ok(petCatMayRun('name', { own: true }) && petCatMayRun('rename', { own: true }) && petCatMayRun('pet', { own: true }) && petCatMayRun('skin', { own: true }));
  });

  it('a visitor may pet it, never name it or change its coat: a named cat\'s Rename greyed out, no Name or skin at all', () => {
    assert.deepEqual(petCatVerbs(null, { own: false }).map((v) => v.id), ['pet']);
    assert.deepEqual(petCatVerbs({ name: 'Tigger', skin: 'tigger' }, { own: false }).map((v) => v.id), ['pet', 'rename']);
    const rename = petCatVerbs({ name: 'Biscuit' }, { own: false }).find((v) => v.id === 'rename');
    assert.equal(rename.enabled, false);
    assert.equal(rename.reason, PET_CAT_TEXT.notYours);
    assert.ok(petCatMayRun('pet', { own: false }));
    assert.ok(!petCatMayRun('name', { own: false }) && !petCatMayRun('rename', { own: false }) && !petCatMayRun('skin', { own: false }));
    assert.equal(petCatVerbs({ name: 'B' }, { own: false, flying: true })[0].enabled, false);
  });

  it('its name shows as a named Heli Kitty\'s, through the word filter', () => {
    assert.equal(petCatLabel({ name: 'Biscuit' }), 'A Heli Kitty Named Biscuit');
    assert.equal(petCatLabel({ name: 'Biscuit' }), kittyLabel({ name: 'Biscuit' }));
    assert.equal(petCatLabel({ name: '' }), 'Heli Kitty');
    assert.equal(petCatLabel({ name: 'fuck kitty' }), 'A Heli Kitty Named #!@$ kitty');
  });

  it('the site\'s answer is cleaned as a Heli Kitty\'s name and skin; none is null', () => {
    assert.deepEqual(PET_CAT_SKINS, ['', 'tigger']);
    assert.equal(sanitizePetCatSkin('tigger'), 'tigger');
    assert.equal(sanitizePetCatSkin(' TIGGER '), 'tigger');
    assert.equal(sanitizePetCatSkin('calico'), '');
    assert.equal(sanitizePetCatSkin(null), '');
    assert.equal(normalizePetCat({ cat: null }), null);
    assert.equal(normalizePetCat({}), null);
    assert.deepEqual(normalizePetCat({ cat: { name: 'Mr. Whiskers <b>' } }), { name: 'Mr. Whiskers b', skin: '' });
    assert.deepEqual(normalizePetCat({ cat: { name: 'Tigger', skin: 'tigger' } }), { name: 'Tigger', skin: 'tigger' });
    assert.deepEqual(normalizePetCat({ cat: { name: 'Tigger', skin: 'unknown' } }), { name: 'Tigger', skin: '' });
    assert.equal(normalizePetCat({ cat: { name: 'x'.repeat(40) } }).name.length, 32);
  });

  it('all 10 Tigger @1x and @3x spritesheets exist on disk and are registered in HIRES_SPRITES', () => {
    const sheets = Object.values(TIGGER_KITTY_SHEETS);
    assert.equal(sheets.length, 10);
    for (const s of sheets) {
      const full1x = join(root, 'public', s.path);
      const hires = HIRES_SPRITES.get(s.path);
      assert.ok(existsSync(full1x), `missing 1x sheet: ${s.path}`);
      assert.ok(hires, `not registered in HIRES_SPRITES: ${s.path}`);
      assert.ok(existsSync(join(root, 'public', hires)), `missing 3x sheet: ${hires}`);
    }
  });

  it('its spot is beside the house, on the street; one seed per owner', () => {
    assert.equal(petCatSpotX(500, 3000), 820);
    assert.equal(petCatSpotX(2900, 3000), 2580, 'left of the house when the street ends first');
    assert.equal(petCatSeed(7), petCatSeed(7));
    assert.notEqual(petCatSeed(7), petCatSeed(8));
    assert.equal(petCatPlace(null), null);
    assert.deepEqual(petCatPlace({ owner: 7, houseX: 900.4, own: true }), { key: '7:900', owner: 7, own: true, houseX: 900 });
  });

  it('the pet and rename words ride the emote message (the server relays any word; no server change)', () => {
    assert.ok(OVERLAY_EMOTES.includes(PET_CAT_WORD));
    assert.ok(OVERLAY_EMOTES.includes(PET_CAT_NAME_WORD));
    for (const w of [PET_CAT_WORD, PET_CAT_NAME_WORD]) assert.match(w, /^[a-z0-9_]{1,24}$/);
  });
});

// —— The feature, an owner's game and a visitor's on one street ——
const PIXI = { AnimatedSprite: Display, Texture: { EMPTY: {} } };
const site = { cats: new Map(), asks: [], names: [], skins: [] };
function fakeAccount(me) {
  return {
    async petCat(owner) {
      site.asks.push([me, owner]);
      const cat = site.cats.get(owner);
      return { cat: cat ? { ...cat } : null };
    },
    async namePetCat(name) {
      site.names.push([me, name]);
      if (!site.cats.has(me)) throw Object.assign(new Error('You do not have a pet cat.'), { status: 404 });
      const prev = site.cats.get(me);
      site.cats.set(me, { ...prev, name: sanitizeKittyName(name) });
      return { cat: { ...site.cats.get(me) } };
    },
    async skinPetCat(skin) {
      site.skins.push([me, skin]);
      if (!site.cats.has(me)) throw Object.assign(new Error('You do not have a pet cat.'), { status: 404 });
      const prev = site.cats.get(me);
      site.cats.set(me, { ...prev, skin: sanitizePetCatSkin(skin) });
      return { cat: { ...site.cats.get(me) } };
    },
  };
}
/** Two games on one home street: what one sends on the street the other hears. */
const street = { clients: [] };
function fakeClient(id) {
  const fns = new Map();
  const c = {
    id,
    sent: [],
    on(type, fn) {
      fns.set(type, fn);
      return () => fns.delete(type);
    },
    emote(e) {
      c.sent.push(e);
      for (const o of street.clients) if (o !== c) o.fire('overlay', { id, e });
      return true;
    },
    fire(type, msg) {
      fns.get(type)?.(msg);
    },
  };
  street.clients.push(c);
  return c;
}
let clock = 1_700_000_000_000;
function fakeEngine({ me, origin, mode = 'multiplayer', learned = [] }) {
  const data = {};
  const toasts = [];
  const client = fakeClient(me);
  const engine = {
    mode,
    started: true,
    PIXI,
    entityLayer: new Display(),
    worldW: 3000,
    groundY: 500,
    platforms: [{ x1: 0, y1: 500, x2: 3000, y2: 500 }],
    player: { x: 100, y: 500 },
    pc: { energy: 50, mood: 50, xp: 0, imagination: 0 },
    learnedSkills: learned,
    targets: [],
    origin,
    register(t) {
      engine.targets.push(t);
      return t;
    },
    unregister(t) {
      engine.targets = engine.targets.filter((x) => x !== t);
    },
    setData: (k, v) => {
      data[k] = v;
    },
    say() {},
    toast: (t) => toasts.push(t),
    playSound() {},
    pushActivity() {},
    floatText() {},
    updateHud() {},
    save() {},
    featsIncrement() {},
    query(name) {
      if (name === 'homeStreetOrigin') return engine.origin;
      if (name === 'realtimeClient') return client;
      if (name === 'sharedClockNow') return clock;
      return null;
    },
    data,
    toasts,
    client,
  };
  return engine;
}
async function enter(feature, engine) {
  feature._reset();
  feature._setAccount(fakeAccount(engine.mePlayer));
  feature.init(engine);
  feature.onStreetEnter({}, engine);
  await settle();
  feature.onTick(16, 0, engine);
}

describe('the staff gate in the game: it draws only what the site answers', () => {
  beforeEach(() => {
    site.cats.clear();
    site.asks.length = 0;
    street.clients.length = 0;
  });

  it('a player\'s home street (the site answers none, a forged save included) shows no cat and offers nothing', async () => {
    const engine = fakeEngine({ me: 9, origin: { owner: 9, houseX: HOUSE_X, own: true } });
    engine.mePlayer = 9;
    await enter(ownerCopy, engine);
    assert.deepEqual(site.asks, [[9, 9]]);
    assert.equal(ownerCopy._state().entity, null);
    assert.equal(engine.targets.length, 0);
    assert.equal(engine.data.petCat, '');
  });

  it('solo never asks and never draws; nor anywhere but a home street', async () => {
    const solo = fakeEngine({ me: OWNER, origin: { owner: OWNER, houseX: HOUSE_X, own: true }, mode: 'solo' });
    solo.mePlayer = OWNER;
    site.cats.set(OWNER, { name: 'Biscuit' });
    await enter(ownerCopy, solo);
    const away = fakeEngine({ me: OWNER, origin: null });
    away.mePlayer = OWNER;
    await enter(ownerCopy, away);
    assert.deepEqual(site.asks, []);
    assert.equal(solo.targets.length + away.targets.length, 0);
  });

  it('nothing in the game offers one or calls the console\'s route: only the console gives a cat', () => {
    const files = [];
    const walk = (dir) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (f.endsWith('.js')) files.push(p);
      }
    };
    walk(join(root, 'public/js'));
    const calls = files.filter((f) => /players\/[^'"`]*\/pet-cat|admin\/players\/\$\{[^}]*\}\/pet-cat/.test(readFileSync(f, 'utf8')));
    assert.deepEqual(calls, []);
    const feature = readFileSync(join(root, 'public/js/features/pet-cat-feature.js'), 'utf8');
    assert.doesNotMatch(feature, /packVerbs|menuItems|cultivate|decorate/i);
  });
});

describe('an owner and a visitor on the owner\'s home street', () => {
  let owner;
  let visitor;
  before(async () => {
    site.cats.clear();
    site.asks.length = 0;
    site.names.length = 0;
    street.clients.length = 0;
    site.cats.set(OWNER, { name: '' });
    owner = fakeEngine({ me: OWNER, origin: { owner: OWNER, houseX: HOUSE_X, own: true } });
    owner.mePlayer = OWNER;
    // The visitor knows Animal Kinship V: it still never names someone else's cat.
    visitor = fakeEngine({ me: VISITOR, origin: { owner: OWNER, houseX: HOUSE_X, own: false }, learned: ['animalkinship_1', 'animalkinship_5'] });
    visitor.mePlayer = VISITOR;
    await enter(ownerCopy, owner);
    await enter(visitorCopy, visitor);
  });

  it('both draw the one cat, its Heli Kitty art, beside the same house', () => {
    const a = ownerCopy._state().entity;
    const b = visitorCopy._state().entity;
    assert.ok(a && b);
    assert.equal(a.target.classId, 'npc_kitty_chicken');
    assert.equal(a.target.featureId, 'pet-cat');
    assert.equal(a.target.subtitle, PET_CAT_TEXT.own);
    assert.equal(b.target.subtitle, PET_CAT_TEXT.theirs);
    assert.deepEqual(a.home, b.home);
    assert.equal(a.seed, b.seed);
  });

  it('roughly in sync: the same walk on the same clock puts it in the same place on both screens', () => {
    for (let i = 0; i < 600; i += 1) {
      clock += 50;
      ownerCopy.onTick(50, 0, owner);
      visitorCopy.onTick(50, 0, visitor);
    }
    const a = ownerCopy._state().entity.kitty;
    const b = visitorCopy._state().entity.kitty;
    assert.ok(Math.abs(a.x - b.x) < 1, `${a.x} vs ${b.x}`);
    assert.equal(a.clip, b.clip);
  });

  it('the owner names it with no Animal Kinship V; the site keeps it and the visitor reads it again', async () => {
    assert.ok(!owner.learnedSkills.includes('animalkinship_5'));
    const verbs = ownerCopy.verbsFor(ownerCopy._state().entity.target, owner);
    assert.deepEqual(verbs.map((v) => v.id), ['pet', 'name', 'skin']);
    assert.equal(await ownerCopy._name(owner, 'Biscuit the 2nd!'), true);
    assert.deepEqual(site.cats.get(OWNER), { name: 'Biscuit the 2nd!' });
    assert.equal(ownerCopy._state().entity.target.label, 'A Heli Kitty Named Biscuit the 2nd!');
    assert.ok(owner.client.sent.includes(PET_CAT_NAME_WORD));
    await settle();
    assert.equal(visitorCopy._state().entity.kitty.name, 'Biscuit the 2nd!');
    assert.equal(visitorCopy._state().entity.target.label, 'A Heli Kitty Named Biscuit the 2nd!');
    // And again, any time.
    assert.equal(await ownerCopy._name(owner, 'Mochi'), true);
    await settle();
    assert.equal(visitorCopy._state().entity.kitty.name, 'Mochi');
    assert.deepEqual(ownerCopy.verbsFor(ownerCopy._state().entity.target, owner).map((v) => v.id), ['pet', 'rename', 'skin']);
  });

  it('the owner flips to Tigger coat live and visitors re-fetch and see Tigger too; visitors cannot flip coat', async () => {
    const ot = ownerCopy._state().entity.target;
    const vt = visitorCopy._state().entity.target;
    assert.equal(ownerCopy._state().entity.skin, '');
    assert.equal(visitorCopy._state().entity.skin, '');
    // Visitor cannot run skin verb
    const skinsBefore = site.skins.length;
    visitorCopy.runVerb(vt, 'skin', visitor);
    assert.equal(site.skins.length, skinsBefore);
    assert.equal(visitorCopy._state().lastAction, 'refused:skin');
    // Owner flips to Tigger
    assert.equal(await ownerCopy._skin(owner, 'tigger'), true);
    assert.equal(ownerCopy._state().entity.skin, 'tigger');
    assert.equal(ownerCopy.verbsFor(ot, owner).find((v) => v.id === 'skin').label, 'classic coat');
    await settle();
    assert.equal(visitorCopy._state().entity.skin, 'tigger');
    // Flip back via runVerb toggle
    ownerCopy.runVerb(ot, 'skin', owner);
    await settle();
    assert.equal(ownerCopy._state().entity.skin, '');
    assert.equal(visitorCopy._state().entity.skin, '');
  });

  it('a visitor never names it, Animal Kinship V or not: Rename greyed out, and refused if run', () => {
    const t = visitorCopy._state().entity.target;
    const rename = visitorCopy.verbsFor(t, visitor).find((v) => v.id === 'rename');
    assert.equal(rename.enabled, false);
    const before = site.names.length;
    visitorCopy.runVerb(t, 'rename', visitor);
    visitorCopy.runVerb(t, 'name', visitor);
    assert.equal(site.names.length, before, 'nothing asked of the site');
    assert.deepEqual(visitor.toasts.slice(-2), [PET_CAT_TEXT.notYours, PET_CAT_TEXT.notYours]);
    assert.equal(visitorCopy._state().lastAction, 'refused:name');
  });

  it('a visitor pets it as a Heli Kitty, and the owner\'s copy curls up too', () => {
    const t = visitorCopy._state().entity.target;
    const pc = { ...visitor.pc };
    const xBefore = visitorCopy._state().entity.kitty.x;
    visitorCopy.runVerb(t, 'pet', visitor);
    assert.equal(visitor.pc.energy, pc.energy - KITTY_PET.energy);
    assert.ok(visitor.pc.mood > pc.mood);
    assert.ok(visitor.client.sent.includes(PET_CAT_WORD));
    visitorCopy.onTick(16, 0, visitor);
    ownerCopy.onTick(16, 0, owner);
    assert.equal(visitorCopy._state().entity.kitty.state, 'sleepStart');
    assert.equal(ownerCopy._state().entity.kitty.state, 'sleepStart');
    assert.equal(ownerCopy._state().lastAction, 'pet:seen');
    assert.match(visitor.data.petCat, /^visit:Mochi:sleep/);
    // Advancing through the full 2.81 s sleep resumes smoothly from the same spot (no catch-up jump) on both screens.
    for (let i = 0; i < 65; i += 1) {
      clock += 50;
      visitorCopy.onTick(50, 0, visitor);
      ownerCopy.onTick(50, 0, owner);
    }
    const vAfter = visitorCopy._state().entity.kitty;
    const oAfter = ownerCopy._state().entity.kitty;
    assert.ok(vAfter.state !== 'sleep' && vAfter.state !== 'sleepStart', `woke up: ${vAfter.state}`);
    assert.ok(Math.abs(vAfter.x - xBefore) < 35, `no wake-up jump after sleep: ${xBefore} -> ${vAfter.x}`);
    assert.ok(Math.abs(vAfter.x - oAfter.x) < 1, `stays synced between owner and visitor: ${vAfter.x} vs ${oAfter.x}`);
  });

  it('comes back after a reload with its name (the site kept it)', async () => {
    await enter(ownerCopy, owner);
    assert.equal(ownerCopy._state().entity.kitty.name, 'Mochi');
    assert.match(owner.data.petCat, /^own:Mochi:/);
  });

  it('taken away in the console, the next look draws none', async () => {
    site.cats.delete(OWNER);
    await enter(visitorCopy, visitor);
    assert.equal(visitorCopy._state().entity, null);
  });
});

// —— The site: who keeps one, the console's give and take away, naming, what visitors see ——
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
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
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const sitePetCat = SITE_DIR && existsSync(join(SITE_DIR, 'src/PetCat.php'));
const skipDb = skipWithoutSite
  || (!sitePetCat && 'the site has no src/PetCat.php (its kitty1206-site branch)')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the site decides (src/PetCat.php), on a throwaway database', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(import.meta.dirname, 'fixtures/pet-cat/pet-cat.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_petcat_[0-9a-f]{8}$/);
    assert.equal(r.dropped, true);
  });

  it('staff gate: the console gives one to the team; a player is refused (409) and nothing is stored', () => {
    assert.deepEqual(r.before, { 7: null, 9: null });
    assert.deepEqual(r.setting, { 0: null, 7: false, 8: false, 9: null });
    assert.equal(r.give.petCat, true);
    assert.deepEqual(r.kept, [7, 8], 'an administrator and a character of their login');
    assert.deepEqual({ refused: r.player.refused, error: r.player.error, status: r.player.status }, { refused: true, error: 'groddle_admin_not_staff', status: 409 });
    assert.equal(r.playerRows, 0);
    assert.equal(r.nobody.status, 404);
    assert.deepEqual(r.settingAfter, { 7: true, 9: null });
  });

  it('staff gate through the API: only an administrator may give one (403 for a player, 401 signed out)', () => {
    assert.deepEqual(r.policy.set, { method: 'Post', pattern: '/groddle/v1/admin/players/{id:\\d+}/pet-cat', access: 'Cap', caps: ['manage_options'] });
    assert.deepEqual(r.gate, { 0: 'signed out (401)', 7: 'allowed', 8: 'rest_forbidden (403)', 9: 'rest_forbidden (403)' });
    assert.equal(r.policy.show.access, 'SignedIn');
    assert.equal(r.policy.name.access, 'SignedIn');
    assert.equal(r.policy.name.pattern, '/groddle/v1/pet-cat/name', 'no owner id to name: always the caller\'s own cat');
  });

  it('a forged row for a player shows nothing to anyone and cannot be named', () => {
    assert.deepEqual(r.forged.kept, []);
    assert.equal(r.forged.of, null);
    assert.equal(r.forged.view, null);
    assert.equal(r.forged.rename.status, 404);
    assert.equal(r.playerNames.error, 'groddle_pet_cat_none');
  });

  it('one per staff member: giving again keeps the one cat and its name', () => {
    assert.deepEqual(r.oneEach, { rows: 1, cat: { name: 'Biscuit' } });
  });

  it('the owner names and renames it, cleaned as sanitizeKittyName; nothing left is refused and keeps the old name', () => {
    assert.deepEqual(r.named, { name: 'Mr. Whiskers!! the 3rd' });
    assert.equal(r.long.name.length, 32);
    assert.deepEqual(r.renamed, { name: 'Biscuit' });
    assert.equal(r.empty.status, 422);
    assert.deepEqual(r.afterEmpty, { name: 'Biscuit' });
    const inputs = ['Tom & Jerry', '  spaced  ', 'x'.repeat(40), 'Café Noir', 'a<b>c', 'El Jalapeño', '¡Hola, Señor Piña!', '¿Qué tal?', 'Mr. O\u2019Malley', '¡!?', 42, null];
    assert.deepEqual(r.sanitize, inputs.map((v) => sanitizeKittyName(v)), 'the site cleans as the game does');
  });

  it('persists: read back on a fresh connection', () => {
    assert.deepEqual(r.reloaded, { name: 'Biscuit' });
  });

  it('visitors see the name through the word filter, the owner as given', () => {
    assert.equal(r.filterHas, true);
    assert.deepEqual(r.ownerView, { name: 'shit kitty' });
    assert.deepEqual(r.visitorView, { name: r.filtered });
    assert.notEqual(r.visitorView.name, r.ownerView.name);
    assert.equal(r.noCatView, null);
  });

  it('taken away: gone, and each change in the console\'s record', () => {
    assert.deepEqual(r.afterTake, { of: null, rows: 0, setting: false });
    assert.deepEqual(r.actions.map((a) => [a.kind, a.player, a.detail.keep]), [['petcat', 7, true], ['petcat', 8, true], ['petcat', 7, true], ['petcat', 8, false]]);
  });
});

describe('the site\'s wiring (source)', { skip: skipWithoutSite || (!sitePetCat && 'the site has no src/PetCat.php') }, () => {
  const src = (f) => readFileSync(sitePath(f), 'utf8');
  it('PetCat is registered and the console rows carry it', () => {
    assert.match(src('src/Extension.php'), /new PetCat\(\$minn\)/);
    assert.match(src('src/AdminConsole.php'), /'petCat' => isset\(\$team\[\$id\]\) \? isset\(\$cats\[\$id\]\) : null/);
  });

  it('the console offers it only on an administrator\'s row', async () => {
    const page = globalThis.document;
    delete globalThis.document;
    const mod = await import(join(SITE_DIR, 'console/console.js')).finally(() => {
      globalThis.document = page;
    });
    const ids = (p, o) => mod.menuFor(p, o).map((i) => i.id);
    assert.ok(!ids({ id: 9, petCat: null }, { me: 1 }).includes('petcat'));
    assert.ok(!ids({ id: 9 }, { me: 1 }).includes('petcat'));
    assert.equal(mod.menuFor({ id: 1, name: 'Zz Admin', admin: true, petCat: false }, { me: 1 }).find((i) => i.id === 'petcat').label, 'Give me a pet cat');
    assert.equal(mod.menuFor({ id: 1, name: 'Zz Admin', admin: true, petCat: true }, { me: 1 }).find((i) => i.id === 'petcat').label, 'Take away my pet cat');
    assert.equal(mod.menuFor({ id: 2, name: 'Zz Two', admin: true, petCat: false }, { me: 1 }).find((i) => i.id === 'petcat').label, 'Give Zz Two a pet cat');
    assert.equal(mod.logWords({ kind: 'petcat', player: { id: 2, name: 'Zz Two' }, detail: { keep: false }, delivery: 'stored' }), "took away Zz Two's pet cat");
  });
});
