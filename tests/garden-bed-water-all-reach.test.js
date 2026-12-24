/**
 * Water all on every garden bed (Austin 2026-12-13, live: "There doesn't appear to be a water all option
 * on treehouse backyards."). Water all is the bed's own verb (content.js garden_new), offered by one
 * menu for every garden; it is reached through the bed's foot, a thin strip along the bed's front
 * (game.js spawnGarden, laid out by js/garden-view.js gardenHitBoxes). Where the plots and the strip
 * both take the pointer a plot wins (js/pick.js), so a bed with no rim under its front row (the
 * treehouse yard's 4 x 3 bare plots, style "none") left its strip wholly under the plots' hit boxes:
 * no point on it picked the bed, and Water all could not be opened.
 *
 * For every place kind that draws a garden, as each draws it: the bed's menu offers the same bed
 * verbs, the bed is picked along a band under its front row across most of its width, and a click on
 * the bed's name ("Garden", the easy place to find) picks the bed.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createGarden } from '../public/js/garden.js?v=97f04419';
import { getVerbsFor } from '../public/content.js?v=dca502ad';
import { createInventory } from '../public/js/inventory.js?v=f2b875a0';
import { gardenHitBoxes, gardenLayout, gardenStyle, nearestPlotIndex } from '../public/js/garden-view.js?v=3b210982';
import { pickByRectangle, pickTarget } from '../public/js/pick.js?v=03bf7c7d';
import { BALCONY_BED, TREE_YARD_BED, cultivationDef } from '../public/js/home-cultivation.js?v=c54846a0';
import { PICTURE_GARDEN_SPOTS } from '../public/js/garden-beds.js?v=04d74264';
import { GARDEN_SPOTS } from '../public/js/garden-spots-data.js?v=3c5d4164';
import { HALL_GARDEN_BED } from '../public/js/group-hall-template.js?v=b27cd498';

/** Each place kind's beds as spawnGarden is asked for them: { kind, cols, rows, gardenType, home, style }. */
function placeBeds() {
  const out = [];
  const home = (kind, protoClass, style = '') => {
    const d = cultivationDef(protoClass);
    out.push({ kind: `${kind} ${protoClass}`, cols: d.cols, rows: d.rows, gardenType: d.gardenType, home: true, style });
  };
  // The house's street yard and back yard (homes-feature spawnCultivations: detached, the polcrop/polherb beds).
  for (const kind of ['house street yard', 'house back yard']) {
    for (const size of ['small', 'medium', 'large']) for (const t of ['crop', 'herb']) home(kind, `proto_${t}_garden_${size}`);
  }
  // The apartment balcony (BALCONY_BED.gardenStyle) and the treehouse yard (TREE_YARD_BED: Glitch's 4 x 3, no bed).
  for (const p of BALCONY_BED.choices.filter((c) => cultivationDef(c)?.kind === 'garden')) home('apartment balcony', p, BALCONY_BED.gardenStyle);
  const tree = TREE_YARD_BED.garden;
  out.push({ kind: 'treehouse yard (its first garden)', cols: tree.cols, rows: tree.rows, gardenType: 'default', home: true, style: tree.style });
  for (const size of ['small', 'medium', 'large']) for (const t of ['crop', 'herb']) home('treehouse yard', `proto_${t}_garden_${size}`);
  // Streets: planned beds (strip / shimla), the beds the snaps measured and the street pictures' beds.
  for (const t of ['default', 'herb']) out.push({ kind: `street planned ${t}`, cols: t === 'herb' ? 3 : 4, rows: 2, gardenType: t, home: false, style: '' });
  const seen = new Set();
  for (const [tsid, row] of [...Object.entries(GARDEN_SPOTS), ...Object.entries(PICTURE_GARDEN_SPOTS)]) {
    for (const b of row.beds || []) {
      const style = String(b[5] || 'none');
      const k = `${b[2]}x${b[3]}:${style}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ kind: `street measured ${tsid} ${k}`, cols: b[2], rows: b[3], gardenType: b[4] === 'herb' ? 'herb' : 'default', home: false, style });
    }
  }
  // A Herb Gardens street's planter boxes (the box is the bed: style none), the group hall's Community
  // Garden, a tower room's Spinach bed.
  out.push({ kind: 'herb planter box', cols: 3, rows: 1, gardenType: 'herb', home: false, style: 'none' });
  out.push({ kind: 'group hall Community Garden', cols: HALL_GARDEN_BED.cols, rows: HALL_GARDEN_BED.rows, gardenType: HALL_GARDEN_BED.gardenType, home: false, style: HALL_GARDEN_BED.style });
  out.push({ kind: 'tower room', cols: 4, rows: 2, gardenType: 'default', home: false, style: '' });
  return out;
}

/** The pick's targets for a bed drawn at (0, 0), as spawnGarden registers them. */
function targetsFor(bed) {
  const style = gardenStyle({ gardenType: bed.gardenType, rows: bed.rows, home: bed.home, style: bed.style });
  const layout = gardenLayout({ cols: bed.cols, rows: bed.rows, style });
  const hits = gardenHitBoxes(layout, 0, 0);
  // The name tag as drawn ("Garden" / "Herbs" at worldLabelStyle(11): about 40 x 15 px), game.js bedFoot._labelHit.
  const label = { x: hits.label.x, y: hits.label.y, w: 40, h: 15 };
  return {
    layout,
    label,
    targets: [
      { classId: 'garden_new', sprite: { ...hits.foot, _labelHit: () => label } },
      ...hits.plots.map((p) => ({ classId: 'garden_plot', key: p.key, sprite: { ...p } })),
    ],
  };
}

/** The share of the bed's width at which some point under its front row picks the bed. */
function bedReach(bed) {
  const { layout, targets } = targetsFor(bed);
  const w = layout.box.w;
  let reached = 0;
  let n = 0;
  for (let x = -w / 2 + 2; x <= w / 2 - 2; x += 2) {
    n += 1;
    for (let y = -24; y <= 30; y += 1) {
      if (pickByRectangle(targets, x, y, { nearestPlotIndex })?.classId === 'garden_new') {
        reached += 1;
        break;
      }
    }
  }
  return reached / n;
}

const bedVerbs = (garden) => getVerbsFor(
  { classId: 'garden_new', state: { garden, plotTargets: [], detached: true } },
  { pc: { energy: 200, mood: 40, imagination: 0, xp: 0 }, inv: createInventory({ watering_can: 1 }), learned: [], skills: { learned: [] } },
).map((v) => v.id);

describe('Water all on every garden bed (Austin 2026-12-13: none on the treehouse yard)', () => {
  const beds = placeBeds();

  it('covers every place kind that draws a garden', () => {
    for (const k of ['house street yard', 'house back yard', 'apartment balcony', 'treehouse yard', 'street planned', 'street measured', 'herb planter box', 'group hall', 'tower room']) {
      assert.ok(beds.some((b) => b.kind.startsWith(k)), k);
    }
  });

  it('every bed offers the same bed verbs, Water all among them', () => {
    const want = bedVerbs(createGarden({ cols: 4, rows: 2, now: 0 }));
    assert.ok(want.includes('water_all'));
    for (const b of beds) assert.deepEqual(bedVerbs(createGarden({ cols: b.cols, rows: b.rows, gardenType: b.gardenType, now: 0 })), want, b.kind);
  });

  for (const b of beds) {
    it(`${b.kind}: the bed (and its Water all) is picked under its front row across its width`, () => {
      const share = bedReach(b);
      assert.ok(share >= 0.9, `the bed is picked at only ${(share * 100).toFixed(0)}% of its width`);
    });

    it(`${b.kind}: a click on the bed's name ("Garden") picks the bed`, () => {
      const { targets, label } = targetsFor(b);
      const at = [[label.x, label.y - label.h / 2], [label.x - label.w / 2 + 1, label.y - 1], [label.x + label.w / 2 - 1, label.y - label.h + 1]];
      for (const [x, y] of at) {
        assert.equal(pickByRectangle(targets, x, y, { nearestPlotIndex })?.classId, 'garden_new', `at ${x},${y}`);
        assert.equal(pickTarget(targets, x, y, { nearestPlotIndex })?.classId, 'garden_new', `at ${x},${y}`);
      }
      // Without the tag's pick (main before lane waterall) the name's middle picks no bed.
      const bare = targets.map((t) => (t.classId === 'garden_new' ? { ...t, sprite: { ...t.sprite, _labelHit: undefined } } : t));
      assert.notEqual(pickByRectangle(bare, label.x, label.y - label.h / 2, { nearestPlotIndex })?.classId, 'garden_new');
    });
  }

  it('a name tag that is not shown picks nothing', () => {
    const { targets, label } = targetsFor(beds[0]);
    const hidden = targets.map((t) => (t.classId === 'garden_new' ? { ...t, sprite: { ...t.sprite, _labelHit: () => null } } : t));
    assert.notEqual(pickByRectangle(hidden, label.x, label.y - label.h / 2, { nearestPlotIndex })?.classId, 'garden_new');
  });
});
