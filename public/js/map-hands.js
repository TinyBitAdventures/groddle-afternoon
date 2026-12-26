/**
 * COMMUNITY MAPS: how a visit's things are drawn (js/map-routines.js holds them): one lying on the floor, the
 * one in your hands (beside you, and named on the visit's banner with the way to put it down). A thing
 * is this visit's only: nothing here reaches the pack.
 */
import { anchorBottomCentre } from './sprite-feet.js?v=1bf536ce';
import { frameTexture, holdTexture, isLoaded, onLoaded, releaseTexture } from './textures.js?v=0978f164';
import { ROUTINE_COPY } from './map-routines.js?v=6804c889';

const DECOS = 'assets/decos/groddle/';

/** PURE: a thing's drawn size, no larger than `max` a side. */
export function thingSize(thing, max = Infinity) {
  const { w = 40, h = 40 } = thing?.pic || {};
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** A thing as a Pixi sprite, its foot at the sprite's place: { sprite, frame() (its cut texture, or null), destroy() }. */
export function thingSprite(PIXI, thing, { max = Infinity } = {}) {
  const spr = new PIXI.Sprite(PIXI.Texture.EMPTY);
  anchorBottomCentre(spr, 'stage');
  const size = thingSize(thing, max);
  // Easy to click however small it is drawn.
  spr._worldHitW = Math.max(44, size.w);
  spr._worldHitH = Math.max(44, size.h);
  const whole = thing.pic ? holdTexture(`${DECOS}${thing.pic.sprite}.png`) : null;
  let cut = null;
  const show = () => {
    if (spr.destroyed || !whole) return;
    const f = thing.pic.frame;
    cut = f ? frameTexture(whole, new PIXI.Rectangle(...f)) : null;
    const tex = cut || whole;
    spr.texture = tex;
    spr.scale.set(size.w / Math.max(1, tex.width), size.h / Math.max(1, tex.height));
  };
  if (whole) { if (isLoaded(whole)) show(); else onLoaded(whole.source, show); }
  return {
    sprite: spr,
    frame: () => (whole && isLoaded(whole) ? cut || whole : null),
    destroy() {
      if (!spr.destroyed) spr.destroy();
      if (cut && !cut.destroyed) cut.destroy(false);
      if (whole) releaseTexture(whole);
    },
  };
}

/** A thing's (or a patch's) picture as a canvas `size` px square, drawn once its file has landed; null without one. */
export function thingPicture(doc, thing, size) {
  if (!thing?.pic || !doc?.createElement) return null;
  const out = doc.createElement('canvas');
  out.width = size;
  out.height = size;
  out.setAttribute('aria-hidden', 'true');
  const whole = holdTexture(`${DECOS}${thing.pic.sprite}.png`);
  const draw = () => {
    const [x, y, width, height] = thing.pic.frame || [0, 0, whole.width, whole.height];
    const pic = pictureOf({ source: whole.source, frame: { x, y, width, height } }, size, true);
    if (pic) out.getContext('2d').drawImage(pic, 0, 0);
    releaseTexture(whole);
  };
  if (isLoaded(whole)) draw(); else onLoaded(whole.source, draw);
  return out;
}

/** A texture as a small canvas `size` px square (`middle`: centred, not standing), or null when its picture is not a bitmap here. */
export function pictureOf(tex, size, middle = false) {
  try {
    const res = tex?.source?.resource;
    if (!res || typeof document === 'undefined') return null;
    const k = (Number(res.naturalWidth || res.width) || tex.source.width) / tex.source.width;
    const f = tex.frame;
    const out = document.createElement('canvas');
    out.width = size;
    out.height = size;
    const s = Math.min(size / f.width, size / f.height);
    out.getContext('2d').drawImage(res, f.x * k, f.y * k, f.width * k, f.height * k, (size - f.width * s) / 2, (size - f.height * s) / (middle ? 2 : 1), f.width * s, f.height * s);
    out.setAttribute('aria-hidden', 'true');
    return out;
  } catch {
    return null;
  }
}

/** The banner's line for what you hold (null takes it away). `picture` a canvas or null. */
export function showHands(doc, thing, { picture = null, onPutDown } = {}) {
  const banner = doc?.getElementById?.('draft-banner');
  const was = doc?.getElementById?.('map-hands');
  if (!banner || !thing) { was?.remove(); return null; }
  const box = doc.createElement('span');
  box.id = 'map-hands';
  box.dataset.thing = thing.id;
  box.style.cssText = 'display:inline-flex;align-items:center;gap:6px';
  if (picture) { picture.style.cssText = 'width:22px;height:22px;flex:none'; box.append(picture); }
  const words = doc.createElement('span');
  words.textContent = ROUTINE_COPY.holding(thing.name);
  const b = doc.createElement('button');
  b.type = 'button';
  b.textContent = ROUTINE_COPY.putDown;
  b.style.cssText = 'font:inherit;color:#ffe7a0;background:none;border:1px solid #ffe7a0;border-radius:999px;padding:2px 10px;min-height:24px;cursor:pointer;white-space:nowrap';
  b.addEventListener('click', () => { b.blur(); onPutDown?.(); });
  box.append(words, b);
  if (was) was.replaceWith(box); else banner.append(box);
  // The banner's words, buttons and this do not fit a narrow window on one line; on a phone held sideways one
  // line would cross the avatar's face, so it keeps to the left.
  const low = doc.defaultView?.matchMedia?.('(max-height: 500px)').matches;
  Object.assign(banner.style, { whiteSpace: 'normal', flexWrap: 'wrap', rowGap: '4px', maxWidth: low ? '44vw' : 'calc(100vw - 24px)', boxSizing: 'border-box', borderRadius: '14px' });
  doc.defaultView?.dispatchEvent?.(new doc.defaultView.Event('resize'));
  return box;
}
