/**
 * #813 (1): on a phone the wall vanished for a moment when a new wallpaper (floor, ceiling) pattern was
 * applied. applySwatch redrew the room at once (drawRoomShell throws every room sprite away and makes new
 * ones from textureFromUrl, an empty texture until the file arrives); on a computer the hover preview had
 * loaded the pieces already, on touch nothing had, so the yard showed through until they came. The old
 * room now stays until the new pattern's pieces have loaded (homes-feature roomRedraw).
 * Browser check: scratchpad trace813/repro813.mjs at 384x748, touch (part 1).
 * Run: node --test tests/swatch-swap-813.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { Display, FakeEl, fakePixi } from './fake-scene.js';

globalThis.document ??= { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
class FakeTexture extends Display {}
FakeTexture.EMPTY = new Display();
FakeTexture.from = () => new FakeTexture();
const pixi = new Proxy({ Container: Display, Graphics: Display, Sprite: Display, Texture: FakeTexture }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });
globalThis.PIXI = pixi;
globalThis.Image ??= class { set src(_) {} };

const { roomRedraw } = await import('../public/js/features/homes-feature.js?v=167e6ab0');

/** Textures that load when told to. */
function pieces(names) {
  const tex = names.map((name) => {
    let done;
    const t = { name, loaded: false };
    t.promise = new Promise((r) => { done = r; });
    t.load = () => { t.loaded = true; done(); };
    return t;
  });
  return { tex, opts: { loaded: (t) => t.loaded, wait: (t) => t.promise } };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('#813 (1) a new pattern swaps in when its pieces have loaded', () => {
  it('the old room stays drawn until every new piece has loaded', async () => {
    const { tex, opts } = pieces(['wall_a', 'wall_b']);
    const drawn = [];
    const redraw = roomRedraw(() => tex, (p) => drawn.push(p ?? 'room'), opts);
    assert.equal(redraw(null), false, 'not drawn while the pieces load');
    assert.deepEqual(drawn, [], 'the old sprites are kept (the yard never shows through)');
    tex[0].load();
    await tick();
    assert.deepEqual(drawn, [], 'one piece still loading');
    tex[1].load();
    await tick();
    assert.deepEqual(drawn, ['room'], 'swapped once, with every piece ready');
  });

  it('loaded pieces (a computer after the hover preview) draw at once; a preview always does', () => {
    const drawn = [];
    const redraw = roomRedraw(() => [{ loaded: true }], (p) => drawn.push(p ?? 'room'), { loaded: (t) => t.loaded, wait: () => Promise.resolve() });
    assert.equal(redraw(null), true);
    const preview = { walls: [] };
    redraw(preview);
    assert.deepEqual(drawn, ['room', preview]);
  });

  it('a newer redraw replaces one still waiting; a scene gone draws nothing', async () => {
    const { tex, opts } = pieces(['floor']);
    const drawn = [];
    let alive = true;
    const redraw = roomRedraw(() => tex, (p) => drawn.push(p ?? 'room'), { ...opts, alive: () => alive });
    redraw(null);
    redraw(null);
    tex[0].load();
    await tick();
    assert.deepEqual(drawn, ['room'], 'drawn once, not twice');
    const later = pieces(['ceiling']);
    const redraw2 = roomRedraw(() => later.tex, (p) => drawn.push(p ?? 'again'), { ...later.opts, alive: () => alive });
    redraw2(null);
    alive = false;
    later.tex[0].load();
    await tick();
    assert.deepEqual(drawn, ['room'], 'left the house: nothing drawn into a destroyed shell');
  });

  it("the house's room redraw goes through it", () => {
    const src = readFileSync(new URL('../public/js/features/homes-feature.js', import.meta.url), 'utf8');
    assert.match(src, /root\.redraw = roomRedraw\(\s*\(\) => shellTextures\(engine, opts\)/);
  });
});
