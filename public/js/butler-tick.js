/**
 * I861: the small "Given" tick over a Butler you have left a package with during the Feat that counts them
 * (features/neighbours-mp-feature.js tickOf). Drawn here: a white pill, a green check and the word.
 */
import { WORLD_FONT_FAMILY, makeWorldLabel, markWorldLabel } from './world-text.js?v=965e337a';

const GREEN = 0x3f7a2a;

export class ButlerTick {
  constructor(PIXI, word) {
    this.view = markWorldLabel(new PIXI.Container());
    this.view.y = -132; // clear of the Butler's head and its hit box
    const text = makeWorldLabel(PIXI, { text: word, style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 13, fontWeight: '700', fill: GREEN } });
    text.resolution = 2;
    text.anchor.set(0, 0.5);
    const w = Math.ceil(text.width) + 32;
    const pill = new PIXI.Graphics();
    pill.roundRect(-w / 2, -11, w, 22, 11).fill({ color: 0xffffff, alpha: 0.95 }).stroke({ color: GREEN, width: 1, alpha: 0.35 });
    pill.moveTo(-w / 2 + 9, 0).lineTo(-w / 2 + 13, 4).lineTo(-w / 2 + 20, -5).stroke({ color: GREEN, width: 2.4, cap: 'round', join: 'round' });
    text.x = -w / 2 + 24;
    this.view.addChild(pill, text);
  }
}
