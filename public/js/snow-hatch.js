/**
 * The hatch between a Snow Castle's loft and its battlements (I1390; js/snow-homes.js SNOW_HATCH), drawn with the roof hatch every
 * flat-roofed house has (js/roof-hatch.js). Shared by the model home (features/model-home-feature.js), a castle of your own
 * (js/model-home-scene.js), a visited one (features/neighbours-mp-feature.js) and its lot (features/quarter-feature.js).
 */
import { ROOF_HATCH, ROOF_HATCH_TEXT, roofHatchExit, roofHatchUrl } from './roof-hatch.js?v=a530557a';
import { SNOW_HATCH } from './snow-homes.js?v=4369ad32';
import { anchorBottomCentre } from './sprite-feet.js?v=71ae6b18';
import { textureFromUrl } from './textures.js?v=fd83a729';

export const SNOW_HATCH_TEXT = Object.freeze({ label: ROOF_HATCH_TEXT.label, out: 'Out onto the battlements', back: 'Back down into the loft' });
/** The glass one, over ice (Austin 2026-12-31: "Maybe the glass hatch would work better"). */
const GLASS = 'test_greenhouse_ceiling';
/** On the roof it is seen edge on, a little narrower than from below. */
const ON_ROOF = Object.freeze({ w: 60, h: 10, reach: 60 });

function hatch(engine, x, y, { w, h, up, down }) {
  const sprite = new engine.PIXI.Sprite(textureFromUrl(roofHatchUrl(GLASS, (engine.resolution || 1) > 1.5)));
  anchorBottomCentre(sprite, 'deco');
  sprite.width = w;
  sprite.height = h;
  sprite.x = x;
  sprite.y = y;
  sprite.zIndex = 91;
  sprite._worldHitW = w;
  sprite._worldHitH = up + down;
  sprite._worldHitBelow = down;
  engine.entityLayer.addChild(sprite);
  return sprite;
}

/** In the loft's ceiling, in reach of whoever stands under it. */
export function drawLoftHatch(engine) {
  const { x, y, floor } = SNOW_HATCH;
  return hatch(engine, x, y, { w: ROOF_HATCH.w, h: ROOF_HATCH.h, up: ROOF_HATCH.h, down: floor - ROOF_HATCH.reachTo - y });
}

/** On the battlements at `at` (battlementsAt), where a climb out stands you. */
export const drawBattlementHatch = (engine, at) => hatch(engine, at.x, at.y + 4, { w: ON_ROOF.w, h: ON_ROOF.h, up: ON_ROOF.reach, down: 0 });

/** PURE: the middle of the castle's keep among its roof `lines` (js/lot-houses.js LOT_HOUSE_ROOFS: the keep's line, then the near tower's), or null. */
export const battlementsAt = (lines) => roofHatchExit((lines || []).slice(0, 1));

/** The one verb of a hatch: out, or (`back`) in again. */
export const snowHatchVerb = (id, back = false) => ({ id, label: back ? ROOF_HATCH_TEXT.backVerb : ROOF_HATCH_TEXT.verb, tooltip: back ? SNOW_HATCH_TEXT.back : SNOW_HATCH_TEXT.out, enabled: true, reason: '', primary: true, durationMs: 0 });
