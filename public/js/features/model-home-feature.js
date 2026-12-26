/**
 * The model homes (I441; js/model-home.js has the places and their evidence, one row each).
 *
 * - Ecology: their location files are lost, so none has an archived row; each is kept empty here.
 * - Night: a home's lamps light its rooms, with a player's own rooms' light (js/home-night.js; ours).
 * - The Map: a card in the region's Shortcuts naming its model homes, with the way to each (ours; no map drew them).
 * - QA data while in one: modelHome ('1', '' elsewhere). QA: ?streetdemo=<tsid>&timedemo=day.
 */
import { lightFor, markHomeLight } from '../home-night.js?v=73bec679';
import { MODEL_HOME_TEXT, isModelHome, modelHome, modelHomeCard, modelHomeEcology, modelHomeNight } from '../model-home.js?v=a64e8dce';
import { worldToScreen } from '../street-model.js?v=4ded635c';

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
  if (set(tsid)?.ok !== true) set(modelHome(tsid).way.tsid);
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

export const modelHomeFeature = {
  id: MODEL_HOME_FEATURE_ID,

  ecologyOverride(street) {
    return modelHomeEcology(street?.tsid);
  },

  onStreetEnter(street, engine) {
    engine.setData?.('modelHome', isModelHome(street?.tsid) ? '1' : '');
    lightLamps(street, engine);
  },

  onStreetClear() {
    putOutLamps();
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
