/**
 * #1123: hopping between homes, a player pressed Sell this apartment in the apartment hallway where
 * they meant Enter your apartment, and lost the arrangement and the balcony. Glitch sold a home only
 * through the website's admin route (GameServerJS locations/inc_admin.js admin_sell 53-58 ->
 * inc_pols.js pols_sellHouse 126-290); its client had no sell button or confirmation of its own.
 * Here Sell is a verb on the door, so (js/home-sale.js):
 *
 * - on every home's door (apartment, Quarter lot, treehouse) Sell is the last row, marked danger (red,
 *   a gap and a rule above it: game.js renderVerbMenu), never next to Enter;
 * - its question names what goes or is packed away for that kind of home, Keep it comes first with the
 *   focus, and the red Sell sits on the far side and answers no press for HOME_SALE_ARM_MS.
 *
 * The lines are checked against what the sale does in tests/apartment-sale-bags.test.js (walls kept)
 * and tests/treehouse.test.js (the treehouse's question).
 * Run: node --test tests/home-sale-1123.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { HOME_SALE_ARM_MS, HOME_SALE_KINDS, HOME_SALE_NO, homeSaleDialog, homeSaleLines, homeSaleText, homeSaleYes } from '../public/js/home-sale.js?v=6590b348';
import { QUARTER_TSID } from '../public/js/quarter.js?v=9da78b9f';
import { quarterFeature, _quarterState, _resetQuarter } from '../public/js/features/quarter-feature.js?v=a85ab204';
import { Display, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const street = (tsid) => JSON.parse(read(`public/assets/streets/${tsid}.json`));
const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2

describe('#1123 the words (js/home-sale.js)', () => {
  it('each kind of home names what goes with it', () => {
    assert.deepEqual(HOME_SALE_KINDS, ['apartment', 'treehouse', 'lot', 'model']);
    const apt = homeSaleLines('apartment').join(' ');
    for (const word of ['Furniture tab', 'back within one game day', 'Moving Box', 'balcony', 'seeds', 'imagination', 'walls, floor and ceiling']) assert.ok(apt.includes(word), word);
    const tree = homeSaleLines('treehouse').join(' ');
    for (const word of ['Furniture tab', 'back within one game day', 'Moving Box', 'yard', 'walls, floor, style', 'porch']) assert.ok(tree.includes(word), word);
    const lot = homeSaleLines('lot').join(' ');
    for (const word of ['name sign', 'house']) assert.ok(lot.includes(word), word);
    for (const kind of HOME_SALE_KINDS) for (const line of homeSaleLines(kind)) assert.doesNotMatch(line, /—|\bwe\b|\bI\b/, `plain words, no em-dash: ${line}`);
  });

  it('the question: what comes back first, then each line; Sell says what it pays, Keep it keeps it', () => {
    const text = homeSaleText({ kind: 'apartment', label: '240 Gregarious Towers', back: 1200 });
    assert.ok(text.startsWith('Sell 240 Gregarious Towers back for 1,200 currants?<br><br>• '));
    assert.equal(text.split('<br>• ').length - 1, homeSaleLines('apartment').length);
    assert.match(homeSaleText({ kind: 'lot', label: 'My <b>Lot</b>', back: 0 }), /^Give up My bLot\/b\? You got it free, so nothing comes back\./, 'a player-named lot brings no markup');
    assert.equal(homeSaleYes(1200), 'Sell for 1,200 currants');
    assert.equal(homeSaleYes(0), 'Give it up');
    assert.equal(HOME_SALE_NO, 'Keep it');
    assert.ok(HOME_SALE_ARM_MS >= 500, 'long enough that a double click on the menu row never reaches it');
    const d = homeSaleDialog({ kind: 'treehouse', label: '1125 Doon Way Treehouses', back: 1600, onYes() {} });
    assert.deepEqual([d.title, d.primaryLabel, d.cancelLabel, d.danger, d.cancelable], ['Sell this treehouse?', 'Sell for 1,600 currants', 'Keep it', true, true]);
  });
});

/* ------------------------------------------------------------------ */
/* The apartment hallway and a Quarter lot (features/quarter-feature.js) */
/* ------------------------------------------------------------------ */

class FakeSprite extends Display { constructor() { super(); this.visible = true; } }
class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

/** A solo page on `tsid` (as tests/apartments.test.js), its dialogues kept and not answered. */
function fakeEngine(tsid) {
  const s = street(tsid);
  const decoViews = new Map();
  for (const d of s.layers.flatMap((l) => l.decos)) {
    if (!/^(apt_|lot_|quarter)/.test(String(d.id || ''))) continue;
    const v = new FakeSprite();
    Object.assign(v, { x: d.x - s.bounds.l, y: d.y - s.bounds.t });
    decoViews.set(d.id, v);
  }
  const targets = new Set();
  const log = { toasts: [], home: [], data: {} };
  return {
    log, targets, mode: 'solo', started: true, PIXI: testPixi, entityLayer: new Display(), decoViews, street: s,
    pc: { name: 'Ur', currants: 100000 }, me: -1,
    setData: (k, v) => { log.data[k] = v; },
    param: () => null, save() {}, toast: (t) => log.toasts.push(t), pushActivity() {}, updateHud() {},
    homeContext: () => ({ owned: true, style: 'meadow' }),
    homeTravel: (a, o) => { log.home.push([a, o]); return Promise.resolve(true); },
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: () => null,
    dialogs: [],
    scriptedDialogue(o) { this.dialogs.push(o); },
  };
}
const target = (engine, lot) => [...engine.targets].find((t) => t.quarterLot === lot);

let savedPixi;
before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
after(() => { globalThis.PIXI = savedPixi; });
beforeEach(() => _resetQuarter());

describe('#1123 the apartment hallway door', () => {
  const owned = () => {
    const engine = fakeEngine(GT2);
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    engine.scriptedDialogue = (o) => o.onComplete(); // the buy's question says yes
    quarterFeature.runVerb(target(engine, 240), 'quarter_claim', engine);
    engine.dialogs = [];
    engine.scriptedDialogue = function keep(o) { this.dialogs.push(o); };
    return engine;
  };

  it('Enter is first and Sell is last, red and set apart: never next to Enter', () => {
    const engine = owned();
    const verbs = quarterFeature.verbsFor(target(engine, 240), engine);
    assert.deepEqual(verbs.map((v) => v.label), ['Enter your apartment', 'Hide my name on the door', 'Sell this apartment']);
    assert.equal(verbs[0].primary, true);
    assert.deepEqual(verbs.map((v) => v.danger === true), [false, false, true]);
  });

  it('Sell asks first, naming what goes; nothing is sold until its red Sell is pressed', () => {
    const engine = owned();
    quarterFeature.runVerb(target(engine, 240), 'quarter_release', engine);
    assert.equal(engine.dialogs.length, 1);
    const d = engine.dialogs[0];
    assert.equal(d.danger, true);
    assert.equal(d.title, 'Sell this apartment?');
    assert.equal(d.kicker, '240 Gregarious Towers');
    assert.equal(d.primaryLabel, 'Sell for 1,200 currants');
    assert.equal(d.cancelLabel, 'Keep it');
    for (const line of homeSaleLines('apartment')) assert.ok(d.beats[0].text.includes(line), line);
    assert.deepEqual(_quarterState().slice.apartment, { street: GT2, lot: 240, paid: 1500 }, 'still yours while it asks');
    d.onComplete();
    assert.deepEqual(_quarterState().slice.apartment, { street: '', lot: 0, paid: 0 }, 'sold once Sell is pressed');
    assert.equal(engine.pc.currants, 100000 - 1500 + 1200);
  });

  it('a Quarter lot: Sell last and red, and its question names the lot\'s losses', () => {
    const engine = fakeEngine(QUARTER_TSID);
    quarterFeature.restore({ street: QUARTER_TSID, lot: 1105 }, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    const verbs = quarterFeature.verbsFor(target(engine, 1105), engine);
    assert.equal(verbs.at(-1).id, 'quarter_release');
    assert.equal(verbs.at(-1).danger, true);
    assert.ok(verbs.slice(0, -1).every((v) => !v.danger));
    quarterFeature.runVerb(target(engine, 1105), 'quarter_release', engine);
    const d = engine.dialogs[0];
    assert.equal(d.danger, true);
    for (const line of homeSaleLines('lot')) assert.ok(d.beats[0].text.includes(line), line);
  });
});

describe('#1123 the card and the menu (game.js)', () => {
  const game = read('public/game.js');
  const fn = (name) => {
    const at = game.indexOf(`function ${name}(`);
    assert.ok(at >= 0, name);
    return game.slice(at, game.indexOf('\n}\n', at));
  };

  it('a danger card arms late, swaps Keep it to the front, makes Sell red and focuses Keep it', () => {
    assert.match(fn('openScriptedQuestDialogue'), /danger = false,[\s\S]*armedAt: danger === true \? Date\.now\(\) \+ HOME_SALE_ARM_MS : 0/);
    assert.match(fn('questAcceptBlocked'), /if \(st\?\.danger && Date\.now\(\) < st\.armedAt\) return true;/);
    assert.match(fn('advanceQuestDialogue'), /questAcceptBlocked\(\)\) return;/);
    const render = fn('renderQuestDialogueBeat');
    assert.match(render, /if \(danger\) next\.parentNode\.insertBefore\(cancel, next\);/);
    assert.match(render, /next\.classList\.toggle\('btn-danger', danger\)/);
    assert.match(render, /if \(danger && cancel && !cancel\.hidden\) cancel\.focus/);
    // Enter never presses a yes that gives something up (js/ui/enter-primary.js questCardEnter): Keep it is
    // the danger card's default, the ring starts there (DIALOGENTER).
    assert.match(render, /danger,\n\s+cancelShown: !cancel\.hidden,/);
    assert.match(render, /cancel\.toggleAttribute\(ENTER_PRIMARY, enter\.primary === 'cancel'\);/);
  });

  it('a danger verb is drawn red, below a gap (both skins)', () => {
    assert.match(fn('renderVerbMenu'), /btn\.classList\.add\('vm-danger'\);\s*li\.classList\.add\('vm-danger-li'\);/);
    assert.match(fn('renderVerbMenu'), /danger: v\.danger === true,/);
    assert.match(read('public/style.css'), /#verb-menu \.vm-danger-li \{ margin-top: 10px;/);
    assert.match(read('public/css/classic.css'), /#verb-menu \.verb-choice\.vm-danger:not\(\[aria-disabled="true"\]\) \{ color: var\(--c-classic-quest-badge\); \}/);
  });
});
