/**
 * R64 (#1280, Austin 2026-12-13 "fix every feature-owned pick up"): a feature that owns its target
 * answers verbsFor, so the plain stacks' room check (bags-feature decorateVerbs pickupRoom) never ran
 * for it, and its Pick up put the thing in the pack with no room (the magic rock took it). Every
 * feature's Pick up now goes through js/pickup-room.js: the menu row greyed "Your inventory is full!"
 * when not one of the stack fits (takeable.js 48, pc.isBagFull), the pick up refusing "Your bag is
 * full!" with PACK_FULL (takeable_pickup 76-79), a part that fits taken and the rest left down (84-93).
 *
 * 1. The scan: every pick up verb in public/js (a label "pick up", or a text constant with those words)
 *    is built through packPickupVerb / packPickupRow / packPickupFull, and its file (or the feature of
 *    a pure module, js/x.js -> js/features/x-feature.js) refuses through packPickupRefused; or it is
 *    one of the few Glitch itself let through (EXEMPT, each with its source).
 * 2. The helper: stacking, bags, no_bag, what comes with it.
 * 3. Three features end to end: Naraka's ledge drinks, the practice streets' items (a part that fits),
 *    placed machines (the folded stand checks, a loose part does not, as Glitch).
 * Run: node --test tests/r64-feature-pickup-room.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const JS = join(ROOT, 'public/js');

const { PACK_COPY, roomFor } = await import('../public/js/pack-slots.js?v=faee49b7');
const { packPickupFull, packPickupRefused, packPickupRoom, packPickupRow, packPickupVerb } = await import('../public/js/pickup-room.js?v=1acc430c');
const { countItem } = await import('../public/js/inventory.js?v=f2b875a0');

/**
 * The pick ups that skip the room check, as Glitch did. `at`: file and a piece of the site's line.
 * menu / action: which half it skips.
 */
const EXEMPT = [
  {
    file: 'public/js/features/cat-fetch-feature.js',
    at: 'LINES.pickBall',
    why: 'the giant cat\'s Tennis Ball is carried over your head, never in the pack',
    menu: true,
    action: true,
  },
  {
    file: 'public/js/yard-fixtures-mp.js',
    at: 'export const STICK_PICKUP',
    why: 'someone else\'s Magic Stick on a visit: always off, "belongs to somebody else" (magic_pig_stick.js verbs.pickup 137-158)',
    menu: true,
    action: true,
  },
  {
    file: 'public/js/features/homes-feature.js',
    at: "'data-home-action': 'pickup'",
    why: 'furniture goes to furniture storage, never a pack slot (main.js 7129 furniture_get_bag().addItemStack)',
    menu: true,
    action: true,
  },
  {
    file: 'public/js/features/homes-feature.js',
    at: "'data-home-stack': 'pickup'",
    why: 'Decoration Mode\'s stack runs the plain stacks\' pick up (engine.pickUpDroppedStack), which refuses with no room',
    menu: false,
    action: true,
  },
  {
    file: 'public/js/features/homes-feature.js',
    at: "'data-home-thing': 'pickup'",
    why: 'a placed thing\'s Pick up in Decorate runs the thing\'s own pickUp, which refuses through packPickupRefused (garden-gnome-feature.js pickUp, giant-icons-feature.js pickUpView; #1538)',
    menu: true,
    action: true,
  },
  {
    file: 'public/js/home-machines.js',
    at: "if (m.loose) return [verbRow('machine_part_pickup'",
    why: 'a loose machine part: machine_base verbs.pickup asks no isBagFull and gives the part by createItemFromSource (fuelmaker.js 351-440, 894-934)',
    menu: true,
    action: true,
  },
];

function jsFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name !== 'vendor') jsFiles(p, out);
    } else if (name.endsWith('.js')) out.push(p);
  }
  return out;
}

const PICK = /^pick up$/i;

/** Every pick up verb site: { file, line, text } (file relative to the repo). */
function pickupSites() {
  const files = [...jsFiles(JS), join(ROOT, 'public/game.js')];
  const texts = new Map(files.map((f) => [f, readFileSync(f, 'utf8')]));
  // Text constants that hold the words: `pickupVerb: 'pick up'` (a key) or `const PICK = 'Pick up'`.
  const keys = new Set();
  const names = new Set();
  for (const [file, text] of texts) {
    // A community map's own things: held in your hand on that map, one at a time, never in the pack (js/map-routines.js).
    if (file.endsWith('/js/map-routines.js')) continue;
    for (const m of text.matchAll(/\b(\w+):\s*(['"`])([^'"`\n]*)\2/g)) {
      // label: is the site itself; verb: is a count chooser's button word, not a menu row.
      if (m[1] !== 'label' && m[1] !== 'verb' && PICK.test(m[3])) keys.add(m[1]);
    }
    for (const m of text.matchAll(/\bconst\s+(\w+)\s*=\s*(['"`])([^'"`\n]*)\2/g)) if (PICK.test(m[3])) names.add(m[1]);
  }
  const byKey = keys.size ? new RegExp(`\\.(${[...keys].join('|')})\\b`) : null;
  const byName = names.size ? new RegExp(`\\blabel:\\s*(${[...names].join('|')})\\b`) : null;
  const sites = [];
  for (const [f, text] of texts) {
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      if (/^\s*(\*|\/\/)/.test(line)) return;
      const hit = /\blabel:\s*(['"`])pick up\1/i.test(line) || byKey?.test(line) || byName?.test(line);
      if (hit) sites.push({ file: relative(ROOT, f), line: i + 1, text: line, before: lines.slice(Math.max(0, i - 8), i + 1).join('\n') });
    });
  }
  return { sites, texts, keys, names };
}

/** The file that runs a pure module's verbs: js/x.js -> js/features/x-feature.js. */
function featureOf(file) {
  const m = /^public\/js\/([\w-]+)\.js$/.exec(file);
  return m ? `public/js/features/${m[1]}-feature.js` : null;
}

describe('R64 every feature-owned pick up goes through the room check', () => {
  const { sites } = pickupSites();
  const exemptOf = (s) => EXEMPT.find((e) => e.file === s.file && s.text.includes(e.at));

  it('finds the pick ups (the scan still sees them)', () => {
    const files = new Set(sites.map((s) => s.file));
    for (const f of [
      'public/js/features/craftybot-feature.js',
      'public/js/features/animal-husbandry-feature.js',
      'public/js/features/giant-icons-feature.js',
      'public/js/features/tower-rooms-feature.js',
      'public/js/features/seasons-feature.js',
      'public/js/features/naraka-drinks-feature.js',
      'public/js/features/newxp-feature.js',
      'public/js/features/street-furniture-feature.js',
      'public/js/features/garden-gnome-feature.js',
      'public/js/features/funpickle-feature.js',
      'public/js/quest-rooms/esquibeth.js',
      'public/js/yard-fixtures-mp.js',
      'public/js/home-machines.js',
      'public/js/home-street-mp.js',
      'public/js/features/gazette-feature.js',
    ]) assert.ok(files.has(f), `no pick up found in ${f}`);
    assert.ok(sites.length >= 25, `${sites.length} sites`);
  });

  it('each menu row is built through packPickupVerb / packPickupRow / packPickupFull', () => {
    const bad = sites.filter((s) => !exemptOf(s)?.menu && !/packPickup(Verb|Row|Full)\(/.test(s.before));
    assert.deepEqual(bad.map((s) => `${s.file}:${s.line} ${s.text.trim().slice(0, 100)}`), []);
  });

  it('each pick up refuses through packPickupRefused (its file, or the feature that runs a pure module)', () => {
    const missing = [];
    for (const s of sites) {
      if (exemptOf(s)?.action) continue;
      const own = readFileSync(join(ROOT, s.file), 'utf8');
      const feature = featureOf(s.file);
      const theirs = feature && existsSync(join(ROOT, feature)) ? readFileSync(join(ROOT, feature), 'utf8') : '';
      if (!/packPickupRefused\(/.test(own) && !/packPickupRefused\(/.test(theirs)) missing.push(`${s.file}:${s.line}`);
    }
    assert.deepEqual(missing, []);
  });

  it('every exemption still names a site (none left over)', () => {
    for (const e of EXEMPT) assert.ok(sites.some((s) => s.file === e.file && s.text.includes(e.at)), `${e.file}: ${e.at}`);
  });
});

/** A pack whose 16 top-level slots each hold a stack of something else (no bags). */
function fullPack(except = []) {
  const fill = ['cherry', 'apple', 'plain_bubble', 'pinch_of_salt', 'grain', 'meat', 'milk_butterfly', 'egg_plain', 'pig_bait', 'barnacle', 'beer', 'potato', 'corn', 'carrot', 'onion', 'rice', 'tomato', 'garlic'];
  const inv = {};
  for (const [cls, n] of except) inv[cls] = n;
  for (const c of fill) {
    if (roomFor(inv, null, 'spicy_grog', 1) === 0 && roomFor(inv, null, 'conch', 1) === 0) break;
    inv[c] = 1;
  }
  return inv;
}

function fakeEngine(inv, extra = {}) {
  const log = [];
  return {
    inv,
    log,
    data: {},
    player: { x: 0, y: 0 },
    streetTsid: '',
    playSound: (k) => log.push(`sound:${k}`),
    toast: (t) => log.push(`toast:${t}`),
    pushActivity: (t) => log.push(`activity:${typeof t === 'string' ? t : t?.base || ''}`),
    setData(k, v) {
      this.data[k] = String(v);
    },
    floatText() {},
    refreshPack() {},
    save() {},
    unregister() {},
    ...extra,
  };
}

describe('R64 the helper (js/pickup-room.js)', () => {
  it('a full pack greys the row with Glitch\'s line and the pick up refuses with "Your bag is full!"', () => {
    const engine = fakeEngine(fullPack());
    assert.equal(packPickupFull(engine, 'spicy_grog'), PACK_COPY.pickupDisabled);
    assert.equal(PACK_COPY.pickupDisabled, 'Your inventory is full!');
    const row = packPickupVerb(engine, 'spicy_grog', { id: 'pickup', label: 'pick up', enabled: true, reason: '' });
    assert.deepEqual([row.enabled, row.reason], [false, 'Your inventory is full!']);
    assert.equal(packPickupRefused(engine, 'spicy_grog'), true);
    assert.deepEqual(engine.log, ['sound:PACK_FULL', 'toast:Your bag is full!', 'activity:Your bag is full!']);
  });

  it('a stack that tops up one already held needs no free slot', () => {
    const inv = fullPack([['spicy_grog', 1]]);
    assert.equal(roomFor(inv, null, 'pinch_of_salt', 1) >= 0, true);
    const engine = fakeEngine(inv);
    assert.equal(packPickupFull(engine, 'spicy_grog'), '');
    assert.equal(packPickupVerb(engine, 'spicy_grog', { id: 'pickup', enabled: true }).enabled, true);
    assert.equal(packPickupRefused(engine, 'spicy_grog'), false);
    // Room for what the held stack has left under its stackmax, no more (a part that fits).
    assert.equal(packPickupRoom(engine, { cls: 'spicy_grog', count: 500 }), roomFor(inv, null, 'spicy_grog', 500));
    assert.ok(packPickupRoom(engine, { cls: 'spicy_grog', count: 500 }) < 500);
  });

  it('a bag with room takes it; a no_bag class needs a top-level slot (the Crafty Bot, #1280 / #1654)', () => {
    const bags = { bag_bigger_pink: 8, bag_bigger_blue: 7, bag_toolbox_red: 1, cherry: 5, pick: 1 };
    const engine = fakeEngine(bags);
    assert.equal(packPickupFull(engine, 'spicy_grog'), '');
    assert.equal(packPickupFull(engine, 'npc_crafty_bot'), "That can't go inside a bag. Free a slot in your main pack bar.");
  });

  it('asks the bags feature first (packRoom, with its prefs), and a trial pack goes as { inv }', () => {
    const asked = [];
    const engine = fakeEngine({}, { query: (hook, cls, n, on) => (asked.push([hook, cls, n, Object.keys(on)]), hook === 'packRoom' ? 0 : null) });
    assert.equal(packPickupFull(engine, 'cherry'), 'Your inventory is full!');
    assert.deepEqual(asked[0].slice(0, 3), ['packRoom', 'cherry', 1]);
  });

  it('what comes with it must fit too (a Note Pole with its note)', () => {
    // One slot free: the pole fits, the pole and its note do not.
    const inv = fullPack();
    delete inv[Object.keys(inv).pop()];
    const engine = fakeEngine(inv);
    assert.equal(packPickupFull(engine, { cls: 'note_pole' }), '');
    assert.equal(packPickupFull(engine, { cls: 'note_pole', extra: [{ cls: 'note', count: 1 }] }), 'Your inventory is full!');
  });

  it('a row its feature already refuses keeps its own reason (canPickup comes first)', () => {
    const engine = fakeEngine(fullPack());
    const own = { id: 'pickup', enabled: false, reason: 'All gone.' };
    assert.equal(packPickupVerb(engine, 'spicy_grog', own), own);
    assert.equal(packPickupRow('Your inventory is full!', own), own);
    assert.equal(packPickupRow('', { id: 'pickup', enabled: true }).enabled, true);
  });
});

describe('R64 the features', () => {
  it("Naraka's ledge drinks: greyed and left on the ledge with a full pack, taken with room", async () => {
    const { narakaDrinksFeature, NARAKA_DRINK_CLASS } = await import('../public/js/features/naraka-drinks-feature.js?fresh=r64');
    narakaDrinksFeature.restore({ trip: 1, inNaraka: true, taken: {} });
    const drink = { classId: NARAKA_DRINK_CLASS, narakaDrink: 'panka-surazu-grog', drinkClass: 'spicy_grog', drinkPoint: { x: 0, y: 0 } };
    const engine = fakeEngine(fullPack());
    const [row] = narakaDrinksFeature.verbsFor(drink, engine);
    assert.deepEqual([row.id, row.enabled, row.reason], ['pickup', false, 'Your inventory is full!']);
    narakaDrinksFeature.runVerb(drink, 'pickup', engine);
    assert.equal(countItem(engine.inv, 'spicy_grog'), 0, 'not in the pack (nor on the rock)');
    assert.ok(engine.log.includes('toast:Your bag is full!'));
    assert.equal(engine.data.narakaDrinkLast, 'full:panka-surazu-grog');

    const roomy = fakeEngine({});
    assert.equal(narakaDrinksFeature.verbsFor(drink, roomy)[0].enabled, true);
    narakaDrinksFeature.runVerb(drink, 'pickup', roomy);
    assert.equal(countItem(roomy.inv, 'spicy_grog'), 1);
  });

  it('the practice streets: greyed when full, and a part that fits is taken, the rest left down', async () => {
    const { takePickup, pickupVerbs } = await import('../public/js/quest-rooms/practice-kit.js?v=43f2cd87');
    const ctxFor = (engine, count) => {
      const row = { id: 'p1', classTsid: 'spicy_grog', count };
      const target = { practicePickup: 'p1', label: count > 1 ? `Spicy Grog ×${count}` : 'Spicy Grog' };
      return {
        engine,
        data: { pickups: { p1: { row, target, spr: null, taken: false } } },
        give: (cls, n) => { engine.inv[cls] = (engine.inv[cls] || 0) + n; },
        unregister() {},
        sound() {},
        activity: (t) => engine.log.push(`activity:${t}`),
        target,
      };
    };
    const full = fakeEngine(fullPack());
    const c1 = ctxFor(full, 1);
    assert.deepEqual(pickupVerbs(c1, c1.target).map((v) => [v.enabled, v.reason]), [[false, 'Your inventory is full!']]);
    assert.equal(takePickup(c1, 'p1'), false);
    assert.equal(c1.data.pickups.p1.taken, false, 'still there');
    assert.equal(countItem(full.inv, 'spicy_grog'), 0);

    // One Spicy Grog held, the pack otherwise full: the stack tops it up to its stackmax.
    const part = fakeEngine(fullPack([['spicy_grog', 1]]));
    const room = roomFor(part.inv, null, 'spicy_grog', 100);
    assert.ok(room > 0 && room < 100, `room ${room}`);
    const c2 = ctxFor(part, 100);
    assert.equal(pickupVerbs(c2, c2.target)[0].enabled, true);
    assert.equal(takePickup(c2, 'p1'), true);
    assert.equal(countItem(part.inv, 'spicy_grog'), 1 + room);
    assert.equal(c2.data.pickups.p1.taken, false, 'the rest stays down');
    assert.equal(c2.data.pickups.p1.row.count, 100 - room);
    assert.equal(c2.target.label, `Spicy Grog ×${100 - room}`);
    assert.equal(roomFor(part.inv, null, 'spicy_grog', 1), 0, 'nothing went to the rock');
  });

  it('placed machines: the machine and the folded stand check the pack, a loose part does not (as Glitch)', async () => {
    const { placedMachineVerbs, standPickupClass } = await import('../public/js/home-machines.js?v=846d81bb');
    const engine = fakeEngine(fullPack());
    const packFull = (cls) => packPickupFull(engine, cls);
    const ctx = { me: 'you', mayTake: true, learned: ['engineering_1'], energy: 100, packFull, now: 0 };
    const machine = { id: 'm1', classTsid: 'fuelmaker', step: 4, loose: false, fuel: 0, job: null, contents: {}, waiting: [], music: false, place: 'street' };
    const take = placedMachineVerbs(machine, ctx).find((v) => v.id === 'machine_pickup');
    assert.deepEqual([take?.enabled, take?.reason], [false, 'Your inventory is full!']);
    const roomy = placedMachineVerbs(machine, { ...ctx, packFull: (cls) => packPickupFull(fakeEngine({}), cls) }).find((v) => v.id === 'machine_pickup');
    assert.equal(roomy.enabled, true);

    const stand = { ...machine, classTsid: 'machine_stand', step: 0 };
    assert.equal(standPickupClass(stand), 'machine_stand');
    const standRow = placedMachineVerbs(stand, ctx).find((v) => v.id === 'machine_part_pickup');
    assert.deepEqual([standRow?.enabled, standRow?.reason], [false, 'Your inventory is full!']);

    const loose = { ...machine, loose: true };
    assert.equal(standPickupClass(loose), '');
    const part = placedMachineVerbs(loose, ctx).find((v) => v.id === 'machine_part_pickup');
    assert.equal(part?.enabled, true, 'fuelmaker.js verbs.pickup: no isBagFull');
  });
});
