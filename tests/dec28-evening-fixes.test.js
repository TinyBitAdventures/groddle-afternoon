import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { POWDERS, powderVerbFor, usePowderCharge } from '../public/js/powders.js?v=8e43cb43';
import { TOOL_CONDITION_CATALOG } from '../public/js/tools.js?v=efaa113d';
import { energyLossSkip } from '../public/js/energy-decay.js?v=99298048';
import { moodDecaySkip } from '../public/js/mood-decay.js?v=008bc3c6';
import { sortPackRows } from '../public/js/pack-verb-order.js?v=19809155';
import { parallaxLayerOffset } from '../public/js/street-render.js?v=31849f60';
import { createTakeoffLog, noteLeaderSample, pruneTakeoffs, FOLLOW_TAKEOFF_REACH } from '../public/js/follow-mp.js?v=b31a0856';
import { narakaDrinksFeature } from '../public/js/features/naraka-drinks-feature.js?v=ed84c882';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Dec 28 evening check fixes (#1980 #1990 #1992 #1996 #1997 #2004 #2008 #2017 + Cultivate Remove)', () => {
  it('#1990: Bog Sac Powder has 5/5 charges like other Beaker powders and is tracked in TOOL_CONDITION_CATALOG', () => {
    assert.equal(POWDERS.bog_sac_powder.maxCharges, 5);
    assert.equal(TOOL_CONDITION_CATALOG.bog_sac_powder?.capacity, 5);
    const v = powderVerbFor('bog_sac_powder', { charges: 5 });
    assert.equal(v.label, 'Disperse (5/5)');
    const next = usePowderCharge('bog_sac_powder', 5);
    assert.deepEqual(next, { charges: 4, emptied: false });
  });

  it('#1980: /afk and auto-snooze pause both periodic energy and mood loss', () => {
    assert.equal(energyLossSkip({ afk: true }), 'afk');
    assert.equal(moodDecaySkip({ afk: true }), 'afk');
    assert.equal(energyLossSkip({ afk: false }), null);
    assert.equal(moodDecaySkip({ afk: false }), null);
    assert.match(read('public/js/features/energy-decay-feature.js'), /afk: engine\.playerAfk === true/);
    assert.match(read('public/js/features/mood-decay-feature.js'), /afk: engine\.playerAfk === true/);
  });

  it('dec-28-afternoon-check #4: Cultivate live Remove clarifies zero salvage vs Wine of the Dead', () => {
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /Remove now \(returns no materials; pour Wine of the Dead first to salvage\)/);
    assert.match(homes, /Removing it while still live returns no materials/);
  });

  it('#1992: Bog Sac Powder has its own Encyclopedia item page, linked Beaker recipe, and planner icon', () => {
    const itemPage = path.join(ROOT, 'public/encyclopedia/items/bog_sac_powder/index.html');
    assert.ok(fs.existsSync(itemPage), 'bog_sac_powder item page exists');
    const beaker = read('public/encyclopedia/recipes/beaker/index.html');
    assert.match(beaker, /encyclopedia\/items\/bog_sac_powder\//);
    const allRec = read('public/encyclopedia/recipes/all/index.html');
    assert.match(allRec, /encyclopedia\/items\/bog_sac_powder\/#recipe-bog_sac_powder/);
    const planner = JSON.parse(read('public/encyclopedia/items/planner.json'));
    assert.ok(planner.items.bog_sac_powder?.ic, 'planner has icon for bog_sac_powder');
    assert.ok(planner.items.bog_sac_powder?.h, 'planner has href for bog_sac_powder');
  });

  it('#1996: Camera pack verbs sort Take a picture and Open Camera Mode above Take out of bag', () => {
    const snaps = read('public/js/features/snaps-feature.js');
    assert.match(snaps, /sortVerb: 'take a picture with'/);
    assert.match(snaps, /sortOn: 54/);
    const rows = sortPackRows('camera', [
      { id: 'take_out', label: 'Take out of Bigger Bag' },
      { id: 'give', label: 'Give to…' },
      { id: 'take_picture', label: 'Take a picture', sortVerb: 'take a picture with' },
      { id: 'camera_mode', label: 'Open Camera Mode', sortOn: 54 },
    ]);
    assert.equal(rows[0].id, 'take_picture');
    assert.equal(rows[1].id, 'camera_mode');
    assert.equal(rows[2].id, 'take_out');
  });

  it('#2004: Entering and leaving Hell Bar stays on the same Naraka trip and does not respawn ledge drinks', () => {
    const spawned = [];
    const engine = {
      streetTsid: 'GA5RPAFK9OE28GN',
      save() {},
      setData() {},
      transientInstance: () => false,
      addTarget(t) { spawned.push(t); },
      registerTarget(t) { spawned.push(t); },
    };
    narakaDrinksFeature.restore({ trip: 1, inNaraka: true, taken: { 'panka-surazu-grog': 1 } });
    // Enter Hell Bar (GA5FPUNAI7P2NVF, hub 40)
    narakaDrinksFeature.onStreetEnter({ tsid: 'GA5FPUNAI7P2NVF', hubId: '40' }, engine);
    assert.equal(narakaDrinksFeature.save().inNaraka, true);
    assert.equal(narakaDrinksFeature.save().trip, 1);
    // Return to Panka Surazu (GA5RPAFK9OE28GN)
    narakaDrinksFeature.onStreetEnter({ tsid: 'GA5RPAFK9OE28GN', hubId: '40' }, engine);
    assert.equal(narakaDrinksFeature.save().trip, 1, 'trip must not increment via Hell Bar');
    // Leaving Hell to an above-ground street ends the trip, and returning increments trip.
    narakaDrinksFeature.onStreetEnter({ tsid: 'GLI32G3DU3D1000', hubId: '56' }, engine);
    assert.equal(narakaDrinksFeature.save().inNaraka, false);
    narakaDrinksFeature.onStreetEnter({ tsid: 'GA5RPAFK9OE28GN', hubId: '40' }, engine);
    assert.equal(narakaDrinksFeature.save().trip, 2);
  });

  it('#1997 & #2008: front lw>W parallax layer stays pinned at streetW past maxX and both streets are vetoed', () => {
    const layer = { w: 2650, h: 2400, far: false };
    const atMax = parallaxLayerOffset(layer, 1060, 0, 1440, 800, 2500, 2400, NaN, 350);
    const pastMax = parallaxLayerOffset(layer, 1410, 0, 1440, 800, 2500, 2400, NaN, 350);
    assert.equal(atMax.x + layer.w, 2500);
    assert.equal(pastMax.x + layer.w, 2500, 'wide front layer must not slide back inside the street');
    const vetoed = JSON.parse(read('tools/street-ext/vetoed.json')).streets;
    assert.ok(vetoed.GHF6UMCMHOD387H, 'Slippery Climb vetoed');
    assert.ok(vetoed.GIFM36BDKE33VO3, 'Nanita Peckita vetoed');
  });

  it('#2017: follow jump sync catches missed-lift small hops and preserves future zigzag jumps in pruneTakeoffs', () => {
    const log = createTakeoffLog();
    noteLeaderSample(log, { x: 400, y: 500, dir: 1, anim: 'walk2x', t: 0 });
    // Small hop where 'lift' was skipped between 100 ms wire samples (arrives already landing 40px higher)
    const hop = noteLeaderSample(log, { x: 440, y: 460, dir: 1, anim: 'land', t: 100 });
    assert.ok(hop, 'small hop without lift frame still records take-off');
    assert.equal(hop.x, 400);
    assert.equal(hop.y, 500);

    // Zigzag: p1 jumps right at x=400, p2 jumps left at x=500; follower at x=320 must NOT prune p2!
    const zz = {
      points: [
        { x: 400, y: 500, dir: 1, speed: 4.4, triple: false, air: false, t: 1000 },
        { x: 500, y: 400, dir: -1, speed: 4.4, triple: false, air: false, t: 1400 },
      ],
    };
    pruneTakeoffs(zz, 320, 1500, 500);
    assert.equal(zz.points.length, 2, 'zigzag future jump p2 must stay queued');
    // Passing p1 on floor 500 prunes only p1; p2 on floor 400 stays because follower is still on floor 500.
    pruneTakeoffs(zz, 400 + FOLLOW_TAKEOFF_REACH + 5, 1600, 500);
    assert.deepEqual(zz.points.map((p) => p.x), [500]);
  });
});
