// #1758 (I750, Austin's pick A 2026-12-23): glasses are a kind of piece in every tab of the Clothing maker, not only
// in what Claude draws: a player who looked for them made a pair that wears as a dress.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildAiDesignPrompt, buildCustomArticle, cleanImagePixels, parseDesignPack, sandboxSlot, serializeDesignPack } from '../public/js/clothing-sandbox.js?v=2864f780';
import { RESKIN_SLOTS, buildReskinArticle } from '../public/js/clothing-reskin.js?v=a8b707a0';
import { slotAssignments } from '../public/js/avatar-rig.js?v=c3559f28';

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');

/** A pair of glasses on white: a dark ring for each lens, white inside. */
function pair(w = 200, h = 80) {
  const px = new Uint8ClampedArray(w * h * 4).fill(255);
  const at = (x, y) => (y * w + x) * 4;
  for (const [cx, r] of [[70, 30], [150, 24]]) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot(x - cx, y - 40);
    if (d <= r && d >= r - 7) px.set([30, 30, 60, 255], at(x, y));
    if (Math.hypot(x - cx + 8, y - 32) < 1.6) px.set([200, 220, 60, 255], at(x, y)); // a stud, not background
  }
  return { px, w, h, at };
}

describe('Glasses in the Clothing maker (#1758)', () => {
  it('are a kind of piece to draw, to upload and to start from', () => {
    assert.equal(sandboxSlot('glasses').id, 'glasses');
    assert.ok(RESKIN_SLOTS.some((s) => s.id === 'glasses' && !s.clears.length));
    assert.match(read('clothing-maker/index.html'), /Describe a hat, glasses, a coat/);
  });

  it('an uploaded pair goes on the face, clears nothing and leaves the back of the head bare', () => {
    const a = buildCustomArticle({ id: 'g', slot: 'glasses', sideImage: { width: 900, height: 380 } });
    assert.equal(a.type, 'glasses');
    assert.deepEqual(Object.keys(a.data.parts), ['sideGlasses'], 'no mirrored lenses behind the head');
    assert.deepEqual(sandboxSlot('glasses').clearsSlots, []);
    assert.ok(slotAssignments({ glasses: a.outfitEntry }).map.has('sideGlassesContainer_mc'));
    // The picture's box covers both eyes (their middles on the head: 4.8 and 26.7 across, about -18 down).
    const [x0, y0, x1, y1] = a.data.shapes['1'].b;
    assert.ok(x0 < 0 && x1 > 30 && y0 < -24 && y1 > -12, JSON.stringify([x0, y0, x1, y1]));
    const strap = buildCustomArticle({ id: 'g', slot: 'glasses', sideImage: { width: 900, height: 380 }, backImage: { width: 600, height: 100 } });
    assert.deepEqual(Object.keys(strap.data.parts).sort(), ['backGlasses', 'sideGlasses']);
    assert.deepEqual(Object.keys(buildCustomArticle({ id: 'h', slot: 'hat', sideImage: { width: 10, height: 10 } }).data.parts).sort(), ['backHat', 'sideHat'], 'a hat still has its back');
  });

  it('clear lenses cut out with the background, and only for glasses', () => {
    const { px, w, h, at } = pair();
    const alpha = (r, x, y) => r.data[at(x, y) + 3];
    const as = (clearHoles) => cleanImagePixels(px, w, h, { removeBg: true, trim: false, clearHoles });
    const glasses = as(true);
    assert.equal(alpha(glasses, 70, 45), 0, 'near lens');
    assert.equal(alpha(glasses, 150, 45), 0, 'far lens');
    assert.equal(alpha(glasses, 70 - 26, 40), 255, 'the frame stays');
    assert.equal(alpha(glasses, 62, 32), 255, 'a coloured stud stays');
    assert.equal(alpha(as(false), 70, 45), 255, 'a white patch on a shirt stays');
    // A glint the size of a pinhead is part of the drawing.
    const dark = new Uint8ClampedArray(100 * 100 * 4).fill(255);
    for (let y = 10; y < 90; y++) for (let x = 10; x < 90; x++) if (Math.hypot(x - 50, y - 50) > 2) dark.set([20, 20, 20, 255], (y * 100 + x) * 4);
    assert.equal(cleanImagePixels(dark, 100, 100, { removeBg: true, trim: false, clearHoles: true }).data[(50 * 100 + 50) * 4 + 3], 255);
  });

  it('the prompt says what the lenses should be, for each kind of picture', () => {
    const p = (o) => buildAiDesignPrompt({ slot: 'glasses', ...o });
    assert.match(p({}), /a pair of whimsical glasses/);
    assert.match(p({}), /same colour as the background/);
    assert.match(p({ bgColor: 'transparent' }), /leave them transparent/);
    assert.match(p({ mode: 'svg' }), /0\.25 opacity/);
    assert.doesNotMatch(p({ view: 'back' }), /Lenses:/);
    assert.doesNotMatch(p({}), /real Glitch glasses/, 'Glitch had none');
    assert.match(buildAiDesignPrompt({ slot: 'hat' }), /it shows a real Glitch hat worn/);
  });

  it('a real pair takes new colours, and packs keep uploaded glasses', () => {
    const data = JSON.parse(read('assets/avatar/articles/glasses/glasses_round.json'));
    const a = buildReskinArticle({ base: { type: 'glasses', name: 'glasses_round', data, bitmaps: new Map(), colorway: {} }, colors: { [data.groups[0]]: 'cc2244' } });
    assert.equal(a.type, 'glasses');
    const url = 'data:image/png;base64,iVBORw0KGgo=';
    const back = parseDesignPack(JSON.stringify(serializeDesignPack([{ id: 'g', name: 'Mine', slot: 'glasses', sideDataUrl: url }])));
    assert.equal(back.items[0].slot, 'glasses');
  });
});
