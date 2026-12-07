/** #989: a fox at any bait an ignite lays can be brushed from where you stand, as in Glitch. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { baitDropPlan, FOX_TIMING } from '../public/js/foxes.js?v=a879f79a';
import * as foxFeature from '../public/js/features/foxes-feature.js?v=005691ad';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

/** What the feature refuses as out of reach (nothing, once there is no reach rule). */
const refused = (fox, player) => typeof foxFeature.inReach === 'function' && !foxFeature.inReach(fox, player);

describe('#989 fox brushing has no reach limit (GSJS main.js 2939, 5368)', () => {
  it('standing still after an ignite, a fox eating at each bait the drop lays can be brushed', () => {
    const player = { x: 2000, y: 500 };
    const out = [];
    for (let i = 0; i <= 400; i += 1) {
      const r = i / 401;
      let first = true;
      const plan = baitDropPlan(player.x, () => (first ? ((first = false), r) : 0));
      for (const b of plan) {
        for (const dx of [-FOX_TIMING.arriveRadius, 0, FOX_TIMING.arriveRadius]) {
          if (refused({ x: b.x + dx, y: player.y }, player)) out.push(b.x - player.x + dx);
        }
      }
    }
    assert.equal(out.length, 0, `${out.length} fox spots out of reach, e.g. dx ${out.slice(0, 5).join(', ')}`);
  });

  it('performBrush has no out-of-reach refusal, solo or online', () => {
    const src = read('public/js/features/foxes-feature.js');
    assert.doesNotMatch(src, /out_of_reach|REACH_X|REACH_Y|ignoreReach/);
  });

  const GS = new URL('../../glitch-GameServerJS/main.js', import.meta.url);
  const skip = !existsSync(GS) && 'glitch-GameServerJS is not beside the game';
  it('the source exempts npc_fox from the verb range and the drop-target radius', { skip }, () => {
    const main = readFileSync(GS, 'utf8').replace(/\r\n/g, '\n');
    assert.match(main, /if \(it && it\.class_tsid != 'npc_fox'\)\{\n\t\t\/\/ range check/);
    assert.match(main, /it\.distanceFromPlayer\(pc\) > config\.verb_radius\)\{\n\t\t\tif \(it\.class_tsid != 'npc_fox'\) continue;/);
  });
});
