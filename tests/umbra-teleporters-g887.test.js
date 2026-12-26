/**
 * G887 (left open: "Umbra's archived teleporter has no target"; Austin 2026-12-13: wire Umbra's top
 * and bottom Collision-triggered Teleporters to Seeyam Far and Gimbap Bop as in Glitch).
 * LDOSHD9J6NT2HUJ.xml 5 (no_teleportation, kept), 523-538 (four teleporters), and its events
 * enter_from_bottom / enter_from_top: the Seeyam Far door lands you on the bottom floor, the Gimbap Bop
 * door on the top floor. The bottom box leads back to Seeyam Far, the top one to Gimbap Bop, each in
 * front of the door that leads in (js/collision-teleporters.js). Checked both ways: in by each door,
 * reach the box, out to the floor by that door, and in again.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { UMBRA_TSID, SEEYAM_FAR_TSID, GIMBAP_BOP_TSID, collisionTeleportersOn, TELEPORTER_CENSUS } from '../public/js/collision-teleporters.js?v=bc9c3d63';
import { hiddenFloorsFeature, walkInTeleportersOn, mapShowsTeleporter } from '../public/js/features/hidden-floors-feature.js?v=07c8fe28';
import { exitCuesOn, inTeleporter } from '../public/js/hidden-floors.js?v=934688a5';
import { WORLD_LABEL_FLAG } from '../public/js/world-text.js?v=965e337a';
import { reachStreet, streetBuff } from '../public/js/builder/reach-graph.js?v=a8a58c8f';
import { resolveGround } from '../public/js/street-model.js?v=4ded635c';
import { buildReachGraph } from '../public/js/builder/reach-graph.js?v=a8a58c8f';

const pub = join(import.meta.dirname, '..', 'public');
const street = (tsid) => JSON.parse(readFileSync(join(pub, 'assets/streets', `${tsid}.json`), 'utf8'));
const umbra = street(UMBRA_TSID);
const NEW_JUMP = 0.7105;

/** The door in a neighbour that leads into Umbra, and where it lands you (Umbra screen space). */
function doorIn(tsid) {
  const s = street(tsid);
  const door = s.doors.find((d) => d.connect?.street === UMBRA_TSID);
  return { s, door, arrive: door.connect.arrive };
}
/** A row's box as a door target, for the reach graph. */
const boxDoor = (row) => ({ id: row.id, x: row.box.x, y: row.box.y, w: row.box.w, h: row.box.h, connect: { label: row.label } });
const floorUnder = (s, x, y) => {
  const { world } = buildReachGraph(s, {});
  return resolveGround(world.col(x), x, y - 20, 0, 40);
};

describe('G887: Umbra\'s teleporters lead to Seeyam Far and Gimbap Bop', () => {
  const rows = collisionTeleportersOn(UMBRA_TSID);
  const bottom = rows.find((r) => r.to === SEEYAM_FAR_TSID);
  const top = rows.find((r) => r.to === GIMBAP_BOP_TSID);

  it('two boxes, run with the walk-in teleporters; the census says so; no map shortcut (no_teleportation)', () => {
    assert.ok(bottom && top);
    const ids = walkInTeleportersOn(UMBRA_TSID).map((r) => r.id);
    assert.ok(ids.includes(bottom.id) && ids.includes(top.id));
    assert.equal(TELEPORTER_CENSUS.find((r) => r.tsid === UMBRA_TSID).state, 'here');
    for (const r of [bottom, top]) assert.equal(mapShowsTeleporter(umbra, r), false, r.id);
  });

  for (const [name, tsid, pick] of [['Seeyam Far', SEEYAM_FAR_TSID, () => bottom], ['Gimbap Bop', GIMBAP_BOP_TSID, () => top]]) {
    it(`${name}: its door lands you by the box that leads back, not in it`, () => {
      const row = pick();
      const { arrive } = doorIn(tsid);
      assert.ok(!inTeleporter(row, arrive.x, arrive.y), 'the landing is clear of the box');
      assert.ok(Math.abs(arrive.y - row.box.y) <= 2, 'the box stands on the floor the door lands you on');
      assert.ok(Math.abs(arrive.x - row.box.x) < 400, 'and near the landing');
      // #1490: box is tucked flush against the right wall (w: 50, >= 165 px right of spawn) so a
      // quick right tap never accidentally ejects the player and wastes their key.
      const leftEdge = row.box.x - row.box.w / 2;
      assert.equal(row.box.w, 50, 'tightened flush-wall width');
      assert.ok(leftEdge - arrive.x >= 165, `${name}: ${leftEdge - arrive.x} px clear of spawn`);
      assert.equal(inTeleporter(row, arrive.x + 120, arrive.y), false, `${name}: tapping 120 px right stays inside Umbra`);
      assert.equal(inTeleporter(row, row.box.x + row.box.w / 2 - 24, arrive.y), true, `${name}: walking into the right wall triggers exit`);
      const r = reachStreet({ ...umbra, doors: [boxDoor(row)] }, [{ x: arrive.x, y: arrive.y - 20, from: name }], {});
      assert.equal(r.targets.find((t) => t.id === row.id).reachedFrom[0], true, 'walked to from the landing');
    });

    it(`${name}: the box puts you on the floor in front of the door into Umbra`, () => {
      const row = pick();
      const { s, door } = doorIn(tsid);
      assert.equal(row.arrive.x, door.x);
      const ground = floorUnder(s, row.arrive.x, row.arrive.y);
      assert.ok(ground && Math.abs(ground.y - row.arrive.y) <= 4, `${name}: stands on a floor (${ground?.y})`);
    });
  }

  it('back from Penumbra (its return ledge), a new character still gets to a way out', () => {
    const r = reachStreet({ ...umbra, doors: [boxDoor(bottom), boxDoor(top)] }, [{ x: 300, y: 120, from: 'Penumbra' }], {
      buff: { ...streetBuff(umbra).buff, jump: (streetBuff(umbra).buff.jump ?? 1) * NEW_JUMP },
    });
    assert.ok(r.targets.some((t) => (t.id === bottom.id || t.id === top.id) && t.reachedFrom[0]));
  });

  it('#1490: draws subtle unfiltered EXIT cues as world labels at both far-right Umbra walls', () => {
    const cues = exitCuesOn(UMBRA_TSID);
    assert.equal(cues.length, 2);
    for (const c of cues) assert.match(c.text, /^EXIT/);

    class FakeContainer {
      constructor() { this.children = []; this.parent = null; this.destroyed = false; }
      addChild(ch) { ch.parent = this; this.children.push(ch); return ch; }
      addChildAt(ch, i) { ch.parent = this; this.children.splice(i, 0, ch); return ch; }
      removeChild(ch) { const i = this.children.indexOf(ch); if (i >= 0) this.children.splice(i, 1); ch.parent = null; }
      getChildIndex(ch) { return this.children.indexOf(ch); }
      destroy() { this.destroyed = true; }
    }
    class FakeText extends FakeContainer {
      constructor(opts) { super(); this.text = opts.text; this.style = opts.style; this.anchor = { set() {} }; }
    }
    const world = new FakeContainer();
    const entityLayer = new FakeContainer();
    world.addChild(entityLayer);
    const engine = {
      PIXI: { Container: FakeContainer, Text: FakeText },
      entityLayer,
      player: { x: 1574, y: 330 },
      setData() {},
      param: () => null,
      transientInstance: () => false,
      homeContext: () => ({}),
    };
    try {
      hiddenFloorsFeature.onStreetEnter(umbra, engine);
      const cueHost = world.children.find((c) => c.label === 'hidden-floors-exit-cues');
      assert.ok(cueHost, 'unfiltered exit cue container added to world');
      assert.ok(world.getChildIndex(cueHost) < world.getChildIndex(entityLayer), 'placed outside entityLayer filter');
      assert.equal(cueHost.children.length, 2);
      for (const node of cueHost.children) {
        assert.equal(node[WORLD_LABEL_FLAG], true, 'flagged as worldLabel for Camera Mode Snaps');
      }
    } finally {
      hiddenFloorsFeature.onStreetClear();
    }
  });
});
