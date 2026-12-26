/**
 * #1614 (flask, "too much zoom", Austin's call 2026-12-20: A): on a wide, short window a street
 * narrower than the view (Punpun Snug, its narrowest layer 990 px) magnified to fill it, 1.93 times
 * at 1909 x 880 at every zoom, big and soft, and the zoom slider did nothing. Now the fill stops at
 * the scale the Original zoom gives an ordinary street in that window (js/location-view.js
 * stretchCap, never under 1:1); past it the canvas is the street's width, centred, with side margins
 * in the street's own edge colours (stageMarginFill, game.js syncStageMargins). Glitch never drew
 * above 1x and centred narrow streets (TSMainView.as 514, 1268-1270). Phones are unchanged.
 * Run: node --test tests/narrow-stretch-cap-1614.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MIN_PACK_HEIGHT, STRETCH_CAP_SLACK, sceneViewWidthCap, shadeHex, stageFor, stageMarginFill, stretchCap, zoomMovesStage } from '../public/js/location-view.js?v=19749dfb';

const root = join(import.meta.dirname, '..');
const streetDir = join(root, 'public/assets/streets');
const load = (tsid) => JSON.parse(readFileSync(join(streetDir, `${tsid}.json`), 'utf8'));
const layerOf = (s) => ({ street: s, worldW: s.bounds.r - s.bounds.l, worldH: s.bounds.b - s.bounds.t });
const PUNPUN = 'GA9QKFSST732VNK';
const SEMSAN = 'GCR105E77812AEF';
// As game.js stageArgs asks for a street view's stage.
const street = (l, width, height, extra = {}) => stageFor({ width, height, packReserve: MIN_PACK_HEIGHT, sceneWidth: sceneViewWidthCap(l, l.worldW), sceneHeight: l.worldH, fillNarrow: true, ...extra });
// An ordinary street, wider than any view: what "the Original zoom" means for this window.
const ordinary = (width, height, zoom = 1) => stageFor({ width, height, packReserve: MIN_PACK_HEIGHT, sceneWidth: 6000, sceneHeight: 2700, fillNarrow: true, zoom }).scale;

describe('#1614: a narrow street fills no closer than Original', () => {
  const punpun = layerOf(load(PUNPUN));

  it('Punpun Snug: its narrowest layer is 990 px', () => {
    assert.equal(punpun.street.label, 'Punpun Snug');
    assert.equal(sceneViewWidthCap(punpun, punpun.worldW), 990);
  });

  for (const zoom of [0, 0.5, 1]) {
    it(`flask's window (1909 x 880), zoom ${zoom}: Original's scale, the canvas centred between margins (1.93 before)`, () => {
      const s = street(punpun, 1909, 880, { zoom });
      const original = ordinary(1909, 880);
      assert.ok(Math.abs(s.scale - original) < 1e-9, `${s.scale} vs Original ${original}`);
      assert.ok(s.scale < 1.7, `no longer 1.93: ${s.scale}`);
      assert.equal(s.bordered, true);
      assert.equal(s.viewW, 990);
      assert.ok(Math.abs(s.cssWidth - 990 * s.scale) < 1e-6 && s.cssWidth < 1909);
      assert.equal(s.cssHeight, 880);
      assert.ok(s.viewH >= 408, 'the view keeps its floor now it is not magnified past it');
    });
  }

  it('looks the same at every zoom there (the slider is marked fixed)', () => {
    assert.equal(zoomMovesStage({ width: 1909, height: 880, packReserve: MIN_PACK_HEIGHT, sceneWidth: 990, sceneHeight: punpun.worldH, fillNarrow: true }), false);
  });

  it('a tall window (1909 x 1032): Punpun Snug and Semsan Simile fill as before, no hairline margins', () => {
    const semsan = layerOf(load(SEMSAN));
    for (const [l, w] of [[punpun, 990], [semsan, 960]]) {
      const s = street(l, 1909, 1032, { zoom: 0 });
      assert.equal(s.bordered, undefined, l.street.label);
      assert.equal(s.cssWidth, 1909);
      assert.ok(Math.abs(s.scale - 1909 / w) < 1e-9, `${l.street.label} ${s.scale}`);
      assert.ok(s.scale <= stretchCap(ordinary(1909, 1032)) * (1 + STRETCH_CAP_SLACK) + 1e-9);
    }
  });

  it('every street, on wide windows: never closer than Original (give or take the 4% slack), where its height allows', () => {
    const files = readdirSync(streetDir).filter((f) => f.endsWith('.json'));
    let checked = 0;
    let margins = 0;
    for (const f of files) {
      let s;
      try { s = load(f.slice(0, -5)); } catch { continue; }
      if (!s?.bounds || !Array.isArray(s.layers)) continue;
      const l = layerOf(s);
      if (!(l.worldH >= 1000)) continue;
      for (const [w, h] of [[1909, 880], [1909, 1032], [2560, 1310], [3440, 1300]]) {
        const st = street(l, w, h, { zoom: 0 });
        const cap = stretchCap(ordinary(w, h)) * (1 + STRETCH_CAP_SLACK);
        assert.ok(st.scale <= cap + 1e-9, `${s.label} at ${w}x${h}: ${st.scale} past ${cap}`);
        if (st.bordered) {
          margins += 1;
          assert.ok(st.viewW <= Math.round(sceneViewWidthCap(l, l.worldW)), s.label);
        }
      }
      checked += 1;
    }
    assert.ok(checked > 1000, `checked ${checked}`);
    assert.ok(margins > 50, `margins on ${margins} street windows`);
  });

  it('phones are unchanged, upright and sideways', () => {
    for (const [w, h] of [[402, 812], [411, 810], [812, 402], [874, 402]]) {
      const s = street(punpun, w, h, { phone: true });
      assert.equal(s.bordered, undefined, `${w} x ${h}`);
      assert.equal(s.cssWidth, w, `${w} x ${h}`);
    }
    // Sideways the narrowest layer still fills the screen (under 1:1, as Glitch filled its frame).
    const side = street(punpun, 874, 402, { phone: true });
    assert.ok(side.viewW <= 990);
  });

  it('a window smaller than the street (a laptop) still fills it, under 1:1', () => {
    const s = street(punpun, 1280, 720);
    assert.equal(s.bordered, undefined);
    assert.equal(s.cssWidth, 1280);
  });
});

describe('#1614: the margins carry the street\'s own edges', () => {
  // A WebGL column read: the bottom row first. Bottom half brown ground, top half blue sky.
  const column = (h) => {
    const c = new Uint8Array(h * 4);
    for (let y = 0; y < h; y += 1) c.set(y < h / 2 ? [120, 80, 40, 255] : [100, 180, 240, 255], y * 4);
    return c;
  };

  it('a gradient down each side, top from the canvas top, shaded to half its light', () => {
    const css = stageMarginFill({ left: column(48), right: column(48), height: 48, fallback: '#123456', bands: 4 });
    assert.equal(shadeHex('#64b4f0'), '#325a78');
    assert.match(css, /^linear-gradient\(to bottom, #325a78 12\.5%, #325a78 37\.5%, #3c2814 62\.5%, #3c2814 87\.5%\) left top \/ 50% 100% no-repeat, /);
    assert.match(css, /\) right top \/ 50% 100% no-repeat, #123456$/);
  });

  it('before any read (or under WebGPU) the scene\'s own dark colour, never raw black', () => {
    assert.equal(stageMarginFill({ fallback: '#2a2a2a' }), '#2a2a2a');
    assert.match(stageMarginFill({ fallback: '#1b2f3a', marginCss: 150 }), /150px 100% no-repeat, #1b2f3a$/);
  });

  it('game.js paints them beside a bordered canvas and reads the edges after the render', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /pinStageCanvasSize\(\);\s+arriveStageMargins\(stage\);/);
    assert.match(game, /app\.ticker\.add\(\(\) => run\('stage margins', sampleStageMargins\), null, PIXI\.UPDATE_PRIORITY\?\.UTILITY \?\? -50\);/);
    assert.match(game, /fillWidth: bgLayer\?\.fillWidth,/);
  });
});
