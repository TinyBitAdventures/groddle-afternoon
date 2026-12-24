import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { STILL, createStillState, stillStatusLine } from '../public/js/machines.js?v=c0dafcba';
import { YARD_MAX_LEG_PX, yardPlan } from '../public/js/yard-wander.js?v=b0ba3337';

const ROOT = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

describe('Dec 15 quick-fix batch (#1354, #1355, #1356, #1358)', () => {
  it('#1358: classic cratered moon lifts with its own face art rather than a flat white disc', () => {
    const src = read('public/js/features/sky-orb-feature.js');
    assert.match(src, /const useDisc = !spec\.art;/);
    assert.match(src, /lift = useDisc \? disc\(PIXI, r \* 0\.97, 0xfff6e6\) : face\(\);/);
    assert.doesNotMatch(src, /const round = !spec\.art \|\| spec\.art === 'moon_asset_plain'/);
  });

  it('#1355: stillStatusLine formats pending Hooches and remaining minutes cleanly', () => {
    const now = 1_700_000_000_000;
    const two = createStillState({ hopper: STILL.hoochCost * 2, hooch: 0, workingSince: now - 10_000 });
    const line2 = stillStatusLine(two, now);
    assert.match(line2, /^Distilling: 2 Hooches done in \d+ minutes$/);

    const soon = createStillState({ hopper: STILL.hoochCost, hooch: 0, workingSince: now - (STILL.workMs - 30_000) });
    assert.equal(stillStatusLine(soon, now), 'Distilling: 1 Hooch done in under a minute');

    const mixed = createStillState({ hopper: STILL.hoochCost * 3, hooch: 2, workingSince: now - 10_000 });
    assert.match(stillStatusLine(mixed, now), /^2 Hooches ready · Distilling 3 more \(done in \d+ minutes\)$/);

    const ready = createStillState({ hopper: 0, hooch: 4, workingSince: 0 });
    assert.equal(stillStatusLine(ready, now), '4 Hooches ready to collect');

    const empty = createStillState({});
    assert.equal(stillStatusLine(empty, now), '');

    const supply = read('public/js/features/supply-feature.js');
    assert.match(supply, /target\.subtitle = status \|\| 'Item';/);
  });

  it('#1354: yard Piggies and Chickens take bounded meandering legs and Piggies roll sniff/look idles', () => {
    const pig = yardPlan({ id: 'a1', classId: 'npc_piggy', left: 0, right: 2400 });
    const pigWalks = pig.segs.slice(0, -1).filter((s) => s.pose === 'walk');
    assert.ok(pigWalks.length >= 10);
    for (const g of pigWalks) {
      assert.ok(Math.abs(g.tx - g.x) <= YARD_MAX_LEG_PX.npc_piggy + 0.01, `pig leg ${Math.abs(g.tx - g.x)} <= cap`);
    }
    const pigStands = pig.segs.filter((s) => s.pose === 'stand');
    assert.ok(pigStands.every((s) => s.idle === 'sniff' || s.idle === 'look'), 'every Piggy pause has sniff or look idle');
    assert.ok(pigStands.some((s) => s.idle === 'sniff'), 'includes sniff pauses');

    const hen = yardPlan({ id: 'c1', classId: 'npc_chicken', left: 0, right: 2400 });
    const henWalks = hen.segs.slice(0, -1).filter((s) => s.pose === 'walk');
    for (const g of henWalks) {
      assert.ok(Math.abs(g.tx - g.x) <= YARD_MAX_LEG_PX.npc_chicken + 0.01, `hen leg ${Math.abs(g.tx - g.x)} <= cap`);
    }

    const husb = read('public/js/features/animal-husbandry-feature.js');
    assert.match(husb, /engine\.query\?\.\('piggyPathPose', entity\.target/);
    const visit = read('public/js/features/yard-verbs-mp-feature.js');
    assert.match(visit, /engine\.query\?\.\('piggyPathPose', a\.target/);
  });

  it('#1356: plain left-click on a placed lamp outside Decorate opens its light dimmer', () => {
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /was\.loose && !was\.dragging && e\.type !== 'pointercancel' && !was\.kind && !was\.hasInteractable && looseRoom\(engine\)/);
    assert.match(homes, /openLightPicker\(engine, item\.id, \{ at: \{ x: e\.clientX, y: e\.clientY \} \}\)/);
  });
});
