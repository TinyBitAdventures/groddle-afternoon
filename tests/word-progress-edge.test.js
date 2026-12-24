// The running verb's word (js/word-progress.js) changes on every frame. A live CSS filter over it
// was redone each frame, and on some graphics drivers left a coloured ghost of the word up and to
// the left. Its soft dark edge is drawn into the atlas instead (tools/word-progress/build.mjs).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createWordProgressView } from '../public/js/word-progress.js?v=2f5a0bea';
import { WORD_PROGRESS_ART as ART } from '../public/js/word-progress-art.js?v=9e9506c6';
import { cellEdgeClear, edgedLayers, softEdge, EDGE } from '../tools/word-progress/build.mjs';

const pub = join(dirname(fileURLToPath(import.meta.url)), '../public');
const read = (p) => readFileSync(join(pub, p), 'utf8');
const LIVE = /(?:^|[;{\s])(?:-webkit-)?(?:filter|backdrop-filter|mix-blend-mode|mask(?:-[a-z]+)*|animation(?:-[a-z]+)*)\s*:(?!\s*none\b)[^;]+/;

/** [selector, declarations] of every rule that names the word's parts (comments dropped, @media looked into). */
function wordRules(css) {
  return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => [m[1].trim(), m[2]])
    .filter(([selector]) => /\.word-progress|#action-progress|\[data-(?:word-progress|action-fill|word-cancel)\b/.test(selector));
}

/** An atlas file as RGBA bytes (dwebp, from the same WebP tools the build uses). */
function rgbaOf(row) {
  const pam = execFileSync('dwebp', ['-quiet', join(pub, row.url), '-pam', '-o', '-'], { maxBuffer: 1 << 28 });
  const end = pam.indexOf('ENDHDR\n') + 7;
  assert.match(pam.subarray(0, end).toString('latin1'), new RegExp(`WIDTH ${row.w}\\nHEIGHT ${row.h}\\nDEPTH 4`));
  return pam.subarray(end);
}

describe('the word is drawn with no live effect', () => {
  it('no filter, backdrop filter, blend, mask or CSS animation on it or its parts', () => {
    let seen = 0;
    for (const sheet of ['style.css', 'css/classic.css']) {
      for (const [selector, body] of wordRules(read(sheet))) {
        seen += 1;
        assert.doesNotMatch(body, LIVE, `${sheet}: ${selector}`);
      }
    }
    assert.ok(seen >= 8, `found the word's rules (${seen})`);
  });

  it('the check sees one coming back', () => {
    for (const bad of ['filter: drop-shadow(0 0 1px #000)', 'color: red; backdrop-filter:blur(1px)', 'mix-blend-mode: multiply', 'mask-image: url(a.png)', 'animation: x 1s']) {
      const [[, body]] = wordRules(`@media (min-width: 1px) { [data-ui="modern"] .word-progress-word > i { ${bad}; } }`);
      assert.match(body, LIVE, bad);
    }
    assert.doesNotMatch('filter: none; background-repeat: no-repeat;', LIVE);
  });

  it('the script adds none, and lays the wider cells back over the word\'s own place', () => {
    const { el, layers } = fakeView();
    const view = createWordProgressView(el);
    const action = { classId: 'npc_chicken', verbId: 'squeeze', label: 'Squeeze', elapsedMs: 2400, durationMs: 5000 };
    view.show(action, { x: 400, y: 200 }, 1);
    const art = ART.words.squeeze;
    for (const [name, layer] of Object.entries(layers)) {
      assert.equal(layer.style.left, `${-EDGE}px`);
      assert.equal(layer.style.top, `${-EDGE}px`);
      assert.equal(layer.style.width, `${art.w + 2 * EDGE}px`);
      assert.equal(layer.style.height, `${art.h + 2 * EDGE}px`);
      assert.equal(layer.style.backgroundPosition, `${-art[name][0]}px ${-art[name][1]}px`);
    }
    // Half full: the cut stands at half the word, measured from the wider cell's right side.
    const cut = EDGE + art.w - (art.fillBox[0] + art.fillBox[1] / 2);
    assert.equal(layers.fill.style.clipPath, `inset(0 ${cut.toFixed(2)}px 0 0)`);
    for (const node of [el, ...Object.values(layers)]) {
      for (const key of Object.keys(node.style)) assert.doesNotMatch(key, /filter|blend|mask|animation/i);
    }
  });
});

describe('the soft edge in the art', () => {
  for (const [name, zoom] of [['x1', 1], ['x3', 3]]) {
    it(`${name}: the outer edge of every cell is fully clear, and cells never overlap`, () => {
      const row = ART.atlas[name];
      const rgba = rgbaOf(row);
      const boxes = [];
      for (const [word, art] of Object.entries(ART.words)) {
        const [w, h] = [art.w + 2 * EDGE, art.h + 2 * EDGE];
        for (const layer of ['base', 'fill', 'top']) {
          if (!art[layer]) continue;
          const [x, y] = art[layer];
          assert.ok(cellEdgeClear(rgba, row.w, x * zoom, y * zoom, w * zoom, h * zoom), `${word} ${layer}`);
          for (const b of boxes) assert.ok(x >= b.x + b.w || b.x >= x + w || y >= b.y + b.h || b.y >= y + h, `${word} ${layer} over ${b.is}`);
          boxes.push({ x, y, w, h, is: `${word} ${layer}` });
        }
      }
      assert.ok(row.w <= 4096 && row.h <= 4096, 'fits a small graphics card\'s largest texture');
    });
  }

  it('the base has the dark edge around the letters: black, soft, darkest at the word', () => {
    const rgba = rgbaOf(ART.atlas.x3);
    for (const [word, art] of Object.entries(ART.words)) {
      const [x, y] = art.base.map((v) => v * 3);
      const [w, h] = [(art.w + 2 * EDGE) * 3, (art.h + 2 * EDGE) * 3];
      let around = 0; // outside the word's own box only the shadow can be
      for (let py = y; py < y + h; py++) {
        for (let px = x; px < x + w; px++) {
          if (py >= y + EDGE * 3 && py < y + h - EDGE * 3 && px >= x + EDGE * 3 && px < x + w - EDGE * 3) continue;
          const i = (py * ART.atlas.x3.w + px) * 4;
          if (!rgba[i + 3]) continue;
          around += 1;
          assert.ok(rgba[i] + rgba[i + 1] + rgba[i + 2] === 0 && rgba[i + 3] < 160, `${word} at ${px - x},${py - y}`);
        }
      }
      assert.ok(around > 100, `${word}: ${around} shadow px around it`);
    }
  });

  it('is the two CSS shadows: 55% black at 1 px, then 30% black at 1.5 px, 1 px down', () => {
    // Inside a wide solid shape both shadows are full: 1 - (1 - .55)(1 - .3).
    const n = 61;
    const solid = Float64Array.from({ length: n * n }, (_, i) => (i % n >= 15 && i % n < 46 && Math.floor(i / n) >= 15 && Math.floor(i / n) < 46 ? 1 : 0));
    const shade = softEdge(solid, n, n, 1);
    assert.ok(Math.abs(shade[30 * n + 30] - 0.685) < 0.02);
    assert.ok(shade[47 * n + 30] > shade[13 * n + 30], 'the second one falls downward');
    assert.equal(shade[0], 0);
  });

  it('fill over base is the filled word over the filled word\'s own edge', () => {
    // One see-through base pixel (the empty letters), with solid fill beside it.
    const [w, h] = [25, 9];
    const layer = (at) => Buffer.from(Array.from({ length: w * h }, (_, i) => at(i % w, Math.floor(i / w))).flat());
    const base = layer((x, y) => (x > 7 && x < 17 && y > 2 && y < 6 ? [126, 126, 126, 115] : [0, 0, 0, 0]));
    const fill = layer((x, y) => (x > 8 && x < 16 && y > 2 && y < 6 ? [200, 110, 20, 255] : [0, 0, 0, 0]));
    const out = edgedLayers({ base, fill, top: null }, w, h, 1);
    const solid = Float64Array.from({ length: w * h }, (_, i) => 1 - (1 - base[i * 4 + 3] / 255) * (1 - fill[i * 4 + 3] / 255));
    const full = softEdge(solid, w, h, 1);
    for (const street of [0, 255]) {
      for (let i = 0; i < w * h; i++) {
        const over = (px, under) => (px[i * 4] * px[i * 4 + 3]) / 255 + under * (1 - px[i * 4 + 3] / 255);
        const got = over(out.fill, over(out.base, street));
        const want = over(fill, over(base, street * (1 - full[i])));
        assert.ok(Math.abs(got - want) < 5, `pixel ${i}: ${got} for ${want}`);
      }
    }
  });
});

function fakeView() {
  const node = () => ({ style: { setProperty() {} }, dataset: {}, hidden: false, addEventListener() {}, setAttribute() {}, textContent: '' });
  const layers = { base: node(), fill: node(), top: node() };
  const parts = { '[data-word-progress]': node(), '.word-progress-base': layers.base, '[data-action-fill]': layers.fill, '.word-progress-top': layers.top };
  const el = { ...node(), querySelector: (s) => parts[s] || null };
  return { el, layers };
}
