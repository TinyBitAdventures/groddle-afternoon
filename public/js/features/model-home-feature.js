/**
 * The model homes (I441; js/model-home.js has the places and their evidence, one row each).
 *
 * - Ecology: their location files are lost, so none has an archived row; each is kept empty here.
 * - Night: a home's lamps light its rooms, with a player's own rooms' light (js/home-night.js; ours).
 * - The storage doors of the glass houses say what is behind them: an estate's own closet (js/estate-closet.js; ours).
 * - The ways over the rooms of a snow home (js/snow-hatch.js): the Snow Castle's hatch between its loft and its battlements, and down
 *   the chimney of three of them (js/snow-chimney.js); here for a home of your own and a visited one too. On the street of model
 *   houses the castle has a hatch into its loft.
 * - The chimneys smoke: the log cabin's on that street, and those over the rooms of three of the snow homes (js/home-front.js).
 * - The Map: a card in the region's Shortcuts naming its model homes, with the way to each (ours; no map drew them).
 * - QA data while in one: modelHome ('1', '' elsewhere). QA: ?streetdemo=<tsid>&timedemo=day.
 */
import { lightFor, markHomeLight } from '../home-night.js?v=9f1e9808';
import { MODEL_HOMES, MODEL_HOME_TEXT, MODEL_STREET, isModelHome, isModelStreet, modelHome, modelHomeCard, modelHomeEcology, modelHomeNight, modelWay } from '../model-home.js?v=f39b7ab5';
import { ESTATE_CLOSET_TEXT } from '../estate-closet.js?v=9be9b798';
import { SNOW_HATCH, SNOW_LAYOUT, SNOW_ROOF_PREFIX, hasSnowHatch, snowChimney } from '../snow-homes.js?v=2b7b128e';
import { SNOW_HATCH_TEXT, SNOW_WAY_CLASS, battlementsAt, drawBattlementHatch, hangSnowWays, snowHatchVerb, snowWayVerbs } from '../snow-hatch.js?v=f1453098';
import { chimneyOwner, climbDownChimney, dropChimneyClimb } from '../snow-chimney.js?v=57ac48e3';
import { dressChimney } from '../home-front.js?v=cc2a6000';
import { CHIMNEYS } from '../chimney-smoke.js?v=6c2d53f1';
import { DOOR_Z } from '../door-view.js?v=54087be8';
import { platformsScreen, worldToScreen } from '../street-model.js?v=f049b36b';

export const MODEL_HOME_FEATURE_ID = 'model-home';

function ensureStyle() {
  if (document.getElementById('model-home-css')) return;
  const css = document.createElement('style');
  css.id = 'model-home-css';
  // The Glitchmas tree's Map card (features/glitchmas-tree-feature.js), without its picture; a line per home.
  css.textContent = '.mh-map-card{margin:0 0 var(--sp-4);background:var(--c-cream-99b);border:1px solid var(--c-gold-84b);border-radius:var(--radius-md);padding:.45rem var(--sp-5);font-size:var(--fs-sm);color:var(--c-umber-41)}'
    + '.mh-map-card>strong{display:block;font-size:var(--fs-md);color:var(--c-umber-33)}'
    + '.mh-map-home{display:flex;gap:var(--sp-4);align-items:center}.mh-map-home+.mh-map-home{margin-top:var(--sp-3);padding-top:var(--sp-3);border-top:1px solid var(--c-gold-84b)}'
    + '.mh-map-home div{flex:1}.mh-map-home b{display:block;color:var(--c-umber-33)}'
    + '.mh-map-home button{flex:none;font:inherit;font-weight:700;min-height:32px;padding:0 var(--sp-4);border-radius:var(--radius-sm);border:1px solid var(--c-gold-84b);background:var(--surface-bright);color:var(--c-umber-33);cursor:pointer}';
  document.head.append(css);
}

/** The region the open Map shows (game.js writes it on the canvas before the cards are asked for). */
const shownHub = () => document.querySelector('canvas[data-map-hub]')?.dataset.mapHub || '';

/** Set the Map's route to a home, or to the street its sign is on where the routes do not know it. */
function showWay(engine, tsid) {
  const set = (to) => engine.query?.('mapRoute', 'set', { to, source: 'player' }, engine);
  if (set(tsid)?.ok !== true) set(modelWay(tsid));
}

const el = (tag, text = '') => Object.assign(document.createElement(tag), text ? { textContent: text } : {});

/** The home you are in: its rooms at night (modelHomeNight) and what gives light in them. */
let night = null;
let lamps = null;

/**
 * PURE: what lights a home's rooms, each { x, y (its foot), w, h, light } in the street's px: the lamps among its furniture
 * (drawn with the street, tools/model-home/furniture.mjs) and the bulbs painted in its art. A stove has no fire drawn in it, so it gives none.
 */
export function modelHomeLamps(street) {
  const home = modelHome(street?.tsid);
  if (!home?.night) return [];
  const decos = (street.layers || []).find((l) => l.id === 'middleground')?.decos || [];
  const out = decos.flatMap((d) => {
    const [, cls, style = ''] = /^(furniture_[a-z]+)(?:_([a-z0-9]+))?$/.exec(d.sprite) || [];
    const light = cls ? lightFor(cls, style) : null;
    return light?.kind === 'lamp' ? [{ ...worldToScreen(street, d.x, d.y), w: d.w, h: d.h, light }] : [];
  });
  const bulb = lightFor('furniture_ceilinglamp');
  return [...out, ...(home.night.bulbs || []).map(([x, y]) => ({ x, y, w: 2, h: 2, light: { ...bulb, fx: 0.5, fy: 0.5 } }))];
}

/** A see-through box over each lamp says it is alight: the street draws the lamp itself. */
function lightLamps(street, engine) {
  putOutLamps();
  night = modelHomeNight(street);
  const { PIXI, entityLayer } = engine;
  if (!night || !PIXI || !entityLayer) return;
  lamps = new PIXI.Container();
  lamps.label = 'model-home-lamps';
  lamps.eventMode = 'none';
  for (const { x, y, w, h, light } of modelHomeLamps(street)) {
    const box = new PIXI.Container();
    box.position.set(x, y);
    const body = new PIXI.Graphics();
    body.rect(-w / 2, -h, w, h).fill({ color: light.color, alpha: 0.001 });
    box.addChild(body);
    lamps.addChild(box);
    markHomeLight(PIXI, box, body, 'model_home_lamp', '', { light });
  }
  entityLayer.addChild(lamps);
}

function putOutLamps() {
  if (lamps && !lamps.destroyed) lamps.destroy({ children: true });
  lamps = null;
  night = null;
}

// ~~ The storage doors ~~

const CLASS_CLOSET = 'model_home_closet';
/** Glitch's storage as a glass house draws it: the house's own piece, or the cabinet that stands for it. */
const CLOSET_ART = new Set(['placeholder_storage', 'bag_cabinet_alakol_4_4']);
/** The other show homes' cabinets (tools/model-home/furniture.mjs BAG_PIECES): furniture on show, which an owned home comes without. */
const CABINET_ART = /^bag_cabinet_/;
let closet = null;

/** PURE: the double doors of the model home `street`, { x, y (their foot), w, h } in the street's px (`display`: a cabinet only for show), or null. */
export function modelHomeCloset(street) {
  if (!isModelHome(street?.tsid)) return null;
  const d = ((street.layers || []).find((l) => l.id === 'middleground')?.decos || []).find((o) => CLOSET_ART.has(o.sprite) || CABINET_ART.test(o.sprite));
  return d ? { ...worldToScreen(street, d.x, d.y), w: d.w, h: d.h, ...(CLOSET_ART.has(d.sprite) ? {} : { display: true }) } : null;
}

/** A see-through box over the doors, to look at them: nothing is kept in a show home. */
function hangCloset(street, engine) {
  dropCloset();
  const at = modelHomeCloset(street);
  const { PIXI, entityLayer } = engine;
  if (!at || !PIXI || !entityLayer || !engine.register) return;
  const sprite = new PIXI.Container();
  sprite.position.set(Math.round(at.x), Math.round(at.y));
  sprite.zIndex = 13;
  const g = new PIXI.Graphics();
  g.rect(-at.w / 2, -at.h, at.w, at.h).fill({ color: 0xffffff, alpha: 0.001 });
  sprite.addChild(g);
  sprite._worldHitW = at.w;
  sprite._worldHitH = at.h;
  entityLayer.addChild(sprite);
  closet = { sprite, engine, target: engine.register({ featureId: MODEL_HOME_FEATURE_ID, classId: CLASS_CLOSET, label: at.display ? ESTATE_CLOSET_TEXT.cabinet : ESTATE_CLOSET_TEXT.label, subtitle: '', sprite, state: { display: at.display === true } }) };
}

function dropCloset() {
  if (!closet) return;
  closet.engine.unregister?.(closet.target);
  if (!closet.sprite.destroyed) closet.sprite.destroy({ children: true });
  closet = null;
}

// ~~ The ways over the rooms of a snow home, and the hatch on the castle out on its street ~~

const CLASS_HATCH = 'model_home_hatch';
const CASTLE = MODEL_HOMES.find((h) => h.street === MODEL_STREET.tsid && hasSnowHatch(h.house));
let hatch = null;

/** PURE: where the hatch is on the castle on the street of model houses (`street` its file), { x, y } in its px, or null. */
export const castleRoofSpot = (street) => battlementsAt(street ? platformsScreen(street).filter((p) => p.id.startsWith(`${SNOW_ROOF_PREFIX}${CASTLE.house}_`)) : []);

function hangHatch(street, engine) {
  dropHatch();
  if (!engine.PIXI || !engine.entityLayer || !engine.register) return;
  const home = modelHome(street?.tsid);
  if (home?.layout === SNOW_LAYOUT) hangSnowWays(engine, home.house);
  const at = isModelStreet(street?.tsid) ? castleRoofSpot(street) : null;
  if (!at) return;
  const sprite = drawBattlementHatch(engine, at);
  hatch = { sprite, engine, target: engine.register({ featureId: MODEL_HOME_FEATURE_ID, classId: CLASS_HATCH, label: SNOW_HATCH_TEXT.label, subtitle: SNOW_HATCH_TEXT.back, sprite, state: {} }) };
  Object.assign(hatch.target, { firstVerb: true, enterFirst: true });
}

function dropHatch() {
  if (!hatch) return;
  hatch.engine.unregister?.(hatch.target);
  if (!hatch.sprite.destroyed) hatch.sprite.destroy({ children: true });
  hatch = null;
}

/** In through the one on the street: into the loft, under its own. */
async function throughHatch(engine) {
  engine.playSound?.('DOOR_OPEN', { volume: 0.35 });
  const ok = await engine.enter(CASTLE.tsid, { spawnX: SNOW_HATCH.x, spawnY: SNOW_HATCH.floor });
  if (ok !== false) engine.setData?.('roofHatchOut', '');
}

/** Through a way over the rooms: by the hatch at once, down the chimney by a climb. */
function takeSnowWay(engine, { way, ...at }, target) {
  if (way === 'chimney') return climbDownChimney(engine, at, target);
  const p = engine.player;
  if (!p) return false;
  engine.playSound?.('DOOR_OPEN', { volume: 0.35 });
  Object.assign(p, { ...at.to, vx: 0, vy: 0, onGround: true });
  engine.snapCamera?.();
  engine.query?.('roofWayTaken', engine);
  engine.setData?.('roofHatchOut', way === 'up' ? `${at.to.x},${at.to.y}` : '');
  return true;
}

// ~~ The chimneys ~~

/**
 * PURE: the openings of the chimneys to see from `street`: over the rooms of a snow home, or on the houses of their street
 * (its front doors): [{ x, y (px of the street), wide }]. A show home is always lived in, so they always smoke.
 */
export function modelChimneys(street) {
  const home = modelHome(street?.tsid);
  if (home) return [home.layout === SNOW_LAYOUT && snowChimney(home.house)].filter(Boolean);
  if (!isModelStreet(street?.tsid)) return [];
  return (street.doors || []).flatMap((d) => (CHIMNEYS[d.sprite] || []).map(([x, y, wide]) => ({ x: Math.round(d.x - d.w / 2 + x), y: Math.round(d.y - d.h + y), wide })));
}

export const modelHomeFeature = {
  id: MODEL_HOME_FEATURE_ID,

  ecologyOverride(street) {
    return modelHomeEcology(street?.tsid);
  },

  onStreetEnter(street, engine) {
    engine.setData?.('modelHome', isModelHome(street?.tsid) ? '1' : '');
    lightLamps(street, engine);
    hangCloset(street, engine);
    hangHatch(street, engine);
    for (const at of modelChimneys(street)) dressChimney(engine.PIXI, engine.entityLayer, { ...at, z: DOOR_Z + 0.001 }, { own: true });
  },

  onStreetClear() {
    putOutLamps();
    dropCloset();
    dropHatch();
    dropChimneyClimb();
  },

  /** You are in a chimney. */
  ownsAvatarMove: () => chimneyOwner(),
  /** And there is nothing to press Enter for meanwhile. */
  quietEnterHint: () => (chimneyOwner() ? true : null),

  verbsFor(target) {
    if (target?.classId === SNOW_WAY_CLASS) return snowWayVerbs(target);
    if (target?.classId === CLASS_HATCH) return [snowHatchVerb('snow_hatch', true)];
    if (target?.classId !== CLASS_CLOSET) return null;
    return [{ id: 'closet_look', label: ESTATE_CLOSET_TEXT.look, tooltip: ESTATE_CLOSET_TEXT.lookTip, enabled: true, reason: '', primary: true }];
  },

  runVerb(target, verbId, engine) {
    if (target?.classId === CLASS_HATCH && verbId === 'snow_hatch') {
      throughHatch(engine);
      return true;
    }
    if (target?.classId === SNOW_WAY_CLASS && verbId === 'snow_way') return takeSnowWay(engine, target.state.way, target);
    if (target?.classId !== CLASS_CLOSET || verbId !== 'closet_look') return false;
    engine.toast?.(target.state?.display ? ESTATE_CLOSET_TEXT.display : ESTATE_CLOSET_TEXT.show, 4200);
    return true;
  },

  /** Its rooms' own dark (game.js tickHomeNight), null anywhere else. */
  homeNightInside(street) {
    return modelHome(street?.tsid) ? night : null;
  },

  mapCards(engine) {
    if (typeof document === 'undefined') return [];
    const found = modelHomeCard({ hubId: shownHub(), streetTsid: engine.streetTsid });
    if (!found) return [];
    ensureStyle();
    const card = el('section');
    card.className = 'mh-map-card';
    card.dataset.modelHomeMap = '';
    card.append(el('strong', found.title));
    for (const row of found.homes) {
      const line = el('div');
      line.className = 'mh-map-home';
      const text = el('div');
      if (row.name) text.append(el('b', row.name));
      text.append(el('span', row.text));
      line.append(text);
      if (row.go) {
        const go = el('button', MODEL_HOME_TEXT.go);
        go.type = 'button';
        go.dataset.modelHomeWay = row.tsid;
        if (row.name) go.setAttribute('aria-label', `${MODEL_HOME_TEXT.go}: ${row.name}`);
        go.addEventListener('click', () => showWay(engine, row.tsid));
        line.append(go);
      }
      card.append(line);
    }
    return [card];
  },
};
