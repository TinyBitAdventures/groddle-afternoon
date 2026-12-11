// The Emotional Bear's emotes and pack icon at the size they are drawn (lane bearanim1206, Austin
// 2026-12-06 on a 2x Mac, live /play/online/: Anthropomorphize "showed something that looks like it
// could be upscaled"). Anthropomorphize plays the hug scene in the 220 x 226 box scaled 1.18 (the
// solo .emotional-bear-fx), the online target sees the emotes min(46vw, 260px) wide (.pverb-fx), and
// both drew the 219 px 1x file: 2.4 device px for each of its own on a 2x screen. Each emote now has
// an @3x copy from Tiny Speck's CC0 SWF (tools/emote-art/bears.py), picked by
// emotionalBearAnimationUrl, and the pack icon's four states have 3x renders routed by hiresIconUrl.
// Austin 2026-12-06 picked 3x over 4x for the download: sharp on a 2x screen, 1.2 device px for each
// of the file's own on a 3x phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { EMOTIONAL_BEAR_ACTIONS, emotionalBearAnimationUrl } from '../public/js/emotional-bear.js?v=982d25a0';
import { hiresIconUrl } from '../public/js/icon-hires.js?v=98d6b0b8';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const read = (rel) => readFileSync(join(pub, rel), 'utf8');
const ANIMATIONS = [...new Set(Object.values(EMOTIONAL_BEAR_ACTIONS).map((a) => a.animation))];
/** Device px for each css px the art must hold in full: a 2x screen (Retina Macs, most phones). */
const DPR_SHARP = 2;
/** A 3x phone: the file may spend at most this many device px on one of its own (emotional-bear.js FX_SLACK). */
const DPR_MAX = 3;
const SLACK = 1.25;

/** A WebP's canvas (VP8X) or still (VP8 / VP8L) size. */
function webpSize(rel) {
  const b = readFileSync(join(pub, rel));
  assert.equal(b.toString('ascii', 0, 4), 'RIFF', rel);
  const id = b.toString('ascii', 12, 16);
  if (id === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (id === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
  }
  if (id === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  throw new Error(`${rel}: ${id}`);
}

/** The animation frames and their total time. */
function webpAnim(rel) {
  const b = readFileSync(join(pub, rel));
  let frames = 0;
  let ms = 0;
  for (let i = 12; i + 8 <= b.length;) {
    const id = b.toString('ascii', i, i + 4);
    const len = b.readUInt32LE(i + 4);
    if (id === 'ANMF') { frames += 1; ms += b.readUIntLE(i + 8 + 12, 3); }
    i += 8 + len + (len & 1);
  }
  return { frames, ms };
}

/** The css boxes the game draws an emote in: [label, box w, box h, transform scale]. */
function drawnBoxes() {
  const css = read('style.css');
  const img = /\.emotional-bear-fx img \{[^}]*?width: (\d+)px;[^}]*?height: (\d+)px;/.exec(css);
  assert.ok(img, '.emotional-bear-fx img size');
  const anthro = /\.emotional-bear-fx\.is-anthropomorphize \{[^}]*?scale\(([\d.]+)\)/.exec(css);
  assert.ok(anthro, 'Anthropomorphize scale');
  const mp = /\.pverb-fx img \{ width: min\(\d+vw, (\d+)px\); height: auto;/.exec(read('js/features/player-verbs-mp-feature.js'));
  assert.ok(mp, '.pverb-fx img width');
  return [
    ['solo emote', +img[1], +img[2], 1],
    ['Anthropomorphize', +img[1], +img[2], +anthro[1]],
    ['online target overlay', +mp[1], Infinity, 1],
  ];
}

test('every emote is drawn from a file with 2 px for each css px it covers (and within the slack at 3x), at every size the game draws it', () => {
  const boxes = drawnBoxes();
  for (const anim of ANIMATIONS) {
    const [w1, h1] = webpSize(`assets/sprites/emotional-bear/${anim}.webp`);
    for (const [label, bw, bh, scale] of boxes) {
      // object-fit: contain (height: auto for the online one): the picture's css width, then the transform.
      const cssW = w1 * Math.min(bw / w1, bh / h1) * scale;
      const url = emotionalBearAnimationUrl(anim, { drawnCssPx: bw * scale, dpr: DPR_SHARP });
      assert.ok(existsSync(join(pub, url)), `${anim} ${label}: ${url}`);
      const [w] = webpSize(url);
      assert.ok(w >= cssW * DPR_SHARP, `${anim} ${label}: ${url} is ${w} px for ${cssW.toFixed(1)} css px (${(cssW * DPR_SHARP).toFixed(0)} device px at ${DPR_SHARP}x)`);
      const url3 = emotionalBearAnimationUrl(anim, { drawnCssPx: bw * scale, dpr: DPR_MAX });
      const [w3] = webpSize(url3);
      assert.ok((cssW * DPR_MAX) / w3 <= SLACK, `${anim} ${label}: ${url3} is ${w3} px for ${(cssW * DPR_MAX).toFixed(0)} device px at ${DPR_MAX}x`);
    }
  }
});

test('the sharp copy is the same scene: same shape, frames and time as the 1x file', () => {
  for (const anim of ANIMATIONS) {
    const one = `assets/sprites/emotional-bear/${anim}.webp`;
    const three = `assets/sprites/emotional-bear/${anim}@3x.webp`;
    const [w1, h1] = webpSize(one);
    const [w3, h3] = webpSize(three);
    assert.ok(Math.abs(w3 / h3 - w1 / h1) < 0.02, `${anim}: ${w3} x ${h3} vs ${w1} x ${h1}`);
    assert.ok(w3 >= w1 * 2.9 && w3 <= w1 * 3.1, `${anim}: ${w3} is about 3 x ${w1}`);
    const a1 = webpAnim(one);
    const a3 = webpAnim(three);
    assert.equal(a3.ms, a1.ms, `${anim}: plays for the overlay's time`);
    assert.ok(Math.abs(a3.frames - a1.frames) <= 8, `${anim}: ${a3.frames} pictures vs ${a1.frames}`);
    assert.ok(!existsSync(join(pub, `assets/sprites/emotional-bear/${anim}@4x.webp`)), `${anim}@4x.webp is gone (Austin: 3x)`);
  }
});

test('the 1x file stays where it already holds up (1x screens), the sharp copy where it would stretch', () => {
  assert.equal(emotionalBearAnimationUrl('hug', { drawnCssPx: 220, dpr: 1 }), 'assets/sprites/emotional-bear/hug.webp');
  assert.equal(emotionalBearAnimationUrl('hug', { drawnCssPx: 259.6, dpr: 1 }), 'assets/sprites/emotional-bear/hug.webp');
  assert.equal(emotionalBearAnimationUrl('hug', { drawnCssPx: 259.6, dpr: 2 }), 'assets/sprites/emotional-bear/hug@3x.webp');
  assert.equal(emotionalBearAnimationUrl('kiss', { drawnCssPx: 220, dpr: 2 }), 'assets/sprites/emotional-bear/kiss@3x.webp');
  assert.equal(emotionalBearAnimationUrl('moon', { drawnCssPx: 0, dpr: 3 }), 'assets/sprites/emotional-bear/moon@3x.webp');
  // Both overlays ask for it by the size they draw.
  assert.match(read('game.js'), /emotionalBearAnimationUrl\(animation, \{ drawnCssPx, dpr: window\.devicePixelRatio \}\)/);
  assert.match(read('js/features/player-verbs-mp-feature.js'), /emotionalBearAnimationUrl\(overlay\.anim, \{ drawnCssPx: img\.getBoundingClientRect\(\)\.width, dpr: globalThis\.devicePixelRatio \}\)/);
  assert.doesNotMatch(read('game.js'), /art\.src = `assets\/sprites\/emotional-bear\/\$\{animation\}\.webp/);
});

test('the pack icon has a 3x render of each of its four states, exactly 3 x the 1x', () => {
  for (const state of ['plain', 'kiss', 'moon', 'moon_kiss']) {
    const one = `assets/sprites/emotional-bear/iconic_${state}.webp`;
    const hi = hiresIconUrl(one);
    assert.equal(hi, `assets/sprites/emotional-bear/iconic_${state}@3x.webp`, state);
    assert.ok(existsSync(join(pub, hi)), hi);
    const [w, h] = webpSize(one);
    assert.deepEqual(webpSize(hi), [w * 3, h * 3], state);
    assert.equal(hiresIconUrl(`${one}?v=1`), `assets/sprites/emotional-bear/iconic_${state}@3x.webp?v=1`);
  }
  assert.equal(hiresIconUrl('assets/sprites/emotional-bear/hug.webp'), null);
});
