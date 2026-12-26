// Austin's picks of 2026-12-22 (evening): the Make result card says every crafting bonus (#1742), one button takes
// every piece of clothing off (I736), For Sale signs let you look inside (I733: #1734, #1737), and Streets only
// is on the Map (I737).
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildCraftBatchResult, craftRecipe, loadRecipeCatalogFromFile, RECIPE_CATALOG } from '../public/js/making.js?v=874bcd69';
import { createInventory } from '../public/js/inventory.js?v=f2b875a0';
import { MAKING_BONUS_IMAGINATION } from '../public/js/imagination-effects.js?v=97efb054';
import { CLOTHING_TYPES, NO_CLOTHES, clothingKey, takeOffClothes } from '../public/js/clothing-sets.js?v=2e44cc99';
import { resolveLook } from '../public/js/avatar-looks.js?v=6dbb14ca';
import { LOOK_INSIDE_TEXT, lookInsideHome, lookInsideHref, seedShowroomSandbox, showroomParams } from '../public/js/housing-showroom.js?v=5987f4c0';
import { housingShowroomFeature } from '../public/js/features/housing-showroom-feature.js?v=4123500f';
import { isApartmentStreet } from '../public/js/quarter.js?v=16fc30c2';

const read = (p) => readFileSync(fileURLToPath(new URL(`../${p}`, import.meta.url)), 'utf8');
before(async () => {
  await loadRecipeCatalogFromFile(fileURLToPath(new URL('../public/assets/content/recipes.json', import.meta.url)));
});

function make(key, n, { upgrades, rng }) {
  const r = RECIPE_CATALOG[key];
  const inv = createInventory({ [r.tool]: 1, ...Object.fromEntries(r.inputs.map((i) => [i.classTsid, i.qty * n])) });
  const pc = { energy: 100000, mood: 100, maxMood: 100, xp: 0, imagination: 0, imaginationUpgrades: upgrades };
  const opts = { learned: r.skills || (r.skill ? [r.skill] : []), requireSkill: false, batchQty: n };
  for (let u = 1; u <= n; u += 1) assert.equal(craftRecipe(inv, pc, key, { ...opts, unitIndex: u, rng }).ok, true, `${key} ${u}`);
  return buildCraftBatchResult(inv, pc, key, n, n, opts);
}

describe('#1742 the Make result card says what the Giants gave', () => {
  it('Spellbound Spindle: String, and why', () => {
    const lucky = make('spin_thread', 3, { upgrades: ['fiber_arts_bonus_1'], rng: () => 0.01 });
    assert.deepEqual(lucky.bonusLines, ['The Giants have favored you and instead of spinning thread you spun String!']);
    assert.deepEqual(make('spin_thread', 3, { upgrades: ['fiber_arts_bonus_1'], rng: () => 0.9 }).bonusLines, []);
  });

  it('bonus imagination: the batch\'s sum, on the card and in the Activity log', () => {
    const [tool, rows] = Object.entries(MAKING_BONUS_IMAGINATION).find(([t]) => t === 'frying_pan') || Object.entries(MAKING_BONUS_IMAGINATION)[0];
    const key = Object.keys(RECIPE_CATALOG).find((k) => RECIPE_CATALOG[k].tool === tool && RECIPE_CATALOG[k].inputs?.length);
    const res = make(key, 2, { upgrades: [rows[0][0]], rng: () => 0 });
    assert.equal(res.bonusLines.length, 1, JSON.stringify(res.bonusLines));
    assert.match(res.bonusLines[0], /^Hey, you got \d+ bonus imagination for making that\.$/);
    assert.ok(res.activityLine.includes(res.bonusLines[0]));
    assert.deepEqual(make(key, 2, { upgrades: [], rng: () => 0 }).bonusLines, []);
  });

  it('a second batch starts with none of the first one\'s', () => {
    make('spin_thread', 1, { upgrades: ['fiber_arts_bonus_1'], rng: () => 0.01 });
    assert.deepEqual(make('spin_thread', 1, { upgrades: [], rng: () => 0.01 }).bonusLines, []);
  });

  it('the card draws them', () => {
    assert.match(read('public/game.js'), /\(result\.bonusLines \|\| \[\]\)\.map\(\(line\) => `<p class="mr-bonus" data-mr-bonus>\$\{escapeHtml\(line\)\}<\/p>`\)/);
  });
});

describe('I736 take everything off', () => {
  const me = { outfit: { shirt: 'shirt_a', hat: 'hat_a', hair: 'hair_a', eyes: 'eyes_a' }, variant: { shirt: 2, hair: 1 }, skinColor: 3 };
  it('every piece of clothing is None; face, hair and skin stay', () => {
    const bare = takeOffClothes(me);
    for (const t of CLOTHING_TYPES) assert.equal(bare.outfit[t], 'none', t);
    assert.equal(bare.outfit.hair, 'hair_a');
    assert.equal(bare.outfit.eyes, 'eyes_a');
    assert.equal(bare.variant.shirt, undefined);
    assert.equal(bare.skinColor, 3);
    assert.equal(clothingKey(bare), clothingKey(NO_CLOTHES));
  });

  it('nothing is drawn, the default clothes neither', () => {
    const catalog = JSON.parse(read('public/assets/avatar/catalog.json'));
    const drawn = resolveLook(takeOffClothes({}), catalog).outfit;
    for (const t of CLOTHING_TYPES) assert.equal(drawn[t], undefined, t);
    assert.ok(resolveLook({}, catalog).outfit.shirt, 'the default look has a shirt');
  });

  it('it only changes the builder\'s draft', () => {
    const src = read('public/js/features/clothing-sets-feature.js');
    const fn = src.slice(src.indexOf('function takeOffAll('), src.indexOf('function saveCurrent('));
    assert.match(fn, /engine\.draftLook\(takeOffClothes/);
    assert.doesNotMatch(fn, /wearLook|engine\.save/);
  });
});

describe('I733 look inside a home for sale', () => {
  it('each sign opens its own home', () => {
    const at = (s, l) => { const h = lookInsideHome(s, l); return h && [h.place, h.bogStyle, h.label]; };
    assert.deepEqual(at('GQF0200000001', 101), ['bog', 'twin', '101 Amerran Villa Apartments']);
    assert.deepEqual(at('GQF0200000001', 201), ['bog', 'stacked', '201 Amerran Villa Apartments']);
    assert.deepEqual(at('GQF0200000001', 301), ['bog', 'grand', '301 Amerran Villa Apartments']);
    assert.deepEqual(at('GDOBROOMU2V2GCK', 310), ['apartment', 'twin', '310 Gregarious Towers']);
    assert.equal(lookInsideHome('GQRMM1200BLOCK1', 1205).place, 'house');
    assert.equal(lookInsideHome('GTRPP1100BLOCK1', 1105).treeStyle.length > 0, true);
    for (const [s, l] of [['', 1], ['GQF0200000001', 0], ['GQF0200000001', 'x'], ['<b>', 101], ['GTRPP1100BLOCK1', 9999]]) assert.equal(lookInsideHome(s, l), null, `${s} ${l}`);
  });

  it('the link opens that home, in a practice copy only', () => {
    const home = lookInsideHome('GQF0200000001', 201);
    const href = lookInsideHref(home, { online: true });
    assert.equal(href, '/play/?showroom=bog&look=GQF0200000001&lot=201&as=online');
    const p = showroomParams(href.split('?')[1], { practice: true });
    assert.equal(p.look.label, home.label);
    assert.equal(p.bogStyle, 'stacked');
    assert.equal(showroomParams(href.split('?')[1], { practice: false }), null);
    assert.equal('look' in showroomParams('showroom=bog', { practice: true }), false, 'the Showroom itself is as it was');
  });

  it('the copy gives no currants, styles or furniture, and starts from an empty home', () => {
    const asked = [];
    const engine = { mode: 'solo', pc: { currants: 7, level: 3 }, homeState: {}, inv: {}, learnedSkills: [], query: (q) => { asked.push(q); return { floors: 1 }; } };
    assert.equal(seedShowroomSandbox(engine, { look: lookInsideHome('GQF0200000001', 201) }).look, true);
    assert.deepEqual(asked, ['showroomFresh']);
    assert.equal(engine.pc.currants, 7);
    assert.equal(engine.testerLabState, undefined);
  });

  it('the sign asks first, and a blocked tab says so', () => {
    assert.equal(housingShowroomFeature.lookInsideVerb('GQF0200000001', 201).id, 'look_inside');
    let shown = null;
    const said = [];
    housingShowroomFeature.lookInside('GQF0200000001', 201, { mode: 'multiplayer', scriptedDialogue: (d) => { shown = d; }, toast: (t) => said.push(t) });
    assert.match(shown.beats[0].text, /201 Amerran Villa Apartments/);
    const was = globalThis.open;
    const opened = [];
    try {
      globalThis.open = (u) => { opened.push(u); return {}; };
      shown.onComplete();
      assert.deepEqual(opened, ['/play/?showroom=bog&look=GQF0200000001&lot=201&as=online']);
      assert.equal(said.length, 0);
      globalThis.open = () => null;
      shown.onComplete();
      assert.deepEqual(said, [LOOK_INSIDE_TEXT.blocked]);
    } finally { globalThis.open = was; }
    globalThis.groddlePractice = true;
    try { assert.equal(housingShowroomFeature.lookInsideVerb('GQF0200000001', 201), null, 'no model inside a model'); } finally { delete globalThis.groddlePractice; }
  });

  it('both kinds of sign offer it, also to a player who can\'t buy', () => {
    const q = read('public/js/features/quarter-feature.js');
    const t = read('public/js/features/treehouse-feature.js');
    assert.match(q, /why === 'closed' \? \[\] : \[engine\.query\?\.\('lookInsideVerb'/);
    assert.match(t, /why === 'closed' \? null : engine\.query\?\.\('lookInsideVerb'/);
    assert.ok(isApartmentStreet('GQF0200000001'));
  });

  it('plain words, no dashes', () => {
    const all = JSON.stringify([LOOK_INSIDE_TEXT, LOOK_INSIDE_TEXT.ask('x'), LOOK_INSIDE_TEXT.title('x')]);
    assert.doesNotMatch(all, /[–—]/);
  });
});

it('I737: the Map has the Streets only choice, the one Settings keeps', () => {
  const src = read('public/js/features/map-routes-feature.js');
  const fn = src.slice(src.indexOf('function mapCard('), src.indexOf('function roomsInHub('));
  assert.match(fn, /routePref\.set\(next\);\s*setActiveRoutePref\(engine, next\);/);
  assert.match(fn, /streetsBtn\.dataset\.routeStreetsOnly = '';/);
});

it('I736: Nekkid! reads what is worn, not what the builder is trying', () => {
  const game = read('public/game.js');
  assert.match(game, /wornArticle: \(type\) => vectorPartName\(type, wornAppearance\)/);
});

it('I737: a phone wraps the Map\'s route row', () => {
  assert.match(read('public/style.css'), /@media \(max-width: 640px\) \{\s*\.map-bar > \[data-map-route\] \{ flex: 1 1 100%; min-width: 0; \}/);
  assert.match(read('public/js/features/map-routes-feature.js'), /if \(nowhere && !wayText\) card\.dataset\.mapRouteNone = '';/);
});
