/**
 * I1649 (Austin 2027-01-01): Pasha's Place Treehouses, 3100 block: a tall street, twelve treehouses, ten hung up three
 * climbing trees and two on the ground, laid out after a player's picture of Glitch's own Pasha's Quarter, 3100 block
 * (js/treehouse-tall.js).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { TREEHOUSE_BLOCKS, TREEHOUSE_PICKS, TREEHOUSE_STYLES, isSoonTreehouseBlock, treehouseWayThere } from '../public/js/treehouse.js?v=9294dde3';
import { isListed, treehouseListing } from '../public/js/treehouse-listing.js?v=34ac8358';
import { HANG_ART, PORCH_DOOR_FOOT, floorYAt, lotStyled, treehouseRoofLines } from '../public/js/treehouse-quarter.js?v=08ba91d0';
import { TALL_TREES } from '../public/js/treehouse-tall.js?v=9839778c';
import { NORMAL_BUFF, avatarGround, steerBody, stepAvatar } from '../public/js/avatar-step.js?v=69c3b8bb';

const root = join(import.meta.dirname, '..');
const street = (t) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${t}.json`), 'utf8'));
const S = street('GTRPP3100BLOCK1');
const BLOCK = TREEHOUSE_BLOCKS.find((b) => b.tsid === S.tsid);
const lots = S.treehouses.lots;
const up = lots.filter((l) => l.tall);
const line = (id) => S.platforms.find((p) => p.id === `plat_treehouse_${id}`);

describe('the 3100 block as the picture of Glitch\'s shows it', () => {
  it('twelve lots: ten up three trees, 3127 and 3179 on the ground; about 2000 by 2400', () => {
    assert.deepEqual(lots.map((l) => l.lot), [3127, 3134, 3146, 3147, 3148, 3149, 3162, 3163, 3166, 3175, 3177, 3179]);
    assert.deepEqual(lots.filter((l) => l.ground).map((l) => l.lot), [3127, 3179]);
    assert.equal(up.length, 10);
    assert.deepEqual(S.bounds, { l: -1000, r: 1000, t: -2400, b: 0 });
    assert.deepEqual([S.quarter.style, S.quarter.price, S.quarter.lots.length], ['treehouse', 2000, 12]);
  });

  it('a house hangs from the tree its branch grows from, its door over that branch', () => {
    for (const l of up) {
      const b = line(l.lot);
      assert.equal(b.y1, l.door.y, `${l.lot}: the branch is at the door's foot`);
      assert.ok(l.door.x > b.x1 + 20 && l.door.x < b.x2 - 20, `${l.lot}: the door is over the branch`);
      const tree = BLOCK.lots.find((x) => x.lot === l.lot).tree;
      assert.equal(l.trunkX, TALL_TREES[tree]);
      assert.ok(b.x1 <= l.trunkX && b.x2 >= l.trunkX, `${l.lot}: the branch reaches its trunk`);
    }
  });

  it('no two houses on one tree overlap, and every house is inside the street', () => {
    const box = (l) => ({ l: l.x - l.w / 2, r: l.x + l.w / 2, t: l.y - l.h, b: l.y });
    for (const l of lots) { const b = box(l); assert.ok(b.l > S.bounds.l - 60 && b.r < S.bounds.r + 60 && b.b < 60 && b.t > S.bounds.t - 200, `${l.lot}: ${JSON.stringify(b)}`); }
    const doors = lots.map((l) => l.door);
    for (let i = 0; i < doors.length; i += 1) for (let j = i + 1; j < doors.length; j += 1) assert.ok(Math.abs(doors[i].x - doors[j].x) > 180 || Math.abs(doors[i].y - doors[j].y) > 250, `${lots[i].lot} and ${lots[j].lot}: their doors apart`);
  });
});

describe('open to walk round, not for sale yet (Austin 2027-01-01)', () => {
  const js = (p) => readFileSync(join(root, 'public/js', p), 'utf8');
  it('the block and its street say `soon`, and it is the only treehouse block that does', () => {
    assert.equal(S.quarter.soon, true);
    assert.deepEqual(TREEHOUSE_BLOCKS.filter((b) => isSoonTreehouseBlock(b.tsid)).map((b) => b.tsid), [S.tsid]);
  });
  it('no listing offers one; the other blocks sell as before', () => {
    const L = treehouseListing({ day: 1 });
    for (const l of lots) assert.equal(isListed(L, S.tsid, l.lot), false, `${l.lot}`);
    assert.equal(L.listed.length, TREEHOUSE_BLOCKS.filter((b) => b.tsid !== S.tsid).flatMap((b) => b.lots).length);
  });
  it('a door there has no For Sale board and no Buy, even on a listing that names it, and a purchase is refused', () => {
    const f = js('features/treehouse-feature.js');
    assert.ok(f.includes('const sale = !who && !soon && isListed(L, street.tsid, l.lot);'));
    assert.ok(f.includes("if (isSoonTreehouseBlock(street.tsid)) return 'soon';"));
    assert.ok(f.includes('soon: TREEHOUSE_TEXT.soonLine,'));
  });
});

describe('getting there', () => {
  it('each tree is one ladder from the floor to past its highest branch, and every branch meets it', () => {
    assert.equal(S.ladders.length, 3);
    for (const [name, x] of Object.entries(TALL_TREES)) {
      const d = S.ladders.find((k) => k.id === `ladder_tall_${name}`);
      assert.equal(d.x, x);
      assert.equal(d.y, floorYAt(S.platforms.filter((p) => p.id.startsWith('plat_tall_floor')), x), `${name}: from the floor`);
      for (const p of S.platforms.filter((q) => q.id.startsWith('plat_treehouse_') && Math.min(q.x1, q.x2) <= x && Math.max(q.x1, q.x2) >= x)) assert.ok(d.y - d.h < p.y1 - 60, `${name}: climbs past ${p.id}`);
    }
  });

  it('a step off a trunk at each branch stands on it, and walking off its end lands on a line too', () => {
    const run = (body, dir, steer) => {
      const ground = (x, y, vy) => avatarGround(S.platforms, x, y, vy, { fallback: 0 });
      for (let i = 0; i < 300; i += 1) { steerBody(body, i < steer ? dir : 0, NORMAL_BUFF); stepAvatar(body, { platforms: S.platforms, worldW: S.bounds.r, worldL: S.bounds.l, ground }); }
      return body;
    };
    for (const l of up) {
      const y = l.door.y;
      const dir = l.trunkSide === 'right' ? -1 : 1;
      const on = run({ x: l.trunkX, y: y - 20, vx: 0, vy: 0, onGround: false }, dir, 12);
      assert.ok(on.onGround && Math.abs(on.y - y) <= 1, `${l.lot}: on its branch (${on.x}, ${on.y})`);
      const off = run({ x: l.door.x, y, vx: 0, vy: 0, onGround: true }, dir, 80);
      // (Between two trees whose branches nearly meet, 3163 and 3177, you walk across instead of falling.)
      assert.ok(off.onGround && off.y > y - 20 && off.y <= 0, `${l.lot}: down on something (${off.x}, ${off.y})`);
    }
  });

  it('the way there names the tree', () => {
    assert.match(treehouseWayThere(S.tsid, 3134), /up the left tree$/);
    assert.match(treehouseWayThere(S.tsid, 3166), /up the middle tree$/);
    assert.match(treehouseWayThere(S.tsid, 3179), /on the ground$/);
  });

  it('signposts: from Pasha\'s Place and the 1200 block to here, and back to both', () => {
    const arms = (s) => s.signposts.flatMap((p) => p.connects.map((c) => ({ ...c, tsid: `G${c.tsid.slice(1)}` })));
    for (const from of ['GLI2HVHUM4F16B0', 'GTRPP1200BLOCK1']) {
      const to = arms(street(from)).find((c) => c.tsid === S.tsid);
      assert.ok(to, `${from} leads here`);
      const x = to.arrive.x + S.bounds.l;
      assert.ok(Math.abs(to.arrive.y + S.bounds.t - floorYAt(S.platforms, x)) <= 25 || to.arrive.y + S.bounds.t > -60, `${from}: lands on the floor`);
    }
    assert.deepEqual(arms(S).map((c) => c.tsid), ['GTRPP1100BLOCK1', 'GTRPP1200BLOCK1', 'GLI2HVHUM4F16B0']);
  });
});

describe('another look', () => {
  it('each of the six hanging styles hangs from the same trunk with its door over the same branch, mirrored when its art hangs the other way', () => {
    for (const l of up) {
      const b = line(l.lot);
      for (const style of TREEHOUSE_PICKS) {
        const d = lotStyled(l, style);
        const art = HANG_ART[style];
        const at = (fx) => d.x + ((d.flip ? 1 - fx : fx) - 0.5) * d.w;
        assert.equal(d.sprite, TREEHOUSE_STYLES[style].sprite);
        assert.ok(Math.abs(at(art.trunkX) - l.trunkX) <= 28, `${l.lot} ${style}: its trunk at the tree`);
        assert.ok(at(art.doorX) > b.x1 && at(art.doorX) < b.x2, `${l.lot} ${style}: its door over the branch`);
        assert.ok(Math.abs(d.y - (1 - art.sill) * d.h - (l.door.y - PORCH_DOOR_FOOT)) <= 1, `${l.lot} ${style}: its sill`);
        assert.equal(Boolean(d.flip), (art.trunkX > 0.5 ? 'right' : 'left') !== l.trunkSide, `${l.lot} ${style}`);
      }
      assert.equal(lotStyled(l, 'gf09').sprite, lotStyled(l, '').sprite, 'a Ground style is no pick up a tree');
    }
  });

  it('a mirrored Plank Roof\'s line is under its own planks', () => {
    for (const l of up) {
      const d = lotStyled(l, 'gf02');
      const [roof] = treehouseRoofLines(d);
      const [a, b] = d.flip ? [1 - 0.885, 1 - 0.045] : [0.045, 0.885];
      assert.ok(Math.abs(roof.x1 - (d.x + (a - 0.5) * d.w)) <= 1 && Math.abs(roof.x2 - (d.x + (b - 0.5) * d.w)) <= 1, `${l.lot}`);
    }
  });
});
