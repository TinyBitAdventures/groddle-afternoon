/**
 * I406 (ours): the Hall Banner's cloth in a colour the group chooses, a third row in the crest window. White is
 * every group's until they choose, and stays the four-part crest it always was. The cloth is dyed in the banner's
 * own art, its wood and its folds kept (js/hall-extras.js dyeCloth). The site's half: tests/hall-extras-site.test.js.
 *
 * Run: node --test tests/hall-banner-cloth-i406.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { CLOTH_BOXES, CLOTH_COLOURS, CREST_COLOURS, DEFAULT_CREST, EXTRAS_TEXT, crestSvg, crestToSend, dyeCloth, normalizeCrest } from '../public/js/hall-extras.js?v=6d1013ae';

const FOUR = { shape: 'heater', symbol: 'leaf', field: 'blue', charge: 'gold' };

describe('I406: the crest with and without a cloth', () => {
  it('white first, then the crest\'s own twelve colours', () => {
    assert.deepEqual([CLOTH_COLOURS[0].key, CLOTH_COLOURS[0].label], ['', 'White']);
    assert.deepEqual(CLOTH_COLOURS.slice(1), [...CREST_COLOURS]);
    assert.equal(EXTRAS_TEXT.cloth, 'Banner cloth');
  });

  it('no cloth, a white one or one not known is the four parts as before; a known one is kept', () => {
    assert.deepEqual(normalizeCrest(FOUR), FOUR);
    for (const cloth of ['', null, 'mauve', '#ff0000', 'constructor', ['red']]) assert.deepEqual(normalizeCrest({ ...FOUR, cloth }), FOUR);
    assert.deepEqual(normalizeCrest({ ...FOUR, cloth: 'plum' }), { ...FOUR, cloth: 'plum' });
    assert.equal(DEFAULT_CREST.cloth, undefined);
  });

  it('a save always says the cloth, white too', () => {
    assert.deepEqual(crestToSend(FOUR), { ...FOUR, cloth: '' });
    assert.deepEqual(crestToSend({ ...FOUR, cloth: 'teal' }), { ...FOUR, cloth: 'teal' });
  });

  it('the crest itself is drawn the same whatever the cloth, so an older game draws a crest with one', () => {
    const plain = (c) => crestSvg(c).replace(/crest-tint-\d+/g, 'id');
    assert.equal(plain({ ...FOUR, cloth: 'plum' }), plain(FOUR));
    // As a game from before it reads one: the four parts by name, the fifth not looked at.
    const { shape, symbol, field, charge } = { ...FOUR, cloth: 'plum' };
    assert.deepEqual({ shape, symbol, field, charge }, FOUR);
  });
});

describe('I406: the dye', () => {
  // 100 x 200: the cloth pale grey, its fold darker, the pole wood, and clear.
  const W = 100;
  const at = (x, y) => (y * W + x) * 4;
  const art = () => {
    const d = new Uint8ClampedArray(W * 200 * 4);
    const put = (x, y, ...c) => d.set(c, at(x, y));
    put(50, 60, 226, 216, 203, 255);
    put(50, 61, 200, 190, 180, 128);
    put(50, 80, 150, 110, 60, 255);
    put(50, 190, 226, 216, 203, 255);
    return d;
  };

  it('the cloth takes the colour, a fold stays darker, and its clearness is as it was', () => {
    const d = dyeCloth(art(), W, '#8e3b6e');
    const px = (x, y) => [...d.slice(at(x, y), at(x, y) + 4)];
    const [r, g, b, a] = px(50, 60);
    assert.ok(Math.abs(r - 0x8e) < 8 && Math.abs(g - 0x3b) < 8 && Math.abs(b - 0x6e) < 8, `${r},${g},${b}`);
    assert.equal(a, 255);
    assert.ok(px(50, 61)[0] < r && px(50, 61)[3] === 128);
  });

  it('wood, the foot and clear pixels are left alone, and a colour that is not one dyes nothing', () => {
    const d = dyeCloth(art(), W, '#8e3b6e');
    assert.deepEqual([...d.slice(at(50, 80), at(50, 80) + 3)], [150, 110, 60]);
    assert.deepEqual([...d.slice(at(50, 190), at(50, 190) + 3)], [226, 216, 203]);
    assert.equal(d[at(50, 62) + 3], 0);
    assert.deepEqual(dyeCloth(art(), W, ''), art());
  });

  it('#2035: the shrine arch\'s two pennants take it to the edge of their outline; its rod, posts, medallion and candles do not', () => {
    const w = 954;
    const at2 = (x, y) => (y * w + x) * 4;
    const d = new Uint8ClampedArray(w * 1380 * 4);
    const put = (x, y, ...c) => d.set([...c, 255], at2(x, y));
    const cream = [230, 215, 190];
    const tan = [165, 145, 100];
    const wood = [122, 72, 36];
    for (const x of [125, 828]) put(x, 600, ...cream);
    put(83, 700, ...tan); // the outline, more coloured than the grey test takes
    put(105, 445, ...cream); // a loop
    put(130, 445, ...wood); // the rod
    put(180, 600, ...cream); // past the pennant, on the post
    put(477, 115, ...cream); // the medallion
    put(162, 1170, ...cream); // a candle
    dyeCloth(d, w, '#3c6fb4', CLOTH_BOXES.arch);
    const blue = (x, y) => d[at2(x, y) + 2] > d[at2(x, y)] + 20;
    assert.deepEqual([blue(125, 600), blue(828, 600), blue(83, 700), blue(105, 445)], [true, true, true, true]);
    for (const [x, y, c] of [[130, 445, wood], [180, 600, cream], [477, 115, cream], [162, 1170, cream]]) assert.deepEqual([...d.slice(at2(x, y), at2(x, y) + 3)], c, `${x},${y}`);
  });

  it('the shrine asks for it for the arch and the empty dais, and the Library\'s banners wear the crest too (I660)', () => {
    const read = (p) => readFileSync(new URL(`../public/js/${p}`, import.meta.url), 'utf8');
    assert.equal(read('features/group-hall-shrine-feature.js').match(/askCloth\(engine, /g).length, 5, 'the four calls and itself');
    const src = read('features/hall-extras-feature.js');
    const shown = src.slice(src.indexOf('hallRoomShown({'));
    assert.ok(shown.indexOf('bannerCrests(engine, gid, pieces)') < shown.indexOf('if (library) return null'));
  });
});
