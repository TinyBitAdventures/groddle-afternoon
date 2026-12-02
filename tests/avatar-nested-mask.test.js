/**
 * Nested Flash masks in avatar articles (#909, G1365). A mask layer placed
 * inside another mask's range is clipped by it too: what it covers shows only
 * where both masks cover. tools/avatar-compositor/rig.mjs flattenList used to
 * keep only the inner mask, so the Tracy Turnblad hair's front lock (cut to a
 * thin strand by crescent mask 2) drew as a wide grey panel over the face, and
 * eight clothes lost an outer mask the same way.
 *
 * The SWF check: tools/avatar-compositor/masks.mjs reads each part's mask
 * layers straight from the SWF display lists (a stack of open masks, as the
 * Flash player and Ruffle keep it), and every shipped article's parts must
 * draw the same shapes in the same order under the same masks at every core
 * frame, with every shape they use in the file (no lost shapes).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { flattenSprite, shapeIds } from '../tools/avatar-compositor/rig.mjs';
import { readSwf } from '../tools/avatar-compositor/swf.mjs';
import { maskChains, nestedMaskSprites, opsChains } from '../tools/avatar-compositor/masks.mjs';
import { CORE_FRAMES } from '../public/js/avatar-anims.js?v=fb921bf4';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'public/assets/avatar');
const AUDIT = join(ROOT, '..');
const AVATARS = join(AUDIT, 'glitch-avatars');
const noSwfs = existsSync(AVATARS) ? false : 'needs tinyspeck/glitch-avatars beside the repo';
const manifest = JSON.parse(readFileSync(join(ROOT, 'tools/avatar-compositor/catalog.json'), 'utf8'));
const article = (type, name) => JSON.parse(readFileSync(join(DATA, 'articles', type, `${name}.json`), 'utf8'));
const swfOf = (data) => readSwf(join(AUDIT, data.source.replace(/ \(CC0\)$/, '')));

/** Every catalog article: { type, name, partsFrom }. */
const ARTICLES = Object.entries(manifest.articles).flatMap(([type, entries]) => entries.map((e) => ({
  type, name: typeof e === 'string' ? e : e.name, partsFrom: (typeof e === 'object' && e.partsFrom) || {},
})));

/** The articles whose parts nest a mask inside a mask at a core frame (2026-12-02). */
const NESTED = [
  'coat/france_coat', 'coat/long_poncho_coat', 'dress/chinese_dress', 'dress/fashion_chinese', 'dress/geisha_kimono',
  'dress/spring_dress', 'dress/toga_female', 'hair/tracy_turnblad_hair', 'skirt/flower_print_skirt',
];

describe('nested Flash masks (#909)', () => {
  it('a mask inside another mask keeps both: the content is clipped by each', () => {
    const P = (depth, id, extra = {}) => ({ op: 'place', depth, id, matrix: [1, 0, 0, 1, 0, 0], ...extra });
    const swf = {
      sprites: new Map([[1, { frames: [[P(1, 10), P(2, 11, { clipDepth: 7 }), P(3, 12, { clipDepth: 6 }), P(4, 13), P(5, 14), P(7, 15), P(8, 16)]], frameCount: 1, labels: [] }]]),
      kinds: new Map([[10, 'shape'], [11, 'shape'], [12, 'shape'], [13, 'shape'], [14, 'shape'], [15, 'shape'], [16, 'shape']]),
    };
    const chains = opsChains(flattenSprite(swf, 1, 1));
    assert.deepEqual(chains, [
      { s: 10, masks: [] },
      { s: 13, masks: [[11], [12]] },
      { s: 14, masks: [[11], [12]] },
      { s: 15, masks: [[11]] },
      { s: 16, masks: [] },
    ]);
    assert.deepEqual(chains, maskChains(swf, 1, 1));
  });

  it('Tracy Turnblad hair: the front lock is cut by the crescent mask (shape 2) when standing', { skip: noSwfs }, () => {
    const data = article('hair', 'tracy_turnblad_hair');
    const part = data.parts.sideHair;
    const v = part.variants[part.frames === 0 ? 0 : part.frames[CORE_FRAMES.indexOf(801)]];
    const chains = opsChains(v);
    for (const lock of [4, 5]) {
      const around = chains.filter((c) => c.s === lock);
      assert.ok(around.length, `shape ${lock} is drawn`);
      for (const c of around) assert.ok(c.masks.flat().includes(2), `shape ${lock} masked by ${JSON.stringify(c.masks)}, not by 2`);
    }
    assert.ok(data.shapes['2'], 'shape 2 (the outer mask) is in tracy_turnblad_hair.json');
  });

  it('every article draws what its SWF draws, under the same masks, at every core frame', { skip: noSwfs }, () => {
    const wrong = [];
    for (const { type, name, partsFrom } of ARTICLES) {
      const file = join(DATA, 'articles', type, `${name}.json`);
      if (!existsSync(file)) continue;
      const data = article(type, name);
      const swf = swfOf(data);
      for (const [partName, part] of Object.entries(data.parts)) {
        const id = swf.classes.get(partsFrom[partName] || partName);
        CORE_FRAMES.forEach((n, i) => {
          const v = part.variants[part.frames === 0 ? 0 : part.frames[i]] || [];
          const want = maskChains(swf, id, n);
          const got = opsChains(v);
          if (JSON.stringify(want) !== JSON.stringify(got)) wrong.push(`${type}/${name} ${partName} frame ${n}`);
        });
        const lost = [...shapeIds(part.variants.flat())].filter((s) => !data.shapes[s]);
        if (lost.length) wrong.push(`${type}/${name} ${partName}: shapes ${lost.join(',')} not in the file`);
      }
    }
    assert.deepEqual(wrong.slice(0, 20), [], `${wrong.length} part frames differ from the SWF`);
  });

  it('the articles with nested masks are the nine known ones', { skip: noSwfs }, () => {
    const found = [];
    for (const { type, name, partsFrom } of ARTICLES) {
      const file = join(DATA, 'articles', type, `${name}.json`);
      if (!existsSync(file)) continue;
      const data = article(type, name);
      const swf = swfOf(data);
      const nested = Object.keys(data.parts).some((p) => nestedMaskSprites(swf, swf.classes.get(partsFrom[p] || p), CORE_FRAMES).size);
      if (nested) found.push(`${type}/${name}`);
    }
    // A new one needs a look against a second renderer: node tools/avatar-compositor/reference.mjs --names <type/name>.
    assert.deepEqual(found.sort(), NESTED);
  });
});
