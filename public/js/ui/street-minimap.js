/**
 * MINIMAP (G370): the street map, a small picture of the street you are on with a dot for you,
 * a dot for every other player here, the Rube when he visits, and the signposts.
 *
 * Source: glitch-client view/gameoverlay/maps/MiniMapView.as (Tiny Speck, CC0), placed by
 * TSMainView.as 283 at the viewport's top right (place 917-920). What it does, and how this
 * file keeps it:
 * - Size: 160 wide (MAX_ALLOWABLE_MAP_WIDTH), the street scaled to that width, so its height
 *   follows the street's shape. A tall street shows a 70 px slice (MAX_CONTRACTED_H, plus the
 *   10 px tab's height, addGraphic 360-364) kept centred on you (updateYou 674-680), and a
 *   30 x 10 tab under it with map_expand_arrow. The tab shows only when the full map is at
 *   least 14 px taller than the slice (shouldShowMapExpand 1106-1110).
 * - Expanding: hold the pointer over the map for 2 s (rollOverTimer) or click the tab. It
 *   unrolls to the full height in 0.4 s (easeOutCubic; easeInCubic back), with the bottom held
 *   so it looks like a classroom map unrolling (674-678), and rolls back up when the pointer
 *   leaves (endExpandTween 484-489).
 * - Bleed: signposts and dots may stand 20 px past the left, right and top edges
 *   (MAP_CONTAINER_BLEED); a mark whose foot is above the top edge is hidden (showHideIcons).
 * - Marks stand on their point: centred across, their foot on it (placeThingAt 519-534).
 * - You: a black r 4 dot, a 2 px white ring and a 0xFFD616 glow (addYou 610-623; the code fills
 *   0, not its unused YOU_DOT_COLOR; classic-spec assets.md agrees). No tip.
 * - Other players: white r 5 (circleSize 4 + half the 2 px stroke) with a 2 px black ring; a
 *   `color_group` colours the fill (ColorUtil.getDotColor: '#rrggbb', anything else black); with
 *   `game_text` the dot is 2 px bigger, its ring the fill colour and the text inside (colorPC
 *   566-603). The tip is their name.
 * - Items: only npc_rube (ITEMS_TO_TRACK), an orange 0xf8992a dot with a black ring; the tip is
 *   his label.
 * - Signposts: teensy_signpost art for posts with a visible connection; hidden and invisible
 *   posts are skipped (maybeAddSignpost 398-418). The tip lists where it goes, one per line
 *   (getTip 923-970).
 * - SHARP MARKS (Austin 2026-11-24, iPhone sideways: "The mobile signs on the map are blurry"):
 *   teensy_signpost is 10 x 15 and map_icon_subway 24 x 23, and the phone sheet draws them about
 *   33 x 50 CSS px, ten times over on a 3x screen. Where a mark is scaled up (the phone sheet, the
 *   Modern card) it draws their vector traces (teensy_signpost_hd, map_icon_subway_hd,
 *   tools/classic-art/hd-art.mjs: the same shape, colours and box); Classic keeps the bitmap at 1x
 *   and takes the trace on a high-DPI screen through srcset (markArt).
 * - no_map: the street hides the map (Location.show_map, changeMiniMapVisibility). fog_map (#1612,
 *   The Drop and The Other Drop): no picture at all; the signposts and dots still show
 *   (MiniMapView.addGraphic 329-342: the blackdrop took the bitmap's place, never lay over it). The
 *   picture is still made (it is what makes the card ready) but not shown. Glitch put a 70% black box
 *   there with "No map: You're on your own" printed over it; #1612 (Austin 2026-12-20, "mostly just
 *   bad visuals"): a dark fog with the words printed low in it (NO_MAP_CARD, #1704), the
 *   words kept as the map's tooltip and for screen readers.
 * - The picture: the client snapped the street itself (TSFrontController.resnapMiniMap:
 *   getSnapshot at 160 wide, every layer stretched to the middleground, players and most
 *   itemstacks hidden; batched to once a second, again after a deco or a home change, and when
 *   another client at the home sent RESNAP_MINIMAP). Here the street's own layers are drawn
 *   small through Pixi (snapshotStreetView, every layer stretched to the street as a flat
 *   picture), over the sky gradient and the platform lines, which show only if a snapshot fails.
 * - READY (Austin 2026-11-13: "the minimap looks bad while loading ... Maybe hide it till it's ready
 *   to show?"): on a new street the card waits invisible, holding its place (its height still goes
 *   to onLayout, so the route card under it never jumps), until its first snapshot lands, then
 *   fades in (--motion-med; at once under prefers-reduced-motion). While it waits it is inert, so
 *   no click or Tab reaches it (data-ready "false"). The 2012 client snapped the street when the
 *   location was built, behind its loading view (LocationViewBuilder.locationBuilt ->
 *   resnapMiniMap), so its map was there when the street showed; only a map shown with no picture
 *   at all got a fogged stand-in until the snap (MiniMapView.show 873-886).
 * - REVISIT: the last picture of each of the PICTURE_CACHE_MAX most recent streets is kept for the
 *   session (createPictureCache, a WebP or JPEG data URL at the picture's own size, a few KB each),
 *   so a street you walk back to shows its map at once (setStreet's `cached`), refreshed when its
 *   art has loaded. The 2012 client kept no such cache: its snap was ready behind the loading view.
 *   A scene a feature builds (a home street, the house, a
 *   Tower floor, a visit, an instance or a race) has no street image: it is snapped live with
 *   its cultivations, fixtures and furniture, and re-snapped as it changes (lane HOMEMAP,
 *   features/street-minimap-feature.js).
 * - Hidden, as changeMiniMapVisibility hid it: while you move between streets, the Imagination
 *   menu or a full-screen moment is up, in decorate mode; and in this remake also in Camera
 *   Mode, during the tutorial and an arrival or exit scene.
 * - Click to walk (mouseUpHandler 430-460, startUserInitiatedPath): a click on the map walks you
 *   to that point, a signpost to the signpost, another player's dot to them and the Rube's to
 *   him (the whole map shows the hand cursor, map_sp.useHandCursor). The walk is js/user-path.js
 *   through engine.walkTo: left or right only, no jumps or ladders, so a spot up on a ledge
 *   walks you to the x under it; it ends on arrival, any movement key or Space, a wall or a new
 *   street. The marks are buttons, so Tab to one and Enter (or Space) walks there too; a point
 *   has no keyboard way, as the client had none. A pointer click never leaves the focus on a
 *   mark (Space stays your jump). The client drew no destination marker; here a small ring
 *   stands on the goal while the walk runs (setDestination).
 * - RIGHTCLICK (Austin 2026-11-03, right-click audit later batch item 6): a right-click, a long
 *   press on touch, Shift+F10 or the Menu key on another player's dot opens their menu (the
 *   world's player menu: they are on your street); on a signpost, Walk here (what a click does)
 *   and that post's arms (opts.onMenu, features/street-minimap-feature.js). Anywhere else on the
 *   map (the picture, you, the Rube, a companion, its buttons) nothing opens and the browser's
 *   menu is stopped (data-ctx on the card). Glitch's minimap had no menus (MiniMapView.as
 *   430-460); a right-click never walks.
 * - Left out: the GPS it carried (the route card is js/features/map-routes-feature.js),
 *   drawRangesFromCPLS (the white lines of an item's placement ranges while placing furniture,
 *   a placement aid), the editor's view rectangle and checkboxes.
 *
 * One DOM and one behaviour for both skins: style.css's MINIMAP block is the modern card,
 * css/classic.css the 2012 look. The width comes from CSS (--mm-w); everything scales by
 * u = width / 160 (the root's --mm-u).
 *
 * The setting: on by default, localStorage['groddle.streetMap'] ('on'/'off', in try/catch; it follows the
 * character through js/synced-prefs.js),
 * Shift+M (js/client-hotkeys.js), the Menu's Settings (js/ui/topbar.js), Preferences
 * (js/classic/classic-prefs.js) and the card's own hide button.
 *
 * QA (features/street-minimap-feature.js): canvas data streetMap (shown|off|hidden|no-map),
 * streetMapFog, streetMapExpanded, streetMapDots, streetMapSigns, streetMapPicture
 * (snapshot|lines), streetMapReady (1 shown with its picture, 0 waiting for it), streetMapSnapMs,
 * streetMapWalk (the last click's kind:x, or "refused").
 */

import { bindContextTrigger } from './context-menu.js?v=774eaf44';
import { canvasTransparent, readbackCanvas } from '../render-probe.js?v=a3ce655a';

export const MAP_WIDTH = 160;
export const MAX_CONTRACTED_H = 70;
export const EXPAND_TAB = Object.freeze({ w: 30, h: 10 });
export const MAP_BLEED = 20;
/** shouldShowMapExpand: the full map must be at least this much taller than the slice. */
export const EXPAND_MIN_GROWTH = 14;
export const ROLLOVER_MS = 2000;
export const TWEEN_MS = 400;
/** ITEMS_TO_TRACK. */
export const TRACKED_ITEMS = Object.freeze(['npc_rube']);
export const NO_MAP_TEXT = "No map: You're on your own";
/** #1704: the words printed on a fog street's dark card (their own two lines; NO_MAP_TEXT is the tooltip and what is read out). */
export const NO_MAP_CARD = '<p class="smm-nomap" aria-hidden="true"><b>No map</b><span>You\'re on your own</span></p>';

/** Mark sizes in map units (u = 1 at 160 wide): the drawn circle plus its ring. */
export const YOU_DOT = Object.freeze({ r: 4, ring: 2, fill: '#000000', stroke: '#ffffff', glow: '#ffd616' });
export const OTHER_DOT = Object.freeze({ r: 5, ring: 2, fill: '#ffffff', stroke: '#000000' });
export const ITEM_DOT = Object.freeze({ r: 5, ring: 2, fill: '#f8992a', stroke: '#000000' });
export const SIGNPOST_MARK = Object.freeze({ w: 10, h: 15 });
/** #463: a subway entrance's mark, the hub map's subway icon (map_icon_subway, 24 x 23) at half size. */
export const STATION_MARK = Object.freeze({ w: 12, h: 12 });
/**
 * PURE: where the goal ring stands ({ x, y } world px, or null). A goal with its own y stands there; a goal with
 * only an x (the route card's walk to a signpost before 2026-11-25, any walk to an x) keeps the y it was first
 * drawn at while the walk runs, so the ring stays put as you climb or fall (Austin 2026-11-25: it rode up and down
 * with the player, read from your height on every update). A new x takes your height once, then holds it.
 */
export function destPoint(at, prev = null, youY = 0) {
  if (!at || !Number.isFinite(at.x)) return null;
  if (Number.isFinite(at.y)) return { x: at.x, y: at.y };
  const same = prev && Number.isFinite(prev.y) && Math.abs(prev.x - at.x) < 0.5;
  return { x: at.x, y: same ? prev.y : Number.isFinite(youY) ? youY : 0 };
}

/** The walk's goal ring (the remake's; the client drew none): its size in map units. */
export const DEST_MARK = Object.freeze({ d: 8 });

export const STREET_MAP_STORAGE_KEY = 'groddle.streetMap';
export const STREET_MAP_EVENT = 'groddle:street-map';
export const STREET_MAP_DEFAULT = true;
export const STREET_MAP_LABEL = 'Street map';
export const STREET_MAP_HINT = 'A small map of this street with a dot for everyone here. Shift+M shows or hides it.';

/* ------------------------------------------------------------------ pure */

/**
 * The street's size in world px (its bounds). Lane treeyard: a scene reaching left of its x 0 (`mapLeft`,
 * game.js sceneWorldLeft: the treehouse's yard) is mapped from there, `x0` the game x at the map's left edge.
 */
/**
 * #1098: the one height a map's picture and its dots both read: the street's own (its bounds, as
 * streetSize gives mapGeometry), else the view's. The picture once took the view's camera height
 * first (sourceWorldH): in the apartment that is the room's 792 while the map's shape and dots are
 * the whole place's 1552 (room and the air under it), so the picture was stretched and your dot
 * floated up the wall. Streets: the same number either way (street-render sourceWorldH = streetHeight).
 */
export function mapPictureHeight(view, streetH = 0) {
  const h = Number(streetH);
  if (Number.isFinite(h) && h > 0) return h;
  return Number(view?.sourceWorldH) || Number(view?.worldH) || 0;
}

function streetSize(street) {
  const b = street?.bounds || {};
  const left = Number(street?.mapLeft);
  const x0 = Number.isFinite(left) && left < 0 ? left : 0;
  const W = Number(b.r) - Number(b.l) - x0;
  const H = Number(b.b) - Number(b.t);
  return { W: Number.isFinite(W) && W > 0 ? W : 1, H: Number.isFinite(H) && H > 0 ? H : 1, x0 };
}

/**
 * PURE: the map's geometry for a street at `width` CSS px (addGraphic 312-365). World points are
 * the game's (the street's own x/y less its bounds' left and top, street-model worldToScreen).
 * @returns {{ w: number, mapH: number, u: number, W: number, H: number, expandable: boolean,
 *   contractedH: number, bleed: number, tab: { w: number, h: number } }}
 */
export function mapGeometry(street, { width = MAP_WIDTH } = {}) {
  const { W, H, x0 } = streetSize(street);
  const w = Math.max(1, Number(width) || MAP_WIDTH);
  const u = w / MAP_WIDTH;
  const mapH = (H * w) / W;
  const expandable = mapH > (MAX_CONTRACTED_H + EXPAND_MIN_GROWTH) * u;
  return {
    w,
    mapH,
    u,
    W,
    H,
    x0,
    expandable,
    contractedH: expandable ? (MAX_CONTRACTED_H + EXPAND_TAB.h) * u : mapH,
    bleed: MAP_BLEED * u,
    tab: { w: EXPAND_TAB.w * u, h: EXPAND_TAB.h * u },
  };
}

/**
 * PURE: the world point under a map point (mouseUpHandler 431-432): `mx`, `my` in CSS px from
 * the window's top left, `scrollY` the map y at that top edge. Kept inside the street.
 */
export function mapToWorld(geom, mx, my, scrollY = 0) {
  const x0 = Number(geom.x0) || 0;
  const x = x0 + (Number(mx) / geom.w) * geom.W;
  const y = ((Number(my) + Number(scrollY || 0)) / geom.mapH) * geom.H;
  return { x: Math.max(x0, Math.min(x0 + geom.W, x)), y: Math.max(0, Math.min(geom.H, y)) };
}

/** PURE: a world point on the map, rounded as translateX/translateY (509-515). */
export function toMap(geom, x, y) {
  return {
    x: Math.round(((Number(x) - (Number(geom.x0) || 0)) / geom.W) * geom.w),
    y: Math.round((Number(y) / geom.H) * geom.mapH),
  };
}

/**
 * PURE: where a mark of mw x mh stands for a world point (placeThingAt 519-534): centred across,
 * its foot on the point, never more than its height above the map's top, and hidden when its foot
 * is above the top of what shows (`scrollY`, the map y at the window's top edge).
 */
export function placeMark(geom, x, y, mw, mh, scrollY = 0) {
  const p = toMap(geom, x, y);
  const left = p.x - Math.floor(mw / 2);
  const top = Math.max(1 - Math.round(mh), p.y - Math.round(mh));
  return { left, top, visible: scrollY < top + mh };
}

/**
 * PURE: the map y at the window's top, keeping you centred (updateYou 670-680). While the map
 * unrolls the bottom is held and you are kept in view.
 */
export function scrollFor(geom, youTop, containerH, tweening = false) {
  if (tweening) return Math.max(0, Math.min(youTop - (MAX_CONTRACTED_H * geom.u) / 2, geom.mapH - containerH));
  return Math.max(0, Math.min(geom.mapH - containerH, youTop - containerH / 2));
}

/**
 * PURE: the signposts the map shows, each with its tip (maybeAddSignpost 398-418, getTip
 * 930-947): not hidden or invisible, with at least one visible connection (any post on a home
 * street), and not a quarter's styled post. World x/y as the game's.
 */
export function signpostMarks(street) {
  const l = Number(street?.bounds?.l) || 0;
  const t = Number(street?.bounds?.t) || 0;
  const out = [];
  for (const sign of street?.signposts || []) {
    if (!sign || sign.hidden || sign.invisible) continue;
    if (sign.quarterInfo && sign.quarterInfo.style && sign.quarterInfo.style !== 'normal') continue;
    const labels = (sign.connects || []).filter((c) => c && !c.hidden).map((c) => String(c.label || '')).filter(Boolean);
    if (!labels.length && !street?.isHome) continue;
    out.push({ kind: 'sign', id: String(sign.id || `sign-${out.length}`), x: Number(sign.x) - l, y: Number(sign.y) - t, tip: labels.join('\n') || null });
  }
  return out;
}

/** A door's drawn box ({ w, h }, world px) when the street gives one, for besideArt. */
function artSize(door) {
  const w = Number(door?.w);
  const h = Number(door?.h);
  return w > 0 && h > 0 ? { w, h } : {};
}

/**
 * PURE (G1237): the world point a door or station mark `mw` map px wide stands on, beside its door's
 * art rather than on it (the dino on Teobocci Shasha was hidden under its button on the phone map):
 * its foot on the door's floor, just past the art's right edge, or its left one where the map ends
 * first. A mark with no art box (`w`) stands on the door, as a signpost's does.
 */
export function besideArt(geom, mark, mw) {
  const x = Number(mark?.x);
  const y = Number(mark?.y);
  const w = Number(mark?.w);
  if (!(w > 0) || !geom) return { x, y };
  const p = (x / geom.W) * geom.w;
  const half = ((w / geom.W) * geom.w) / 2;
  const gap = Math.max(1, Math.round(geom.u));
  const right = p + half + gap + mw / 2;
  const left = p - half - gap - mw / 2;
  const fitsRight = right + mw / 2 <= geom.w;
  const fitsLeft = left - mw / 2 >= 0;
  // No room either side (a door wider than the map): the right side, kept on the map.
  const mx = fitsRight ? right : fitsLeft ? left : Math.min(right, geom.w - mw / 2);
  return { x: (mx / geom.w) * geom.W, y };
}

/**
 * PURE (#463, the remake's own: Glitch's minimap showed only signposts, MiniMapView.as
 * maybeAddSignpost): the street's subway entrances, as marks like the signposts'. Doors are in
 * street space already (bottom-centre); the subway feature names each entrance's station
 * (features/subway-feature.js prepareStreet: door.subwayStation).
 */
export function stationMarks(street) {
  const out = [];
  for (const door of street?.doors || []) {
    if (!door || door.hidden || !door.subwayStation) continue;
    const x = Number(door.x);
    const y = Number(door.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    out.push({ kind: 'station', id: `station:${door.id || out.length}`, x, y, tip: String(door.subwayStation), ...artSize(door) });
  }
  return out;
}

/**
 * The kinds of way out a door mark's icon tells apart (#645, Austin 2026-11-26): a dinosaur's mouth, a
 * portal, and a plain door.
 */
export const DOOR_LOOKS = Object.freeze(['dino', 'portal', 'door']);

/**
 * PURE (#645): which kind of way out a door is, read off the art the street draws it with (its `sprite`,
 * Tiny Speck's own class name), so a new door needs no list: door_dino_* is a dinosaur's mouth
 * (Teobocci Shasha, Cinnabar Chibe and four more); a glowing orb, portal or teleporter is a portal
 * (glowing_orb_dull, Ethereal Endeavour's way to Doonboggle Trail); anything else (a door, stairs, a
 * hole, a scene's own way out) is a door.
 */
export function doorLook(sprite) {
  const s = String(sprite || '');
  if (/^door_dino_/.test(s)) return 'dino';
  if (/(?:^|_)(?:glowing_orb|portal|teleporter)(?:_|$)/i.test(s)) return 'portal';
  return 'door';
}

/**
 * #645 (Austin 2026-11-26): the door marks' icons, one per DOOR_LOOKS kind. Ours: Glitch's street map
 * had no door marks, so it had no icon for one; each is Tiny Speck's CC0 art scaled down by
 * tools/build-minimap-door-icons.py, nothing drawn: door_dino_01 (the blue dinosaur entrance), the
 * client's teleport dialog teleporter (familiar_dialog_teleport) and the house's wooden door
 * (furniture_door). `one` is the card's 12 px, `hd` 96 px for a scaled-up map or a high-DPI screen
 * (markArt).
 */
export const DOOR_ART = Object.freeze(Object.fromEntries(DOOR_LOOKS.map((look) => [`door_look_${look}`, Object.freeze({
  one: `assets/ui/minimap/door_look_${look}.webp`,
  hd: `assets/ui/minimap/door_look_${look}_hd.webp`,
})])));

/** A door mark's art name in DOOR_ART (a plain door for an unknown look). */
export const doorArtName = (look) => `door_look_${DOOR_LOOKS.includes(look) ? look : 'door'}`;

/** The art lookups markArt takes, with the door icons ahead of `artUrl` / `artHd` (the classic art). */
export function withDoorArt({ artUrl = () => '', artHd = () => null, crisp = true } = {}) {
  return { artUrl: (name) => DOOR_ART[name]?.one || artUrl(name), artHd: (name) => DOOR_ART[name]?.hd || artHd(name), crisp };
}

/**
 * PURE (G1232, #645, Austin 2026-11-24: the remake's own, as the subway entrances are): the
 * street's shown doors and portals out, as marks like the signposts' (kind 'door', its tip where it
 * leads, its look the DOOR_LOOKS kind its icon shows). A door meant to be hidden stays off the map: a hidden door, or one whose way out is
 * hidden (getSnapshot's hide_hidden_doors, LocationRenderer.as 647-656); a subway entrance is a
 * station (stationMarks). Doors are in street space already (bottom-centre).
 */
export function doorMarks(street) {
  const out = [];
  for (const door of street?.doors || []) {
    if (!door || door.hidden || door.subwayStation || door.connect?.hidden) continue;
    const tip = String(door.connect?.label || '').trim();
    if (!tip && !(Array.isArray(door.destinations) && door.destinations.length)) continue;
    const x = Number(door.x);
    const y = Number(door.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    out.push({ kind: 'door', id: `door:${door.id || out.length}`, look: doorLook(door.sprite), x, y, tip: tip || null, ...artSize(door) });
  }
  return out;
}

/**
 * PURE (#645, Austin 2026-11-26): the walk-in teleporters a street has wired (Collision-triggered
 * Teleporters, the `teleporter` item, items/teleporter.js: the Vortex of Random's back doors, the
 * wintry portal, the hidden floors, the pits and beams; rows { id, label, box: { x, y, w, h } }, its
 * box bottom-centre in street space, from the hidden-floors feature's minimapTeleporters) as door
 * marks, a portal by the same kind rule (doorLook of the row's sprite, else of the teleporter item).
 * The box is the art a mark stands beside (G1237). A click travels through it (walkFromMap).
 */
export function teleporterMarks(rows = []) {
  const out = [];
  for (const row of rows || []) {
    const b = row?.box;
    const x = Number(b?.x);
    const y = Number(b?.y);
    if (!row?.id || !Number.isFinite(x) || !Number.isFinite(y)) continue;
    out.push({ kind: 'door', id: `teleporter:${row.id}`, look: doorLook(row.sprite || 'teleporter'), x, y, tip: String(row.label || '').trim() || null, w: Number(b.w) || 0, h: Number(b.h) || 0 });
  }
  return out;
}

/** The way-out things a scene registers itself that the map shows as doors (the hall's glass doors). */
export const SCENE_DOOR_CLASSES = Object.freeze(['bureaucratic_hall_exit']);

/** PURE: door marks from a scene's registered targets ({ classId, label, sprite: { x, y } }, world px). */
export function sceneDoorMarks(targets = []) {
  const out = [];
  for (const t of targets || []) {
    if (!t || !SCENE_DOOR_CLASSES.includes(t.classId)) continue;
    const sp = t.sprite;
    if (!sp || sp.destroyed || !Number.isFinite(sp.x) || !Number.isFinite(sp.y)) continue;
    out.push({ kind: 'door', id: `scene:door:${t.classId}:${out.length}`, look: 'door', x: Math.round(sp.x), y: Math.round(sp.y), tip: String(t.label || '').trim() || null });
  }
  return out;
}

/** PURE: ColorUtil.getDotColor: a '#rrggbb' group colour, anything else black. */
export function dotColor(colorGroup) {
  const s = String(colorGroup || '');
  return /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : '#000000';
}

/**
 * PURE: how a mark draws (addYou, colorPC, onLocItemstackAdds): fill, ring colour, radius and
 * ring in map units, the size it takes, and the text a game puts in a player's dot.
 * @param {{ kind: 'you'|'player'|'item', colorGroup?: string, gameText?: string }} mark
 */
export function dotLook(mark) {
  if (mark?.kind === 'you') return { fill: YOU_DOT.fill, stroke: YOU_DOT.stroke, r: YOU_DOT.r, ring: YOU_DOT.ring, glow: YOU_DOT.glow, size: 2 * (YOU_DOT.r + YOU_DOT.ring / 2), text: '' };
  if (mark?.kind === 'item') return { fill: mark.colorGroup ? dotColor(mark.colorGroup) : ITEM_DOT.fill, stroke: ITEM_DOT.stroke, r: ITEM_DOT.r, ring: ITEM_DOT.ring, glow: null, size: 2 * (ITEM_DOT.r + ITEM_DOT.ring / 2), text: '' };
  const fill = mark?.colorGroup ? dotColor(mark.colorGroup) : OTHER_DOT.fill;
  const text = String(mark?.gameText || '');
  const r = text ? OTHER_DOT.r + 2 : OTHER_DOT.r;
  return { fill, stroke: text ? fill : OTHER_DOT.stroke, r, ring: OTHER_DOT.ring, glow: null, size: 2 * (r + OTHER_DOT.ring / 2), text };
}

/**
 * PURE: whether a mark opens a menu (RIGHTCLICK): another player's dot (not solo's companions,
 * drawn as players with a local- id) and a signpost; not you, not the Rube.
 */
export function markHasMenu(mark) {
  if (mark?.kind === 'sign') return true;
  return mark?.kind === 'player' && !String(mark.id ?? '').startsWith('local-') && Number(mark.id) > 0;
}

/** PURE: a mark's tip (getTip 923-970): a post's places one per line, a player's or item's label, none for you. */
export function tipFor(mark) {
  if (!mark || mark.kind === 'you') return null;
  if (mark.kind === 'sign' || mark.kind === 'station' || mark.kind === 'door') return mark.tip || null;
  const label = String(mark.label || '').trim();
  return label || null;
}

/**
 * PURE: whether the map shows, and why not. `pref` the player's setting; the rest the moment's
 * state (changeMiniMapVisibility 2908-2934 plus the remake's Camera Mode, tutorial and scenes).
 * @returns {'shown'|'off'|'no-map'|'hidden'}
 */
export function minimapVisibility({ pref = true, street = null, started = true, moving = false, screenView = false, imagination = false, decorating = false, cameraMode = false, tutorial = false, cutscene = false } = {}) {
  if (!pref) return 'off';
  if (!street || !started) return 'hidden';
  if (street.noMap) return 'no-map';
  if (moving || screenView || imagination || decorating || cameraMode || tutorial || cutscene) return 'hidden';
  return 'shown';
}

/** PURE: the stored words as on or off; anything else is the default (on). */
export function parseStreetMap(v) {
  if (v === 'off' || v === false || v === '0' || v === 'false') return false;
  if (v === 'on' || v === true || v === '1' || v === 'true') return true;
  return STREET_MAP_DEFAULT;
}

export function loadStreetMap(storage) {
  try {
    return parseStreetMap(storage?.getItem(STREET_MAP_STORAGE_KEY) ?? null);
  } catch {
    return STREET_MAP_DEFAULT;
  }
}

export function saveStreetMap(on, storage) {
  try {
    storage?.setItem(STREET_MAP_STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    /* the choice just won't be remembered */
  }
}

/** The setting for one window ({ get, set, toggle, onChange }); tests pass a fake storage. */
export function createStreetMapPref({ win = globalThis, storage } = {}) {
  const store = storage !== undefined ? storage : (() => { try { return win?.localStorage; } catch { return null; } })();
  let on = loadStreetMap(store);
  const listeners = new Set();
  const api = {
    get: () => on,
    set(v) {
      const next = Boolean(v);
      if (next === on) return on;
      on = next;
      saveStreetMap(on, store);
      for (const fn of [...listeners]) {
        try { fn(on); } catch (err) { console.error(err); }
      }
      try {
        if (typeof win?.CustomEvent === 'function') win.dispatchEvent(new win.CustomEvent(STREET_MAP_EVENT, { detail: { on } }));
      } catch { /* no window events (tests) */ }
      return on;
    },
    toggle: () => api.set(!on),
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  return api;
}

const pref = createStreetMapPref();
/** This window's choice: true shows the street map. */
export const streetMapOn = () => pref.get();
export const setStreetMap = (on) => pref.set(on);
export const toggleStreetMap = () => pref.toggle();
export const onStreetMapChange = (fn) => pref.onChange(fn);
/** The shared setting object ({ get, set, onChange }) the Menu's switch takes. */
export const streetMapSetting = pref;

/**
 * PURE (lane HOMEMAP): how far a scene's parallax layer (`parallaxF`, js/features/homes-feature.js
 * drawLandscape, js/features/neighbour-scene.js) stretches across a `W` wide street for the
 * snapshot. At camera x the layer sits at camX * (1 - f), so a `viewW` wide window shows its
 * own x from 0 to f * (W - viewW) + viewW; that span is laid over the whole street, as
 * getSnapshot made every layer the middleground's size (LocationRenderer.as 700-712).
 */
export function parallaxStretch(f, W, viewW) {
  const w = Number(W) || 0;
  const v = Math.min(w, Math.max(1, Number(viewW) || w));
  const k = Number(f);
  if (!(w > 0) || !Number.isFinite(k)) return 1;
  const span = Math.max(0, Math.min(1, k)) * (w - v) + v;
  return span > 0 ? w / span : 1;
}

/**
 * The classes that never go in a scene's snapshot (getSnapshot hidePCsTemporarily and
 * hideItemstacksTemporarily): players and the walking characters (NPCs, the Butler, the visiting
 * Butler, the Craftybot). The home street's Mailbox and Mail Dispatcher stand still as the
 * street's fixtures, so they stay.
 */
export const SNAP_FIXTURE_NPCS = Object.freeze(['npc_mailbox', 'npc_mail_dispatcher']);
export const SNAP_SKIP_CLASSES = Object.freeze(['bag_butler', 'mp_butler']);

/** PURE: whether a registered thing of this class is drawn in a live scene's snapshot. */
export function snapsWithScene(classId) {
  const id = String(classId || '');
  if (!id) return false;
  if (SNAP_FIXTURE_NPCS.includes(id)) return true;
  if (/^(npc_|pc_)/.test(id)) return false;
  return !SNAP_SKIP_CLASSES.includes(id);
}

/**
 * A scene's posts that the map shows as signposts (maybeAddSignpost: on a home street every post
 * shows): the home street's signpost, whose top arm (Back to Ur, on your own street and on a
 * visit) and friends' arms are separate targets on one post.
 */
export const SCENE_SIGN_CLASSES = Object.freeze(['home_return_marker', 'mp_home_gate', 'mp_home_signpost']);

/**
 * PURE: sign marks from a scene's registered targets ([{ classId, label, state, sprite: { x, y } }],
 * world px as the game's): the friends' arms list their friends one per line (state.arms), the
 * way out shows its label (Back to Ur). Targets on one post (within 8 px) are one mark, their
 * tips one under the other.
 */
export function sceneSignMarks(targets = []) {
  const out = [];
  const tips = [];
  for (const t of targets || []) {
    if (!t || !SCENE_SIGN_CLASSES.includes(t.classId)) continue;
    const s = t.sprite;
    if (!s || s.destroyed || !Number.isFinite(s.x) || !Number.isFinite(s.y)) continue;
    const arms = Array.isArray(t.state?.arms) ? t.state.arms.map((a) => String(a || '').trim()).filter(Boolean) : [];
    const tip = t.classId === 'mp_home_signpost' ? arms.join('\n') : String(t.label || '').trim();
    const x = Math.round(s.x);
    const y = Math.round(s.y);
    const same = out.findIndex((m) => Math.abs(m.x - x) <= 8 && Math.abs(m.y - y) <= 8);
    if (same >= 0) {
      if (tip) tips[same].push(tip);
      out[same].tip = tips[same].join('\n') || null;
      continue;
    }
    tips.push(tip ? [tip] : []);
    out.push({ kind: 'sign', id: `scene:${t.classId}:${out.length}`, x, y, tip: tip || null });
  }
  return out;
}

/* ------------------------------------------------------------------ picture */

/** REVISIT: how many streets' pictures the session keeps. */
export const PICTURE_CACHE_MAX = 12;

/**
 * REVISIT: the last pictures of recent streets, newest last (a small LRU by street tsid). Values are
 * the compact data URLs view.pictureForCache makes; `bytes()` is their size, for QA (phone memory, G663).
 */
export function createPictureCache({ max = PICTURE_CACHE_MAX } = {}) {
  const map = new Map();
  const limit = Math.max(1, Math.floor(Number(max) || PICTURE_CACHE_MAX));
  return {
    get(key) {
      const k = String(key ?? '');
      if (!k || !map.has(k)) return null;
      const v = map.get(k);
      map.delete(k);
      map.set(k, v);
      return v;
    },
    put(key, value) {
      const k = String(key ?? '');
      if (!k || !value) return;
      map.delete(k);
      map.set(k, value);
      while (map.size > limit) map.delete(map.keys().next().value);
    },
    delete: (key) => map.delete(String(key ?? '')),
    clear: () => map.clear(),
    get size() { return map.size; },
    keys: () => [...map.keys()],
    bytes: () => [...map.values()].reduce((n, v) => n + String(v).length, 0),
  };
}

/** REVISIT: whether this browser writes WebP from a canvas (Safari may answer with a PNG); null until tried. */
let webpWrites = null;

const hex = (v) => `#${String(v || '').replace(/^#/, '').slice(0, 6).padStart(6, '0')}`;

/**
 * The fallback picture (and the backdrop under the snapshot): the street's sky gradient and its
 * platform lines (game world px, x1 y1 x2 y2), drawn into `canvas` at its own size.
 */
export function drawLinesPicture(canvas, street, platforms = []) {
  const ctx = canvas?.getContext?.('2d');
  if (!ctx) return false;
  const { W, H, x0 } = streetSize(street);
  const cw = canvas.width;
  const ch = canvas.height;
  ctx.clearRect(0, 0, cw, ch);
  if (street?.gradient?.top && street?.gradient?.bottom) {
    const g = ctx.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, hex(street.gradient.top));
    g.addColorStop(1, hex(street.gradient.bottom));
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = '#c9dce4';
  }
  ctx.fillRect(0, 0, cw, ch);
  if (!platforms?.length) return true;
  ctx.strokeStyle = 'rgba(52, 40, 24, 0.75)';
  ctx.lineWidth = Math.max(1, cw / MAP_WIDTH);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const p of platforms) {
    if (!p || p.pc_perm === 1 || p.pcPerm === 1) continue;
    ctx.moveTo(((p.x1 - x0) / W) * cw, (p.y1 / H) * ch);
    ctx.lineTo(((p.x2 - x0) / W) * cw, (p.y2 / H) * ch);
  }
  ctx.stroke();
  return true;
}

/**
 * The street's own picture, small (TSFrontController.resnapMiniMap, getSnapshot
 * SNAPSHOT_TYPE_NORMAL): returns a canvas of width x height device px, or null when the view
 * can't be drawn. Everything moved for it is put back as it was.
 * - A street (js/street-render.js buildStreetView): every layer stretched over the street as one
 *   flat picture, its sky left out (the gradient is drawn under it), its culled decos drawn too,
 *   and its blurred layers' tiles baked where the camera has not been (#561, bakeForSnapshot).
 * - A scene a feature builds (the home street, the house, Tower floors, a visit, the instances
 *   and races; lane HOMEMAP): `W` x `H` (the street's bounds) when the view names no size; its
 *   updateParallax runs as a camera as wide as the street, so its sky covers it, and every
 *   `parallaxF` layer stretches over it (parallaxStretch, `viewW` the window's width); then
 *   `entities` ({ layer, keep(child) }) draws over it with only the children `keep` passes
 *   showing: the cultivations, fixtures and furniture, never a player (hidePCsTemporarily).
 * - A real street (R51, #656): `entities` keeps the street's own things on the entity layer
 *   (js/street-render.js STREET_ENTITY_KINDS: its doors), drawn over the view and under its front.
 * - SHARP MAP: `supersample` (snapshotScale) above 1 draws it that many times larger and shrinks it
 *   to width x height by halves (downsampleCanvas); 1 draws it at its size in one pass.
 */
/**
 * SHARP MAP (Austin 2026-12-06, Magha Pleat on a 2x Mac: "The mini map also looks a bit pixelated").
 * The picture has no file behind it: it is the street's own layers drawn small (snapshotStreetView).
 * Two things made it rough:
 * - One pass shrank the whole street onto the map (Magha Pleat 1125 px wide onto 384, Hechey Track
 *   6000 onto 384; the decos are mostly 2x art, so their textures shrank 6x to 30x) with no
 *   mipmaps: each map pixel sampled one spot of the art, so edges stair-stepped and sparkled. Now
 *   it is drawn larger (snapshotScale) and shrunk by halves (downsampleCanvas), each step averaging
 *   what it drops, as the apartment mark does (js/apartment-tower-look.js towerMark).
 * - The picture canvas was the card's size x 2 on every screen: short of a 3x screen (the phone
 *   sheet) and of a zoomed page. Now it is the card's size x the screen's density, 2 at least
 *   (pictureDensity), within PICTURE_MAX_SIDE.
 */
export const PICTURE_DENSITY_MIN = 2;
/** js/render-density.js MAX_RENDER_RESOLUTION: the game draws no finer than this either. */
export const PICTURE_DENSITY_MAX = 4;
/** The picture canvas's longest side: a canvas this big works in every browser the game runs in. */
export const PICTURE_MAX_SIDE = 8192;
/** The larger drawing for the shrink: at most this many times the picture, this many pixels, this long a side. */
export const SNAP_SUPERSAMPLE_MAX = 4;
export const SNAP_PIXEL_BUDGET = 2048 * 2048;
export const SNAP_MAX_SIDE = 4096;

/** PURE (SHARP MAP): the picture's device px per CSS px for a screen's devicePixelRatio. */
export function pictureDensity(dpr) {
  const d = Number(dpr);
  return Math.min(PICTURE_DENSITY_MAX, Math.max(PICTURE_DENSITY_MIN, Number.isFinite(d) && d > 0 ? d : PICTURE_DENSITY_MIN));
}

/**
 * PURE (SHARP MAP): the picture canvas's size in device px for the map's geometry (mapGeometry) on a
 * screen of `dpr`: the whole street (the expanded map) at pictureDensity, its longest side within
 * PICTURE_MAX_SIDE (`capped` true when that bound).
 */
export function picturePixels(geom, dpr) {
  const density = pictureDensity(dpr);
  const w = Math.max(1, Number(geom?.w) || MAP_WIDTH);
  const h = Math.max(1, Number(geom?.mapH) || 1);
  const k = Math.min(density, PICTURE_MAX_SIDE / Math.max(w, h));
  return { width: Math.max(1, Math.ceil(w * k)), height: Math.max(1, Math.ceil(h * k)), density: k, capped: k < density };
}

/**
 * PURE (SHARP MAP): how many times the picture's size the street is drawn before it is shrunk onto
 * it: up to SNAP_SUPERSAMPLE_MAX, never finer than the street's own px (`W` x `H` world px), within
 * SNAP_PIXEL_BUDGET and SNAP_MAX_SIDE. 1 (one pass, as before) when there is nothing to gain.
 */
export function snapshotScale({ width, height } = {}, { W = 0, H = 0 } = {}) {
  if (!(width > 0) || !(height > 0)) return 1;
  const own = W > 0 && H > 0 ? Math.min(W / width, H / height) : SNAP_SUPERSAMPLE_MAX;
  const k = Math.min(SNAP_SUPERSAMPLE_MAX, own, Math.sqrt(SNAP_PIXEL_BUDGET / (width * height)), SNAP_MAX_SIDE / Math.max(width, height));
  return k >= 1.25 ? k : 1;
}

/**
 * SHARP MAP: `src` (a canvas) shrunk to `width` x `height` on a new canvas, by halves (each 2D
 * draw at half size averages the 2 x 2 it drops) and a last smooth step, so nothing is skipped.
 * Frees `src` and every step but the last. Returns `src` itself when it is already that size, or
 * null when no canvas could be made.
 */
export function downsampleCanvas(src, width, height, doc = globalThis.document) {
  if (!src || !(width > 0) || !(height > 0)) return null;
  if (src.width === width && src.height === height) return src;
  const make = (w, h) => {
    const c = doc?.createElement?.('canvas');
    if (!c) return null;
    c.width = w;
    c.height = h;
    return c;
  };
  const free = (c) => {
    if (c && c !== src && 'width' in c) {
      c.width = 0;
      c.height = 0;
    }
  };
  let cur = src;
  try {
    while (cur.width >= width * 2 || cur.height >= height * 2) {
      const next = make(Math.max(width, Math.ceil(cur.width / 2)), Math.max(height, Math.ceil(cur.height / 2)));
      const ctx = next?.getContext?.('2d');
      if (!ctx) break;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(cur, 0, 0, next.width, next.height);
      if (cur !== src) free(cur);
      cur = next;
    }
    if (cur.width === width && cur.height === height) return cur;
    const out = make(width, height);
    const ctx = out?.getContext?.('2d');
    if (!ctx) return cur === src ? null : cur;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(cur, 0, 0, width, height);
    if (cur !== src) free(cur);
    return out;
  } finally {
    // The large drawing is ours (readbackCanvas made it): freed now, not at the next GC.
    if (src && 'width' in src) {
      src.width = 0;
      src.height = 0;
    }
  }
}

/** G844 (#393): whether a street map snapshot came back with nothing drawn (js/render-probe.js canvasTransparent). */
export function snapshotEmpty(canvas, doc = globalThis.document) {
  return canvasTransparent(canvas, doc, 160);
}

export function snapshotStreetView(PIXI, renderer, view, { width, height } = {}, { W: streetW = 0, H: streetH = 0, x0 = 0, viewW = 0, entities = null, supersample = 1 } = {}) {
  if (!PIXI || !renderer || !view || view.destroyed || !(width > 0) || !(height > 0)) return null;
  // Lane treeyard: a scene mapped from left of its x 0 (`x0`, streetSize) is the street's width from there.
  const left = Number(x0) < 0 ? Number(x0) : 0;
  const W = (left ? streetW : view.worldW || streetW) || 0;
  const H = mapPictureHeight(view, streetH);
  if (!(W > 0) || !(H > 0)) return null;
  const restore = [];
  const set = (obj, key, value) => {
    restore.push([obj, key, obj[key]]);
    obj[key] = value;
  };
  let release = null;
  const keepTransform = (c) => restore.push([c.position, 'x', c.position.x], [c.position, 'y', c.position.y], [c.scale, 'x', c.scale.x], [c.scale, 'y', c.scale.y]);
  try {
    if (view.parallaxLayers) {
      for (const lc of view.parallaxLayers) {
        const layer = lc.parallaxLayer || {};
        keepTransform(lc);
        lc.position.set(0, 0);
        lc.scale.set(layer.w > 0 ? W / layer.w : 1, layer.h > 0 ? H / layer.h : 1);
        // Its art fade under the street's edge (street-render buildGroundSkirt) stays out of the map.
        if (lc.edgeFade) set(lc.edgeFade, 'visible', false);
      }
      for (const lc of view.layerContainers || []) {
        for (const child of lc.children || []) if (child.culled) set(child, 'culled', false);
      }
      for (const g of view.signViews || []) if (g.culled) set(g, 'culled', false);
      // #561: a blurred layer's tiles exist only where the camera has been (street-render
      // bakeForSnapshot): bake the rest now, unculled, and free them again once the cull is back.
      if (typeof view.bakeForSnapshot === 'function') release = view.bakeForSnapshot();
      if (view.skyView) set(view.skyView, 'visible', false);
    } else if (typeof view.updateParallax === 'function') {
      for (const c of view.children || []) keepTransform(c);
      view.updateParallax(left, 0, W, H, H);
      for (const c of view.children || []) {
        if (!Number.isFinite(c.parallaxF)) continue;
        c.position.x = 0;
        c.scale.x *= parallaxStretch(c.parallaxF, W, viewW || W);
      }
    }
    const layer = entities?.layer && !entities.layer.destroyed ? entities.layer : null;
    if (layer) {
      for (const child of layer.children || []) {
        if (child.visible && !entities.keep(child)) set(child, 'visible', false);
        // R51: a kept thing off camera (a door the cull hid) is drawn too.
        else if (child.culled) set(child, 'culled', false);
      }
    }
    const front = view.frontView && !view.frontView.destroyed ? view.frontView : null;
    // SHARP MAP: drawn `supersample` times larger (snapshotScale), then shrunk by halves.
    const ss = Number(supersample) > 1 ? Number(supersample) : 1;
    const drawW = Math.max(1, Math.round(width * ss));
    const drawH = Math.max(1, Math.round(height * ss));
    const m = new PIXI.Matrix();
    if (left) m.translate(-left, 0);
    m.scale(drawW / W, drawH / H);
    // R29 (#517): through the one readback (js/render-probe.js readbackCanvas): a render texture
    // with its depth and stencil (#380b, the street's edge clips are masks), else, where reading
    // one back fails, the same drawn to the screen and copied. Neither (G844): the lines picture stays.
    const drawn = readbackCanvas(PIXI, renderer, {
      width: drawW,
      height: drawH,
      resolution: 1,
      passes: [view, layer, front].filter(Boolean).map((container) => ({ container, transform: m })),
      label: 'map',
      sample: 160,
    });
    const canvas = drawn && ss > 1 ? downsampleCanvas(drawn, width, height) : drawn;
    if (!canvas) {
      console.warn('street map snapshot came back empty');
      return null;
    }
    return canvas;
  } catch (err) {
    console.warn('street map snapshot', err);
    return null;
  } finally {
    for (let i = restore.length - 1; i >= 0; i--) {
      const [obj, key, value] = restore[i];
      obj[key] = value;
    }
    if (typeof release === 'function') {
      try {
        release();
      } catch (err) {
        console.warn('street map snapshot release', err);
      }
    }
  }
}

/* ------------------------------------------------------------------ view */

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const easeOut = (k) => 1 - (1 - k) ** 3;
const easeIn = (k) => k ** 3;

/**
 * PURE (SHARP MARKS): a mark's <img> for the 1x piece `name`. With a high-resolution trace
 * (artHd(name)) a crisp view draws the trace; otherwise the bitmap at 1x and the trace from 2x
 * (srcset), so Classic stays pixel for pixel at 1x and is sharp on retina.
 */
export function markArt(name, { artUrl = () => '', artHd = () => null, crisp = true } = {}) {
  const one = artUrl(name);
  const hd = artHd(name);
  if (!hd) return `<img alt="" src="${esc(one)}" />`;
  if (crisp) return `<img alt="" src="${esc(hd)}" />`;
  return `<img alt="" src="${esc(one)}" srcset="${esc(one)} 1x, ${esc(hd)} 2x" />`;
}

const MAP_SVG = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 5l5-2 5 2 5-2v12l-5 2-5-2-5 2z" /><path d="M7.5 3v12M12.5 5v12" /></svg>';

/**
 * The street map's DOM in `host` (#game-root): the card (#street-minimap) and its show button
 * (#street-minimap-show). `opts`:
 *   artUrl(name)       the classic art's url (js/classic/classic-art.js classicArtUrl)
 *   artHd(name)        SHARP MARKS: its high-resolution trace's url, or null (classicArtHd)
 *   crisp()            true: the marks draw their traces (the Modern card, the phone sheet);
 *                      false: the 1x bitmap with the trace from 2x (Classic). refreshArt()
 *                      re-reads it when the skin changes
 *   reducedMotion()    true: expand and contract without the tween
 *   onHide()           the card's hide button (the setting goes off)
 *   onShow()           the show button (the setting goes on)
 *   onLayout(px)       the height the card takes now (0 hidden), for what stacks under it
 *   teleporters(street) #645: the street's walk-in teleporter rows, drawn as portal buttons
 *                      (teleporterMarks)
 *   onWalk(goal, how)  a click (or Enter) on the map: { kind: 'sign'|'player'|'item'|'point',
 *                      id, x, y } in world px; how.keyboard true from a key
 *   onReady(on)        READY: the card has its picture and shows (true), or waits for it (false)
 *   now()              ms clock (tests)
 *   dpr()              SHARP MAP: the screen's devicePixelRatio (tests; else window.devicePixelRatio)
 */
export function createStreetMinimap(doc, host, opts = {}) {
  const artUrl = opts.artUrl || (() => '');
  const artOpts = () => withDoorArt({ artUrl, artHd: opts.artHd || (() => null), crisp: opts.crisp ? Boolean(opts.crisp()) : true });
  const reducedMotion = opts.reducedMotion || (() => false);
  const now = opts.now || (() => performance.now());
  const raf = opts.raf || ((fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : setTimeout(() => fn(now()), 16)));

  const root = doc.createElement('section');
  root.id = 'street-minimap';
  root.className = 'street-minimap';
  root.setAttribute('aria-label', 'Street map');
  // RIGHTCLICK: the map is ours; only a player's dot and a signpost open a menu.
  root.dataset.ctx = 'minimap';
  root.hidden = true;
  root.dataset.expanded = 'false';
  // READY: invisible (and inert) until the street's picture is in.
  root.dataset.ready = 'false';
  root.inert = true;
  root.innerHTML = `
    <div class="smm-card">
      <div class="smm-window"><img class="smm-pic" alt="" /><div class="smm-fogwash" hidden>${NO_MAP_CARD}</div></div>
      <div class="smm-marks"><div class="smm-marks-in">
        <div class="smm-dots"></div><div class="smm-signs"></div>
        <span class="smm-dest" aria-hidden="true" hidden></span>
        <span class="smm-dot smm-you" data-kind="you" aria-hidden="true"></span>
      </div></div>
      <p class="smm-fog" hidden>${esc(NO_MAP_TEXT)}</p>
      <button type="button" class="smm-hide" aria-label="Hide the street map (Shift+M)" title="Hide the street map (Shift+M)"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 6h6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg></button>
    </div>
    <button type="button" class="smm-tab" aria-expanded="false" aria-label="Show the whole street map" title="Show the whole street map"><img class="smm-arrow" alt="" src="${esc(artUrl('map_expand_arrow'))}" /></button>
    <div class="smm-tip" role="tooltip" id="street-minimap-tip" hidden></div>`;
  const showBtn = doc.createElement('button');
  showBtn.type = 'button';
  showBtn.id = 'street-minimap-show';
  showBtn.className = 'smm-show';
  showBtn.hidden = true;
  showBtn.setAttribute('aria-label', 'Show the street map (Shift+M)');
  showBtn.title = 'Show the street map (Shift+M)';
  showBtn.innerHTML = MAP_SVG;
  host.append(root, showBtn);

  const q = (s) => root.querySelector(s);
  const card = q('.smm-card');
  const win = q('.smm-window');
  // The picture is drawn off the page and shown as an image: tools read the first canvas on the page.
  const picImg = q('.smm-pic');
  const pic = doc.createElement('canvas');
  const showPic = () => {
    try {
      picImg.src = pic.toDataURL('image/png');
    } catch {
      picImg.removeAttribute('src');
    }
  };
  const wash = q('.smm-fogwash');
  const marks = q('.smm-marks');
  const marksIn = q('.smm-marks-in');
  const signsEl = q('.smm-signs');
  const dotsEl = q('.smm-dots');
  const youEl = q('.smm-you');
  const destEl = q('.smm-dest');
  const fog = q('.smm-fog');
  const tab = q('.smm-tab');
  const tip = q('.smm-tip');
  const hideBtn = q('.smm-hide');

  let street = null;
  let geom = null;
  let expanded = false;
  // I1062: a match keeps the map open (holdOpen), until the player rolls it up with the tab.
  let heldOpen = false;
  let holdAsked = false;
  let tween = null;
  let containerH = 0;
  let scrollY = 0;
  let you = null;
  let dest = null;
  let rollTimer = null;
  let shown = false;
  let state = 'hidden';
  let tipFor_ = null;
  // The last snapshot laid over the lines (and its street's tsid): a rebuilt street keeps it.
  let snapPic = null;
  let snapTsid = '';
  // The scene's own posts (setSceneSigns), kept while the same street is built again.
  let sceneMarks = [];
  const signs = new Map();
  const dots = new Map();
  let lastLayout = -1;
  // READY: the card shows only once it has the street's picture (a snapshot, or the lines if one fails).
  let ready = false;
  // REVISIT: a newer street or snapshot makes a cached picture still decoding stale.
  let picToken = 0;

  /** REVISIT: show a street's cached picture (a data URL) once it has decoded, at once (no fade). */
  function showCached(url, token) {
    const done = () => {
      if (token !== picToken || !street) return;
      const copy = doc.createElement('canvas');
      copy.width = pic.width;
      copy.height = pic.height;
      try {
        copy.getContext?.('2d')?.drawImage(picImg, 0, 0, copy.width, copy.height);
        pic.getContext?.('2d')?.drawImage(picImg, 0, 0, pic.width, pic.height);
      } catch { /* the snapshot to come draws it */ }
      snapPic = copy;
      snapTsid = String(street.tsid || '');
      root.dataset.picture = 'snapshot';
      setReady(true, { fade: false });
    };
    picImg.src = url;
    const decoding = typeof picImg.decode === 'function' ? picImg.decode() : null;
    // A picture that will not decode: the card waits for the street's own snapshot instead.
    if (decoding?.then) decoding.then(done, () => {});
    else done();
  }

  /** READY: show the card (fading in unless `fade` is false) or hide it while its picture is made. */
  function setReady(on, { fade = true } = {}) {
    const next = Boolean(on);
    if (next === ready) return;
    ready = next;
    root.dataset.ready = next ? 'true' : 'false';
    root.dataset.fade = next && fade ? 'true' : 'false';
    // Nothing reaches a card nobody can see: no click, no Tab, no tip.
    root.inert = !next;
    if (!next) {
      hideTip();
      clearTimeout(rollTimer);
    }
    opts.onReady?.(next);
  }

  // SHARP MAP: the screen's devicePixelRatio (opts.dpr() in tests), and the density the picture was made for.
  const dprNow = () => Number(opts.dpr ? opts.dpr() : globalThis.devicePixelRatio) || 1;
  let picDensity = 0;
  const densityMoved = () => Math.abs(pictureDensity(dprNow()) - picDensity) > 0.01;
  const widthPx = () => {
    const w = win.getBoundingClientRect?.().width || win.clientWidth || 0;
    return w > 0 ? w : MAP_WIDTH;
  };

  function layout() {
    if (!geom) return;
    root.style.setProperty('--mm-u', String(geom.u));
    root.style.setProperty('--mm-h', `${containerH}px`);
    root.style.setProperty('--mm-bleed', `${geom.bleed}px`);
    root.style.setProperty('--mm-scroll', `${-scrollY}px`);
    root.style.setProperty('--mm-map-h', `${geom.mapH}px`);
    tab.hidden = !geom.expandable;
    reportLayout();
  }

  function reportLayout() {
    // The card (and its tab), or the show button where the card was, or nothing.
    let h = 0;
    if (shown) h = Math.round(root.getBoundingClientRect?.().height || containerH + (geom?.expandable ? geom.tab.h : 0));
    else if (!showBtn.hidden) h = Math.round(showBtn.getBoundingClientRect?.().height || 0);
    if (h !== lastLayout) {
      lastLayout = h;
      opts.onLayout?.(h);
    }
  }

  function placeEl(el, x, y, w, h) {
    const p = placeMark(geom, x, y, w, h, scrollY);
    el.style.transform = `translate(${p.left}px, ${p.top}px)`;
    el.hidden = !p.visible;
    // Marks are placed ten times a second; a dot glides between places (.smm-glide), but only once
    // it has a first place, so a new dot never slides in from the map's corner.
    if (el.classList.contains('smm-dot') && !el.dataset.placed) {
      el.dataset.placed = '1';
      (globalThis.requestAnimationFrame || ((f) => setTimeout(f, 16)))(() => el.classList.add('smm-glide'));
    }
    return p;
  }

  function refreshScroll() {
    if (!geom) return;
    const youSize = dotLook({ kind: 'you' }).size * geom.u;
    const youTop = you ? placeMark(geom, you.x, you.y, youSize, youSize, 0).top : 0;
    scrollY = scrollFor(geom, youTop, containerH, Boolean(tween));
    root.style.setProperty('--mm-scroll', `${-scrollY}px`);
    root.style.setProperty('--mm-h', `${containerH}px`);
  }

  function placeAll() {
    if (!geom) return;
    refreshScroll();
    const sw = SIGNPOST_MARK.w * geom.u;
    const sh = SIGNPOST_MARK.h * geom.u;
    for (const s of signs.values()) {
      if (s.mark.kind === 'station' || s.mark.kind === 'door') {
        // G1237: beside the door's art, so the button never hides the dino or the entrance.
        const mw = STATION_MARK.w * geom.u;
        const at = besideArt(geom, s.mark, mw);
        placeEl(s.el, at.x, at.y, mw, STATION_MARK.h * geom.u);
      } else placeEl(s.el, s.mark.x, s.mark.y, sw, sh);
    }
    for (const d of dots.values()) {
      const size = dotLook(d.mark).size * geom.u;
      placeEl(d.el, d.mark.x, d.mark.y, size, size);
    }
    if (you) {
      const size = dotLook({ kind: 'you' }).size * geom.u;
      const p = placeEl(youEl, you.x, you.y, size, size);
      youEl.hidden = !p.visible;
    }
    if (dest) {
      const size = DEST_MARK.d * geom.u;
      // The ring is centred on the goal (a point, or the foot of the mark you clicked).
      placeEl(destEl, dest.x, dest.y + (DEST_MARK.d / 2) * (geom.H / geom.mapH) * geom.u, size, size);
    } else destEl.hidden = true;
  }

  function setTarget(h, { animate = true } = {}) {
    if (!geom) return;
    const from = containerH;
    if (!animate || reducedMotion() || Math.abs(h - from) < 0.5) {
      tween = null;
      containerH = h;
      layout();
      placeAll();
      return;
    }
    const start = now();
    const ease = h > from ? easeOut : easeIn;
    const t = { from, to: h, start };
    tween = t;
    const step = () => {
      if (tween !== t) return;
      const k = Math.min(1, (now() - start) / TWEEN_MS);
      containerH = from + (h - from) * ease(k);
      if (k >= 1) tween = null;
      layout();
      placeAll();
      if (tween === t) raf(step);
    };
    raf(step);
  }

  function setExpanded(on, { animate = true } = {}) {
    if (!geom?.expandable) on = false;
    if (expanded === on && !tween) return;
    expanded = on;
    root.dataset.expanded = on ? 'true' : 'false';
    tab.setAttribute('aria-expanded', on ? 'true' : 'false');
    const words = on ? 'Roll up the street map' : 'Show the whole street map';
    tab.setAttribute('aria-label', words);
    tab.title = words;
    setTarget(on ? fullHeight() : geom?.contractedH || 0, { animate });
    opts.onExpand?.(on);
  }

  /** The full map, but never past the window (a very tall street). */
  function fullHeight() {
    const room = Number(opts.maxHeight?.()) || Infinity;
    return Math.max(geom.contractedH, Math.min(geom.mapH, room));
  }

  // —— Tips ——
  function showTip(el, text) {
    if (!text) return hideTip();
    tip.textContent = text;
    tip.hidden = false;
    tipFor_ = el;
    el.setAttribute('aria-describedby', 'street-minimap-tip');
    const rb = root.getBoundingClientRect?.();
    const eb = el.getBoundingClientRect?.();
    if (rb && eb) {
      // Centred under the mark (getTip: POINTER_TOP_CENTER, 15 below), kept inside the window.
      const tw = tip.offsetWidth || 0;
      // Inside the world cell (Classic clips it at the chat column), else the window.
      const hb = root.parentElement?.getBoundingClientRect?.();
      const vw = Math.min(doc.documentElement?.clientWidth || rb.right, hb?.width ? hb.right : Infinity);
      const centre = eb.left + eb.width / 2;
      const left = Math.max(4, Math.min(vw - 4 - tw, centre - tw / 2));
      tip.style.setProperty('--tip-x', `${left - rb.left}px`);
      tip.style.setProperty('--tip-y', `${eb.bottom - rb.top}px`);
    }
  }
  function hideTip() {
    tipFor_?.removeAttribute?.('aria-describedby');
    tipFor_ = null;
    tip.hidden = true;
  }
  const tipText = (el) => {
    const id = el?.dataset?.mark;
    if (!id) return null;
    const row = signs.get(id) || dots.get(id);
    return row ? tipFor(row.mark) : null;
  };
  for (const type of ['pointerover', 'focusin']) {
    marks.addEventListener(type, (e) => {
      const el = e.target?.closest?.('[data-mark]');
      if (el) showTip(el, tipText(el));
    });
  }
  for (const type of ['pointerout', 'focusout']) {
    marks.addEventListener(type, (e) => {
      const el = e.target?.closest?.('[data-mark]');
      if (el && el === tipFor_) hideTip();
    });
  }

  // —— Expanding (onRollOver / onRollOut / expandContractMap) ——
  card.addEventListener('pointerenter', () => {
    if (expanded || tween || !geom?.expandable) return;
    clearTimeout(rollTimer);
    rollTimer = setTimeout(() => setExpanded(true), ROLLOVER_MS);
  });
  card.addEventListener('pointerleave', () => clearTimeout(rollTimer));
  root.addEventListener('pointerleave', () => {
    clearTimeout(rollTimer);
    if (expanded && !heldOpen && !root.contains(doc.activeElement)) setExpanded(false);
  });
  // A pointer click on the tab hands the focus back to the world (the game's focus-back rule), so a
  // focus leaving while the pointer is still over the map is not a roll-out; pointerleave closes it.
  root.addEventListener('focusout', (e) => {
    if (expanded && !heldOpen && !root.contains(e.relatedTarget) && !root.matches?.(':hover')) setExpanded(false);
  });
  tab.addEventListener('click', () => {
    clearTimeout(rollTimer);
    heldOpen = holdAsked && !expanded;
    setExpanded(!expanded);
  });
  root.addEventListener('keydown', (e) => {
    // A focused control's Enter or Space is its own (never a verb or a jump).
    if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
    if (e.key === 'Escape' && expanded) {
      e.stopPropagation();
      heldOpen = false;
      setExpanded(false);
      tab.focus?.();
    }
  });
  // —— Click to walk (mouseUpHandler) ——
  // A pointer press never focuses a mark (Space stays the jump); Tab still reaches them.
  card.addEventListener('mousedown', (e) => {
    if (e.target?.closest?.('[data-mark]')) e.preventDefault();
  });
  card.addEventListener('click', (e) => {
    if (!geom || !street || state !== 'shown' || e.target?.closest?.('.smm-hide')) return;
    const keyboard = e.detail === 0;
    const el = e.target?.closest?.('[data-mark]');
    let goal = null;
    if (el) {
      const row = signs.get(el.dataset.mark) || dots.get(el.dataset.mark);
      if (!row) return;
      goal = { kind: row.mark.kind, id: row.mark.id, x: row.mark.x, y: row.mark.y };
    } else {
      const rect = win.getBoundingClientRect?.();
      if (!rect || !(rect.width > 0)) return;
      goal = { kind: 'point', id: '', ...mapToWorld(geom, e.clientX - rect.left, e.clientY - rect.top, scrollY) };
    }
    opts.onWalk?.(goal, { keyboard });
  });
  // —— Menus (RIGHTCLICK): a player's dot and a signpost ——
  const menuMark = (t) => {
    const el = t?.closest?.('[data-mark]');
    if (!el || !geom || state !== 'shown' || !opts.onMenu) return null;
    const row = signs.get(el.dataset.mark) || dots.get(el.dataset.mark);
    return row && markHasMenu(row.mark) ? el : null;
  };
  bindContextTrigger(card, {
    rowOf: menuMark,
    isOpenFor: (el) => Boolean(opts.isMenuOpen?.(el.dataset.mark)),
    open: (el, { at, keys }) => {
      const row = signs.get(el.dataset.mark) || dots.get(el.dataset.mark);
      if (!row) return;
      hideTip();
      opts.onMenu?.({ kind: row.mark.kind, id: row.mark.id, label: row.mark.label || '', x: row.mark.x, y: row.mark.y }, { at, keys, el, mark: el.dataset.mark });
    },
    longPress: true,
  });
  // Nowhere else on the map opens a menu, and the browser's never opens over it.
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  hideBtn.addEventListener('click', () => opts.onHide?.());
  showBtn.addEventListener('click', () => opts.onShow?.());
  showBtn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
  });

  function addSign(mark) {
    const station = mark.kind === 'station';
    const door = mark.kind === 'door';
    const el = markButton(station ? 'station' : door ? 'door' : 'sign', mark.id, mark.look);
    el.setAttribute('aria-label', station ? mark.tip || 'Subway station' : door ? (mark.tip ? `Door to ${mark.tip}` : 'Door') : mark.tip ? `Signpost to ${mark.tip.split('\n').join(', ')}` : 'Signpost');
    signsEl.append(el);
    signs.set(mark.id, { mark, el });
  }

  /** The signposts among the marks (a subway entrance or a door is not one). */
  const signCount = () => [...signs.values()].filter((s) => s.mark.kind === 'sign').length;

  function markButton(kind, id, look) {
    const el = doc.createElement('button');
    el.type = 'button';
    el.className = kind === 'sign' ? 'smm-sign' : kind === 'station' ? 'smm-sign smm-station' : kind === 'door' ? 'smm-sign smm-door' : `smm-dot smm-${kind}`;
    el.dataset.mark = id;
    el.dataset.kind = kind;
    if (kind === 'sign' || kind === 'station' || kind === 'door') {
      // #645: a door's icon says what kind of way out it is (DOOR_LOOKS).
      el.dataset.art = kind === 'sign' ? 'teensy_signpost' : kind === 'station' ? 'map_icon_subway' : doorArtName(look);
      if (kind === 'door') el.dataset.look = DOOR_LOOKS.includes(look) ? look : 'door';
      el.innerHTML = el.artHtml = markArt(el.dataset.art, artOpts());
    }
    return el;
  }

  const api = {
    root,
    showBtn,
    get expanded() { return expanded; },
    get geometry() { return geom; },
    get state() { return state; },
    /** READY: whether the card has its picture and shows. */
    get ready() { return ready; },
    /**
     * A new street: its geometry, signposts and the fallback picture until a snapshot lands.
     * `keepPicture`: the same street built again (a home street after a cultivation, an
     * expansion or a new style) keeps its last snapshot until the next one, so the map never
     * goes blank between them.
     */
    setStreet(next, { platforms = [], keepPicture = false, cached = null } = {}) {
      const kept = keepPicture && snapPic && next && String(next.tsid || '') === snapTsid ? snapPic : null;
      const sameStreet = Boolean(next && street && String(next.tsid || '') === String(street.tsid || ''));
      // READY: the same street drawn again (a new width, a rebuilt home) stays shown.
      const stayReady = Boolean(ready && keepPicture && sameStreet);
      if (!sameStreet) sceneMarks = [];
      street = next || null;
      api._platforms = Array.isArray(platforms) ? platforms : [];
      hideTip();
      clearTimeout(rollTimer);
      tween = null;
      signs.clear();
      dots.clear();
      signsEl.replaceChildren();
      dotsEl.replaceChildren();
      you = null;
      dest = null;
      destEl.hidden = true;
      if (!street) {
        geom = null;
        setReady(false);
        return;
      }
      geom = mapGeometry(street, { width: widthPx() });
      expanded = heldOpen && geom.expandable;
      root.dataset.expanded = String(expanded);
      tab.setAttribute('aria-expanded', String(expanded));
      containerH = expanded ? fullHeight() : geom.contractedH;
      // SHARP MAP: the whole street at the screen's density (picturePixels), 2 at least.
      const px = picturePixels(geom, dprNow());
      picDensity = pictureDensity(dprNow());
      pic.width = px.width;
      pic.height = px.height;
      drawLinesPicture(pic, street, kept ? [] : platforms);
      if (kept) pic.getContext?.('2d')?.drawImage(kept, 0, 0, pic.width, pic.height);
      else snapPic = null;
      showPic();
      root.dataset.picture = kept ? 'snapshot' : 'lines';
      setReady(Boolean(kept) || stayReady, { fade: false });
      picToken += 1;
      if (!kept && !stayReady && typeof cached === 'string' && cached) showCached(cached, picToken);
      const fogged = Boolean(street.fogMap);
      fog.hidden = !fogged;
      wash.hidden = !fogged;
      // #1612: no picture (inline, since .smm-pic's display beats [hidden]); the words are the map's tooltip too.
      picImg.style.visibility = fogged ? 'hidden' : '';
      if (fogged) win.setAttribute('title', NO_MAP_TEXT);
      else win.removeAttribute('title');
      root.dataset.fog = fogged ? 'true' : 'false';
      for (const mark of signpostMarks(street)) addSign(mark);
      for (const mark of sceneMarks) addSign(mark);
      // #463: the subway entrances beside the signposts (the remake's own).
      const stations = stationMarks(street);
      for (const mark of stations) addSign(mark);
      // G1232 (#645): the doors out beside them (the remake's own, as the subway entrances).
      const doors = doorMarks(street);
      for (const mark of doors) addSign(mark);
      // #645: the walk-in teleporters as portal buttons beside them.
      const ports = street ? teleporterMarks(opts.teleporters?.(street) || []) : [];
      for (const mark of ports) addSign(mark);
      root.dataset.signs = String(signCount());
      root.dataset.stations = String(stations.length);
      root.dataset.doors = String(doors.length);
      root.dataset.teleporters = String(ports.length);
      layout();
    },
    /**
     * The posts a scene draws itself (sceneSignMarks: a home street's signpost, Back to Ur and friends'
     * signpost), in place of the last ones it gave; the street's own posts stay.
     */
    setSceneSigns(marks = []) {
      if (!geom) return;
      for (const [id, s] of signs) {
        if (!id.startsWith('scene:')) continue;
        if (tipFor_ === s.el) hideTip();
        s.el.remove();
        signs.delete(id);
      }
      sceneMarks = (marks || []).filter((mark) => mark && String(mark.id || '').startsWith('scene:'));
      for (const mark of sceneMarks) addSign(mark);
      root.dataset.signs = String(signCount());
      placeAll();
    },
    /** The size of the picture canvas in device px (the snapshot's target). */
    pictureSize() {
      return { width: pic.width, height: pic.height };
    },
    /** Update the fallback platform lines (only redrawn while still showing the lines picture). */
    setPlatforms(platforms = []) {
      api._platforms = Array.isArray(platforms) ? platforms : [];
      if (street && root.dataset.picture === 'lines') {
        drawLinesPicture(pic, street, api._platforms);
        showPic();
      }
    },
    /** Lay a snapshot (a canvas) over the sky backdrop (never fallback platform lines). */
    setPicture(canvas) {
      if (!canvas || !street) return false;
      const ctx = pic.getContext?.('2d');
      if (!ctx) return false;
      picToken += 1;
      drawLinesPicture(pic, street, []);
      ctx.drawImage(canvas, 0, 0, pic.width, pic.height);
      snapPic = canvas;
      snapTsid = String(street.tsid || '');
      showPic();
      root.dataset.picture = 'snapshot';
      setReady(true);
      return true;
    },
    /**
     * REVISIT: the picture as it shows now, compact for the session's cache: WebP where the browser
     * writes it, else JPEG (the picture is opaque: the sky gradient under everything). '' on failure.
     */
    pictureForCache() {
      try {
        if (webpWrites !== false) {
          const url = pic.toDataURL('image/webp', 0.8);
          webpWrites = url.startsWith('data:image/webp');
          if (webpWrites) return url;
        }
        return pic.toDataURL('image/jpeg', 0.85);
      } catch {
        return '';
      }
    },
    /** READY: no snapshot could be made: show the lines picture rather than nothing. */
    reveal() {
      if (street) setReady(true);
    },
    /**
     * Your point and every other mark: [{ kind: 'player'|'item', id, label, x, y, colorGroup?,
     * gameText?, top? }] in world px. Dots come and go by id; `top` draws one over the others (I1062:
     * the crown, in a crowd). `youRing`: a colour round your own dot, which stays black as in Glitch
     * (addYou): the crown's while you wear it, your team's in Math Mayhem.
     */
    update(youAt, rows = [], { youRing = '' } = {}) {
      if (!geom) return;
      const ring = youRing ? `0 0 0 calc(2.5px * var(--mm-u)) ${dotColor(youRing)}, 0 0 0 calc(3.5px * var(--mm-u)) var(--minimap-other-ring)` : '';
      if (youEl.dataset.ring !== youRing) {
        youEl.dataset.ring = youRing;
        youEl.style.boxShadow = ring;
      }
      you = youAt && Number.isFinite(youAt.x) && Number.isFinite(youAt.y) ? { x: youAt.x, y: youAt.y } : null;
      const seen = new Set();
      for (const row of rows) {
        if (!row || !Number.isFinite(row.x) || !Number.isFinite(row.y)) continue;
        const id = `${row.kind}:${row.id}`;
        seen.add(id);
        let d = dots.get(id);
        if (!d) {
          d = { el: markButton(row.kind === 'item' ? 'item' : 'player', id), mark: null, key: '' };
          dots.set(id, d);
          dotsEl.append(d.el);
        }
        d.mark = { ...row };
        if (row.top && dotsEl.lastElementChild !== d.el) dotsEl.append(d.el);
        const look = dotLook(d.mark);
        const key = `${look.fill}|${look.stroke}|${look.r}|${look.text}|${row.label}`;
        if (key !== d.key) {
          d.key = key;
          d.el.style.setProperty('--dot', look.fill);
          d.el.style.setProperty('--dot-ring', look.stroke);
          d.el.style.setProperty('--dot-d', String(look.size));
          d.el.textContent = look.text;
          d.el.classList.toggle('has-text', Boolean(look.text));
          d.el.dataset.colour = look.fill;
          d.el.setAttribute('aria-label', String(row.label || (row.kind === 'item' ? 'Something' : 'Someone')));
        }
      }
      for (const [id, d] of dots) {
        if (seen.has(id)) continue;
        if (tipFor_ === d.el) hideTip();
        d.el.remove();
        dots.delete(id);
      }
      youEl.hidden = !you;
      placeAll();
      root.dataset.dots = String(dots.size);
    },
    /** 'shown' | 'off' | 'no-map' | 'hidden' (minimapVisibility). */
    setState(next) {
      state = next;
      shown = next === 'shown';
      root.hidden = !shown;
      root.dataset.state = next;
      // The show button stands where the card was when the player turned it off.
      showBtn.hidden = next !== 'off' || !street;
      if (!shown) {
        hideTip();
        clearTimeout(rollTimer);
        if (expanded) setExpanded(false, { animate: false });
      }
      if (shown && geom) {
        // The card's width can change with the skin or the window: measure again.
        const w = widthPx();
        if (Math.abs(w - geom.w) > 0.5 || densityMoved()) {
          const plats = api._platforms || [];
          const pics = root.dataset.picture;
          api.setStreet(street, { platforms: plats, keepPicture: true });
          if (pics === 'snapshot') opts.onResnap?.();
        }
        // I1062: hidden for a moment in a match (a window over it): open again, at once.
        if (heldOpen) setExpanded(true, { animate: false });
        layout();
        placeAll();
      }
      reportLayout();
    },
    /** I1062: keep the map open at its full height (a match), or let it go back to how it was. */
    holdOpen(on) {
      if (Boolean(on) === holdAsked) return;
      holdAsked = Boolean(on);
      heldOpen = holdAsked;
      setExpanded(holdAsked, { animate: shown });
    },
    expand: (on = true) => setExpanded(Boolean(on)),
    /** The goal of the walk you started ({ x, y } world px), or null: a small ring on the map. */
    setDestination(at) {
      const next = destPoint(at, dest, you?.y ?? 0);
      if (!next && !dest) return;
      dest = next;
      root.dataset.dest = dest ? `${Math.round(dest.x)}` : '';
      placeAll();
    },
    /** SHARP MARKS: the marks' art again, for a new skin (crisp() changed). */
    refreshArt() {
      const o = artOpts();
      for (const { el } of signs.values()) {
        if (!el.dataset.art) continue;
        const html = markArt(el.dataset.art, o);
        if (el.artHtml !== html) el.innerHTML = el.artHtml = html;
      }
    },
    relayout() {
      if (!shown || !street) return;
      const w = widthPx();
      // SHARP MAP: a new width, or the window moved to a screen of another density (or a page zoom).
      if (geom && (Math.abs(w - geom.w) > 0.5 || densityMoved())) {
        api.setStreet(street, { platforms: api._platforms || [], keepPicture: true });
        opts.onResnap?.();
      }
      layout();
      placeAll();
    },
    tipText: (id) => {
      const row = signs.get(id) || dots.get(id);
      return row ? tipFor(row.mark) : null;
    },
    _platforms: [],
    destroy() {
      clearTimeout(rollTimer);
      tween = null;
      // PHONE MAP (street-minimap-feature.js): the picture's canvases go now, not at the next GC.
      picImg.removeAttribute('src');
      pic.width = 0;
      pic.height = 0;
      if (snapPic && 'width' in snapPic) {
        snapPic.width = 0;
        snapPic.height = 0;
      }
      snapPic = null;
      root.remove();
      showBtn.remove();
    },
  };
  return api;
}
