/**
 * Drawn skirts and dresses that sway (call 426, Austin 2026-12-25; js/skirt-sway.js, tools/skirt-sway/build.mjs).
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import { drawnArticle, normalizeDrawnRecord, readOutfit } from '../public/js/outfit-svg.js?v=d3925df4';
import { movePath, SWAY_KINDS, swayParts } from '../public/js/skirt-sway.js?v=12e5e530';
import { SWAY } from '../public/js/skirt-sway-data.js?v=6e751ab9';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');
const base = JSON.parse(read('public/assets/avatar/base.json')); const idle = JSON.parse(read('public/assets/avatar/base.idle.json'));
const FRAMES = [...base.frames, ...idle.frames];
const dress = (attrs, kind = 'dress') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1480"><g data-piece="${kind}" data-name="D" ${attrs}><g data-part="${kind}"><path d="M350 ${kind === 'dress' ? 880 : 1000}L540 ${kind === 'dress' ? 880 : 1000}L560 1200L300 1200Z" fill="#224"/></g><g data-part="${kind}-back"><path d="M1350 1000L1560 1000L1590 1210L1330 1210Z" fill="#224"/></g></g></svg>`;
const worn = (attrs, kind) => { const got = readOutfit(dress(attrs, kind)); const rec = normalizeDrawnRecord({ ...got.pieces[0], id: 'd1' }); return { got, rec, art: drawnArticle(rec) }; };
const points = (d) => d.match(/-?\d+(\.\d+)?/g).map(Number);

describe('Skirts that sway (skirt-sway.js)', () => {
  it('the motion is what the builder reads from Tiny Speck\'s own dresses', () => {
    execFileSync(process.execPath, [fileURLToPath(new URL('tools/skirt-sway/build.mjs', root)), '--check']);
    assert.deepEqual(SWAY_KINDS, ['fitted', 'slim', 'full', 'long']);
    for (const kind of SWAY_KINDS) for (const view of ['side', 'back']) {
      const t = SWAY[kind][view];
      assert.equal(t.frames.length, FRAMES.length, 'a row, or standing still, for every frame of the avatar');
      assert.ok(t.frames.every((i) => i >= -1 && i < t.rows.length));
      assert.ok(t.rows.flat(2).every((v) => Math.abs(v) <= 6), 'cloth, not a flag');
    }
  });

  it('standing still it is the drawing itself; in a step only the cloth below the waist moves', () => {
    const { rec, art } = worn('data-sway="slim"');
    const part = art.data.parts.dress;
    assert.equal(part.frames[FRAMES.indexOf(801)], 0);
    assert.deepEqual(part.variants[0], rec.parts.dress.variants[0]);
    const step = part.frames.find((v) => v > 0);
    const was = points(rec.shapes[part.variants[0][0].s].p[0].d); const now = points(art.data.shapes[part.variants[step][0].s].p[0].d);
    assert.equal(now.length, was.length);
    assert.deepEqual(now.slice(0, 4), was.slice(0, 4), 'the bodice stays');
    assert.notDeepEqual(now.slice(4), was.slice(4), 'the hem does not');
    assert.ok(part.variants.length > 15 && art.data.parts.backDress.variants.length > 5, 'walking, jumping and climbing');
    assert.equal(art.data.shapes, art.source.shapes, 'the painter reads the same shapes');
  });

  it('a fitted one goes where the player\'s own legs go, at the height they are, whatever its length', () => {
    assert.ok(SWAY.fitted.side.fixed && SWAY.fitted.back.fixed);
    const hems = [1200, 1346].map((y) => { const p = readOutfit(dress('data-sway="fitted"').replaceAll('1200', String(y))).pieces[0]; const out = swayParts(p.parts, p.shapes, p.sway); return out.parts.dress.frames.map((v) => Math.min(...points(out.shapes[out.parts.dress.variants[v][0].s].p[0].d).filter((_, i) => i % 2 === 0))); });
    const [short, long] = hems; const still = FRAMES.indexOf(801);
    const reach = (h) => h[still] - Math.min(...h);
    assert.ok(reach(short) > 1 && reach(short) < 7 && reach(long) > 1 && reach(long) < 7, 'the back leg takes the hem with it, a little');
    assert.notDeepEqual(short.map((x) => x - short[still]), long.map((x) => x - long[still]), 'a knee is not an ankle');
  });

  it('a skirt sways too, clips and their contents together', () => {
    const clip = '<clipPath id="k"><path d="M350 1000L540 1000L560 1200L300 1200Z"/></clipPath>';
    const s = dress('data-sway="full"', 'skirt').replace('<g data-piece', `<defs>${clip}</defs><g data-piece`).replace('<g data-part="skirt"><path', '<g data-part="skirt"><g clip-path="url(#k)"><path').replace('/></g><g data-part="skirt-back"', '/></g></g><g data-part="skirt-back"');
    const p = readOutfit(s).pieces[0]; assert.ok(p.parts.skirt.variants[0][0].clip);
    const out = swayParts(p.parts, p.shapes, p.sway); const op = out.parts.skirt.variants[1][0];
    assert.notEqual(op.clip[0].s, p.parts.skirt.variants[0][0].clip[0].s);
    assert.equal(out.shapes[op.clip[0].s].p[0].d, out.shapes[op.ops[0].s].p[0].d, 'the same outline bends the same way');
  });

  it('nothing changes without it, for another kind of piece, or for a word that is not one', () => {
    for (const attrs of ['', 'data-sway="disco"', 'data-sway="__proto__"', 'data-sway="constructor"']) {
      const { rec, art } = worn(attrs); assert.equal(rec.sway, undefined); assert.equal(art.data.parts, rec.parts); assert.equal(art.data.shapes, rec.shapes);
    }
    assert.match(readOutfit(dress('data-sway="disco"')).notes.join(), /data-sway is one of fitted, slim, full, long/);
    assert.equal(normalizeDrawnRecord({ ...readOutfit(dress('')).pieces[0], sway: 'disco' }).sway, undefined);
    assert.equal(normalizeDrawnRecord(JSON.parse(JSON.stringify(worn('data-sway="long"').rec))).sway, 'long', 'kept in a design pack');
  });

  it('a frame\'s cloth is worked out only when that frame is drawn', () => {
    const { rec, art } = worn('data-sway="slim"');
    const made = Object.keys(art.data.shapes).filter((id) => !(id in rec.shapes));
    assert.ok(made.length > 15);
    assert.ok(made.every((id) => Object.getOwnPropertyDescriptor(art.data.shapes, id).get));
    assert.equal(art.data.shapes[made[0]], art.data.shapes[made[0]], 'and once');
    assert.equal(Object.getOwnPropertyDescriptor(art.data.shapes, made[0]).get, undefined);
  });

  it('paths keep their commands', () => {
    assert.equal(movePath('M0 1C1 2 3 4 5 6Q7 8 9 10L-1.5 2e-3Z', (x, y) => [x + 1, y]), 'M1 1C2 2 4 4 6 6Q8 8 10 10L-0.5 0Z');
  });

  it('the page that teaches the drawing names every kind', () => {
    const page = read('public/clothing-maker/claude.md');
    for (const kind of SWAY_KINDS) assert.ok(page.includes(`"${kind}"`), kind);
  });
});
