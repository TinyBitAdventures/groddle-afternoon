/**
 * The ways over the rooms of a home on the snow, drawn and named here for all three places one is walked in: a model home
 * (features/model-home-feature.js, which answers for every one of them), a home of your own and a visited one (js/model-home-scene.js).
 *
 * - The Snow Castle's hatch (I1390, I1620; js/snow-homes.js SNOW_HATCH): from the loft up onto its own battlements, and back in, drawn
 *   with the roof hatch every flat-roofed house has (js/roof-hatch.js). One on the castle out on its street lets you into the loft
 *   too (features/model-home-feature.js, and features/quarter-feature.js for a castle of your own).
 * - The chimney (I1619): down it, and out by the fireplace in the great room. Down only. The Gingerbread House has none.
 */
import { ROOF_HATCH, ROOF_HATCH_TEXT, roofHatchExit, roofHatchUrl } from './roof-hatch.js?v=a69eadc9';
import { SNOW_ART, SNOW_HATCH, SNOW_HEARTH, hasSnowHatch, snowChimney } from './snow-homes.js?v=6689d338';
import { anchorBottomCentre } from './sprite-feet.js?v=d14cf546';
import { textureFromUrl } from './textures.js?v=11bd5173';

export const SNOW_HATCH_TEXT = Object.freeze({ label: ROOF_HATCH_TEXT.label, out: 'Out onto the battlements', back: 'Back down into the loft' });
export const SNOW_CHIMNEY_TEXT = Object.freeze({ label: 'Chimney', verb: 'Climb down the chimney', tip: 'Down to the fireplace in the great room' });
/** The glass one, over ice (Austin 2026-12-31: "Maybe the glass hatch would work better"). */
const GLASS = 'test_greenhouse_ceiling';
/** On the roof it is seen edge on, a little narrower than from below. */
const ON_ROOF = Object.freeze({ w: 60, h: 10, up: 60, down: 0 });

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
function drawLoftHatch(engine) {
  const { x, y, floor } = SNOW_HATCH;
  return hatch(engine, x, y, { w: ROOF_HATCH.w, h: ROOF_HATCH.h, up: ROOF_HATCH.h, down: floor - ROOF_HATCH.reachTo - y });
}

/** On the battlements at `at`, where a climb out stands you. */
export const drawBattlementHatch = (engine, at) => hatch(engine, at.x, at.y + 4, ON_ROOF);

/** PURE: the middle of the castle's keep among its roof `lines` (js/lot-houses.js LOT_HOUSE_ROOFS: the keep's line, then the near tower's), or null. */
export const battlementsAt = (lines) => roofHatchExit((lines || []).slice(0, 1));

/** The one verb of a hatch: out, or (`back`) in again. */
export const snowHatchVerb = (id, back = false) => ({ id, label: back ? ROOF_HATCH_TEXT.backVerb : ROOF_HATCH_TEXT.verb, tooltip: back ? SNOW_HATCH_TEXT.back : SNOW_HATCH_TEXT.out, enabled: true, reason: '', primary: true, durationMs: 0 });

/* ------------------------------------------------------------------ */
/* The ways over the rooms                                            */
/* ------------------------------------------------------------------ */

export const SNOW_WAY_CLASS = 'snow_home_way';
/** The feature that answers for them wherever they hang (features/model-home-feature.js). */
const WAY_FEATURE = 'model-home';
/** The chimney's picture (tools/snow-home/art.mjs): w x h, and the opening's place in it. */
export const CHIMNEY_ART = Object.freeze({ src: `${SNOW_ART}snow_home_chimney.webp`, w: 150, h: 120, mouthX: 92, mouthY: 8 });

/** PURE: the ways over the rooms of `house`: [{ way, x, y (its foot), to: { x, y } (where it lets you out) }]. */
export function snowWays(house) {
  const out = [];
  if (hasSnowHatch(house)) {
    const { x, y, floor, roof } = SNOW_HATCH;
    out.push({ way: 'up', x, y, to: { ...roof } }, { way: 'in', x: roof.x, y: roof.y - 2, to: { x, y: floor } });
  }
  const mouth = snowChimney(house);
  if (mouth) out.push({ way: 'chimney', x: mouth.x - 14, y: mouth.y + 112, to: { ...SNOW_HEARTH }, mouth });
  return out;
}

/** A see-through box over the chimney, which is in the home's own picture, to click on. */
function chimneyBox({ PIXI, entityLayer }, { x, y }) {
  const box = new PIXI.Container();
  box.position.set(x, y);
  box.zIndex = 13;
  const g = new PIXI.Graphics();
  g.rect(-60, -112, 130, 112).fill({ color: 0xffffff, alpha: 0.001 });
  box.addChild(g);
  box._worldHitW = 130;
  box._worldHitH = 112;
  entityLayer.addChild(box);
  return box;
}

/** Hang them in the home on screen, one of `house`. They go when its scene does. Returns their targets. */
export function hangSnowWays(engine, house) {
  if (!engine?.PIXI || !engine.entityLayer || !engine.register) return [];
  return snowWays(house).map((at) => {
    const sprite = at.way === 'up' ? drawLoftHatch(engine) : at.way === 'in' ? hatch(engine, at.x, at.y, ON_ROOF) : chimneyBox(engine, at);
    const words = at.way === 'chimney' ? [SNOW_CHIMNEY_TEXT.label, ''] : [SNOW_HATCH_TEXT.label, at.way === 'up' ? SNOW_HATCH_TEXT.out : SNOW_HATCH_TEXT.back];
    const target = engine.register({ featureId: WAY_FEATURE, classId: SNOW_WAY_CLASS, label: words[0], subtitle: words[1], sprite, state: { way: at } });
    if (target) target.firstVerb = true;
    return target;
  });
}

/** The one verb of a way, or null for any other target. PURE. */
export function snowWayVerbs(target) {
  if (target?.classId !== SNOW_WAY_CLASS) return null;
  const way = target.state?.way?.way;
  if (way !== 'chimney') return [snowHatchVerb('snow_way', way === 'in')];
  return [{ id: 'snow_way', label: SNOW_CHIMNEY_TEXT.verb, tooltip: SNOW_CHIMNEY_TEXT.tip, enabled: true, reason: '', primary: true, durationMs: 0 }];
}
