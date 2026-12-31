/**
 * Lane roofkeep (chat, 2026-12-14: "I changed my house ... to the Alakol house and everything on my roof fell
 * off"; adding a floor makes roof things "smash into each other"). Each home street rebuild, every Customize try
 * included, settled the save's stacks onto the new house's lines (settleHomeStreetSave), and settling only moves a
 * stack down: a stack on the old roof fell to the ground under a higher roof, a floating one stayed in the air,
 * indoors a roof stack fell into the attic under a higher roof top, and a floor going on left the old top floor's
 * roof and attic stacks to fall onto its floor at the same x, piled up. Solo (and an owner's locked stacks) they
 * were rewritten for good, a cancelled Customize included.
 *
 * Glitch: a style change was a furniture upgrade; include/furniture.js applyUpgrade 15-80 took every item whose
 * closest line below was one of the old style's plats and set it on the new style's top line at the same x. Now
 * (js/house-carry.js) each stack on the old house's lines goes onto the new house's line at the same x (set onto
 * its nearest end when the new roof is narrower, falling only when the new house has no line that holds it), the
 * same indoors (roof to roof, attic to attic), and a floor going on takes the old top floor's roof and attic stacks
 * up to the new top floor (Glitch's moved nothing: its floors were one location, the new floor built round them).
 * A Customize try moves nothing (the stacks are drawn on the house tried); only the house kept does.
 *
 * Run: node --test tests/roofkeep-house-carry.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { createHomeState, homeHouseTry, setHomeHouse } from '../public/js/homes.js?v=0bc59550';
import { houseLines, lotHouse } from '../public/js/home-house.js?v=2bd26d01';
import { roomPieces } from '../public/js/home-wallpaper.js?v=95782d61';
import { settleStackY } from '../public/js/walk-surface.js?v=76abded5';
import { homeStreetLayout, createCultivationState } from '../public/js/home-cultivation.js?v=152cf9d0';
import { carryStacks, topLineAt } from '../public/js/house-carry.js?v=df563c90';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { Display, fakePixi } from './fake-scene.js';
import { FakeEl } from './social-fake-dom.js';

class PageEl extends FakeEl {
  appendChild(k) { this.append(k); return k; }
  getContext() { return new Proxy({}, { get: () => () => {} }); }
  set innerHTML(html) {
    this.replaceChildren();
    const stack = [this];
    for (const m of String(html).matchAll(/<(\/?)([a-z0-9]+)([^>]*)>|([^<]+)/gi)) {
      if (m[4] != null) { if (m[4].trim()) stack.at(-1).append(m[4].trim()); continue; }
      if (m[1]) { stack.pop(); continue; }
      const node = new PageEl(m[2]);
      for (const a of m[3].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) node.setAttribute(a[1], a[2] ?? '');
      stack.at(-1).append(node);
      stack.push(node);
    }
  }
}
class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeSprite extends Display { constructor(texture) { super(); this.texture = texture; this.visible = true; } }
class FakeText extends Display { constructor(o = {}) { super(); this.text = o.text; this.width = String(o.text || '').length * 8; this.anchor = { set() {} }; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeSprite, Text: FakeText, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

const saved = {};
for (const k of ['document', 'window', 'PIXI']) saved[k] = globalThis[k];
const hadImage = 'Image' in globalThis;
const doc = {
  baseURI: 'https://groddle.localhost/play/',
  createElement: (t) => new PageEl(t),
  createTextNode: (t) => ({ textContent: String(t) }),
  head: new PageEl('head'),
  body: new PageEl('body'),
  documentElement: new PageEl('html'),
  getElementById: (id) => doc.body.all().find((n) => n.id === id) || null,
  querySelector: (sel) => doc.body.querySelector(sel),
  addEventListener() {},
};
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
globalThis.document = doc;
const homes = await import('../public/js/features/homes-feature.js?v=c92ad94e');
const { closeHousePicker } = await import('../public/js/ui/house-picker.js?v=ad3ed900');
globalThis.window = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }) };
after(() => {
  closeHousePicker();
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
  if (!hadImage) delete globalThis.Image;
});

const G = 870;
const LAYOUT = homeStreetLayout(createCultivationState());
const house = (chassis) => ({ chassis, config: {}, facingRight: false });
const lines = (h) => houseLines(h, LAYOUT.houseX, G);
const holds = (h) => lines(h).filter((l) => l.item_perm === -1);
const mid = (l) => ({ x: Math.round((l.x1 + l.x2) / 2), y: Math.round((l.y1 + l.y2) / 2) });
const top = (h) => holds(h).reduce((a, l) => (Math.min(l.y1, l.y2) < Math.min(a.y1, a.y2) ? l : a));
const onAny = (h, s) => holds(h).some((l) => { const y = l.y1 + ((s.x - l.x1) / (l.x2 - l.x1)) * (l.y2 - l.y1); return s.x >= Math.min(l.x1, l.x2) - 1 && s.x <= Math.max(l.x1, l.x2) + 1 && Math.abs(y - s.y) <= 1; });

describe('the home street: a house style kept carries what lay on the old house', () => {
  it('Creepy House to House of Whimsy and back: the stacks stay on the house (before: all fell to the ground)', () => {
    for (const [a, b] of [['creepy', 'whimsy'], ['whimsy', 'creepy'], ['frog', 'firebog'], ['firebog', 'frog'], ['shipwreck', 'bone']]) {
      const from = house(a);
      const to = house(b);
      const rows = holds(from).map((l, i) => ({ id: `s${i}`, classTsid: 'apple', count: 1, ...mid(l) }));
      // As it was: a style change settled them onto the new lines (settleStackY), only ever down.
      const fell = rows.filter((r) => settleStackY([{ id: 'g', x1: 0, y1: G, x2: LAYOUT.width, y2: G }, ...lines(to)], r.x, r.y) === G);
      const moves = homes.carryHomeStreetRows(rows, from, to, LAYOUT);
      assert.equal(moves.length, rows.length, `${a} -> ${b}: every stack on the house is carried`);
      for (const m of moves) assert.ok(onAny(to, m), `${a} -> ${b}: ${m.row.id} (${m.x}, ${m.y}) lies on the ${b} house`);
      assert.ok(fell.length > 0, `${a} -> ${b}: the old settle dropped some to the ground (${fell.length})`);
    }
  });

  it('the top line at the same x, as applyUpgrade; past a narrower roof, onto its nearest end', () => {
    const whimsy = house('whimsy');
    const t = top(whimsy);
    const at = topLineAt(holds(whimsy), mid(t).x);
    assert.deepEqual(at.line, t, 'over the roof: the topmost line there');
    const creepy = holds(house('creepy'));
    const right = Math.max(...creepy.map((l) => Math.max(l.x1, l.x2)));
    const end = topLineAt(creepy, right + 200);
    assert.ok(end.x < right && end.x >= right - 12, `onto the roof's right end, just inside it (${end.x}, end ${right})`);
  });

  it('a house with no line that holds stacks (the Groddle Cottage): they fall to the ground, floating ones too', () => {
    const from = house('whimsy');
    const rows = [{ id: 'a', classTsid: 'apple', count: 1, ...mid(top(from)) }, { id: 'c', classTsid: 'npc_cubimal_chick', count: 1, x: mid(top(from)).x + 20, y: mid(top(from)).y - 40 }];
    const moves = homes.carryHomeStreetRows(rows, from, house('cottage'), LAYOUT);
    assert.deepEqual(moves.map((m) => m.y), [G, G]);
  });

  it('a stack on the ground, or on a piece, stays where it is', () => {
    const from = house('whimsy');
    const rows = [{ id: 'g', classTsid: 'apple', count: 1, x: 200, y: G }, { id: 'p', classTsid: 'apple', count: 1, on: 3, ...mid(top(from)) }];
    assert.deepEqual(homes.carryHomeStreetRows(rows, from, house('creepy'), LAYOUT), []);
  });

  it('an Alakol lot house roof on a home street holds stacks (so switching to it carries them); a Meadow lot house stays players only', () => {
    const alakol = lotHouse('door_asset_alakol_1', false);
    const meadow = lotHouse('door_asset_house_small_01', false);
    const from = house('creepy');
    const rows = holds(from).map((l, i) => ({ id: `s${i}`, classTsid: 'apple', count: 1, ...mid(l) }));
    const toAlakol = homes.carryHomeStreetRows(rows, from, alakol, LAYOUT);
    assert.equal(toAlakol.length, rows.length);
    for (const m of toAlakol) assert.ok(onAny(alakol, m), `carried onto Alakol roof (${m.x}, ${m.y})`);
    const toMeadow = homes.carryHomeStreetRows(rows, from, meadow, LAYOUT);
    assert.deepEqual(toMeadow.map((m) => m.y), rows.map(() => G));
  });
});

// The house indoors (the trace's two repros): X0 the room's x (the back yard's width), one floor of 7 segments.
const X0 = 600;
const FLOOR = 620;
const base = { layout: 'house', wallSegments: 7, wall: 'wall_tile_yellow', floor: 'floor_wood', ceiling: 'ceiling_wood', placed: [] };
const roomOf = (roof, above = null) => roomPieces(base, { floorY: FLOOR, leftOpen: true, roof, above });

describe('indoors: the roof top and the floors', () => {
  const upper = { ...base, placed: [] };
  const carry = (from, to, rows, keyRows = {}) => homes.carryHouseRows({
    from, to, x0: X0,
    rowsOf: (k) => (k === 'RH_HOME_INT' ? rows : keyRows[k] || []),
    decorOf: (i) => (i ? upper : base),
    keyOf: (i) => (i ? `RH_HOME_FLOOR_${i}` : 'RH_HOME_INT'),
  });

  it('a Quarter lot house (the attic\'s beam frame) to a Cottage and back: roof stacks stay on the roof (before: into the attic)', () => {
    const cottage = roomOf('cottage');
    const lot = roomOf(null);
    assert.ok(cottage.roofY < lot.roofY, `the Cottage's roof top stands higher (${cottage.roofY} over ${lot.roofY})`);
    const xs = [X0 + 200, X0 + 500, X0 + 800];
    const roofRows = (y) => xs.map((x, i) => ({ id: `r${i}`, streetTsid: 'RH_HOME_INT', classTsid: 'apple', count: 1, x, y }));
    const atticRow = { id: 'a', streetTsid: 'RH_HOME_INT', classTsid: 'apple', count: 1, x: X0 + 300, y: cottage.atticFloorY };
    const up = carry({ roof: null, floors: 1 }, { roof: 'cottage', floors: 1 }, [...roofRows(lot.roofY), atticRow]);
    assert.deepEqual(up.map((m) => [m.row.id, m.y]), xs.map((_, i) => [`r${i}`, cottage.roofY]), 'lot -> cottage: on the roof; the attic stack stays in the attic');
    assert.deepEqual(up.map((m) => m.key), up.map(() => 'RH_HOME_INT'));
    const down = carry({ roof: 'cottage', floors: 1 }, { roof: null, floors: 1 }, roofRows(cottage.roofY));
    assert.deepEqual(down.map((m) => m.y), xs.map(() => lot.roofY), 'cottage -> lot: on the roof');
    assert.deepEqual(carry({ roof: 'cottage', floors: 1 }, { roof: 'frog', floors: 1 }, roofRows(cottage.roofY)), [], 'the same roof height: nothing to move');
  });

  it('a floor goes on: the roof and attic stacks go up to the new top floor\'s attic, at the same room x (before: piled on the floor)', () => {
    const one = roomOf('cottage');
    const rows = [
      { id: 'r1', streetTsid: 'RH_HOME_INT', classTsid: 'apple', count: 1, x: X0 + 300, y: one.roofY },
      { id: 'r2', streetTsid: 'RH_HOME_INT', classTsid: 'apple', count: 1, x: X0 + 302, y: one.roofY },
      { id: 'a1', streetTsid: 'RH_HOME_INT', classTsid: 'apple', count: 1, x: X0 + 300, y: one.atticFloorY },
      { id: 'f1', streetTsid: 'RH_HOME_INT', classTsid: 'apple', count: 1, x: X0 + 300, y: FLOOR },
    ];
    // As it was: the ground floor keeps them and, roof and attic gone, they settle onto its floor.
    const two = homes.housePlatforms(roomOf('cottage', upper), X0, X0 + one.width);
    assert.deepEqual(rows.slice(0, 3).map((r) => settleStackY(two, r.x, r.y)), [FLOOR, FLOOR, FLOOR]);
    const moves = carry({ roof: 'cottage', floors: 1 }, { roof: 'cottage', floors: 2 }, rows);
    assert.deepEqual(moves.map((m) => m.row.id), ['r1', 'r2', 'a1'], 'the floor stack stays');
    assert.ok(moves.every((m) => m.key === 'RH_HOME_FLOOR_1'), 'to the new top floor');
    assert.deepEqual(moves.map((m) => m.x), [300, 302, 300], 'room x, less the back yard');
    assert.deepEqual(moves.map((m) => m.y), [one.atticFloorY, one.atticFloorY, one.atticFloorY], 'in its attic (an upper floor has no roof top)');
    // A third floor: the second floor's attic stacks go up to the third's.
    const third = carry({ roof: 'cottage', floors: 2 }, { roof: 'cottage', floors: 3 }, [], { RH_HOME_FLOOR_1: [{ id: 'u', streetTsid: 'RH_HOME_FLOOR_1', classTsid: 'apple', count: 1, x: 300, y: one.atticFloorY }] });
    assert.deepEqual(third.map((m) => [m.key, m.x, m.y]), [['RH_HOME_FLOOR_2', 300, one.atticFloorY]]);
  });

  it('I745 roofWalk: adding a 2nd or 3rd floor keeps roof-stored items on the new top floor roof instead of dropping into the attic', () => {
    const cottageHouse = house('cottage');
    const one = roomOf('cottage');
    const upperRoof = roomPieces(base, { floorY: FLOOR, leftOpen: false, above: null, roof: 'cottage', roofWalk: true });
    assert.equal(upperRoof.roofY, one.roofY, 'upper floor roofWalk stands at the same roofY');
    const rows = [
      { id: 'r1', streetTsid: 'RH_HOME_INT', classTsid: 'apple', count: 1, x: X0 + 300, y: one.roofY },
      { id: 'a1', streetTsid: 'RH_HOME_INT', classTsid: 'apple', count: 1, x: X0 + 350, y: one.atticFloorY },
      { id: 'f1', streetTsid: 'RH_HOME_INT', classTsid: 'apple', count: 1, x: X0 + 300, y: FLOOR },
    ];
    const to2 = carry({ house: cottageHouse, roof: 'cottage', floors: 1 }, { house: cottageHouse, roof: 'cottage', floors: 2 }, rows);
    assert.deepEqual(to2.map((m) => [m.row.id, m.key, m.x, m.y]), [
      ['r1', 'RH_HOME_FLOOR_1', 300, upperRoof.roofY],
      ['a1', 'RH_HOME_FLOOR_1', 350, upperRoof.atticFloorY],
    ], '1 -> 2 floors: roof stack stays on the 2nd floor roof, attic stack stays in the 2nd floor attic');

    const to3 = carry(
      { house: cottageHouse, roof: 'cottage', floors: 2 },
      { house: cottageHouse, roof: 'cottage', floors: 3 },
      [],
      {
        RH_HOME_FLOOR_1: [
          { id: 'r2', streetTsid: 'RH_HOME_FLOOR_1', classTsid: 'apple', count: 1, x: 300, y: upperRoof.roofY },
          { id: 'a2', streetTsid: 'RH_HOME_FLOOR_1', classTsid: 'apple', count: 1, x: 350, y: upperRoof.atticFloorY },
        ],
      },
    );
    assert.deepEqual(to3.map((m) => [m.row.id, m.key, m.x, m.y]), [
      ['r2', 'RH_HOME_FLOOR_2', 300, upperRoof.roofY],
      ['a2', 'RH_HOME_FLOOR_2', 350, upperRoof.atticFloorY],
    ], '2 -> 3 floors: 2nd floor roof stack carries onto the 3rd floor roof');
  });
});

// Customize: the owner's tries are drawn, only the house kept moves anything (lane roofkeep).
function fakeEngine(start, rows) {
  const home = createHomeState({ owned: true, style: 'meadow', house: start });
  const data = {};
  const engine = {
    home, data,
    mode: 'solo',
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    platforms: [],
    droppedItems: { version: 1, nextId: 100, streets: { RH_HOME_EXT: rows } },
    streetSlot: () => null,
    droppedItemsChanged() { engine.changed += 1; },
    changed: 0,
    setData: (k, v) => { data[k] = v; },
    param: () => null,
    save() { engine.saves += 1; },
    saves: 0,
    toast() {},
    pushActivity() {},
    playSound() {},
    trial: null,
    homeContext: () => {
      const h = engine.trial || home.house;
      return { inHome: true, owned: true, style: 'meadow', house: { ...h, config: { ...h.config } }, lotHouse: null };
    },
    setHomeHouse: (h) => setHomeHouse(home, h),
    tryHomeHouse: (h) => {
      const r = homeHouseTry(home, h);
      if (r.ok) engine.trial = r.house;
      return r;
    },
    endHomeHouseTry: ({ keep = true } = {}) => {
      const t = engine.trial;
      engine.trial = null;
      if (!keep || !t || JSON.stringify(t) === JSON.stringify(home.house)) return { ok: true, changed: false, house: home.house };
      const r = setHomeHouse(home, t);
      return { ...r, changed: r.ok };
    },
    refreshHomeScene: () => false,
    register: (t) => t,
    unregister() {},
    query: () => null,
  };
  return engine;
}
const picker = () => doc.body.querySelector('#house-picker');
const card = (id) => picker()?.querySelector(`[data-hp-style="${id}"]`) || null;
const button = (sel) => picker()?.querySelector(sel) || null;

describe('Customize: tries move nothing, Cancel leaves everything, the house kept carries', () => {
  const CREEPY = house('creepy');
  const stacksOn = (h) => holds(h).map((l, i) => ({ id: `world-item-${i + 1}`, streetTsid: 'RH_HOME_EXT', classTsid: 'apple', count: 1, ...mid(l) }));
  let engine;
  let rows;
  beforeEach(() => {
    closeHousePicker();
    rows = stacksOn(CREEPY);
    engine = fakeEngine(CREEPY, rows);
    homes.homesFeature.restore({}, engine);
    // The home street is built (game.js renderHomeScene): the stacks lie against the house as it stands.
    homes.layHomeStacks(engine);
  });
  const where = () => rows.map((r) => [r.x, r.y]);

  it('a try draws the stacks on the house tried and keeps them where they lie; the street\'s settle leaves them', () => {
    const before = where();
    assert.equal(homes.openHouseCustomize(engine, { away: { onChange() {} } }), true);
    card('whimsy').click();
    assert.equal(engine.homeContext().house.chassis, 'whimsy');
    // The street rebuilt for the try (renderHomeScene): its settle and the lay move nothing.
    assert.equal(homes.settleHomeStreetSave(engine, [{ id: 'home-ground', x1: 0, y1: G, x2: LAYOUT.width, y2: G }, ...lines(house('whimsy'))]), 0);
    assert.equal(homes.layHomeStacks(engine), 0);
    assert.deepEqual(where(), before, 'saved where they lay');
    // Drawn on the house tried (game.js spawnDroppedItemStack asks stackShownAt), when the street is on show.
    engine.streetTsid = 'RH_HOME_EXT';
    const shown = rows.map((r) => homes.homesFeature.stackShownAt(r, engine));
    assert.ok(shown.every((s) => s && onAny(house('whimsy'), s)), `drawn on the House of Whimsy: ${JSON.stringify(shown)}`);
    engine.streetTsid = 'RH_HOME_INT';
    assert.equal(homes.homesFeature.stackShownAt(rows[0], engine), null, 'not on the home street: drawn where it lies');
    closeHousePicker({ discard: true });
  });

  it('Cancel: nothing moved, nothing saved for the stacks', () => {
    const before = where();
    homes.openHouseCustomize(engine, { away: { onChange() {} } });
    card('whimsy').click();
    card('frog').click();
    button('[data-hp-cancel]').click();
    assert.equal(engine.home.house.chassis, 'creepy');
    assert.deepEqual(where(), before);
    assert.equal(engine.changed, 0);
  });

  it('Save changes: the stacks go onto the house kept, once; back again, they come back onto the first', () => {
    homes.openHouseCustomize(engine, { away: { onChange() {} } });
    card('frog').click();
    card('whimsy').click();
    button('[data-hp-save]').click();
    assert.equal(engine.home.house.chassis, 'whimsy');
    assert.ok(rows.every((r) => onAny(house('whimsy'), r)), `on the House of Whimsy: ${JSON.stringify(where())}`);
    assert.equal(engine.data.homeRoofCarried, String(rows.length));
    const kept = where();
    assert.equal(homes.layHomeStacks(engine), 0, 'carried once');
    assert.deepEqual(where(), kept);
    homes.openHouseCustomize(engine, { away: { onChange() {} } });
    card('creepy').click();
    button('[data-hp-save]').click();
    assert.ok(rows.every((r) => onAny(CREEPY, r)), `back on the Creepy House: ${JSON.stringify(where())}`);
  });
});

describe('a floor built (finishFloor -> layHomeStacks): the save\'s rows move to the new top floor', () => {
  it('roof and attic rows of the one-floor house go up to floor 1, the room\'s other rows stay', () => {
    const one = roomPieces(base, { floorY: FLOOR, leftOpen: true, roof: 'cottage' });
    const rows = [
      { id: 'world-item-1', streetTsid: 'RH_HOME_INT', classTsid: 'apple', count: 1, x: 900, y: one.roofY },
      { id: 'world-item-2', streetTsid: 'RH_HOME_INT', classTsid: 'apple', count: 1, x: 902, y: one.roofY },
      { id: 'world-item-3', streetTsid: 'RH_HOME_INT', classTsid: 'npc_cubimal_chick', count: 1, x: 1000, y: one.atticFloorY - 30 },
      { id: 'world-item-4', streetTsid: 'RH_HOME_INT', classTsid: 'apple', count: 1, x: 1000, y: FLOOR },
    ];
    const engine = fakeEngine(house('cottage'), []);
    engine.droppedItems.streets = { RH_HOME_INT: rows };
    homes.homesFeature.restore({ houseX: 600, roofLaid: { house: house('cottage'), roof: 'cottage', floors: 1 }, floors: { upper: [{ ...base }], links: [{ floor: 0, up: 1, down: 1, upX: 500, downX: 500 }] } }, engine);
    assert.equal(homes.layHomeStacks(engine), 3);
    const up = engine.droppedItems.streets.RH_HOME_FLOOR_1;
    assert.deepEqual(up.map((r) => [r.id, r.streetTsid, r.x, r.y]), [
      ['world-item-1', 'RH_HOME_FLOOR_1', 300, one.roofY],
      ['world-item-2', 'RH_HOME_FLOOR_1', 302, one.roofY],
      ['world-item-3', 'RH_HOME_FLOOR_1', 400, one.atticFloorY],
    ]);
    assert.deepEqual(engine.droppedItems.streets.RH_HOME_INT.map((r) => r.id), ['world-item-4'], 'the floor\'s own stack stays');
    assert.equal(homes.layHomeStacks(engine), 0, 'once');
  });
});

/** The database to make the throwaway one on (as tests/house-shift-g1327.test.js). */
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
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const siteDrop = join(SITE_DIR, 'src/LedgerDrop.php');
const skipDb = (!existsSync(siteDrop) && 'no site repo')
  || (!readFileSync(siteDrop, 'utf8').includes('function carryStacks') && 'a site repo from before lane roofkeep (no LedgerDrop::carryStacks)')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('online: the site carries the shared stacks on the owner\'s house at once, once (LedgerDrop::carryStacks)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/drops/ledger-drop-carry.php'), engineDir, SITE_DIR, 'run', db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('only a carry of the owner\'s home street or house, each stack once, up a floor of that house only', () => {
    assert.equal(r.call.street, 'HOUSE-7');
    assert.equal(r.call.moves.length, 4);
    assert.deepEqual(r.bad, { op: null, tower: null, public: null, homeUp: null, otherHouse: null, twice: null, none: null });
    assert.deepEqual(r.other, { status: 'refused', why: 'place' }, 'another player names her house');
    assert.deepEqual(r.afterOther, r.before);
  });

  it('a transaction that fails moves nothing and records nothing', () => {
    assert.deepEqual(r.afterFailed, r.before);
  });

  it('each stack still on the ground there goes up to the new top floor; a taken one, the floor\'s own and another house\'s stay', () => {
    assert.deepEqual(r.afterFirst, {
      ...r.before,
      'drop-00000000000000a1': ['HOUSE-7-1', 300, 153],
      'drop-00000000000000b2': ['HOUSE-7-1', 0, 153],
    });
    assert.deepEqual(r.first, { status: 'settled', carried: [{ id: 'drop-00000000000000a1', street: 'HOUSE-7-1', x: 300, y: 153 }, { id: 'drop-00000000000000b2', street: 'HOUSE-7-1', x: 0, y: 153 }] });
  });

  it('asked again (its answer lost): nothing moves twice, the same answer; the home street\'s roof too', () => {
    assert.deepEqual(r.retry, r.first);
    assert.deepEqual(r.afterRetry, r.afterFirst);
    assert.deepEqual(r.street, { status: 'settled', carried: [{ id: 'drop-00000000000000e5', street: 'HOME-7', x: 50, y: 520 }] });
    assert.equal(r.logged, 2);
  });
});

describe('online: the owner\'s game sends the shared stacks\' carry (drops-mp-feature, drops_carry.go)', () => {
  it('Save changes on the home street: the shared stacks on the old house are sent to the new one; laid once the server says so', () => {
    closeHousePicker();
    const CREEPY = house('creepy');
    const shared = holds(CREEPY).map((l, i) => ({ id: `drop-00000000000000a${i}`, classTsid: 'apple', count: 1, shared: true, ...mid(l) }));
    const engine = fakeEngine(CREEPY, []);
    engine.mode = 'multiplayer';
    engine.streetTsid = 'RH_HOME_EXT';
    const sent = [];
    let answer = null;
    engine.collect = (hook) => (hook === 'sharedDroppedStacks' ? shared : []);
    engine.query = (hook, ...args) => {
      if (hook === 'homeDropOrigin') return { owner: 7, room: 'street', floor: 0, houseX: LAYOUT.houseX, own: true };
      if (hook === 'carrySharedStacks') { sent.push(args[0]); answer = args[1]; return true; }
      return null;
    };
    homes.homesFeature.restore({}, engine);
    homes.layHomeStacks(engine);
    homes.openHouseCustomize(engine, { away: { onChange() {} } });
    card('whimsy').click();
    assert.equal(sent.length, 0, 'a try sends nothing');
    button('[data-hp-save]').click();
    assert.equal(sent.length, 1, 'one carry');
    assert.deepEqual(sent[0].map((m) => m.id), shared.map((s) => s.id));
    assert.ok(sent[0].every((m) => onAny(house('whimsy'), m) && m.to == null), JSON.stringify(sent[0]));
    assert.equal(homes.homesFeature.save(engine).roofShared.street.house.chassis, 'creepy', 'laid only once the server says so');
    answer(true);
    assert.equal(homes.homesFeature.save(engine).roofShared.street.house.chassis, 'whimsy');
  });
});
