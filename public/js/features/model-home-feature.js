/**
 * The Large Alakol Model Home (I441; js/model-home.js has the place and its evidence).
 *
 * - Ecology: its location file is lost, so it has no archived row; the place is kept empty here.
 * - The Map: a card in Alakol's Shortcuts with the way there (ours; the region map never drew it).
 * - QA data while in it: modelHome ('1', '' elsewhere). QA: ?streetdemo=GHV38BSD7G32CMQ&timedemo=day.
 */
import { MODEL_HOME_TEXT, MODEL_HOME_TSID, WAY_TSID, isModelHome, modelHomeCard, modelHomeEcology } from '../model-home.js?v=5f1c0a7f';

export const MODEL_HOME_FEATURE_ID = 'model-home';

function ensureStyle() {
  if (document.getElementById('model-home-css')) return;
  const css = document.createElement('style');
  css.id = 'model-home-css';
  // The Glitchmas tree's Map card (features/glitchmas-tree-feature.js), without its picture.
  css.textContent = '.mh-map-card{display:flex;gap:var(--sp-4);align-items:center;margin:0 0 var(--sp-4);background:var(--c-cream-99b);border:1px solid var(--c-gold-84b);border-radius:var(--radius-md);padding:.45rem var(--sp-5);font-size:var(--fs-sm);color:var(--c-umber-41)}'
    + '.mh-map-card div{flex:1}.mh-map-card strong{display:block;font-size:var(--fs-md);color:var(--c-umber-33)}'
    + '.mh-map-card button{flex:none;font:inherit;font-weight:700;min-height:32px;padding:0 var(--sp-4);border-radius:var(--radius-sm);border:1px solid var(--c-gold-84b);background:var(--surface-bright);color:var(--c-umber-33);cursor:pointer}';
  document.head.append(css);
}

/** The region the open Map shows (game.js writes it on the canvas before the cards are asked for). */
const shownHub = () => document.querySelector('canvas[data-map-hub]')?.dataset.mapHub || '';

/** Set the Map's route to the home, or to the street its sign is on where the routes do not know it. */
function showWay(engine) {
  const set = (to) => engine.query?.('mapRoute', 'set', { to, source: 'player' }, engine);
  if (set(MODEL_HOME_TSID)?.ok !== true) set(WAY_TSID);
}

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
    const row = modelHomeCard({ hubId: shownHub(), streetTsid: engine.streetTsid });
    if (!row) return [];
    ensureStyle();
    const card = document.createElement('section');
    card.className = 'mh-map-card';
    card.dataset.modelHomeMap = '';
    const text = document.createElement('div');
    const strong = document.createElement('strong');
    strong.textContent = row.title;
    const span = document.createElement('span');
    span.textContent = row.text;
    text.append(strong, span);
    card.append(text);
    if (row.go) {
      const go = document.createElement('button');
      go.type = 'button';
      go.textContent = MODEL_HOME_TEXT.go;
      go.dataset.modelHomeWay = '';
      go.addEventListener('click', () => showWay(engine));
      card.append(go);
    }
    return [card];
  },
};
