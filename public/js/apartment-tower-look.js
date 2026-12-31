/**
 * #865 (Austin 2026-12-01, the Home window's places): a small picture of the tower your apartment is
 * in, beside the picture of your house. Each apartment tower (js/quarter.js apartmentQuarter, a tower
 * of js/tower-floors.js TOWERS) is drawn from the decos its own street stands it with, at their
 * places on the middleground (x the middle, y the bottom, w x h as the street draws them): the
 * abandoned apartment building's base and its upper extension, its apartment sign, and the door
 * into its lobby (the street's door to the lobby: its x and the bottom of its box).
 * - Gregarious Towers: Gregarious Grange (GLI32G3NUTD100I): base 86, extension 74, sign 2, door to GA5134UPLRU29OH.
 * - Sabudana Drama Towers: Sabudana Drama (GHV2SQS7ENA25BL): base 466, extension 480, sign 117, door to GIFI4FP9GRU2CC8.
 * - Egret Taun Towers: Egret Taun (GA9I4JIPBE92B8M): base 472, extension 473, sign 470, door to GHVUR3UKGRU2SD2.
 * Tiny Speck's art (CC0), as the streets draw it; nothing new is drawn. PURE apart from towerThumb's DOM.
 * Lane apttower: a restored tower (js/apartment-tower-restore.js) is drawn as its street then stands it, the
 * clean base and floors, the sign and the round-window door (APARTMENT_TOWER_RESTORED_LOOKS, `restored`).
 */
import { RESTORED_PIECES, TOWER_RESTORES, restoredTowerPieces } from './apartment-tower-restore.js?v=a0b3924b';
import { createKeptCache } from './late-art.js?v=4b9015ba';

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
  // Egret Taun Towers (Austin 2026-12-30), as Egret Taun stands it.
  egret: Object.freeze([
    Object.freeze({ file: 'abandoned_apt_base_1', x: 955, y: -81, w: 678, h: 651 }),
    Object.freeze({ file: 'sign_apartment_groddle', x: 578, y: -88, w: 279, h: 144 }),
    Object.freeze({ file: 'abandoned_apt_extension_1', x: 952, y: -677, w: 623, h: 380 }),
    Object.freeze({ file: 'door_asset_abandoned_apt_1', x: 934, y: -100, w: 120, h: 179 }),
  ]),
  // Froughtful Villa Apartments (Shimla Mirch, Froughtful Fen's left Bottletree, Austin 2026-12-15):
  // drawn from Tiny Speck's CC0 Firebog Bottletree pieces as Froughtful Fen stands it.
  froughtful: Object.freeze([
    Object.freeze({ file: 'legs_back_set2', x: -1810, y: -245, w: 609, h: 404 }),
    Object.freeze({ file: 'bottletree_body3', x: -1814, y: -416, w: 723, h: 460 }),
    Object.freeze({ file: 'walkway_2', x: -1826, y: -398, w: 669, h: 119 }),
    Object.freeze({ file: 'sign_apartment_shimla', x: -1940, y: -478, w: 136, h: 74 }),
    Object.freeze({ file: 'door_asset_bottletree_centered', x: -1778, y: -441, w: 158, h: 187 }),
  ]),
  // Amerran Villa Apartments (Chakra Phool, Amerran Huddles's right Bottletree, Austin 2026-12-21).
  amerran: Object.freeze([
    Object.freeze({ file: 'bottletree_body3', x: 2022, y: -235, w: 780, h: 497 }),
    Object.freeze({ file: 'bottletree_body3', x: 2015, y: -568, w: 987, h: 628 }),
    Object.freeze({ file: 'walkway_2', x: 1998, y: -641, w: 913, h: 124 }),
    Object.freeze({ file: 'sign_apartment_shimla', x: 1805, y: -726, w: 132, h: 72 }),
    Object.freeze({ file: 'door_asset_bottletree_centered', x: 1995, y: -677, w: 158, h: 187 }),
  ]),
  // Oulanka Villa Apartments (Jethimadh, Oulanka End's center Bottletree, Austin 2026-12-21).
  oulanka: Object.freeze([
    Object.freeze({ file: 'bottletree_body2', x: -138, y: -53, w: 558, h: 657 }),
    Object.freeze({ file: 'walkway_2', x: -139, y: -121, w: 553, h: 103 }),
    Object.freeze({ file: 'bottletree_face2', x: -138, y: -432, w: 247, h: 43 }),
    Object.freeze({ file: 'sign_apartment_shimla', x: -315, y: -215, w: 132, h: 72 }),
    Object.freeze({ file: 'door_asset_bottletree_centered', x: -140, y: -164, w: 158, h: 187 }),
  ]),
  // Coci Villa Apartments (Kalavana, Coci Muttah's center-right Bottletree, Austin 2026-12-21).
  coci: Object.freeze([
    Object.freeze({ file: 'bottletree_body2', x: 753, y: -252, w: 641, h: 555 }),
    Object.freeze({ file: 'walkway_2', x: 745, y: -521, w: 553, h: 103 }),
    Object.freeze({ file: 'sign_apartment_shimla', x: 590, y: -618, w: 132, h: 72 }),
    Object.freeze({ file: 'door_asset_bottletree_centered', x: 805, y: -563, w: 158, h: 187 }),
  ]),
});

/** A restored tower's pieces, back to front, from its street's restored look (js/apartment-tower-restore.js). */
function restoredLook(towerId) {
  const r = TOWER_RESTORES[towerId];
  const sign = (APARTMENT_TOWER_LOOKS[towerId] || []).find((p) => p.file === 'sign_apartment_groddle');
  const [base, ...floors] = restoredTowerPieces(r).map((d) => Object.freeze({ file: d.sprite, x: d.x, y: d.y, w: d.w, h: d.h }));
  const door = Object.freeze({ file: RESTORED_PIECES.door.sprite, x: r.door.x, y: r.door.y, w: RESTORED_PIECES.door.w, h: RESTORED_PIECES.door.h });
  return Object.freeze([base, ...(sign ? [sign] : []), ...floors, door]);
}
export const APARTMENT_TOWER_RESTORED_LOOKS = Object.freeze(Object.fromEntries(Object.keys(TOWER_RESTORES).map((id) => [id, restoredLook(id)])));

/**
 * A tower's pieces as boxes ({ file, l, t, w, h }) and their bounds (Gregarious Towers' for a tower with no look
 * of its own); `restored` (lane apttower) the restored tower's, where it has one.
 */
export function towerLook(towerId, { restored = false } = {}) {
  const pieces = (restored && APARTMENT_TOWER_RESTORED_LOOKS[towerId]) || APARTMENT_TOWER_LOOKS[towerId] || APARTMENT_TOWER_LOOKS.gregarious;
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
export function towerThumb(towerId, { w = 64, h = 52, restored = false } = {}) {
  const { boxes, bounds } = towerLook(towerId, { restored });
  const k = Math.min(h / bounds.h, w / bounds.w);
  const box = document.createElement('span');
  box.className = 'hp-thumb';
  box.setAttribute('aria-hidden', 'true');
  box.dataset.towerLook = restored && APARTMENT_TOWER_RESTORED_LOOKS[towerId] ? 'restored' : 'ruin';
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

/**
 * Drawn marks by tower, height, density and look: one canvas each, drawn once. R77: a mark whose decos
 * failed to load is not kept as missing: it is drawn again after a wait (js/late-art.js createKeptCache),
 * and a mark already on the street gets its picture when that lands.
 */
const MARKS = createKeptCache((key) => {
  const [towerId, h, res, look] = key.split(':');
  const restored = look === 'restored';
  return drawMark(towerId, towerMarkSize(towerId, Number(h), { restored }), Number(res), restored);
});

/**
 * PURE: the mark's size for a tower at `h` px tall (the picture's own proportions): { w, h, k }, k the
 * street-px to mark-px scale.
 */
export function towerMarkSize(towerId, h = 40, { restored = false } = {}) {
  const { bounds } = towerLook(towerId, { restored });
  const k = h / bounds.h;
  return { w: Math.round(bounds.w * k), h: Math.round(h), k };
}

/**
 * #1024 (Austin 2026-12-05: "Maybe ... a small building icon to show they have an apartment"): the
 * same picture of the tower as the Home window's (towerThumb, Tiny Speck's CC0 decos, nothing new
 * drawn) as a small mark in the world, drawn once into a canvas at `res` times its size (a 30x
 * shrink straight onto the street would shimmer without mipmaps) and shown at 1/res. A PIXI
 * Container, its bottom middle at 0,0; the picture comes in when its decos have loaded (empty with
 * no DOM, as in the tests).
 */
export function towerMark(PIXI, towerId, { h = 40, res = 2, restored = false } = {}) {
  const box = new PIXI.Container();
  box.label = 'apartment-mark';
  const size = towerMarkSize(towerId, h, { restored });
  box._markW = size.w;
  box._markH = size.h;
  if (typeof document === 'undefined' || typeof Image === 'undefined') return box;
  const key = `${towerId}:${h}:${res}:${restored ? 'restored' : 'ruin'}`;
  const show = (canvas) => {
    if (!canvas || box.destroyed || box.children.length) return;
    const sprite = new PIXI.Sprite(PIXI.Texture.from(canvas));
    sprite.anchor?.set?.(0.5, 1);
    sprite.scale.set(1 / res);
    box.addChild(sprite);
  };
  MARKS.get(key).then((canvas) => {
    if (canvas) show(canvas);
    else MARKS.whenArrives(key, show, { alive: () => !box.destroyed });
  });
  return box;
}

function drawMark(towerId, size, res, restored = false) {
  const { boxes, bounds } = towerLook(towerId, { restored });
  const load = (file) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = `${DECO_DIR}${file}.webp`;
  });
  return Promise.all(boxes.map((p) => load(p.file))).then((imgs) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, size.w * res);
    canvas.height = Math.max(1, size.h * res);
    // #1000: keep tower deco compositing on the CPU before uploading as a texture.
    const g = canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    const k = size.k * res;
    boxes.forEach((p, i) => g.drawImage(imgs[i], (p.l - bounds.l) * k, (p.t - bounds.t) * k, p.w * k, p.h * k));
    return canvas;
  });
}
