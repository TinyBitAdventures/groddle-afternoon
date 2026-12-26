/**
 * #1554: Marylpole Mount Quarter's 1200 block, mailboxes "very weirdly placed". The name sign's mailbox
 * stood at its lot's foot (quarter-feature lotSign box.y = spot.y), not on the ground where it stands,
 * beside the house; the block's floor rolls (quarter.js quarterLots), so it floated or sank up to 20 px.
 * Now lotMailboxFootY follows the floor from the lot's foot to the mailbox's x (walkFloorAt, as #1273's
 * hall sign).
 *
 * Second part (Austin's pick 12-18: "One fixed spot per lot: always the same side and distance from its
 * own house"): lotMailboxAt squeezed each mailbox against the neighbour's house and flipped some to the
 * right, so two lots could share one gap, and it measured a For Sale picture at its full width but a
 * player's house at its real bounds. Now every lot's mailbox stands just inside its own lot's left
 * edge, the lot's own bounds whatever house it draws, its words reaching over its own lot.
 *
 * Run: node --test tests/report-1554-mailboxes.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { groundYAt } from '../public/js/quarter.js?v=16fc30c2';
import { HOUSE_STYLES, houseLot } from '../public/js/home-house.js?v=389e2c38';
import { LOT_HOUSE_DOORS } from '../public/js/lot-houses.js?v=7c8e1d0e';
import { LOT_MAILBOX, lotMailboxAt } from '../public/js/quarter-lot-look.js?v=1563b278';
import { platformsScreen } from '../public/js/street-model.js?v=4ded635c';
import { QUARTER_HOUSE_LINE_PREFIX, lotMailboxFootY } from '../public/js/features/quarter-feature.js?v=ee2665d1';

const root = join(import.meta.dirname, '..');
const streetsDir = join(root, 'public/assets/streets');
const read = (tsid) => JSON.parse(readFileSync(join(streetsDir, `${tsid}.json`), 'utf8'));

/** As quarter-feature draw(): footprints first, neighbours by x, then lotMailboxAt; each mailbox's foot as lotSign stands it. */
function mailboxes(street, platforms = platformsScreen(street)) {
  const B = street.bounds;
  const W = B.r - B.l;
  const e = street.quarter.lots.map((at) => {
    const spot = { ...at, x: at.x - B.l, y: at.y - B.t };
    const fp = { l: -spot.w / 2, r: spot.w / 2 };
    return { at, spot, abs: { l: spot.x + fp.l, r: spot.x + fp.r }, fp };
  }).sort((a, b) => a.spot.x - b.spot.x);
  return e.map((x, i) => {
    const m = lotMailboxAt(x.spot, x.fp, W, { left: e[i - 1]?.abs ?? null, right: e[i + 1]?.abs ?? null });
    return { lot: x.at.lot, spot: x.spot, m, foot: lotMailboxFootY(platforms, x.spot, m.x) };
  });
}

describe('#1554 quarter mailboxes stand on the ground', () => {
  it('on the 1200 block every mailbox foot is on the floor at its x (was up to 20 px off)', () => {
    const street = read('GQRMM1200BLOCK1');
    const B = street.bounds;
    const rows = mailboxes(street);
    assert.equal(rows.length, 10);
    // Before: the lot's foot, 1235 floated 19 px and 1245 sank 20 (at the old spots; 10 and 13 at the fixed spot).
    const before = rows.map((r) => Math.abs(r.spot.y - (groundYAt(street.platforms, r.m.x + B.l) - B.t)));
    assert.ok(Math.max(...before) >= 10, 'the block\'s floor rolls between a lot\'s foot and its mailbox');
    const off = rows.map((r) => [r.lot, r.foot - (groundYAt(street.platforms, r.m.x + B.l) - B.t)]).filter(([, d]) => Math.abs(d) > 2);
    assert.deepEqual(off, [], `mailbox foot minus floor (px; negative floats): ${JSON.stringify(off)}`);
  });

  it('on every house block', () => {
    let n = 0;
    for (const f of readdirSync(streetsDir).filter((x) => x.endsWith('.json'))) {
      const raw = readFileSync(join(streetsDir, f), 'utf8');
      if (!raw.includes('"quarter"')) continue;
      const street = JSON.parse(raw);
      const lots = street.quarter?.lots || [];
      // Apartment floors draw doors, not lots (draw: apartmentView).
      if (street.quarter?.style === 'apartment' || !lots.length || !lots.every((l) => Number.isFinite(l.w)) || !street.bounds) continue;
      const B = street.bounds;
      for (const r of mailboxes(street)) {
        const floor = groundYAt(street.platforms, r.m.x + B.l);
        if (floor == null) continue;
        n += 1;
        assert.ok(Math.abs(r.foot - (floor - B.t)) <= 2, `${f} lot ${r.lot}: foot ${r.foot}, floor ${floor - B.t}`);
      }
    }
    assert.ok(n >= 50, `mailboxes checked: ${n}`);
  });

  it('a claimed house\'s own lines are not the ground, and no floor keeps the lot\'s foot', () => {
    const street = read('GQRMM1200BLOCK1');
    const plats = platformsScreen(street);
    const [r] = mailboxes(street, plats);
    // A roof line right over the mailbox, as the lots' house lines join engine.platforms.
    const roof = { id: `${QUARTER_HOUSE_LINE_PREFIX}${r.lot}-roof`, x1: r.m.x - 50, y1: r.foot - 8, x2: r.m.x + 50, y2: r.foot - 8 };
    assert.equal(lotMailboxFootY([...plats, roof], r.spot, r.m.x), r.foot);
    assert.equal(lotMailboxFootY([], r.spot, r.m.x), r.spot.y);
    assert.equal(lotMailboxFootY(null, r.spot, r.m.x), r.spot.y);
  });
});

const BLOCKS = ['GQRMM1100BLOCK1', 'GQRMM1200BLOCK1', 'GQRME1100BLOCK1', 'GQRII1100BLOCK1', 'GQRII1200BLOCK1', 'GQRII1300BLOCK1'];
/** Every house a lot may draw: the lot's own (and turned round), every Glitch style either way. */
const LOOKS = [['plain', null], ['plain turned', null], ...Object.keys(HOUSE_STYLES).flatMap((id) => [false, true].map((f) => [`${id}${f ? ' facing right' : ''}`, houseLot(id, {}, f).bounds]))];
const overlaps = (a, b) => a[1] > b[0] && a[0] < b[1];

describe('#1554 one fixed spot per lot: the same side, the same gap', () => {
  it('every block, every house: the mailbox on the left, its outer edge the same distance from its own lot\'s edge, all of it inside its own lot', () => {
    const insets = new Set();
    let n = 0;
    for (const tsid of BLOCKS) {
      const street = read(tsid);
      const B = street.bounds;
      const W = B.r - B.l;
      const sorted = street.quarter.lots.map((at) => ({ ...at, x: at.x - B.l })).sort((a, b) => a.x - b.x);
      sorted.forEach((spot, i) => {
        const own = [spot.x - spot.w / 2, spot.x + spot.w / 2];
        const lotOf = (o) => (o ? [o.x - o.w / 2, o.x + o.w / 2] : null);
        for (const [look, hb] of LOOKS) {
          // The drawn house's footprint and the neighbours' as draw() measured them before.
          const fp = hb ? { l: hb.l, r: hb.r } : { l: -spot.w / 2, r: spot.w / 2 };
          const nb = { left: lotOf(sorted[i - 1]), right: lotOf(sorted[i + 1]) };
          const m = lotMailboxAt(spot, fp, W, nb);
          const where = `${tsid} ${spot.lot} (${look}): mailbox ${m.box}, words ${m.words}, lot ${own}`;
          assert.equal(m.side, 'left', where);
          insets.add(m.box[0] - own[0]);
          // Never in a neighbour's gap: the mailbox and its words stay on its own lot.
          assert.ok(m.box[0] >= own[0] && m.box[1] <= own[1], `${where}: the mailbox on its own lot`);
          assert.ok(m.words[0] >= own[0] && m.words[1] <= own[1], `${where}: the words over its own lot`);
          n += 1;
        }
      });
    }
    assert.deepEqual([...insets], [LOT_MAILBOX.inset], 'one distance from the lot\'s left edge, every lot and house');
    assert.ok(n > 500, `mailboxes checked: ${n}`);
  });

  it('every block: clear of every neighbour\'s house in any style, of its own door, and one mailbox to a gap', () => {
    for (const tsid of BLOCKS) {
      const street = read(tsid);
      const B = street.bounds;
      const sorted = street.quarter.lots.map((at) => ({ ...at, x: at.x - B.l })).sort((a, b) => a.x - b.x);
      const boxes = sorted.map((spot) => lotMailboxAt(spot));
      sorted.forEach((spot, i) => {
        const m = boxes[i];
        const span = [Math.min(m.box[0], m.words[0]), Math.max(m.box[1], m.words[1])];
        for (const o of [sorted[i - 1], sorted[i + 1]].filter(Boolean)) {
          for (const [look, hb] of LOOKS) {
            const house = hb ? [o.x + hb.l, o.x + hb.r] : [o.x - o.w / 2, o.x + o.w / 2];
            assert.ok(!overlaps(span, house), `${tsid} ${spot.lot}: mailbox and words ${span} clear of ${o.lot}'s house (${look}) ${house}`);
          }
        }
        // Clear of its own door (its middle as the lot's art has it, lot-houses.js LOT_HOUSE_DOORS): the
        // mailbox of the doorway (HOUSE_DOORWAY_MIN 100), the words over it of the door's own 60 px.
        const [dx] = LOT_HOUSE_DOORS[spot.sprite];
        const door = spot.x - spot.w / 2 + dx * spot.w;
        assert.ok(m.box[1] <= door - 50, `${tsid} ${spot.lot}: the mailbox ends ${m.box[1]}, left of its doorway (door ${door})`);
        assert.ok(m.words[1] <= door - 30, `${tsid} ${spot.lot}: the words end ${m.words[1]}, left of its door ${door}`);
        // Between two lots' houses stands at most one mailbox: the one of the lot on the gap's right.
        if (i > 0) {
          const gap = [sorted[i - 1].x + sorted[i - 1].w / 2, spot.x - spot.w / 2];
          assert.equal(boxes.filter((b) => overlaps(b.box, gap)).length, 0, `${tsid}: no mailbox in the gap ${gap}`);
        }
      });
    }
  });
});
