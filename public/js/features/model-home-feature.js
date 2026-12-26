/**
 * The model homes (I441; js/model-home.js has the places and their evidence, one row each).
 *
 * - Ecology: their location files are lost, so none has an archived row; each is kept empty here.
 * - The Map: a card in the region's Shortcuts naming its model homes, with the way to each (ours; no map drew them).
 * - QA data while in one: modelHome ('1', '' elsewhere). QA: ?streetdemo=<tsid>&timedemo=day.
 */
import { MODEL_HOME_TEXT, isModelHome, modelHome, modelHomeCard, modelHomeEcology } from '../model-home.js?v=3a7baf94';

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

export const modelHomeFeature = {
  id: MODEL_HOME_FEATURE_ID,

  ecologyOverride(street) {
    return modelHomeEcology(street?.tsid);
  },

  onStreetEnter(street, engine) {
    engine.setData?.('modelHome', isModelHome(street?.tsid) ? '1' : '');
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
