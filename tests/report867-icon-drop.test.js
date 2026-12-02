/**
 * Report #867: Icons set down in the house by Drop (the pack Drop row, a drag to the floor, or
 * Decoration Mode) lay there as a plain ground stack: no Ruminate/Revere/Reflect, no bestowing,
 * and online on a house floor a shared stack anyone there could take.
 * Glitch: items/include/icon.js canDrop 14-16 returns {ok: 0}, so takeable_drop_conditions
 * (takeable.js 104-115) hides Drop: Place (icon.js 18-46) is the only way down, and canPickup 1-12
 * keeps a placed Icon in a POL to its owner. Here Drop is greyed with a "Use Place" hint, as the
 * Garden Gnome's is (garden-gnome-feature.js packDropBlockReason).
 * Run: node --test tests/report867-icon-drop.test.js   (fails on v0.88.0, 921afb19e2e)
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { HAS_SITE, sitePath, skipWithoutSite } from '../tools/repos.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
g.window = g;
g.self = g;
g.globalThis = g;
vm.createContext(g);
vm.runInContext(readFileSync(join(ROOT, 'public/vendor/pixi/pixi-8.23.0.min.js'), 'utf8'), g);
globalThis.PIXI = g.PIXI;
globalThis.Image = class {
  constructor() {
    this.naturalWidth = 40;
    this.naturalHeight = 30;
    this.width = 40;
    this.height = 30;
  }
};

const { giantIconsFeature, PLACE_TEXT } = await import('../public/js/features/giant-icons-feature.js?v=a540bcb9');
const { gardenGnomeFeature } = await import('../public/js/features/garden-gnome-feature.js?v=62d22b11');
const { ITEM_CATALOG } = await import('../public/js/inventory.js?v=3be7988a');
const { shareReason } = await import('../public/js/drops-mp.js?v=3a3a9e0b');
const { GIANT_ICON_DATA } = await import('../public/js/giant-icons-data.js?v=5026b09c');
const { placeGroundIcons, createIconState, ICON_ACTIONS, GROUND_ICON_GAP } = await import('../public/js/giant-icons.js?v=5b58d99d');
const { HOME_INTERIOR_TSID } = await import('../public/js/homes.js?v=c0d7f9fd');

const engine = { setData() {}, inv: {}, pc: {} };
giantIconsFeature._reset();
giantIconsFeature.init(engine);

const ICONS = Object.values(GIANT_ICON_DATA).map((d) => d.iconClass);

/** game.js packDropBlockReason: a feature's reason (or its own drop), else the quest-item / no_drop tags. */
function dropBlocked(cls) {
  for (const f of [giantIconsFeature, gardenGnomeFeature]) {
    const r = f.packDropBlockReason?.(cls, engine);
    if (r) return r;
    if (f.packOwnDrop?.(cls, engine)) return 'own drop';
  }
  const tags = ITEM_CATALOG[cls]?.tags || [];
  return tags.includes('quest-item') || tags.includes('no_drop') ? 'tag' : '';
}

describe('#867 Icons go down only by Place (icon.js canDrop {ok: 0})', () => {
  it('the Garden Gnome (the rule the home Icons copy) refuses Drop', () => {
    assert.ok(dropBlocked('npc_garden_gnome'));
  });

  it('all eleven Icons: the pack Drop row, a drag to the floor and Decoration Mode are refused with the Place hint', () => {
    assert.equal(ICONS.length, 11);
    for (const cls of ICONS) {
      assert.equal(dropBlocked(cls), PLACE_TEXT.useInstead, `${cls} can be dropped as a plain stack (game.js Drop row, dropPackItem, dropPackStackAt)`);
    }
    assert.equal(PLACE_TEXT.useInstead, 'Use Place to set the Icon down.');
  });

  it('nothing else is refused by the Icons (an Emblem still drops)', () => {
    assert.equal(giantIconsFeature.packDropBlockReason('emblem_lem'), null);
    assert.equal(giantIconsFeature.packDropBlockReason('cherry'), null);
  });

  it('an Icon never joins a house floor online as a stack anyone there may take (canPickup 1-12)', { skip: skipWithoutSite }, () => {
    const table = JSON.parse(readFileSync(sitePath('data/economy.json'), 'utf8'));
    for (const cls of ICONS) {
      // HOUSE_608_1: an upper house floor as the realtime server names it. '' = dropped for everyone.
      assert.notEqual(shareReason(cls, table, { street: 'HOUSE_608_1', ownHome: true }), '', cls);
      assert.notEqual(shareReason(cls, table, { street: 'HOME_608', ownHome: true }), '', cls);
    }
    // Other classes are as they were.
    assert.equal(shareReason('cherry', table, { street: 'HOUSE_608_1', ownHome: true }), '');
    assert.ok(HAS_SITE);
  });

  it('a ground stack of an Icon gets no Icon verbs (only Place-drawn views do), and stays the generic pickup', () => {
    const groundTarget = { classId: 'icon_lem', featureId: 'world-items' };
    assert.deepEqual(giantIconsFeature.verbsFor(groundTarget, engine), []);
  });
});

/** A fake engine standing on `streetTsid` with the save's own ground rows `rows` at drop key `key`. */
function placeEngine({ streetTsid, key = streetTsid, rows, inHome = false, room = null, mode = 'solo', shared = [], claims = [] }) {
  const ground = { version: 1, nextId: 9, streets: { [key]: rows } };
  const data = {};
  return {
    mode,
    streetTsid,
    dropTsid: key,
    droppedItems: ground,
    inv: {},
    pc: {},
    started: true,
    saved: 0,
    changed: 0,
    data,
    setData(k, v) { data[k] = v; },
    homeContext: () => ({ inHome, room }),
    transientInstance: () => false,
    droppedItemsChanged() { this.changed += 1; },
    save() { this.saved += 1; },
    collect: (hook) => (hook === 'sharedDroppedStacks' ? shared : []),
    query(hook, ...args) {
      if (hook === 'claimSharedStack') {
        claims.push(args.slice(0, 2));
        return { ok: true };
      }
      return null;
    },
  };
}

describe('#867 (Austin 2026-12-01): Icons already lying dropped become placed Icons where they lie', () => {
  it('placeGroundIcons: each Icon of a stack becomes a placed row at its spot; other stacks stay; idempotent', () => {
    const state = createIconState();
    const rows = [
      { id: 'w1', classTsid: 'icon_lem', count: 1, x: 300, y: 600 },
      { id: 'w2', classTsid: 'cherry', count: 4, x: 320, y: 600 },
      { id: 'w3', classTsid: 'icon_zille', count: 2, x: 500, y: 610 },
      { id: 'w4', classTsid: 'bag_generic', count: 1, x: 50, y: 600, contents: [{ classTsid: 'icon_mab', count: 1 }] },
    ];
    const made = placeGroundIcons(state, rows, 'home:house');
    assert.deepEqual(made.map((r) => [r.giant, r.x, r.y, r.actions]), [['lem', 300, 600, ICON_ACTIONS], ['zille', 500, 610, ICON_ACTIONS], ['zille', 500 + GROUND_ICON_GAP, 610, ICON_ACTIONS]]);
    assert.deepEqual(rows.map((r) => r.id), ['w2', 'w4'], 'the cherries and the bag (an Icon inside) stay on the ground');
    assert.equal(state.placed['home:house'].length, 3);
    assert.equal(new Set(state.placed['home:house'].map((r) => r.id)).size, 3);
    assert.deepEqual(placeGroundIcons(state, rows, 'home:house'), [], 'a second pass changes nothing');
  });

  it('in your own house (the report): the dropped Icon is placed on the room, with its verbs and an owner-only Pick up', () => {
    giantIconsFeature._reset();
    const e = placeEngine({ streetTsid: HOME_INTERIOR_TSID, key: HOME_INTERIOR_TSID, inHome: true, room: 'interior', rows: [{ id: 'w1', classTsid: 'icon_lem', count: 1, x: 640, y: 620 }] });
    const registered = [];
    Object.assign(e, { PIXI: g.PIXI, entityLayer: new g.PIXI.Container(), register: (t) => (registered.push(t), t), unregister() {}, level: 20 });
    giantIconsFeature.init(e);
    giantIconsFeature.onTick(16, 10_000, e);
    assert.equal(e.droppedItems.streets[HOME_INTERIOR_TSID], undefined, 'the stack left the ground');
    assert.ok(e.changed >= 1 && e.saved >= 1);
    const saved = giantIconsFeature.save();
    assert.deepEqual(saved.placed['home:house'].map((r) => [r.giant, r.x, r.y, r.actions]), [['lem', 640, 620, ICON_ACTIONS]]);
    assert.equal(e.data.iconPlaced, 'lem:20');
    // Drawn in the room as a placed Icon: Ruminate, Revere, Reflect (icon.js 52, 118, 183) and Pick up, yours.
    assert.equal(registered.length, 1);
    assert.equal(registered[0].iconId, saved.placed['home:house'][0].id);
    const verbs = giantIconsFeature.verbsFor(registered[0], e).map((r) => r.id);
    for (const id of ['ruminate', 'revere', 'reflect', 'pickup']) assert.ok(verbs.includes(id), `${id} in ${verbs}`);
    giantIconsFeature.onTick(16, 20_000, e);
    assert.equal(giantIconsFeature.save().placed['home:house'].length, 1, 'idempotent');
  });

  it('solo on a street: placed there too; online a public street keeps them (Place is refused there online)', () => {
    giantIconsFeature._reset();
    const solo = placeEngine({ streetTsid: 'GA5101HF7F429V', rows: [{ id: 'w1', classTsid: 'icon_alph', count: 1, x: 900, y: 400 }] });
    giantIconsFeature.init(solo);
    giantIconsFeature.onTick(16, 10_000, solo);
    assert.deepEqual(giantIconsFeature.save().placed.GA5101HF7F429V.map((r) => r.giant), ['alph']);
    giantIconsFeature._reset();
    const mp = placeEngine({ streetTsid: 'GA5101HF7F429V', mode: 'multiplayer', rows: [{ id: 'w1', classTsid: 'icon_alph', count: 1, x: 900, y: 400 }] });
    giantIconsFeature.init(mp);
    giantIconsFeature.onTick(16, 10_000, mp);
    assert.equal(mp.droppedItems.streets.GA5101HF7F429V.length, 1);
  });

  it('online at your own home: an Icon you dropped on the shared floor is claimed into your save (once); one another player dropped is left', () => {
    giantIconsFeature._reset();
    const was = globalThis.GRODDLE_MP_BOOT;
    globalThis.GRODDLE_MP_BOOT = { player: { id: 7 } };
    try {
      const claims = [];
      const shared = [
        { id: 'd-1', classTsid: 'icon_lem', count: 1, x: 410, y: 620, shared: true, by: { id: 7, name: 'Me' } },
        { id: 'd-2', classTsid: 'icon_mab', count: 1, x: 500, y: 620, shared: true, by: { id: 9, name: 'Visitor' } },
        { id: 'd-3', classTsid: 'cherry', count: 1, x: 520, y: 620, shared: true, by: { id: 7, name: 'Me' } },
      ];
      const e = placeEngine({ streetTsid: HOME_INTERIOR_TSID, inHome: true, room: 'interior', mode: 'multiplayer', rows: [], shared, claims });
      giantIconsFeature.init(e);
      giantIconsFeature.onTick(16, 10_000, e);
      giantIconsFeature.onTick(16, 12_000, e);
      assert.deepEqual(claims, [['d-1', { tsid: HOME_INTERIOR_TSID, x: 410, y: 620, on: null, into: null }]]);
      // The claim's answer sets it down as your own stack (drops-mp setDownClaim); the next pass places it.
      e.droppedItems.streets[HOME_INTERIOR_TSID] = [{ id: 'w5', classTsid: 'icon_lem', count: 1, x: 410, y: 620 }];
      giantIconsFeature.onTick(16, 14_000, e);
      assert.deepEqual(giantIconsFeature.save().placed['home:house'].map((r) => [r.giant, r.x]), [['lem', 410]]);
    } finally {
      globalThis.GRODDLE_MP_BOOT = was;
    }
  });
});

