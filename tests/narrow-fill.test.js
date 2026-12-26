/**
 * NARROW STREETS (Austin 2026-12-03: "narrow rooms zoom in like Glitch", replacing the grey frame of
 * ext1203): a street view whose narrowest layer is narrower than the window's view magnifies until
 * that layer fills it, at every zoom level (Glitch: TSMainView.as resizeToStage 1267-1270,
 * min_loc_vp_scale = max(min_zoom, loc_vp_h / smallestLayerH, loc_vp_w / smallestLayerW);
 * TSFrontController.as setViewportScale 3233 clamps every zoom to it). Lane ext2.
 * Run: node --test tests/narrow-fill.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { narrowFillScale, sceneViewWidthCap, stageFor, zoomMovesStage } from '../public/js/location-view.js?v=19749dfb';

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid}.json`), 'utf8'));
const layerFor = (tsid) => {
  const s = street(tsid);
  return { street: s, worldW: s.bounds.r - s.bounds.l, worldH: s.bounds.b - s.bounds.t };
};
const DOWNSIDE_UP = 'GA9Q9EQ5V4F33RE';
const VENTILATION = 'GIF102JCHL027DO';
const GRIMSSEA = 'GDODG1KQLOS2GNO';
const HECHEY = 'GLI2V0UN7RD1T2J';

describe('narrow streets fill the window, as Glitch', () => {
  it('counts the street and every one of its layers (smallestLayerW)', () => {
    const l = layerFor('GCR105E77812AEF');
    assert.equal(l.worldW, 1200);
    assert.equal(sceneViewWidthCap(l, l.worldW), 960, "Semsan Simile's far layer");
    assert.equal(narrowFillScale(1920, 960), 2);
    assert.equal(narrowFillScale(1920, NaN), 0);
  });

  for (const [tsid, name] of [[DOWNSIDE_UP, 'Downside Up'], [VENTILATION, 'Ventilation Room'], [GRIMSSEA, 'Grimssea Hollow']]) {
    it(`${name}: its narrowest layer fills the view at 1920 x 950, 2560 x 1310 and a sideways phone, Wide and Original alike`, () => {
      const l = layerFor(tsid);
      const sceneWidth = sceneViewWidthCap(l, l.worldW);
      for (const [width, height, phone] of [[1920, 950, false], [2560, 1310, false], [874, 402, true], [3440, 1440, false]]) {
        const args = { width, height, sceneWidth, sceneHeight: l.worldH, phone, fillNarrow: true };
        const wide = stageFor({ ...args, zoom: 0 });
        const original = stageFor({ ...args, zoom: 1 });
        assert.ok(wide.viewW <= Math.round(sceneWidth), `${width}: a ${wide.viewW} px view on a ${sceneWidth} px layer shows past its ends`);
        assert.ok(Math.abs(wide.viewW - sceneWidth) <= 1 || wide.scale === original.scale, `${width}: filled`);
        assert.ok(original.scale >= wide.scale - 1e-9, 'Original is never wider than Wide');
        // The canvas keeps its shape: the view and the pack reserve at the scale fill the window.
        assert.ok(Math.abs((wide.canvasH * wide.scale) - wide.cssHeight) <= wide.scale + 1, `${width}: ${wide.canvasH} x ${wide.scale} against ${wide.cssHeight}`);
      }
      // The zoom never goes wider than the fill (Original may still be closer: Grimssea Hollow at 1920).
      // STRETCH CAP (#1614, Austin's call 2026-12-20): the fill stops at an ordinary street's Original
      // scale (a 1000 px layer at 1920 x 950: 1.76, not 1.92); past it the canvas is centred between margins.
      const w = stageFor({ width: 1920, height: 950, sceneWidth, sceneHeight: l.worldH, fillNarrow: true, zoom: 0 });
      const ordinary = stageFor({ width: 1920, height: 950, sceneWidth: 6000, sceneHeight: l.worldH, zoom: 1 }).scale;
      if (w.bordered) {
        assert.ok(Math.abs(w.scale - ordinary) < 1e-9, `capped at Original: ${w.scale} vs ${ordinary}`);
        assert.equal(w.viewW, Math.round(sceneWidth));
        assert.ok(Math.abs(w.cssWidth - sceneWidth * w.scale) < 1e-6 && w.cssWidth < 1920);
      } else assert.ok(w.scale >= narrowFillScale(1920, sceneWidth) - 1e-9);
      if (sceneWidth <= 1000) assert.equal(zoomMovesStage({ width: 1920, height: 950, sceneWidth, sceneHeight: l.worldH, fillNarrow: true }), false, 'a 1,000 px room looks the same at every zoom');
    });
  }

  it('leaves a street wider than the view, homes and quest rooms (no fillNarrow) to their own rule', () => {
    const l = layerFor(HECHEY);
    const sceneWidth = sceneViewWidthCap(l, l.worldW);
    const a = stageFor({ width: 1920, height: 950, sceneWidth, sceneHeight: l.worldH, zoom: 0, fillNarrow: true });
    const b = stageFor({ width: 1920, height: 950, sceneWidth, sceneHeight: l.worldH, zoom: 0 });
    assert.deepEqual(a, b);
    const room = stageFor({ width: 1920, height: 950, sceneWidth: 1000, sceneHeight: 6000, zoom: 0 });
    assert.ok(room.viewW >= 1000 && room.viewH >= 408, 'without fillNarrow the 408 px floor still holds');
    // STRETCH CAP (#1614): the floor holds the scale under the fill, so the room sits between side margins.
    assert.equal(room.bordered, true);
    assert.equal(room.viewW, 1000);
  });

  it('keeps a filled street centred until the drawer covers it, and the grey frame is gone', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /fillNarrow: Boolean\(bgLayer\?\.streetView\)/, 'street views ask for the fill');
    // #1660: with the Social drawer open a filled street slides into its reserve, so its right side is never under it.
    // #1689: a narrower scene centres in the part the drawer leaves free, else slides into the reserve.
    assert.match(game, /const room = spare - reserve;\n  if \(spare > -1 && room >= 1\) return left - Math\.round\(room \/ 2\);\n  if \(spare > -1 && !\(reserve > 0\)\) return left - Math\.round\(Math\.max\(0, spare\) \/ 2\);/, 'centred in the free part unless the drawer covers it');
    assert.doesNotMatch(game, /narrowFrame|NARROW_FRAME/);
    assert.doesNotMatch(readFileSync(join(root, 'public/js/street-ext.js'), 'utf8'), /narrowFrameRect/);
  });
});
