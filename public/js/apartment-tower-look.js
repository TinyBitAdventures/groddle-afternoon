/**
 * #865 (Austin 2026-12-01, the Home window's places): a small picture of the tower your apartment is
 * in, beside the picture of your house. Each apartment tower (js/quarter.js apartmentQuarter, a tower
 * of js/tower-floors.js TOWERS) is drawn from the decos its own street stands it with, at their
 * places on the middleground (x the middle, y the bottom, w x h as the street draws them): the
 * abandoned apartment building's base and its upper extension, its apartment sign, and the door
 * into its lobby (the street's door to the lobby: its x and the bottom of its box).
 * - Gregarious Towers: Gregarious Grange (GLI32G3NUTD100I): base 86, extension 74, sign 2, door to GA5134UPLRU29OH.
 * - Sabudana Drama Towers: Sabudana Drama (GHV2SQS7ENA25BL): base 466, extension 480, sign 117, door to GIFI4FP9GRU2CC8.
 * Tiny Speck's art (CC0), as the streets draw it; nothing new is drawn. PURE apart from towerThumb's DOM.
 */

const DECO_DIR = 'assets/decos/groddle/';

/** Each tower's pieces, back to front: { file, x, y, w, h } (x the middle, y the bottom, street px). */
export const APARTMENT_TOWER_LOOKS = Object.freeze({
  gregarious: Object.freeze([
    Object.freeze({ file: 'abandoned_apt_base_1', x: 1654, y: -90, w: 678, h: 651 }),
    Object.freeze({ file: 'sign_apartment_groddle', x: 1787, y: -40, w: 279, h: 144 }),
    Object.freeze({ file: 'abandoned_apt_extension_1', x: 1645, y: -705, w: 623, h: 380 }),
    Object.freeze({ file: 'door_asset_abandoned_apt_1', x: 1630, y: -110, w: 120, h: 179 }),
  ]),
  sabudana: Object.freeze([
    Object.freeze({ file: 'abandoned_apt_base_1', x: 1172, y: -153, w: 678, h: 651 }),
    Object.freeze({ file: 'sign_apartment_groddle', x: 1524, y: -124, w: 381, h: 197 }),
    Object.freeze({ file: 'abandoned_apt_extension_1', x: 1175, y: -750, w: 623, h: 380 }),
    Object.freeze({ file: 'door_asset_abandoned_apt_1', x: 1148, y: -174, w: 120, h: 179 }),
  ]),
});

/** A tower's pieces as boxes ({ file, l, t, w, h }) and their bounds (Gregarious Towers' for a tower with no look of its own). */
export function towerLook(towerId) {
  const pieces = APARTMENT_TOWER_LOOKS[towerId] || APARTMENT_TOWER_LOOKS.gregarious;
  const boxes = pieces.map((p) => ({ file: p.file, l: p.x - p.w / 2, t: p.y - p.h, w: p.w, h: p.h }));
  const l = Math.min(...boxes.map((b) => b.l));
  const r = Math.max(...boxes.map((b) => b.l + b.w));
  const t = Math.min(...boxes.map((b) => b.t));
  const b = Math.max(...boxes.map((x) => x.t + x.h));
  return { boxes, bounds: { l, t, w: r - l, h: b - t } };
}

/**
 * A small picture of the tower (the house picker's houseThumb shape: span.hp-thumb > i > img), scaled
 * to fit `w` x `h`, standing on the box's bottom middle.
 */
export function towerThumb(towerId, { w = 64, h = 52 } = {}) {
  const { boxes, bounds } = towerLook(towerId);
  const k = Math.min(h / bounds.h, w / bounds.w);
  const box = document.createElement('span');
  box.className = 'hp-thumb';
  box.setAttribute('aria-hidden', 'true');
  const stage = document.createElement('i');
  stage.style.width = `${Math.round(bounds.w * k)}px`;
  stage.style.height = `${Math.round(bounds.h * k)}px`;
  stage.style.marginLeft = `${-Math.round((bounds.w * k) / 2)}px`;
  for (const p of boxes) {
    const img = document.createElement('img');
    img.src = `${DECO_DIR}${p.file}.webp`;
    img.alt = '';
    img.style.left = `${((p.l - bounds.l) * k).toFixed(1)}px`;
    img.style.top = `${((p.t - bounds.t) * k).toFixed(1)}px`;
    img.style.width = `${(p.w * k).toFixed(1)}px`;
    img.style.height = `${(p.h * k).toFixed(1)}px`;
    stage.append(img);
  }
  box.append(stage);
  return box;
}
