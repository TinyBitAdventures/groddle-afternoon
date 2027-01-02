/**
 * #1848 (Yen, a phone; Austin's pick 2026-12-25): Piggies, Chickens and Butterflies stand in front of a Dirt Pile or a
 * Peat Bog at home, so a tap meant for it landed on the animal. A tap or click where both are drawn takes the Dirt Pile,
 * the bog or the plot first while there is something to do with it (js/pick-work.js); anywhere else on the animal is
 * the animal, and Enter's list has both. One rule for hover, click and touch: game.js pickInteractableAt.
 * Run: node --test tests/pick-ground-work-1848.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

import { pickTarget, resetPickMasks } from '../public/js/pick.js?v=458da753';
import { isGroundWork, wanders, workReady } from '../public/js/pick-work.js?v=da52c26b';
import { buildEnterChoices } from '../public/js/enter-chooser.js?v=2810e946';
import { nearestPlotIndex } from '../public/js/garden-view.js?v=3b210982';

const layer = { sortableChildren: true, children: [], toGlobal: (p) => p };
/** A drawn thing: w x h standing on (x, y), solid but for its top `clear` px. */
function thing(classId, x, y, w, h, z, { clear = 0, verbs = [] } = {}) {
  const sprite = { x, y, width: w, height: h, zIndex: z, anchor: { x: 0.5, y: 1 }, parent: layer, children: [], toLocal: (g) => ({ x: g.x - sprite.x, y: g.y - sprite.y }) };
  sprite.texture = { frame: { width: w, height: h }, orig: { width: w, height: h }, source: { resource: { width: w } }, clear };
  layer.children.push(sprite);
  return { classId, sprite, verbs };
}
const pixelsOf = (tex) => {
  const { width: w, height: h } = tex.frame;
  const rgba = new Uint8Array(w * h * 4);
  for (let y = tex.clear; y < h; y += 1) for (let x = 0; x < w; x += 1) rgba[(y * w + x) * 4 + 3] = 255;
  return { rgba, w, h };
};
const plotAction = (t) => t.action || '';
const under = { yields: wanders, first: (t) => workReady(t, { verbsOf: (o) => o.verbs, plotAction }) };
const pick = (targets, x, y, opts = {}) => pickTarget(targets, x, y, { layer, nearestPlotIndex, artParts: (t) => (t.classId === 'garden_plot' ? [] : [t.sprite]), pixelsOf, under, ...opts });
const dig = (enabled = true) => [{ id: 'talk_to', enabled: true }, { id: 'dig', enabled }];
const fresh = () => { layer.children.length = 0; resetPickMasks(); };

describe('#1848 a wandering animal over a Dirt Pile, a bog or a plot', () => {
  it('each of the three animals over a pile or a bog: the ground first where both are drawn, the animal where only it is', () => {
    for (const animal of ['npc_piggy', 'npc_chicken', 'npc_butterfly', 'pc_remote']) {
      for (const [cls, verb] of [['dirt_pile', 'dig'], ['peat_1', 'harvest'], ['peat_2', 'harvest'], ['peat_3', 'harvest']]) {
        fresh();
        const pile = thing(cls, 100, 100, 120, 30, 14, { verbs: [{ id: verb, enabled: true }] });
        const beast = thing(animal, 110, 100, 60, 60, 20);
        assert.equal(pick([pile, beast], 110, 90), pile, `${animal} over ${cls}`);
        assert.equal(pick([pile, beast], 110, 90, { under: null }), beast, 'before: the one in front');
        assert.equal(pick([pile, beast], 110, 50), beast, 'over the pile\'s top: the animal');
        assert.equal(pick([pile, beast], 60, 90), pile, 'beside the animal: the pile, as ever');
      }
    }
  });

  it('a see-through part of the pile is not the pile', () => {
    fresh();
    const pile = thing('dirt_pile', 100, 100, 120, 60, 14, { clear: 40, verbs: dig() });
    const pig = thing('npc_piggy', 100, 100, 60, 60, 20);
    assert.equal(pick([pile, pig], 100, 55), pig);
    assert.equal(pick([pile, pig], 100, 90), pile);
  });

  it('used up, no Shovel, or only a Talk to left: the animal has the tap', () => {
    for (const verbs of [dig(false), [{ id: 'talk_to', enabled: true }], []]) {
      fresh();
      const pile = thing('dirt_pile', 100, 100, 120, 30, 14, { verbs });
      const pig = thing('npc_piggy', 100, 100, 60, 60, 20);
      assert.equal(pick([pile, pig], 100, 90), pig);
    }
  });

  it('a plot with something to do comes first at its base; a crop that wants nothing, or a locked garden, does not', () => {
    fresh();
    const plot = (x, action, enabled = true) => {
      const t = thing('garden_plot', x, 100, 0, 0, 12, { verbs: action ? [{ id: action, enabled }] : [] });
      Object.assign(t.sprite, { _gardenHitW: 40, _gardenHitH: 24, _gardenBaseH: 20 });
      t.action = action;
      return t;
    };
    const ripe = plot(100, 'harvest');
    const calm = plot(140, '');
    const locked = plot(180, 'harvest', false);
    const hen = thing('npc_chicken', 140, 100, 160, 60, 20);
    const all = [ripe, calm, locked, hen];
    assert.equal(pick(all, 100, 92), ripe);
    assert.equal(pick(all, 140, 92), hen, 'nothing to do in that plot, and never the one beside it');
    assert.equal(pick(all, 180, 92), hen);
    assert.equal(pick(all, 100, 60), hen);
  });

  it('only animals that wander and other players give way: a tree or a dropped stack in front is still picked', () => {
    for (const cls of ['trant_fruit', 'dropped_item', 'npc_sloth']) {
      fresh();
      const pile = thing('dirt_pile', 100, 100, 120, 30, 14, { verbs: dig() });
      const front = thing(cls, 100, 100, 60, 60, 20);
      assert.equal(pick([pile, front], 100, 90), front, cls);
    }
    for (const cls of ['patch', 'trant_bean', 'rock_beryl_1', 'npc_piggy']) assert.equal(isGroundWork({ classId: cls }), false, cls);
  });

  it('Enter\'s list still has both', () => {
    const near = [{ target: { classId: 'npc_piggy', label: 'Piggy' }, distance: 5 }, { target: { classId: 'dirt_pile', label: 'Dirt Pile' }, distance: 5 }];
    assert.deepEqual(buildEnterChoices({ near }).map((c) => c.label), ['Piggy', 'Dirt Pile']);
  });

  it('hover, click, right click and tap-through all ask the one pick; a dragged stack asks for what is in front', () => {
    const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    assert.match(game, /function pickInteractableAt\([^)]*\) \{\n  return pickTarget\(interactables, worldX, worldY, \{[^}]*under: front \? null : WORK_UNDER \}\);/);
    assert.equal((game.match(/pickTarget\(/g) || []).length, 1);
    assert.match(readFileSync(new URL('../public/js/features/world-drop-feature.js', import.meta.url), 'utf8'), /\(engine\.frontAt \|\| engine\.interactableAt\)\?\.\(p\.x, p\.y\)/);
  });
});
