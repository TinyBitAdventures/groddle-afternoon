// Dragging a pack item onto a thing in the world (register G588 left; js/world-drop.js and
// features/world-drop-feature.js): GSJS drop-target verbs (is_drop_target, drop_ok_code, drop_tip).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WORLD_DROP_RULES, dropFor, dropRulesFor, dropTip } from '../public/js/world-drop.js?v=ae394e4e';
import { overAt, runDrop } from '../public/js/features/world-drop-feature.js?v=641ff0f3';

const root = join(import.meta.dirname, '..');
const pub = (f) => readFileSync(join(root, 'public', f), 'utf8');
const gsjs = (f) => {
  try { return readFileSync(join(root, '..', 'glitch-GameServerJS', 'items', f), 'utf8'); } catch { return null; }
};

describe('the drop-target table', () => {
  it('carries the original drop tips, word for word', (t) => {
    const egg = gsjs('npc_newxp_dustbunny.js');
    if (!egg) return t.skip('needs glitch-GameServerJS beside the game');
    const files = {
      give_egg: 'npc_newxp_dustbunny.js', feed: 'npc_piggy.js', feed_baby: 'piglet.js', apply_balm: 'npc_piggy.js', water: 'trant_bean.js',
      apply_antidote: 'trant_bean.js', poison: 'trant_bean.js', mine_metal: 'rock_metal_1.js', mine: 'rock_beryl_1.js', dig: 'patch.js', tend: 'patch.js',
      dig_dirt: 'dirt_pile.js', scrape: 'mortar_barnacle.js', scrape_ice: 'ice_knob.js',
      peat: 'peat_1.js', brush: 'npc_fox.js', add_note: 'bag_notice_board.js', donate: 'npc_shrine_cosma.js', distill: 'still.js',
      deposit: 'piggy_feeder.js', add_part: 'machine_stand.js', add_fuel: 'metalmaker.js',
    };
    // G982: the Pot Luck Day rules are ours (no drop_tip in GSJS), in our own words: the costumes and the Harvest Table.
    for (const rule of WORLD_DROP_RULES.filter((r) => r.ours)) assert.ok((rule.id === 'give_project' && rule.tip === 'Give {$stack_plural} to this project ({$needed} needed)') || (/^dress_/.test(rule.id) && rule.tip === 'Dress this Chicken up for Pot Luck Day') || (rule.id === 'lay_feast' && rule.tip === 'Lay {$stack_name} on the {$item_name}'), rule.id);
    for (const rule of WORLD_DROP_RULES.filter((r) => !r.ours)) {
      const src = gsjs(files[rule.id]);
      assert.ok(src, rule.id);
      assert.ok(src.includes(`"drop_tip"\t\t\t: "${rule.tip}"`), `${rule.id}: ${rule.tip}`);
    }
  });

  it('a target class has its rules, and only the stacks drop_ok_code takes', () => {
    assert.deepEqual(dropRulesFor('newxp_dustbunny').map((r) => r.id), ['give_egg']);
    assert.deepEqual(dropRulesFor('trant_bean').map((r) => r.id), ['apply_balm', 'water', 'apply_antidote', 'poison']);
    assert.deepEqual(dropRulesFor('trant_bean_dead'), []);
    assert.deepEqual(dropRulesFor('wood_tree').map((r) => r.id), ['apply_balm', 'water', 'apply_antidote', 'poison']);
    assert.deepEqual(dropRulesFor('npc_shrine_mab').map((r) => r.id), ['donate']);
    assert.deepEqual(dropRulesFor('garden_plot'), [], 'Guano on a plot stays with garden-guano-feature');
    const water = WORLD_DROP_RULES.find((r) => r.id === 'water');
    assert.equal(water.accepts('watering_can'), true);
    assert.equal(water.accepts('irrigator_9000'), true);
    assert.equal(water.accepts('hoe'), false);
    const donate = WORLD_DROP_RULES.find((r) => r.id === 'donate');
    const ctx = { isBag: (c) => c.startsWith('bag_'), hasTag: (c, tag) => c === 'machine_x' && tag === 'machine' };
    assert.equal(donate.accepts('cherry', ctx), true);
    assert.equal(donate.accepts('bag_bigger', ctx), false);
    assert.equal(donate.accepts('emblem_mab', ctx), false);
    assert.equal(donate.accepts('machine_x', ctx), false);
  });

  it('dropFor needs the target to offer the verb; a disabled verb still answers, for its reason', () => {
    const verbs = [{ id: 'pet', enabled: true }, { id: 'water', enabled: false, reason: 'Already watered today' }];
    const d = dropFor('trant_fruit', 'watering_can', verbs);
    assert.equal(d.rule.id, 'water');
    assert.equal(d.verb.enabled, false);
    assert.equal(dropFor('trant_fruit', 'watering_can', [{ id: 'pet' }]), null);
    assert.equal(dropFor('trant_fruit', 'cherry', verbs), null);
    assert.equal(dropFor('trant_fruit', '', verbs), null);
    // Tree Poison's verbs are tree-death-feature's (treepoison:*).
    assert.equal(dropFor('trant_egg', 'tree_poison', [{ id: 'treepoison:poison', enabled: true }]).rule.id, 'poison');
    // Feed asks the animal's own food list.
    const feedable = (c) => c === 'cherry';
    assert.equal(dropFor('npc_piggy', 'cherry', [{ id: 'feed', enabled: true }], { feedable }).rule.use, 'pick');
    assert.equal(dropFor('npc_piggy', 'pick', [{ id: 'feed', enabled: true }], { feedable }), null);
  });

  it('fills the client tokens in a tip', () => {
    assert.equal(dropTip('Feed {$count} {$stack_name} to {$item_name}', { count: 20, stackName: 'Cherry', stackPlural: 'Cherries', itemName: 'Piggy' }), 'Feed 20 Cherries to Piggy');
    assert.equal(dropTip('Feed {$count} {$stack_name} to {$item_name}', { count: 1, stackName: 'Cherry', stackPlural: 'Cherries', itemName: 'Piggy' }), 'Feed 1 Cherry to Piggy');
    assert.equal(dropTip('Water this {$item_name}', { itemName: 'Bean Tree' }), 'Water this Bean Tree');
    assert.equal(dropTip('Give Egg to Dust Bunny'), 'Give Egg to Dust Bunny');
  });
});

describe('the feature', () => {
  const fakeEngine = (target, verbs, inv = {}) => {
    const calls = [];
    const engine = {
      PIXI: { Point: class { constructor(x, y) { this.x = x; this.y = y; } } },
      camera: { w: 960 },
      entityLayer: { toLocal: (p) => ({ x: p.x + 1000, y: p.y }) },
      interactableAt: (x, y) => (Math.abs(x - 1480) < 40 && Math.abs(y - 300) < 40 ? target : null),
      targetVerbs: () => verbs,
      inv,
      data: {},
      setData(k, v) { this.data[k] = v; },
      query: () => null,
      playSound: (k) => calls.push(['sound', k]),
      toast: (m) => calls.push(['toast', m]),
      closeVerbMenu: () => calls.push(['close']),
      requestVerb: (t, v, opts) => { calls.push(['request', v.id, Boolean(opts?.run)]); opts?.run?.(); return true; },
      openPicker: (t, v, pick) => calls.push(['picker', v.id, pick]),
      openShrineDonate: (t, c) => calls.push(['donate', c]),
    };
    return { engine, calls };
  };
  const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }) };
  it('G1005: a Piggy Feeder takes food dragged onto it, the foods its Deposit offers, and asks how many', () => {
    assert.deepEqual(dropRulesFor('piggy_feeder').map((r) => r.id), ['deposit']);
    const feeder = { classId: 'piggy_feeder', label: 'Piggy Feeder' };
    const { engine, calls } = fakeEngine(feeder, [{ id: 'deposit', enabled: true, picker: 'deposit' }], { cherry: 12, pick: 1 });
    const o = overAt(engine, canvas, 480, 300, 'cherry');
    assert.equal(o.drop.rule.id, 'deposit');
    assert.equal(o.ok, true);
    assert.match(o.tip, /^Add cherr(y|ies) to the Piggy Feeder$/i);
    assert.equal(overAt(engine, canvas, 480, 300, 'pick'), null, 'not food (drop_ok_code is_food)');
    runDrop(engine, o, 'cherry');
    assert.deepEqual(calls.filter((c) => c[0] === 'picker'), [['picker', 'deposit', 'cherry']]);
    // Full, or without Remote Herdkeeping: the drop answers with the verb's reason.
    const full = fakeEngine(feeder, [{ id: 'deposit', enabled: false, reason: "It's full!" }], { cherry: 1 });
    const f = overAt(full.engine, canvas, 480, 300, 'cherry');
    assert.equal(f.ok, false);
    assert.equal(f.tip, "It's full!");
  });


  it('over a thing that takes the stack: its tip; elsewhere nothing', () => {
    const dust = { classId: 'newxp_dustbunny', label: 'Dustbunny' };
    const { engine } = fakeEngine(dust, [{ id: 'give_egg', enabled: true }], { egg_plain: 1 });
    const o = overAt(engine, canvas, 480, 300, 'egg_plain');
    assert.equal(o.tip, 'Give Egg to Dust Bunny');
    assert.equal(o.ok, true);
    assert.equal(overAt(engine, canvas, 100, 300, 'egg_plain'), null);
    assert.equal(overAt(engine, canvas, 480, 300, 'cherry'), null);
  });

  it('G982: the Harvest Table under the point wins over a Piggy standing in front of it', () => {
    const piggy = { classId: 'npc_piggy', label: 'Piggy' };
    const table = { classId: 'pot_luck_harvest_table', label: 'Harvest Table' };
    const { engine, calls } = fakeEngine(piggy, [{ id: 'feed', enabled: true }, { id: 'lay', enabled: true }], { corn: 2 });
    // The feature answers for points on its table (pot-luck-feast-feature dropTargetAt); the Piggy is what interactableAt finds.
    engine.query = (hook, x, y, cls) => {
      if (hook === 'dropTargetAt') return Math.abs(x - 1480) < 100 && cls === 'corn' ? table : null;
      if (hook === 'feastTakes') return true;
      return null;
    };
    const o = overAt(engine, canvas, 480, 300, 'corn');
    assert.equal(o.target, table);
    assert.equal(o.drop.rule.id, 'lay_feast');
    assert.match(o.tip, /^Lay corn on the Harvest Table$/i);
    runDrop(engine, o, 'corn');
    assert.deepEqual(calls.filter((c) => c[0] === 'picker'), [['picker', 'lay', 'corn']]);
  });

  it('a drop runs the verb through the walk into reach; Feed and donate pick the dragged stack', () => {
    const tree = { classId: 'trant_fruit', label: 'Fruit Tree' };
    let { engine, calls } = fakeEngine(tree, [{ id: 'water', enabled: true }]);
    runDrop(engine, overAt(engine, canvas, 480, 300, 'watering_can'), 'watering_can');
    assert.deepEqual(calls.filter((c) => c[0] === 'request'), [['request', 'water', false]]);
    assert.equal(engine.data.worldDropLast, 'ran:trant_fruit:water');

    ({ engine, calls } = fakeEngine({ classId: 'npc_piggy', label: 'Piggy' }, [{ id: 'feed', enabled: true }], { cherry: 20 }));
    // The Piggy's own food list (animals.js) decides: a Cherry is food.
    const over = overAt(engine, canvas, 480, 300, 'cherry');
    // The plural comes from the catalog the browser fills (the page showed "Feed 20 Cherries to Piggy").
    assert.match(over.tip, /^Feed 20 Cherr(y|ies) to Piggy$/);
    runDrop(engine, over, 'cherry');
    assert.deepEqual(calls.filter((c) => c[0] === 'picker'), [['picker', 'feed', 'cherry']]);

    ({ engine, calls } = fakeEngine({ classId: 'npc_shrine_mab', label: 'Shrine to Mab' }, [{ id: 'donate_to', enabled: true }], { cherry: 3 }));
    runDrop(engine, overAt(engine, canvas, 480, 300, 'cherry'), 'cherry');
    assert.deepEqual(calls.filter((c) => c[0] === 'donate'), [['donate', 'cherry']]);
  });

  it('a verb that can not run now shows its reason in red and refuses the drop', () => {
    const { engine, calls } = fakeEngine({ classId: 'trant_fruit', label: 'Fruit Tree' }, [{ id: 'water', enabled: false, reason: 'Already watered today' }]);
    const o = overAt(engine, canvas, 480, 300, 'watering_can');
    assert.equal(o.ok, false);
    assert.equal(o.tip, 'Already watered today');
    assert.equal(runDrop(engine, o, 'watering_can'), false);
    assert.deepEqual(calls.filter((c) => c[0] === 'request'), []);
    assert.ok(calls.some((c) => c[0] === 'sound' && c[1] === 'CLICK_FAILURE'));
    assert.equal(engine.data.worldDropLast, 'refused:trant_fruit:water');
  });

  it('is registered, never takes the drag from a bag or a gift, and the engine passes the stack on', () => {
    const index = pub('js/features/index.js');
    assert.match(index, /import \{ worldDropFeature \} from '\.\/world-drop-feature\.js[^']*'; FEATURES\.push\(worldDropFeature\);/);
    const feature = pub('js/features/world-drop-feature.js');
    assert.doesNotMatch(feature, /packDragStart\(/, 'a drop registry target (js/drop-targets.js), as garden-guano-feature is');
    assert.match(feature, /globalThis\.groddleGifts\?\.playerAt\?\.\(clientX, clientY\)/);
    const game = pub('game.js');
    assert.match(game, /openPicker: \(target, verb, pick = ''\) => openFeedPicker\(target, verb, pick\),/);
    assert.match(game, /openShrineDonate: \(target, classTsid, \{ copy = null \} = \{\}\) => openShrinePanel\(target, \{ item: classTsid, copy \}\),/);
    assert.match(game, /requestVerb: \(target, verb, opts\) => requestVerb\(target, verb, opts\),/);
    assert.match(pub('style.css'), /\.world-drop-tip\.is-no \{ color: var\(--c-red-53d\); \}/);
    assert.match(pub('css/classic.css'), /:root\[data-ui="classic"\] \.world-drop-tip \{/);
  });

  it('an open bag\'s tray closes under the donation window however it opens (report #168, G623)', () => {
    const game = pub('game.js');
    const open = game.slice(game.indexOf('function openShrinePanel('), game.indexOf('function renderShrinePanel('));
    // By a dragged stack, by the shrine's verb or by the keyboard: every way in is openShrinePanel.
    assert.match(open, /\n  closePackTray\(\);\n/, 'always, not only for a dragged stack');
    assert.doesNotMatch(open, /if \(item\) closePackTray/);
    assert.ok(open.indexOf('closePackTray();') < open.indexOf('panel.hidden = false'), 'before the window shows');
    assert.doesNotMatch(open, /closeShrinePanel/);
    for (const call of game.match(/[^\n]*openShrinePanel\(target[^\n]*/g)) assert.match(call, /openShrinePanel\(target(, \{ (item|via)[^)]*\})?\)/, call);
  });

});

describe('I1659: a Fuel Cell on a machine', () => {
  const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }) };
  const world = (classId, verbs, answers = {}) => {
    const calls = [];
    const target = { classId, label: 'Thing' };
    return { calls, target, engine: {
      PIXI: { Point: class { constructor(x, y) { this.x = x; this.y = y; } } },
      camera: { w: 960 },
      entityLayer: { toLocal: (p) => p },
      interactableAt: () => target,
      targetVerbs: () => verbs,
      inv: { fuel_cell: 3, plank: 20 },
      setData() {},
      query: (hook, ...a) => (typeof answers[hook] === 'function' ? answers[hook](...a) : null),
      playSound: () => {},
      toast: (m) => calls.push(['toast', m]),
      requestVerb: (t, v, opts) => { if (opts?.run) opts.run(); else calls.push(['verb', v.id]); return true; },
      openVerbCount: (t, id) => calls.push(['count', id]),
    } };
  };
  const refuel = (max) => ({ id: 'refuel', label: 'Refuel', enabled: true, count: { max, kind: 'refuel' } });

  it('one goes straight in, room for more asks how many', () => {
    for (const cls of ['fuelmaker', 'blockmaker', 'metalmaker', 'woodworker']) {
      assert.deepEqual(dropRulesFor(cls).map((r) => r.id), ['add_part', 'add_fuel']);
      const one = world(cls, [refuel(1)]);
      const o = overAt(one.engine, canvas, 1, 1, 'fuel_cell');
      assert.equal(o.tip, 'Add fuel');
      runDrop(one.engine, o, 'fuel_cell');
      assert.deepEqual(one.calls, [['verb', 'refuel']]);
      const more = world(cls, [refuel(3)]);
      runDrop(more.engine, overAt(more.engine, canvas, 1, 1, 'fuel_cell'), 'fuel_cell');
      assert.deepEqual(more.calls, [['count', 'refuel']]);
    }
  });

  it('too full: the reason, and nothing is asked of the machine; a part that fits still goes on', () => {
    const why = 'There is not enough space for a fuel cell. Current level: 160/200';
    const full = world('metalmaker', [{ id: 'refuel', enabled: false, reason: why }]);
    const o = overAt(full.engine, canvas, 1, 1, 'fuel_cell');
    assert.deepEqual([o.ok, o.tip], [false, why]);
    assert.equal(runDrop(full.engine, o, 'fuel_cell'), false);
    assert.deepEqual(full.calls, [['toast', why]]);
    const apart = dropFor('metalmaker', 'metalmaker_part', [{ id: 'machine_add_component', enabled: true }], { partFits: () => true });
    assert.equal(apart.rule.id, 'add_part');
  });

  it('I1657: a stack on a worn out garden or the project board opens the project, and gives nothing', () => {
    for (const [cls, verb] of [['proto_garden_new_small', 'restore'], ['mp_restore_proto', 'restore'], ['street_job_board', 'view']]) {
      const w = world(cls, [{ id: verb, enabled: true }], {
        projectTakes: (t, c) => (c === 'plank' ? { left: 1600, why: '' } : null),
        projectFill: (t, c) => { w.calls.push(['fill', c]); return true; },
      });
      const o = overAt(w.engine, canvas, 1, 1, 'plank');
      assert.equal(o.tip, 'Give Planks to this project (1,600 needed)');
      runDrop(w.engine, o, 'plank');
      assert.deepEqual(w.calls, [['fill', 'plank']]);
      assert.equal(overAt(w.engine, canvas, 1, 1, 'fuel_cell'), null, 'not asked for');
    }
    assert.equal(dropFor('proto_patch', 'wine_of_the_dead', [{ id: 'restore' }], { projectTakes: () => ({ left: 1 }) }), null);
    const kept = world('street_job_board', [{ id: 'view', enabled: true }], { projectTakes: () => ({ left: 16, why: 'You are keeping it.' }) });
    const k = overAt(kept.engine, canvas, 1, 1, 'plank');
    assert.deepEqual([k.ok, k.tip], [false, 'You are keeping it.']);
    runDrop(kept.engine, k, 'plank');
    assert.deepEqual(kept.calls, [['toast', 'You are keeping it.']]);
  });
});
