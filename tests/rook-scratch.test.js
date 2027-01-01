/**
 * The screen rooks of a Rook attack: rooks walk onto the screen, scratch and peck it, and the
 * damage heals over time (Austin 2026-12-01, as Glitch had them).
 * Source: glitch-client RookManager.as (onceASecond 666-671, startAttack/stopAttack/scatterRAVs
 * 1489-1575, onHealLoop 1585-1660, onAttackLoop 1662-1711, the movers and handlers 1713-2235),
 * RookAttackView.as, RookScratchDamageView.as, RookPeckDamageView.as, TSMainView.as 313-320 (the
 * containers take no mouse); the art is glitch-overlays rook_attack.swf / rook_attack_fx.swf
 * (GSJS inc_data_overlays.js 27-28). The stylesheet with the numbers is lost: the settings are ours.
 * Remake: js/rook-scratch.js (rules), js/rook-scratch-art.js (tools/rook-scratch/build.mjs),
 * js/features/rook-scratch-feature.js, rook-attack-feature's rookScreenState.
 * Run: node --test tests/rook-scratch.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PECK_STAGES,
  ROOK_SCRATCH_SETTINGS,
  ROOK_STATE,
  SCRATCH_HEALS,
  allowedRooks,
  beakPoint,
  createRookScratch,
  healMs,
  offscreenPoint,
  peckStage,
  rakeMs,
  screenAttackWindow,
  sequenceFrame,
  tearSpan,
} from '../public/js/rook-scratch.js?v=844007cc';
import { ROOK_SCRATCH_ART } from '../public/js/rook-scratch-art.js?v=cba8ad5a';
import { demoSettings, makeScratchLayer, reducedMotion, rookScratchFeature, scratchArtBytes, seededRng } from '../public/js/features/rook-scratch-feature.js?v=883fd203';
import { rookAttackFeature } from '../public/js/features/rook-attack-feature.js?v=a42ba643';
import { createRookAttack } from '../public/js/rook-attack.js?v=ece35313';
import { check as checkArt } from '../tools/rook-scratch/build.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const S = ROOK_SCRATCH_SETTINGS;
const VIEW = { w: 960, h: 408 };

/** A generator that answers from a list, then repeats its last answer. */
const scripted = (...xs) => {
  let i = 0;
  return () => xs[Math.min(i++, xs.length - 1)];
};
/** Run the engine from t0 to t1 in 50 ms steps. */
function run(e, t0, t1, input) {
  for (let t = t0; t <= t1; t += 50) e.update(t, { view: VIEW, ...input });
  return t1;
}

describe('when the screen rooks come (onceASecond, startAttack, stopAttack, scatterRAVs)', () => {
  const at = (o) => screenAttackWindow({ phase: 'build_up', seenBeats: 1, beatAt: 10000, now: 20000, ...o });
  it('not before the street has seen a wing beat (min_wing_beat_cnt_for_attack)', () => {
    assert.equal(at({ seenBeats: 0 }), 'off');
    assert.equal(at({}), 'on');
  });
  it('a few seconds after the wing beat, for attack_length_ms, then they leave', () => {
    assert.equal(at({ now: 10000 + S.startDelayMs - 1 }), 'scatter');
    assert.equal(at({ now: 10000 + S.startDelayMs }), 'on');
    assert.equal(at({ now: 10000 + S.startDelayMs + S.attackLengthMs }), 'on');
    assert.equal(at({ now: 10000 + S.startDelayMs + S.attackLengthMs + 1 }), 'off');
  });
  it('scattered while the Rook swoops and while it is stunned (the countdown, 408)', () => {
    assert.equal(at({ swooping: true }), 'scatter');
    assert.equal(at({ phase: 'stunned' }), 'scatter');
    assert.equal(at({ phase: 'angry' }), 'on');
  });
  it('never in the herald, nor once the Rook is beaten or gone', () => {
    for (const phase of ['herald', 'dead', 'departed', undefined]) assert.equal(at({ phase }), 'off', phase);
  });
  it('one rook, then one more for each wing beat, at most rooksMax (allowed_cnt)', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 9].map((n) => allowedRooks(n)), [1, 1, 2, 3, 3, 3]);
  });
});

describe('the attack loop (onAttackLoop 1662-1711, onRAVAtOffscreenPt 2077-2088)', () => {
  it('does nothing on its do-nothing chance', () => {
    const e = createRookScratch({ rng: scripted(0.1), view: VIEW });
    e.update(0, { window: 'on', allowed: 3, view: VIEW });
    assert.equal(e.rooks.length, 0, 'rav_chance_attack_loop_will_do_nothing');
  });
  it('a rook off screen scratches (always, here) while fewer than scratchMax tears show', () => {
    // 0.9: past the do-nothing chance; 0: every other roll succeeds (scratch, peck, ...).
    let n = 0;
    const e = createRookScratch({ rng: () => (n++ % 2 === 0 ? 0.9 : 0), view: VIEW });
    let t = 0;
    for (let i = 0; i < 400; i++, t += 100) {
      e.update(t, { window: 'on', allowed: 3, view: VIEW });
      assert.ok(e.damages.filter((d) => d.kind === 'scratch').length <= S.scratchMax, `at most ${S.scratchMax} tears`);
      assert.ok(e.rooks.length <= 3, 'at most allowed rooks');
    }
    assert.ok(e.log.includes('scratch'));
  });
  it('adds rooks one loop at a time up to the allowed count', () => {
    const e = createRookScratch({ rng: seededRng(5), view: VIEW, settings: { ...S, attackIdleChance: 0 } });
    e.update(0, { window: 'on', allowed: 2, view: VIEW });
    assert.equal(e.rooks.length, 1);
    run(e, 50, S.attackLoopMs, { window: 'on', allowed: 2 });
    assert.equal(e.rooks.length, 2);
    run(e, S.attackLoopMs + 50, S.attackLoopMs * 4, { window: 'on', allowed: 2 });
    assert.equal(e.rooks.length, 2);
  });
  it('pecks land near the edges and the top, never the middle (getNewBeakPt)', () => {
    const rng = seededRng(11);
    for (let i = 0; i < 300; i++) {
      const p = beakPoint(rng, VIEW);
      assert.ok(p.x < S.beakEdge || p.x > VIEW.w - S.beakEdge || p.y < S.beakEdge, JSON.stringify(p));
    }
  });
  it('rooks come and go from outside the view (getOffscreenPtForRav)', () => {
    const rng = seededRng(3);
    const p5 = S.placementPad * 5;
    for (let i = 0; i < 300; i++) {
      const p = offscreenPoint(rng, VIEW);
      assert.ok(p.x < -p5 || p.x > VIEW.w + p5 || p.y < -p5 || p.y > VIEW.h + p5);
    }
  });
});

describe('a scratch (moveRAVToScratch) and its heal (onHealLoop)', () => {
  it('rakes the tear in from the right as the rook comes, then heals in four steps and is gone', () => {
    const e = createRookScratch({ rng: seededRng(2), settings: demoSettings(S, 1000), view: VIEW });
    e.update(0, { window: 'off', view: VIEW });
    const tear = e.forceScratch(0);
    assert.equal(tearSpan(tear, 0), null, 'nothing before the rook reaches the screen');
    const spans = [];
    for (let t = 0; t <= rakeMs(); t += 100) {
      const s = tearSpan(tear, t);
      if (s) spans.push(s.left);
    }
    assert.ok(spans.length > 10);
    for (let i = 1; i < spans.length; i++) assert.ok(spans[i] <= spans[i - 1], 'the tear grows leftwards');
    run(e, 50, rakeMs() + 100, { window: 'off' });
    assert.equal(tear.heal, 0, 'ready to heal once raked in (heal_cnt 0)');
    const rights = [];
    let t = rakeMs() + 100;
    while (e.damages.includes(tear) && t < 20000) {
      t += 50;
      e.update(t, { window: 'off', view: VIEW });
      const s = tearSpan(tear, t);
      if (s) rights.push(s.right);
    }
    assert.ok(!e.damages.includes(tear), 'healed away');
    assert.equal(tear.heal, SCRATCH_HEALS);
    for (let i = 1; i < rights.length; i++) assert.ok(rights[i] <= rights[i - 1], 'each heal pulls the right edge back');
    assert.equal(e.rooks.length, 0, 'the rook left: no attack was on');
  });
  it('the heal loop picks nothing on its do-nothing chance, and lets damage be otherwise', () => {
    const e = createRookScratch({ rng: seededRng(9), settings: { ...S, healLoopMs: 1000, healIdleChance: 100 }, view: VIEW });
    e.update(0, { window: 'off', view: VIEW });
    const tear = e.forceScratch(0);
    run(e, 50, 30000, { window: 'off' });
    assert.equal(tear.heal, 0, 'never healed');
  });
  it('a scatter takes away tears not yet raked in (removeUnReadyRSDVs), and the rooks fly off and wait', () => {
    const e = createRookScratch({ rng: seededRng(4), view: VIEW });
    e.update(0, { window: 'on', allowed: 1, view: VIEW });
    const tear = e.forceScratch(10);
    e.update(500, { window: 'scatter', allowed: 1, view: VIEW });
    assert.ok(!e.damages.includes(tear));
    run(e, 550, 20000, { window: 'scatter', allowed: 1 });
    assert.ok(e.rooks.length >= 1 && e.rooks.every((r) => r.state === ROOK_STATE.SCATTERED && !r.visible));
    // Back on: the scattered come back into the mix.
    run(e, 20050, 20000 + S.attackLoopMs * 3, { window: 'on', allowed: 1 });
    assert.ok(e.rooks.some((r) => r.visible));
  });
  it('when the attack stops the rooks leave for good; the damage stays and heals', () => {
    const e = createRookScratch({ rng: seededRng(8), settings: demoSettings(S, 800), view: VIEW });
    run(e, 0, 30000, { window: 'on', allowed: 3 });
    const had = e.damages.length;
    run(e, 30050, 40000, { window: 'off' });
    assert.equal(e.rooks.length, 0);
    assert.ok(had > 0, 'damage was done');
    run(e, 40050, 400000, { window: 'off' });
    assert.equal(e.damages.length, 0, 'all healed');
  });
});

describe('a peck (moveRAVToPeck, onRAVAtPeckPt, onRavPeckAnimationSeqComplete)', () => {
  it('walks in, pecks a hole a stage deeper as the beak lands, and the hole heals stage by stage', () => {
    const e = createRookScratch({ rng: seededRng(21), settings: demoSettings(S, 700), view: VIEW });
    e.update(0, { window: 'off', view: VIEW });
    const hole = e.forcePeck(0);
    assert.ok(hole && hole.by, 'the rook is on its way');
    let t = 0;
    while (!hole.visible && t < 30000) e.update((t += 50), { window: 'off', view: VIEW });
    assert.ok(hole.visible, 'reached');
    // The hole keeps its old stage until the beak lands (rav_peck_damage_frame1A).
    assert.equal(peckStage(hole, t), hole.stage - 1);
    let top = 0;
    while (hole.by && t < 60000) {
      e.update((t += 50), { window: 'off', view: VIEW });
      top = Math.max(top, hole.stage);
    }
    assert.ok(top >= 1 && top <= PECK_STAGES);
    // Healing: one stage at a time, never while a rook is on it.
    const stages = [];
    while (e.damages.includes(hole) && t < 200000) {
      e.update((t += 50), { window: 'off', view: VIEW });
      if (stages.at(-1) !== hole.stage) stages.push(hole.stage);
    }
    assert.ok(!e.damages.includes(hole));
    for (let i = 1; i < stages.length; i++) assert.equal(stages[i], stages[i - 1] - 1);
  });
  it('a hole a rook is on is not healed', () => {
    const e = createRookScratch({ rng: seededRng(1), settings: demoSettings(S, 100), view: VIEW });
    e.update(0, { window: 'off', view: VIEW });
    const hole = e.forcePeck(0);
    hole.stage = 5;
    hole.visible = true;
    run(e, 50, 3000, { window: 'off' });
    assert.ok(hole.by, 'still walking to it (80 px/s from off screen)');
    assert.equal(hole.stage, 5);
  });
});

describe('the art (tools/rook-scratch/build.mjs)', () => {
  const art = ROOK_SCRATCH_ART;
  it('the files are the ones the module names', async () => {
    assert.deepEqual(await checkArt(), []);
  });
  it('every clip the rules play is there, a cell for every 30 fps frame', () => {
    const names = new Set([...S.idle, ...S.walk1, ...S.walk2, ...S.hop, ...S.fly, S.flyDown, ...S.rotate, 'scratchAttack', ...Object.values(S.damagePecks).flat()]);
    for (const n of names) assert.ok(art.rook.clips[n]?.length > 0, n);
    for (const [peck, f] of Object.entries(S.peckHitFrame)) assert.ok(f < art.rook.clips[peck].length, peck);
    // The source label lengths (rook_attack.swf sprite 265).
    assert.equal(art.rook.clips.scratchAttack.length, 76);
    assert.equal(art.rook.clips.walk1.length, 24);
  });
  it('every cell sits on its page', () => {
    for (const [page, x, y, w, h] of art.rook.cells) {
      const p = art.rook.pages[page];
      assert.ok(x >= 0 && y >= 0 && x + w <= p.w && y + h <= p.h);
    }
    for (const [, x, y, w, h] of art.fx.cells) assert.ok(x + w <= art.fx.page.w && y + h <= art.fx.page.h);
    assert.equal(Object.keys(art.fx.pecks).length, 6);
    for (const cells of Object.values(art.fx.pecks)) assert.equal(cells.length, PECK_STAGES);
  });
  it('the scratch rook and its tear share the stage: the tear ends where the rook lands', () => {
    const tear = art.fx.tear;
    assert.equal(tear.heals.length, SCRATCH_HEALS);
    assert.ok(tear.heals.at(-1).at(-1) <= tear.reveal.at(-1), 'the last heal leaves nothing');
    const landed = sequenceFrame({ names: ['scratchAttack'], loop: false, start: 0 }, 10000);
    const [, , , w, , ox, , z] = art.rook.cells[landed.cell];
    // The landed rook stands over the tear's left end.
    assert.ok(ox < tear.reveal.at(-1) + 200 && ox + w / z > tear.reveal.at(-1));
  });
  it('decoded memory stays modest (about 16 MB, only while an attack or its damage is on)', () => {
    const bytes = scratchArtBytes();
    assert.ok(bytes < 18 * 1024 * 1024, `${(bytes / 1048576).toFixed(1)} MB`);
  });
});

/** A small stand-in for Pixi's containers, enough for the layer and the feature. */
function fakePixi() {
  class Container {
    constructor() {
      this.children = [];
      this.eventMode = 'passive';
      this.interactiveChildren = true;
      this.visible = true;
      this.destroyed = false;
      this.label = '';
      this.scale = { set() {} };
    }
    addChild(...c) {
      this.children.push(...c);
      return c[0];
    }
    getChildIndex(c) {
      return this.children.indexOf(c);
    }
    setChildIndex(c, i) {
      this.children.splice(this.children.indexOf(c), 1);
      this.children.splice(i, 0, c);
    }
    destroy() {
      this.destroyed = true;
    }
  }
  return { Container, Sprite: Container, Rectangle: class {} };
}

describe('the layer takes no clicks (TSMainView.as 313-320)', () => {
  it('nothing in it is hit-tested, and the hint stays above it', () => {
    const L = makeScratchLayer(fakePixi());
    assert.equal(L.root.eventMode, 'none');
    assert.equal(L.root.interactiveChildren, false);
    assert.equal(L.root.label, 'world-overlay', 'game.js orderPromptLayer keeps the interaction hint above');
    for (const c of L.root.children) assert.equal(c.eventMode, 'none');
  });
  it('the feature makes no page element but the clear layer of js/ui/rook-overlay.js (I904, tests/rook-overlay.test.js)', () => {
    const src = readFileSync(join(root, 'public/js/features/rook-scratch-feature.js'), 'utf8');
    assert.doesNotMatch(src, /document\.(createElement|body)|appendChild\(/);
    assert.doesNotMatch(src, /eventMode = '(static|dynamic)'/);
  });
});

describe('prefers-reduced-motion', () => {
  it('reads the media query', () => {
    assert.equal(reducedMotion({ matchMedia: () => ({ matches: true }) }), true);
    assert.equal(reducedMotion({ matchMedia: () => ({ matches: false }) }), false);
    assert.equal(reducedMotion({}), false);
  });
  it('draws no rooks and no damage, even mid-attack', () => {
    const was = globalThis.matchMedia;
    globalThis.matchMedia = () => ({ matches: true });
    try {
      rookScratchFeature._reset();
      const data = {};
      const stage = new (fakePixi().Container)();
      const engine = {
        started: true, stage, PIXI: fakePixi(), mode: 'solo', streetTsid: 'GX', camera: { w: 960, h: 408 },
        param: () => null, setData: (k, v) => { data[k] = v; },
        query: () => ({ phase: 'angry', wingBeats: 2, swooping: false }),
      };
      rookScratchFeature.onTick(16, Date.now(), engine);
      const st = rookScratchFeature._state();
      st.sim.forceScratch(Date.now());
      rookScratchFeature.onTick(16, Date.now() + 300, engine);
      assert.equal(data.scratchState, 'reduced');
      assert.equal(st.sim.rooks.length, 0);
      assert.equal(st.sim.damages.length, 0);
      assert.equal(st.art, 'none', 'nothing loaded');
    } finally {
      globalThis.matchMedia = was;
      rookScratchFeature._reset();
    }
  });
});

describe('the attack it follows (rook-attack-feature rookScreenState), solo and online', () => {
  it('solo: this street\'s attack, its phase and wing beats; null elsewhere', () => {
    const t = Date.now();
    const a = createRookAttack({ tsid: 'GHERE', now: t, heraldMs: 0 });
    a.wingBeats = 2;
    rookAttackFeature.restore({ active: a }, {});
    assert.deepEqual(rookAttackFeature.rookScreenState({ streetTsid: 'GHERE' }), { phase: 'build_up', wingBeats: 2, swooping: false });
    assert.equal(rookAttackFeature.rookScreenState({ streetTsid: 'GELSE' }), null);
    rookAttackFeature.restore({}, {});
  });
  it('online: the realtime server\'s attack carries the same wing beats (rook-mp attackFromServer), no server change', () => {
    const src = readFileSync(join(root, 'public/js/rook-mp.js'), 'utf8');
    assert.match(src, /wingBeats: Math\.max\(0, Math\.floor\(num\(raw\.wingBeats\)\)\)/);
    const feat = readFileSync(join(root, 'public/js/features/rook-attack-feature.js'), 'utf8');
    assert.match(feat, /rookScreenState\(engine\) \{\s*const a = here\(engine\);/, 'here() is the server\'s attack online');
  });
  it('is registered after rook-attack', () => {
    const idx = readFileSync(join(root, 'public/js/features/index.js'), 'utf8');
    assert.ok(idx.indexOf('rookScratchFeature') > idx.indexOf('rookAttackFeature'));
    assert.ok(existsSync(join(root, 'public/js/rook-scratch-art.js')));
  });
});
