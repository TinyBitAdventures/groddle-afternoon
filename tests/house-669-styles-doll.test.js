/**
 * Report #669 (Osprey rebuilding a 2012 house): the styles the player could not find and the doll on
 * the bed.
 * - The bedroom's two Storage Display Box styles are Firebog (441, the round wooden boxes holding
 *   herbs) and Platinum Plated (442); the living room's "sofa" is the Gentlemen's Red Quilted
 *   Loveseat (furniture_loveseat 360), not the Sofa 359. The style picker lists all three with art.
 * - Every furniture item's encyclopedia page lists its styles, each with its picture, name and
 *   price, from the same listUpgrades the picker uses (tools/catalog/styles.mjs).
 * - The Ayn Rand Doll (items/doll_ayn_rand.js): a summoned Rube may offer it (canRubeOffer, defined
 *   by doll: was_summoned and a 10% roll, with something worth 1,500+ in the pack), as the Nietzsche
 *   and Wittgenstein Dolls; each speaks its getQuotes on Pull string (js/dolls.js).
 * Run: node --test tests/house-669-styles-doll.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { listUpgrades, styleCurrants } from '../public/js/furniture-upgrades.js?v=1deb2b4f';
import { FURNITURE_UPGRADES } from '../public/js/furniture-upgrades-data.js?v=2441a970';
import { createRubeVisit, makeRubeOffer } from '../public/js/rube.js?v=a09bd964';
import { DOLL_WORDS } from '../public/js/doll-quotes-data.js?v=5cda9fec';
import { PHILOSOPHER_DOLLS, dollPackVerbs, dollQuote, dollShareLine, dollSpeakLine } from '../public/js/dolls.js?v=cc9c07bf';
import { stylePrice, stylesOf } from '../tools/catalog/styles.mjs';

const root = join(import.meta.dirname, '..');
const pub = join(root, 'public');
const read = (p) => readFileSync(join(root, p), 'utf8');
const GSJS = join(root, '..', 'glitch-GameServerJS');
const skipGsjs = existsSync(GSJS) ? false : 'needs glitch-GameServerJS beside the game';

describe('#669 the styles Osprey looked for are in the style picker', () => {
  const pick = (classTsid, id) => listUpgrades({ classTsid }, 'base').find((row) => row.id === id);
  for (const [cls, id, name, currants] of [
    ['bag_furniture_sdb', '441', 'Firebog Storage Display Box', 10000],
    ['bag_furniture_sdb', '442', 'Platinum Plated Storage Display Box', 12000],
    ['furniture_loveseat', '360', "Gentlemen's Red Quilted Loveseat", 25000],
    ['furniture_bed', '671', 'Rook Nest Bed', 25000],
  ]) {
    it(`${cls} ${id} ${name}: listed, priced and drawn`, () => {
      const row = pick(cls, id);
      assert.ok(row, `${cls}/${id} in the picker`);
      assert.equal(row.label, name);
      assert.equal(row.currants, currants);
      assert.ok(existsSync(join(pub, row.art.path)), row.art.path);
    });
  }

  it('the 2012 sofa is a Loveseat style, not the Sofa\'s Gentlemen\'s Red (they differ in shape and size)', () => {
    const love = FURNITURE_UPGRADES.furniture_loveseat.upgrades['360'];
    const sofa = FURNITURE_UPGRADES.furniture_sofa.upgrades['359'];
    assert.notEqual(love.art.path, sofa.art.path);
    assert.ok(love.art.w < sofa.art.w, 'the loveseat is the narrower piece');
  });

  it('every style the picker lists, for every class, has its art on disk', () => {
    const missing = [];
    for (const cls of Object.keys(FURNITURE_UPGRADES)) {
      for (const row of listUpgrades({ classTsid: cls }, '')) if (row.art && !existsSync(join(pub, row.art.path))) missing.push(`${cls}/${row.id}`);
    }
    assert.deepEqual(missing, []);
  });
});

describe('#669 every furniture page lists its styles (tools/catalog/styles.mjs)', () => {
  it('stylesOf is the picker\'s list without the plain piece, priced as the picker prices, plus Testers\' Lab styles', () => {
    for (const cls of Object.keys(FURNITURE_UPGRADES)) {
      const picker = listUpgrades({ classTsid: cls }, '').filter((r) => r.id !== '0' && r.art);
      const all = listUpgrades({ classTsid: cls }, '', { labTier: 4 })
        .filter((r) => r.id !== '0' && r.art)
        .sort((a, b) => Number(Boolean(a.labTier)) - Number(Boolean(b.labTier))
          || (a.labTier || 0) - (b.labTier || 0)
          || a.credits - b.credits
          || Number(a.id) - Number(b.id));
      assert.deepEqual(stylesOf(cls).filter((s) => !s.labTier).map((s) => s.id), picker.map((r) => r.id), cls);
      assert.deepEqual(stylesOf(cls).map((s) => s.id), all.map((r) => r.id), cls);
      for (const s of stylesOf(cls)) assert.equal(s.currants, styleCurrants(s.credits));
    }
    assert.equal(stylePrice({ currants: 0 }), 'Free');
    assert.equal(stylePrice({ currants: 25000 }), '25,000 currants');
  });

  it('each built furniture page shows every style\'s picture, name and price', () => {
    let pages = 0;
    for (const cls of Object.keys(FURNITURE_UPGRADES)) {
      const file = join(pub, 'encyclopedia/items', cls, 'index.html');
      if (!existsSync(file) || !stylesOf(cls).length) continue;
      pages += 1;
      const html = readFileSync(file, 'utf8');
      assert.match(html, /<h3 id="styles">Styles<\/h3>/, cls);
      for (const s of stylesOf(cls)) {
        const at = html.indexOf(`<li id="style-${s.id}">`);
        assert.ok(at > 0, `${cls} style ${s.id}`);
        const card = html.slice(at, html.indexOf('</li>', at));
        assert.ok(card.includes(s.art.path), `${cls}/${s.id} picture`);
        assert.ok(card.includes(s.name.replace(/&/g, '&amp;').replace(/'/g, '&#39;')) || card.includes(s.name.replace(/&/g, '&amp;')), `${cls}/${s.id} name`);
        assert.ok(card.includes(stylePrice(s)), `${cls}/${s.id} price`);
      }
    }
    assert.ok(pages >= 25, `furniture pages with styles: ${pages}`);
  });
});

describe('#669 the Ayn Rand Doll', () => {
  it('has its pack icon, its 3x icon, its art set down and an encyclopedia page', () => {
    for (const p of ['assets/sprites/icons/doll_ayn_rand.webp', 'assets/sprites/icons/doll_ayn_rand@3x.webp', 'assets/sprites/world/doll_ayn_rand/1@3x.webp', 'encyclopedia/items/doll_ayn_rand/index.html']) {
      assert.ok(existsSync(join(pub, p)), p);
    }
    const page = read('public/encyclopedia/items/doll_ayn_rand/index.html');
    assert.match(page, /A summoned Rube may offer one/);
    assert.match(page, /Pull its string and the doll says one of 20 lines/);
  });

  it('the Rube\'s catalog offers the three philosopher dolls (doll, with art)', () => {
    const cat = JSON.parse(read('public/assets/content/rube-catalog.json')).items;
    for (const id of ['doll_ayn_rand', 'doll_nietzsche', 'doll_wittgenstein']) {
      assert.equal(cat[id]?.doll, true, id);
      assert.equal(cat[id]?.art, true, id);
    }
  });

  it('a summoned Rube can offer it for something worth 1,500+; a Rube that came by himself never offers a doll', () => {
    const catalog = JSON.parse(read('public/assets/content/rube-catalog.json')).items;
    const inv = { pick: 1, ...Object.fromEntries(Object.entries(catalog).filter(([, r]) => r.art && !r.doll && r.baseCost >= 1500 && r.baseCost < 2500).slice(0, 1).map(([id]) => [id, 1])) };
    // The candidate pick lands on the Ayn Rand Doll first, and the 10% roll passes.
    const ids = Object.keys(catalog).filter((id) => catalog[id].art !== false && catalog[id].usable !== false);
    const at = ids.indexOf('doll_ayn_rand');
    const seq = [(at + 0.5) / ids.length, 0.05];
    const rng = () => (seq.length ? seq.shift() : 0.5);
    const visit = createRubeVisit({ summoned: true });
    assert.equal(makeRubeOffer(visit, { inv, catalog, level: 30 }, rng), true);
    assert.equal(visit.offerGive, 'doll_ayn_rand');
    assert.ok(catalog[visit.offerReceive].baseCost >= 1500, visit.offerReceive);
    let offered = 0;
    for (let n = 0; n < 300; n++) {
      const v = createRubeVisit({ summoned: false });
      makeRubeOffer(v, { inv, catalog, level: 30 });
      if (catalog[v.offerGive]?.doll) offered += 1;
    }
    assert.equal(offered, 0);
  });

  it('the Rube only offers items the game can use: each one is in the remake in the item catalog', () => {
    const catalog = JSON.parse(read('public/assets/content/rube-catalog.json')).items;
    const status = new Map(JSON.parse(read('public/encyclopedia/items/data.json')).items.map((it) => [it.id, it.status]));
    const offered = Object.keys(catalog).filter((id) => catalog[id].art !== false && catalog[id].usable !== false);
    assert.deepEqual(offered.filter((id) => status.get(id) !== 'source'), []);
    assert.equal(catalog.note_pole.usable, false, 'the Note Pole (multiplayer only) is never offered');
    for (const id of ['class_axe', 'crabato_juice', 'cup_of_water', 'grain_bushel', 'grand_ol_grinder', 'high_class_hoe']) assert.ok(offered.includes(id), id);
    const inv = { apple: 5, ...Object.fromEntries(offered.filter((id) => !catalog[id].doll && catalog[id].baseCost >= 1500 && catalog[id].baseCost < 2500).slice(0, 2).map((id) => [id, 1])) };
    let seed = 7;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let n = 0; n < 2000; n++) {
      const v = createRubeVisit({ summoned: true });
      makeRubeOffer(v, { inv, catalog, level: 30 }, rng);
      if (v.offerGive) assert.equal(status.get(v.offerGive), 'source', v.offerGive);
    }
  });

  it('Pull string speaks one of its own quotes; Share refuses with the source line', () => {
    assert.deepEqual([...PHILOSOPHER_DOLLS].sort(), ['doll_ayn_rand', 'doll_nietzsche', 'doll_wittgenstein']);
    const q = dollQuote('doll_ayn_rand', () => 0.999);
    assert.ok(DOLL_WORDS.doll_ayn_rand.quotes.includes(q));
    assert.equal(dollSpeakLine('x'), 'The doll starts to speak: "x"');
    assert.equal(dollShareLine('doll_ayn_rand'), 'The Ayn Rand doll does not believe in sharing.');
    assert.deepEqual(dollPackVerbs('doll_ayn_rand').map((v) => v.id), ['share', 'pull_string']);
    assert.deepEqual(dollPackVerbs('doll_wittgenstein').map((v) => v.id), ['pull_string']);
    assert.deepEqual(dollPackVerbs('apple'), []);
    const feature = read('public/js/features/seasons-feature.js');
    assert.match(feature, /isPhilosopherDoll\(classTsid\) && verbId === 'pull_string'/);
  });

  it('the doll words and the Rube catalog are current (--check)', { skip: skipGsjs }, () => {
    for (const args of [['tools/dolls/build.mjs', '--check'], ['build-rube.mjs', '--check']]) {
      const run = spawnSync(process.execPath, args.map((a, i) => (i ? a : join(root, a))), { cwd: root, encoding: 'utf8' });
      assert.equal(run.status, 0, `${args[0]}: ${run.stderr}`);
    }
    assert.ok(DOLL_WORDS.doll_ayn_rand.quotes.includes('I swear, by my life and my love of it, that I will never live for the sake of another man, nor ask another man to live for mine.'));
  });
});
