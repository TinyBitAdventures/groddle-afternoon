/**
 * A flat roof's ladder drawn (#1008 / #1009; ours, inventions rooftop-ladder; the ladder from js/rooftop.js
 * roofLadder): its basicWood tiles, foot first, each 60 x 50 on its bottom centre, as a street's ladder
 * decos draw (group-hall-street.js ladderDecos). `at` moves it into a parent's own space (a Tower's box).
 */
import { ROOF_LADDER } from './rooftop.js?v=4363b249';
import { textureFromUrl, isLoaded, onLoaded } from './textures.js?v=612c749b';
import { anchorBottomCentre } from './sprite-feet.js?v=4ee12389';

const DECO_BASE = 'assets/decos/groddle/';

export function roofLadderView(PIXI, ladder, { at = { x: 0, y: 0 } } = {}) {
  const box = new PIXI.Container();
  box.label = 'roof-ladder';
  box.eventMode = 'none';
  for (const t of ladder?.tiles || []) {
    const tex = textureFromUrl(`${DECO_BASE}${t.sprite}.png`);
    const spr = new PIXI.Sprite(tex);
    anchorBottomCentre(spr, 'deco');
    const fit = () => {
      if (spr.destroyed) return;
      spr.width = ROOF_LADDER.w;
      spr.height = ROOF_LADDER.h;
    };
    fit();
    if (!isLoaded(tex.source)) onLoaded(tex.source, fit);
    spr.x = t.x - at.x;
    spr.y = t.y - at.y;
    spr.roundPixels = true;
    box.addChild(spr);
  }
  return box;
}
