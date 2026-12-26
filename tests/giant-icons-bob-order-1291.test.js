/**
 * #1291 & Austin 2026-12-18: Placed Giant Icons settle firmly to the ground like original Glitch
 * (no floating/bobbing lift), keeping one stable draw order and aligned hit box at rest.
 * Draws eleven Icons in a home room with the real feature (vendored Pixi in a vm, as
 * tests/giant-icons-home.test.js), runs for 20 s and sorts the layer each frame with
 * game.js's own entityOrder (read from the source): the order never changes, the picture stays
 * settled on its ground rest (zero lift), and the hit box stays aligned.
 * Run: node --test tests/giant-icons-bob-order-1291.test.js
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
g.window = g; g.self = g; g.globalThis = g;
vm.createContext(g);
vm.runInContext(readFileSync(join(ROOT, 'public/vendor/pixi/pixi-8.23.0.min.js'), 'utf8'), g);
const PIXI = g.PIXI;
globalThis.PIXI = PIXI;
globalThis.Image = class { constructor() { this.naturalWidth = 40; this.naturalHeight = 30; this.width = 40; this.height = 30; } };
const { installPixiFixes } = await import('../public/js/pixi-fixes.js?v=61fd7b8a');
installPixiFixes(PIXI);
const { giantIconsFeature } = await import('../public/js/features/giant-icons-feature.js?v=a33ed2a5');

// game.js's comparator, verbatim from the source.
const src = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
const body = src.match(/function entityOrder\(a, b\) \{([\s\S]*?)\n\}/)[1];
const entityOrder = new Function('a', 'b', body);

const GIANTS = ['alph', 'cosma', 'friendly', 'grendaline', 'humbaba', 'lem', 'mab', 'pot', 'spriggan', 'ti', 'zille'];

it('#1291 / 2026-12-18: placed Icons sit grounded at rest (no bob) and keep one draw order', () => {
  let clock = 1_000_000;
  const targets = [];
  const engine = {
    PIXI, mode: 'solo', started: true, inv: {}, player: { x: 4000, y: 600, scale: { x: 1 } }, platforms: [], groundY: 600,
    pc: { level: 12, currants: 0, mood: 10, energy: 10, maxMood: 100, maxEnergy: 100, xp: 0, imagination: 0, imaginationUpgrades: [] },
    learnedSkills: [], streetTsid: 'RH_HOME_INT', entityLayer: new PIXI.Container(),
    setData() {}, pushActivity() {}, toast() {}, refreshPack() {}, updateHud() {}, save() {}, param: () => null,
    playSound() {}, achievement() {}, grantAchievement() {}, transientInstance: () => false,
    homeContext: () => ({ inHome: true, owned: true, room: 'interior' }),
    offerQuestDialogue() {}, query: () => null,
    register(t) { const x = { ...t }; targets.push(x); return x; },
    unregister(t) { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); t.sprite?.destroy?.(); },
  };
  giantIconsFeature._reset();
  giantIconsFeature.init(engine);
  // Two rows as in the report's picture: six on the back row, five in front, 45 px apart (overlapping).
  const rows = GIANTS.map((giant, i) => ({ id: `icon${i}`, giant, x: 300 + (i % 6) * 45, y: i < 6 ? 560 : 600, actions: 20 }));
  giantIconsFeature.restore({ version: 2, placed: { 'home:house': rows } });
  clock += 1000;
  giantIconsFeature.onTick(16, clock, engine);
  const icons = targets.filter((t) => /^icon_/.test(t.classId));
  assert.equal(icons.length, 11, 'all eleven drawn');
  const layer = engine.entityLayer.children;
  const order = () => [...layer].sort(entityOrder).filter((s) => icons.some((t) => t.sprite === s)).map((s) => icons.find((t) => t.sprite === s).classId).join(' ');
  const first = order();
  const seen = new Set([first]);
  const spr = icons[0].sprite;
  const rest = spr.y;
  let low = Infinity;
  let high = -Infinity;
  let keyMoved = 0;
  let boxOff = 0;
  for (let f = 0; f < 20 * 60; f += 1) {
    clock += 16;
    giantIconsFeature.onTick(16, clock, engine);
    seen.add(order());
    // The picture's foot as drawn (world y of its local origin) and the hand-set hit box's bottom.
    const foot = spr.y - spr.pivot.y * spr.scale.y;
    const box = spr.y + (Number(spr._worldHitBelow) || 0);
    if (spr.y !== rest) keyMoved += 1;
    if (Math.abs(foot - box) > 1e-9) boxOff += 1;
    low = Math.min(low, rest - foot);
    high = Math.max(high, rest - foot);
  }
  assert.equal(seen.size, 1, `the Icons' draw order changed ${seen.size - 1} times in 20 s:\n${[...seen].slice(0, 4).join('\n')}`);
  assert.equal(keyMoved, 0, 'the sort key stays at rest');
  assert.equal(boxOff, 0, 'the hit box aligns with the grounded picture');
  assert.equal(low, 0, `the picture stays grounded with zero lift (min ${low})`);
  assert.equal(high, 0, `the picture stays grounded with zero lift (max ${high})`);

  // Owner menu offers Float by default; toggling floats 0-6 px with stable draw order, and Settle grounds it again.
  const firstIcon = icons[0];
  const verbsBefore = giantIconsFeature.verbsFor(firstIcon, engine);
  assert.equal(verbsBefore.find((v) => v.id === 'toggle_float')?.label, 'Float');

  // Float all 11 Icons and verify 0-6 px hover with stable draw order and aligned hit box.
  for (const ic of icons) assert.equal(giantIconsFeature.runVerb(ic, 'toggle_float', engine), true);
  assert.equal(giantIconsFeature.verbsFor(firstIcon, engine).find((v) => v.id === 'toggle_float')?.label, 'Settle');
  assert.equal(giantIconsFeature.save().placed['home:house'][0].float, true, 'float persists in save');

  const seenFloat = new Set([order()]);
  let floatLow = Infinity;
  let floatHigh = -Infinity;
  let floatKeyMoved = 0;
  let floatBoxOff = 0;
  for (let f = 0; f < 20 * 60; f += 1) {
    clock += 16;
    giantIconsFeature.onTick(16, clock, engine);
    seenFloat.add(order());
    const foot = spr.y - spr.pivot.y * spr.scale.y;
    const box = spr.y + (Number(spr._worldHitBelow) || 0);
    if (spr.y !== rest) floatKeyMoved += 1;
    if (Math.abs(foot - box) > 1e-9) floatBoxOff += 1;
    floatLow = Math.min(floatLow, rest - foot);
    floatHigh = Math.max(floatHigh, rest - foot);
  }
  assert.equal(seenFloat.size, 1, `floated Icons changed draw order ${seenFloat.size - 1} times`);
  assert.equal(floatKeyMoved, 0, 'floated sort key stays at rest');
  assert.equal(floatBoxOff, 0, 'floated hit box rides with the picture');
  assert.ok(floatLow < 0.1 && floatHigh > 5.9 && floatHigh <= 6, `floated picture hovers 0-6 px (${floatLow.toFixed(2)}-${floatHigh.toFixed(2)})`);

  // Settle returns the Icon immediately to 0 lift and clears row.float.
  assert.equal(giantIconsFeature.runVerb(firstIcon, 'toggle_float', engine), true);
  assert.equal(spr.pivot.y, 0, 'Settle immediately zeros pivot.y');
  assert.equal(spr._worldHitBelow, 0, 'Settle immediately zeros _worldHitBelow');
  assert.equal(giantIconsFeature.save().placed['home:house'][0].float, undefined, 'Settle clears float from save');
  assert.equal(giantIconsFeature.verbsFor(firstIcon, engine).find((v) => v.id === 'toggle_float')?.label, 'Float');
});
