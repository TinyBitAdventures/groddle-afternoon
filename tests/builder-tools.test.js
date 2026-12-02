/**
 * The level builder's tools from the LocoDeco video review (research/coverage/
 * locodeco-video-review-2026-11-29.md items 1 to 5 and the pointer readout): walk mode
 * (js/builder/walk-mode.js), the picker's theme groups and Recent row (picker-groups.js),
 * "What's here?" and the readout (here-list.js), the inspector's Arrange buttons and Duplicate
 * (editor-tools.js), and the first steps (editor-tips.js). Pure parts here; the editor's wiring
 * by its source.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { THEME_GROUPS, GROUP_IDS, themesOf, inGroup, groupCounts, readRecent, pushRecent, recentRows, RECENT_MAX } from '../public/js/builder/picker-groups.js?v=b329eba9';
import { hereList, hereWords, readoutWords, worldPoint } from '../public/js/builder/here-list.js?v=08f7a839';
import { TIPS, readTips, markTip, nextTip, tipsShown } from '../public/js/builder/editor-tips.js?v=875aa565';
import { duplicateOps, moveToLayerOps, DUPLICATE_OFFSET } from '../public/js/builder/editor-tools.js?v=30bedbc2';
import { walkCamera, walkInput, newWalker, walkStep, walkFrame } from '../public/js/builder/walk-mode.js?v=c6268d00';
import { streetWorld } from '../public/js/builder/reach-graph.js?v=39abefe9';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const catalog = JSON.parse(read('public/assets/content/deco-catalog.json')).decos;
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('the picker\'s theme groups (js/builder/picker-groups.js)', () => {
  it('are the ten groups in player words, in the order the review lists them', () => {
    assert.deepEqual(THEME_GROUPS.map((g) => g.label), ['Trees', 'Plants', 'Ground', 'Hills', 'Rocks', 'Clouds', 'Creatures', 'Platforms', 'Signs', 'Sky']);
  });

  it('derive a deco\'s groups from its name and family', () => {
    assert.deepEqual(themesOf({ name: 'tree_coniferous_fg_1', family: 'tree' }), ['trees']);
    assert.deepEqual(themesOf({ name: 'grass_surface', family: 'grass' }), ['plants', 'ground']);
    assert.deepEqual(themesOf({ name: 'heights_face_rock_1', family: 'heights' }), ['hills', 'rocks']);
    assert.deepEqual(themesOf({ name: 'cloud_fluffy_2', family: 'cloud' }), ['clouds']);
    assert.deepEqual(themesOf({ name: 'owl_1', family: 'owl' }), ['creatures']);
    assert.deepEqual(themesOf({ name: 'evenground_platform_long', family: 'evenground' }), ['ground', 'platforms']);
    assert.deepEqual(themesOf({ name: 'groddle_sign_blank', family: 'groddle' }), ['signs']);
    assert.deepEqual(themesOf({ name: 'stars_3', family: 'stars' }), ['sky']);
    assert.deepEqual(themesOf({ name: 'k04_pictureframe_01', family: 'k04' }), [], 'no word, no group: still found by search');
    assert.equal(inGroup({ name: 'bush_3' }, 'plants'), true);
    assert.equal(inGroup({ name: 'bush_3' }, 'trees'), false);
    assert.equal(inGroup({ name: 'bush_3' }, ''), true, 'no group is every row');
  });

  it('every group holds art from the library, and most of the library sits in one', () => {
    const n = groupCounts(catalog);
    assert.deepEqual(Object.keys(n), GROUP_IDS);
    for (const id of GROUP_IDS) assert.ok(n[id] >= 40, `${id}: ${n[id]}`);
    const grouped = catalog.filter((r) => themesOf(r).length).length;
    assert.ok(grouped / catalog.length > 0.6, `${grouped} of ${catalog.length}`);
    // The pieces the designer in the video built ground from are Ground.
    for (const name of ['evenground_platform_long', 'dirt_platform_long', 'patch_dirt_2a']) assert.ok(themesOf(catalog.find((r) => r.name === name)).includes('ground'), name);
  });
});

describe('the picker\'s Recent row (js/builder/picker-groups.js)', () => {
  it('keeps the last twelve placed, newest first, without repeats', () => {
    assert.equal(RECENT_MAX, 12);
    assert.deepEqual(pushRecent([], 'bush_3'), ['bush_3']);
    assert.deepEqual(pushRecent(['a', 'b', 'c'], 'b'), ['b', 'a', 'c']);
    const full = Array.from({ length: 12 }, (_, i) => `d${i}`);
    assert.deepEqual(pushRecent(full, 'new'), ['new', ...full.slice(0, 11)]);
    assert.deepEqual(readRecent(['a', 'a', 3, '', ' b ', null]), ['a', 'b']);
    assert.deepEqual(readRecent('nonsense'), []);
  });

  it('reads back as picker rows, leaving out art that is gone', () => {
    const rows = [{ name: 'bush_3' }, { name: 'rock_1' }];
    assert.deepEqual(recentRows(['rock_1', 'gone', 'bush_3'], rows).map((r) => r.name), ['rock_1', 'bush_3']);
    assert.deepEqual(recentRows(['bush_3'], new Map([['bush_3', rows[0]]])), [rows[0]]);
  });
});

describe('"What\'s here?" (js/builder/here-list.js)', () => {
  const layers = [
    { id: 'sky', z: -3, decos: [{ id: 'd_1', sprite: 'sky_1', z: 0 }] },
    { id: 'middleground', z: 0, decos: [{ id: 'd_2', sprite: 'ground_1', z: 1 }, { id: 'd_3', sprite: 'bush_3', z: 5 }, { id: 'd_4', sprite: 'bush_4', z: 5 }, { id: 'd_9', sprite: 'far', z: 9 }] },
    { id: 'fg', name: 'Foreground', z: 2, decos: [{ id: 'd_5', sprite: 'grass_1', z: 0, hidden: true }] },
    { id: 'off', z: 3, decos: [{ id: 'd_6', sprite: 'x', z: 0 }] },
  ];
  const hit = (layer, d) => d.id !== 'd_9';

  it('lists everything under the pointer, topmost first: geometry, then front layers back, then z and file order', () => {
    const list = hereList(layers, { hit, geo: [{ key: 'platform:plat_1', kind: 'platform', id: 'plat_1' }], hidden: new Set(['off']), locked: new Set(['sky']) });
    assert.deepEqual(list.map((e) => e.key || e.id), ['platform:plat_1', 'd_5', 'd_4', 'd_3', 'd_2', 'd_1']);
    assert.equal(list[1].hiddenInGame, true, 'hidden in the game is listed, marked');
    assert.equal(list[1].layerName, 'Foreground');
    assert.equal(list.at(-1).locked, true, 'a locked layer is listed, marked');
    assert.ok(!list.some((e) => e.id === 'd_6'), 'a layer hidden in the editor is left out');
    assert.ok(!list.some((e) => e.id === 'd_9'), 'only what covers the point');
  });

  it('a layer later in the file is in front of one with the same z, as the renderer stacks them', () => {
    const same = [{ id: 'a', z: 0, decos: [{ id: 'd_1', z: 0 }] }, { id: 'b', z: 0, decos: [{ id: 'd_2', z: 0 }] }];
    assert.deepEqual(hereList(same, { hit: () => true }).map((e) => e.id), ['d_2', 'd_1']);
  });

  it('words each entry by name and where', () => {
    assert.deepEqual(hereWords({ kind: 'geo', geoKind: 'platform', id: 'plat_1' }), { name: 'Line plat_1', where: 'geometry' });
    assert.deepEqual(hereWords({ kind: 'deco', id: 'd_5', sprite: 'grass_1', layerName: 'Foreground', hiddenInGame: true, locked: true }), { name: 'grass_1', where: 'd_5 on Foreground, hidden in the game, locked' });
  });
});

describe('the pointer readout (js/builder/here-list.js)', () => {
  it('shows street x, y and the id on top, and copies the short form', () => {
    const street = { bounds: { l: -3000, t: -1000 } };
    const at = worldPoint(street, { x: 5240.4, y: 819.6 });
    assert.deepEqual(at, { x: 2240, y: -180 });
    assert.deepEqual(readoutWords(at), { text: 'x 2240, y -180', copy: '2240, -180' });
    assert.deepEqual(readoutWords(at, { kind: 'deco', id: 'd_312', sprite: 'bush_3', layerName: 'middleground' }), { text: 'x 2240, y -180 · d_312 bush_3 on middleground', copy: '2240, -180 d_312' });
    assert.deepEqual(readoutWords(at, { kind: 'geo', geoKind: 'ladder', id: 'ladder_2' }), { text: 'x 2240, y -180 · ladder_2 (ladder)', copy: '2240, -180 ladder_2' });
  });
});

describe('Duplicate and Move to layer (js/builder/editor-tools.js)', () => {
  const street = { layers: [{ id: 'middleground', z: 0, decos: [{ id: 'd_1', sprite: 'a', x: 10, y: -50, w: 40, h: 30, z: 2 }, { id: 'd_7', sprite: 'b', x: 0, y: 0, w: 5, h: 5, z: 4, flip: true }] }, { id: 'sky', z: -3, w: 3000, h: 800, decos: [] }] };
  const [mg] = street.layers;

  it('duplicates beside the original, on top of its layer, with new ids', () => {
    const { ops, ids } = duplicateOps(street, 'lane', [{ layer: mg, deco: mg.decos[0] }]);
    assert.deepEqual(ids, ['d_8']);
    assert.deepEqual(ops, [{ op: 'deco.add', street: 'lane', layer: 'middleground', deco: { id: 'd_8', sprite: 'a', x: 10 + DUPLICATE_OFFSET, y: -50 + DUPLICATE_OFFSET, w: 40, h: 30, z: 5 } }]);
    assert.equal(mg.decos[0].id, 'd_1', 'the original is untouched');
  });

  it('several copies keep their stacking among themselves and come back in the picked order', () => {
    const { ops, ids } = duplicateOps(street, 'lane', [{ layer: mg, deco: mg.decos[1] }, { layer: mg, deco: mg.decos[0] }]);
    assert.deepEqual(ids, ['d_9', 'd_8']);
    assert.deepEqual(ops.map((o) => [o.deco.id, o.deco.z]), [['d_8', 5], ['d_9', 6]]);
    assert.equal(ops[1].deco.flip, true);
  });

  it('moves to another layer where the deco appears now, and skips one already there', () => {
    const sky = street.layers[1];
    const ops = moveToLayerOps({ ...street, bounds: { l: -1500, r: 1500, t: -1000, b: 0 } }, 'lane', [{ layer: mg, deco: mg.decos[0] }, { layer: sky, deco: { id: 'd_x', x: 0, y: 0 } }], sky, { sky: { x: 0, y: 0 } });
    assert.equal(ops.length, 1);
    assert.deepEqual(ops[0], { op: 'deco.move', street: 'lane', id: 'd_1', layer: 'sky', set: { x: 1510, y: 950 } });
  });
});

describe('the first steps (js/builder/editor-tips.js)', () => {
  it('are place a ground piece, draw a platform on it, walk on it', () => {
    assert.deepEqual(TIPS.map((t) => t.title), ['Place a ground piece', 'Draw a platform on it', 'Walk on it']);
    for (const t of TIPS) assert.doesNotMatch(`${t.title} ${t.text}`, /\bGlitch\b|—/);
  });

  it('tick in any order, show until done or closed, and read back clean', () => {
    let s = readTips(null);
    assert.deepEqual(s, { done: [], closed: false });
    assert.equal(nextTip(s).id, 'ground');
    assert.equal(tipsShown(s), true);
    s = markTip(s, 'platform');
    assert.equal(nextTip(s).id, 'ground');
    s = markTip(markTip(s, 'nonsense'), 'ground');
    assert.deepEqual(s.done, ['ground', 'platform']);
    s = markTip(s, 'walk');
    assert.equal(nextTip(s), null);
    assert.equal(tipsShown(s), false, 'all done: the box goes');
    assert.equal(tipsShown({ done: [], closed: true }), false, 'closed: the box goes');
    assert.deepEqual(readTips({ done: ['walk', 'x', 'ground'], closed: 'yes' }), { done: ['ground', 'walk'], closed: false });
  });
});

describe('walk mode (js/builder/walk-mode.js) walks with the game\'s own movement', () => {
  // One floor at screen y 940 across 4000 px, a ledge 120 px up at x 2400..2800, a ladder at x 1500 from the floor to a deck at y 640.
  const street = {
    tsid: 'GZTEST000000002', label: 'Walk', bounds: { l: -2000, r: 2000, t: -1000, b: 0 },
    platforms: [
      { id: 'plat_1', x1: -1990, y1: -60, x2: 1990, y2: -60, pc_perm: -1 },
      { id: 'plat_2', x1: 400, y1: -180, x2: 800, y2: -180, pc_perm: -1 },
      { id: 'plat_3', x1: -560, y1: -360, x2: -360, y2: -360, pc_perm: -1 },
    ],
    ladders: [{ id: 'ladder_1', x: -500, y: -60, h: 300 }],
    layers: [], signposts: [],
  };
  const world = streetWorld(street);
  const run = (w, input, frames, extra = {}) => {
    let now = 0;
    for (let i = 0; i < frames; i += 1) { walkStep(w, world, { input, now, frames: 1, ...(i === 0 ? extra : {}) }); now += 1000 / 60; }
    return w;
  };
  const idle = { dir: 0, up: false, down: false };

  it('stands on the floor, walks at the game\'s speed and stops at the street\'s end', () => {
    const w = newWalker(1000, 940, true);
    run(w, { ...idle, dir: 1 }, 60);
    assert.equal(w.body.y, 940);
    assert.equal(w.body.onGround, true);
    assert.ok(w.body.x > 1200 && w.body.x < 1270, `a second of walking: ${w.body.x}`);
    assert.equal(w.facing, 1);
    assert.equal(w.stoodOnLine, true);
    run(w, { ...idle, dir: 1 }, 900);
    assert.equal(w.body.x, 4000 - 24);
  });

  it('a dropped walker falls onto the line under it', () => {
    const w = newWalker(1000, 300);
    run(w, idle, 120);
    assert.equal(w.body.y, 940);
    assert.equal(w.body.onGround, true);
  });

  it('jumps the plain jump (142.5 px) and lands on a ledge 120 px up', () => {
    const w = newWalker(2300, 940, true);
    run(w, idle, 2);
    let top = w.body.y;
    let now = 100;
    walkStep(w, world, { input: { ...idle, dir: 1 }, jumpPressed: true, now, frames: 1 });
    for (let i = 0; i < 90; i += 1) { now += 1000 / 60; walkStep(w, world, { input: { ...idle, dir: 1 }, now, frames: 1 }); top = Math.min(top, w.body.y); if (w.body.onGround && i > 10) break; }
    assert.ok(940 - top > 120 && 940 - top < 145, `apex ${940 - top}`);
    assert.equal(w.body.y, 820, 'on the ledge');
    assert.equal(w.body.onGround, true);
  });

  it('climbs a ladder with Up and steps onto the deck at its top', () => {
    const w = newWalker(1500, 940, true);
    run(w, idle, 2);
    let now = 50;
    walkStep(w, world, { input: { ...idle, up: true }, upPressed: true, now, frames: 1 });
    assert.ok(w.climb, 'on the ladder');
    for (let i = 0; i < 120 && w.climb; i += 1) { now += 1000 / 60; walkStep(w, world, { input: { ...idle, up: true }, now, frames: 1 }); }
    assert.equal(w.climb, null);
    assert.equal(w.body.y, 640, 'on the deck');
  });

  it('keeps the camera on the feet, inside the street', () => {
    assert.deepEqual(walkCamera({ x: 2000, y: 940 }, 1000, 600, 4000, 1000), { x: 1500, y: 400 });
    assert.deepEqual(walkCamera({ x: 10, y: 100 }, 1000, 600, 4000, 1000), { x: 0, y: 0 });
    assert.deepEqual(walkCamera({ x: 3990, y: 990 }, 1000, 600, 4000, 1000), { x: 3000, y: 400 });
    assert.deepEqual(walkCamera({ x: 100, y: 100 }, 1000, 600, 600, 400), { x: -200, y: -100 }, 'a small street sits in the middle');
  });

  it('reads the keys the game reads, and draws the game\'s frames', () => {
    assert.deepEqual(walkInput(new Set(['ArrowLeft'])), { dir: -1, up: false, down: false });
    assert.deepEqual(walkInput(new Set(['d', 'ArrowUp'])), { dir: 1, up: true, down: false });
    assert.deepEqual(walkInput(new Set(['a', 'd'])), { dir: 0, up: false, down: false });
    const w = newWalker(0, 0, true);
    assert.deepEqual(walkFrame(w, 0), { sheet: 'base', cell: 14 }, 'standing: idle0, the base sheet\'s last cell');
    w.body.vx = 3;
    assert.equal(walkFrame(w, 0).sheet, 'base');
    w.body.onGround = false;
    w.body.vy = -5;
    assert.equal(walkFrame(w, 0).sheet, 'jump');
  });
});

describe('the editor wires them in with small hooks (js/builder/editor.js)', () => {
  const src = read('public/js/builder/editor.js');

  it('P walks (the Play button still opens a play-test tab), Ctrl+D duplicates, the inspector shows Arrange', () => {
    assert.match(src, /if \(k === 'p' \|\| k === 'P'\) \{ walk\.toggle\(\); return; \}/);
    assert.match(src, /if \(walk\.key\(e\)\) return;/);
    assert.match(src, /if \(mod && \(k === 'd' \|\| k === 'D'\)\) \{ e\.preventDefault\(\); editTools\.duplicate\(\); return; \}/);
    assert.match(src, /walk\.tick\(app\.ticker\.deltaTime\);/);
    assert.match(src, /playBtn\.addEventListener\('click', playTest\);/);
    assert.equal((src.match(/editTools\.inspectorSection\(\)/g) || []).length, 2, 'one deco and several');
    assert.match(src, /placedFromPicker\(row\);/);
  });

  it('walk mode reuses the game\'s modules and loads the reach module only when walking starts', () => {
    const walk = read('public/js/builder/walk-mode.js');
    for (const m of ['avatar-step', 'movement', 'street-model', 'avatar-vector-sheets', 'avatar-anims']) assert.match(walk, new RegExp(`from '\\.\\./${m}\\.js\\?v=[0-9a-f]{8}'`), m);
    assert.match(walk, /import\('\.\/reach-graph\.js\?v=[0-9a-f]{8}'\)/);
    assert.doesNotMatch(walk, /^import [^;]*reach-graph/m, 'never a static import');
  });

  it('the new modules speak in house words, set text only and add no native selects', () => {
    for (const f of ['walk-mode', 'editor-tools', 'editor-tips', 'here-list', 'picker-groups']) {
      const text = read(`public/js/builder/${f}.js`);
      assert.doesNotMatch(code(text), /\bGlitch\b|—/, `${f}: house copy`);
      assert.doesNotMatch(text, /innerHTML/, f);
      assert.doesNotMatch(text, /el\('select'/, `${f}: no select`);
    }
  });
});
