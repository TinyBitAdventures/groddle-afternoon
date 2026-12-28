/**
 * COMMUNITY MAPS: a map's entrance on a street of Ur, and the way out on the map (js/map-gates.js has the
 * rules and the words; ours, Glitch had no player maps).
 *
 * - On a street with an entrance: the maker's picture, behind everyone, with one verb, Enter. It saves the
 *   game first (saveThenReload, as the Update ready button does) and goes only once the save is in, so the
 *   way back always leads to where the player stood.
 * - On a map being played (js/community-map.js): the spot its maker marked as the way out, with one verb,
 *   Leave: back to that street, or to the maps page when nobody came through an entrance.
 *
 * QA: canvas data mapGates ("<map>@<x>,<y>" for each drawn, or "wayout@<x>,<y>").
 */
import { communityMap } from '../community-map.js?v=d452f4a4';
import { GATE_TEXT, gateHref, loadMapGates, markGateReturn } from '../map-gates.js?v=062d4ccd';
import { ownBuild, saveThenReload } from '../update-check.js?v=64b2f702';
import { loadTexture } from '../textures.js?v=fd83a729';
import { anchorBottomCentre } from '../sprite-feet.js?v=c6e48011';
import { saveStore } from '../save-store.js?v=c5aa5326';

export const MAP_GATE_FEATURE_ID = 'map-gate';
export const MAP_GATE_CLASS = 'map_gate';
export const MAP_WAY_OUT_CLASS = 'map_way_out';
/** Behind trees, animals and players, over the street's own art. */
const GATE_Z = -50;

let placed = [];
let visit = 0;
let leaving = false;

function publish(engine) {
  engine.setData?.('mapGates', placed.map((p) => `${p.key}@${Math.round(p.sprite.x)},${Math.round(p.sprite.y)}`).join(' '));
}

function put(engine, sprite, { key, w, h, target }) {
  sprite._worldHitW = w;
  sprite._worldHitH = h;
  sprite.eventMode = 'static';
  sprite.cursor = 'pointer';
  engine.entityLayer.addChild(sprite);
  placed.push({ key, sprite, target: engine.register({ featureId: MAP_GATE_FEATURE_ID, sprite, ...target }) });
  publish(engine);
}

async function drawGates(engine, street) {
  if (!ownBuild() && engine.param?.('mapgates') !== '1') return;
  const mine = visit;
  const tsid = engine.streetTsid;
  for (const gate of (await loadMapGates()).filter((g) => g.tsid === tsid)) {
    let texture;
    try { texture = await loadTexture(gate.art, { raw: true }); } catch { continue; } // the map's picture was taken away
    // Another street by now, or a scene over this one.
    if (mine !== visit || engine.streetTsid !== tsid) return;
    const spr = new engine.PIXI.Sprite(texture);
    anchorBottomCentre(spr, 'deco');
    spr.width = gate.w;
    spr.height = gate.h;
    if (gate.flip) spr.scale.x *= -1;
    spr.x = gate.x - (street.bounds?.l ?? 0);
    spr.y = gate.y - (street.bounds?.t ?? 0);
    spr.zIndex = GATE_Z;
    put(engine, spr, { key: gate.map, w: gate.w, h: gate.h, target: { classId: MAP_GATE_CLASS, label: gate.title, subtitle: GATE_TEXT.by(gate.author), gate } });
  }
}

function drawWayOut(engine, spot) {
  const { PIXI } = engine;
  // The maker's own art stands here; this is what is clicked (no art of its own).
  const spr = new PIXI.Container();
  spr.x = spot.x;
  spr.y = spot.y;
  spr.hitArea = new PIXI.Rectangle(-spot.w / 2, -spot.h, spot.w, spot.h);
  put(engine, spr, { key: 'wayout', w: spot.w, h: spot.h, target: { classId: MAP_WAY_OUT_CLASS, label: GATE_TEXT.wayOut } });
}

async function enter(engine, gate) {
  if (leaving) return;
  leaving = true;
  engine.playSound?.('DOOR_OPEN');
  engine.toast?.(GATE_TEXT.going(gate.title), 5000);
  const gone = await saveThenReload({
    engine,
    store: saveStore?.kind === 'multiplayer' ? saveStore : null,
    reload: () => globalThis.location.assign(gateHref(gate, engine.mode)),
    say: () => engine.toast?.(GATE_TEXT.notSaved, 5200),
  });
  // A page that never went (or came back from the browser's own Back) can try again.
  if (!gone) leaving = false;
}

function leave(engine) {
  if (leaving) return;
  leaving = true;
  engine.playSound?.('DOOR_OPEN');
  if (communityMap()?.gate) markGateReturn();
  globalThis.location.assign(communityMap()?.back || '/creations/');
}

export const mapGateFeature = {
  id: MAP_GATE_FEATURE_ID,

  init() {
    globalThis.addEventListener?.('pageshow', () => { leaving = false; });
  },

  onStreetEnter(street, engine) {
    visit += 1;
    const map = communityMap();
    if (map) {
      const spot = map.wayOuts?.[engine.streetTsid];
      if (spot) drawWayOut(engine, spot);
    } else if (street) {
      drawGates(engine, street);
    }
    publish(engine);
  },

  onStreetClear(engine) {
    visit += 1;
    for (const p of placed) {
      engine.unregister?.(p.target);
      if (!p.sprite.destroyed) p.sprite.destroy();
    }
    placed = [];
  },

  verbsFor(t) {
    if (t?.classId === MAP_GATE_CLASS) return [{ id: 'enter', label: GATE_TEXT.enter, sort: 1, enabled: true, tooltip: GATE_TEXT.enterTip, durationMs: 0 }];
    if (t?.classId === MAP_WAY_OUT_CLASS) return [{ id: 'leave', label: GATE_TEXT.leave, sort: 1, enabled: true, tooltip: GATE_TEXT.leaveTip(communityMap()?.gate?.label || ''), durationMs: 0 }];
    return [];
  },

  runVerb(t, verbId, engine) {
    if (t?.classId === MAP_GATE_CLASS && verbId === 'enter') { enter(engine, t.gate); return true; }
    if (t?.classId === MAP_WAY_OUT_CLASS && verbId === 'leave') { leave(engine); return true; }
    return false;
  },
};
