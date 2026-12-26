/**
 * Copies of the game's own streets in a community map (Austin 2026-12-23, js/street-changes.js, builder/zone.js
 * copyStreetOps): what differs from the real street is worked out from the copy alone, putting it on the real street
 * gives the copy back, and neighbours copied into one map are joined as they are in Ur.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyChanges, changeCount, changesLine, originalOf, streetChanges } from '../public/js/street-changes.js?v=13cfb06f';
import { copyStreetOps, forkStreet } from '../public/js/builder/zone.js?v=bb61c8d6';
import { applyOps } from '../public/js/builder/ops.js?v=df55daaf';
import { playerRefusal } from '../public/js/builder/player-mode.js?v=b69550ba';

const root = join(import.meta.dirname, '../public/assets');
const read = (f) => JSON.parse(readFileSync(join(root, f), 'utf8'));
const shipped = (t) => read(`streets/${t}.json`);
const catalog = new Map(read('content/deco-catalog.json').decos.map((d) => [d.name, d]));
const WEST = 'GM413RQ6LRG9N';
const FLIP = 'GM410QQ0CHARO';
const GUI = 'GM4109NI2R640';
const SHOP = 'GM4118MEHFDMM';

describe('what a copy changes', () => {
  const real = shipped(WEST);
  const copy = () => forkStreet(real, { zoneId: 'm1-aaaaaa', key: 'west', label: 'West Spice', tsid: 'GZ0000000000001', catalog }).draftStreet.street;

  it('a fork names its street, and as it comes it changes nothing', () => {
    assert.equal(originalOf(copy()), WEST);
    assert.equal(originalOf({ source: 'groddle-builder m1-aaaaaa' }), '');
    assert.equal(originalOf({ source: 'x (fork of LM413RQ6LRG9N)' }), WEST, 'either way of writing it');
    const c = streetChanges(real, copy());
    assert.equal(changeCount(c), 0);
    assert.equal(changesLine(c), 'Nothing changed yet.');
  });

  it('added, moved and taken away, and the real street with it on is the copy', () => {
    const s = copy();
    const mid = s.layers.find((l) => l.id === 'middleground');
    const gone = mid.decos.splice(3, 1)[0];
    mid.decos[0].x += 40;
    mid.decos.push({ id: 'd_900', sprite: 'gz_u1_stop', x: 0, y: -100, w: 70, h: 200, z: 50, r: 0 });
    s.platforms.push({ id: 'plat_99', x1: 0, x2: 100, y1: -400, y2: -400, pc_perm: -1, item_perm: -1 });
    s.creatures = [{ id: 'creature_1', name: 'Truck stop', sprite: 'gz_u1_x', x: 0, y: 0, w: 9, h: 9 }, { id: 'creature_2', sprite: 'gz_u1_y', x: 0, y: 0, w: 9, h: 9 }];
    s.signposts = [];
    const c = streetChanges(real, s);
    assert.equal(c.add.scenery.length, 1);
    assert.equal(c.move.scenery.length, 1);
    assert.equal(c.remove.scenery[0].sprite, gone.sprite);
    assert.deepEqual(c.left, { signposts: real.signposts.length, doors: 0 }, 'a sign out of the map is left out, not taken away');
    assert.equal(changesLine(c), 'New here: Truck stop, 1 piece of scenery, 1 line to stand on and 1 moving thing. 1 piece of scenery moved. 1 piece of scenery taken away. The rest is as it was.');
    const merged = applyChanges(real, c);
    assert.equal(merged.signposts.length, real.signposts.length, 'the real signs stay');
    const again = streetChanges(merged, s);
    delete again.add.creatures;
    assert.equal(changeCount(again), 0);
    assert.equal(merged.creatures.length, 2);
    const ids = merged.layers.flatMap((l) => l.decos.map((d) => d.id)).filter(Boolean);
    assert.equal(new Set(ids).size, ids.length);
  });
});

describe('neighbours copied into one map', () => {
  const zone = { format: 'groddle-zone/1', id: 'm1-aaaaaa', title: 'Trucks', rev: 1, hub: { id: '899', name: 'Trucks' }, streets: [], edits: [], assets: {} };
  const originals = new Map();
  const put = (t, n) => {
    const made = copyStreetOps(zone, shipped(t), { tsid: `GZ000000000000${n}`, catalog, originals });
    assert.equal(playerRefusal(made.ops, zone), '', 'a player may');
    applyOps(zone, made.ops);
    originals.set(t, shipped(t));
    return made;
  };
  const arms = (key) => zone.streets.find((s) => s.key === key).street.signposts.flatMap((p) => p.connects.map((c) => [p.x, c.label, c.tsid]));

  it('keep their names, and join both ways as the world has them', () => {
    assert.deepEqual(put(WEST, 1).joined, []);
    assert.deepEqual(arms('west-spice'), [], 'no way out of the map');
    assert.deepEqual(put(FLIP, 2).joined, ['West Spice']);
    assert.deepEqual(arms('west-spice'), [[2844, 'Flipside', 'GZ0000000000002']]);
    assert.deepEqual(arms('flipside'), [[3900, 'West Spice', 'GZ0000000000001']]);
    put(GUI, 3);
    assert.deepEqual(arms('flipside').map((a) => a[1]).sort(), ['Guillermo Gamera Way', 'West Spice']);
    const [x, label] = arms('guillermo-gamera-way')[0];
    assert.deepEqual([x, label], [1015, 'Flipside']);
    const west = zone.streets[0].street.signposts[0].connects[0];
    assert.deepEqual(west.arrive, shipped(WEST).signposts.flatMap((p) => p.connects).find((c) => c.label === 'Flipside').arrive, 'you arrive where the world puts you');
    assert.ok(zone.streets.every((s) => s.street.hubId === '899' && !s.street.doors));
  });

  it('a room goes through its door', () => {
    put(SHOP, 4);
    const room = zone.streets.at(-1).street;
    assert.equal(room.doors[0].connect.tsid, 'GZ0000000000003');
    assert.equal(changeCount(streetChanges(shipped(FLIP), zone.streets[1].street)), 0, 'joining is not a change');
  });
});
