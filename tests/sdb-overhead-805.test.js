/**
 * Report #805: a Storage Display Box hung on the wall straight over the avatar, above a glass wall
 * Shelf, said "Could not get close enough :(" on a click unless the player jumped; the same box
 * clicked from the far end of the room opened. The Shelf's standing line (#772, home-decor.js
 * furniturePlatforms) ran between the avatar's body and the box, and the remake's floor test
 * (js/reach.js behindFloor, game.js behindFloorFromPlayer) refused it. Glitch had no floor test and
 * skipped proximity at home (main.js doVerb 2958, 2969; the box's verbs are all disable_proximity),
 * so a room's furniture lines and a house's porches and branches (#790) are `reachOpen` now, as the
 * room's ceiling and attic floor already were (#762).
 * Run: node --test tests/sdb-overhead-805.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

const { INTERIOR, createHomeDecorState, placeFurniture, furniturePlatforms, furnitureSize } = await import('../public/js/home-decor.js?v=7f966b84');
const { avatarHitBox, behindFloor, floorBetween } = await import('../public/js/reach.js?v=4a16bf56');
const { avatarHeadReach } = await import('../public/js/street-model.js?v=a9a05f9d');
const { walkOverGoals, verbRange } = await import('../public/js/walk-over.js?v=277ab977');
const { HOUSE_STYLES, houseLines } = await import('../public/js/home-house.js?v=8d831cfc');

const FLOOR = INTERIOR.floorY;

function room() {
  const st = createHomeDecorState({ storage: { furniture_shelf: 1, bag_furniture_sdb: 1 } });
  // The picture: a glass wall shelf ~145 px over the floor, the box hung over it.
  const shelf = placeFurniture(st, {}, 'furniture_shelf', { x: 800, y: FLOOR - 150 }).item;
  const sdb = placeFurniture(st, {}, 'bag_furniture_sdb', { x: 800, y: FLOOR - 215 }).item;
  const lines = [{ id: 'home-floor', x1: 0, y1: FLOOR, x2: 2000, y2: FLOOR, pc_perm: -1 }, ...furniturePlatforms(st, 0)];
  const { w, h } = furnitureSize(sdb.classTsid, sdb.upgradeId);
  const box = { left: sdb.x - w / 2, right: sdb.x + w / 2, top: sdb.y - h, bottom: sdb.y };
  return { st, shelf, sdb, lines, box, w };
}

/** game.js behindFloorFromPlayer with the avatar's feet at (x, feet). */
function blockedFrom(lines, box, at, x, feet) {
  const body = { x, y: feet - avatarHeadReach(1).reach / 2 };
  return behindFloor(lines, body, box, at, { feetY: feet, hitBox: avatarHitBox(x, feet, 1) });
}

describe('#805: furniture never stands between a player and a thing at home', () => {
  it('the scene is the picture: the shelf line runs between the floor and the box', () => {
    const { shelf, sdb, lines, box } = room();
    const line = lines.find((l) => l.furnitureId === shelf.id);
    assert.ok(line, 'the wall shelf adds a line');
    assert.ok(line.y1 > box.bottom && line.y1 < FLOOR - 56, `shelf ${line.y1}, box bottom ${box.bottom}`);
    assert.ok(line.x1 < sdb.x && line.x2 > sdb.x);
  });

  it('Glitch: every Storage Display Box verb is disable_proximity', () => {
    for (const v of ['deposit', 'remove', 'flip', 'upgrade']) assert.equal(verbRange('bag_furniture_sdb', v, { atHome: true }), null, v);
  });

  it('standing straight under it, the click opens the box, as from the far end of the room', () => {
    const { sdb, lines, box, w } = room();
    const at = { x: sdb.x, y: sdb.y };
    const blocked = (x) => blockedFrom(lines, box, at, x, FLOOR);
    const refused = (x) => blocked(x) && walkOverGoals({ targetX: sdb.x, targetW: w, fromX: x, range: 300 }).every((gx) => blocked(gx));
    assert.equal(refused(800), false, 'a click from under the box says "Could not get close enough :("');
    assert.equal(refused(80), false);
    assert.equal(refused(1500), false);
  });

  it('every furniture line is reachOpen, and the floor test passes through it both ways', () => {
    const { lines } = room();
    const furniture = lines.filter((l) => l.furnitureId);
    assert.ok(furniture.length);
    for (const l of furniture) assert.equal(l.reachOpen, true, l.id);
    // Standing on the shelf, a stack on the floor under it is in reach too.
    const shelfLine = furniture[0];
    assert.equal(floorBetween(lines, 800, shelfLine.y1 - 60, 800, FLOOR - 10), null);
  });

  it('a house\'s porches, steps and branches on the home street are reachOpen (#790 lines)', () => {
    const G = 870;
    for (const chassis of Object.keys(HOUSE_STYLES)) {
      for (const facingRight of [true, false]) {
        for (const l of houseLines({ chassis, facingRight }, 1000, G)) assert.equal(l.reachOpen, true, `${chassis} ${l.id}`);
      }
    }
    // The Firebog House: a mailbox stack on the ground under its porch, the avatar on the branch over it.
    const lines = [{ id: 'home-ground', x1: 0, y1: G, x2: 3000, y2: G, pc_perm: -1 }, ...houseLines({ chassis: 'firebog', facingRight: false }, 1000, G)];
    const raised = lines.filter((l) => l.id !== 'home-ground');
    assert.ok(raised.length >= 3, 'the Firebog House adds its step, porch and branches');
    const top = raised.reduce((a, b) => (Math.min(b.y1, b.y2) < Math.min(a.y1, a.y2) ? b : a));
    const x = Math.round((top.x1 + top.x2) / 2);
    const feet = Math.min(top.y1, top.y2);
    const box = { left: x - 20, right: x + 20, top: G - 40, bottom: G };
    assert.equal(blockedFrom(lines, box, { x, y: G }, x, feet), false);
  });

  it('a line not marked reachOpen still blocks (the remake\'s street floor test is unchanged)', () => {
    const { sdb, lines, box } = room();
    const plain = lines.map(({ reachOpen, ...l }) => l);
    assert.equal(blockedFrom(plain, box, { x: sdb.x, y: sdb.y }, 800, FLOOR), true);
  });
});
