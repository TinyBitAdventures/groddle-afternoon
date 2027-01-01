/**
 * I808: CrabPod Headphones to wear. A free piece in the Hat tab, drawn in code (tools/headphones/build.mjs), over the hair
 * and never hiding it; the pair a crab lends (js/crabs.js) is an item and stays one.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { HEADPHONES, headphonesArticle, withHeadphones } from '../tools/headphones/build.mjs';
import { SLOT_PARTS, expandRig, frameDrawList, lookMatrices, slotAssignments } from '../public/js/avatar-rig.js?v=c3559f28';
import { normalizeVectorFields, randomVectorFields } from '../public/js/avatar-looks.js?v=e43f1b38';
import { filterOptions } from '../public/js/avatar-tiles.js?v=c743e830';

const read = (f) => JSON.parse(readFileSync(new URL(`../public/assets/avatar/${f}`, import.meta.url), 'utf8'));
const catalog = read('catalog.json');
const row = catalog.types.hat.find((h) => h.name === HEADPHONES.name);
const article = read(`articles/hat/${HEADPHONES.name}.json`);
const rig = expandRig(read('base.json'));

/** What is drawn in a frame, in paint order: 'hair' or 'phones'. */
function painted(hair, frame) {
  const art = read(`articles/hair/${hair}.json`);
  const outfit = { hair: { name: hair, parts: Object.keys(art.parts), colors: {} }, hat: { name: article.name, parts: Object.keys(article.parts), colors: {} } };
  const assign = slotAssignments(outfit, { hatAllowsHair: (h, x) => catalog.hatHair[h.name].includes(x.name) });
  const list = frameDrawList(rig, { assign, articles: new Map([[hair, art], [article.name, article]]), matrices: lookMatrices({ outfit, colors: {} }), face: {} }, rig.frames.indexOf(frame));
  const out = [];
  const walk = (items) => { for (const it of items) { if (it.items) walk(it.items); else if (it.src === hair) out.push('hair'); else if (it.src === article.name) out.push('phones'); } };
  walk(list);
  return out;
}

describe('I808 CrabPod Headphones to wear', () => {
  it('are one row of the Hat tab, with their file, as the tool draws them', () => {
    assert.equal(catalog.types.hat.filter((h) => h.name === HEADPHONES.name).length, 1);
    assert.equal(row.label, 'CrabPod Headphones');
    assert.deepEqual(article, JSON.parse(JSON.stringify(headphonesArticle())));
    assert.deepEqual(withHeadphones(catalog), catalog, 'run node tools/headphones/build.mjs');
    assert.ok(existsSync(new URL(`../public/assets/avatar/articles/hat/${HEADPHONES.name}.idle.json`, import.meta.url)));
    const slots = SLOT_PARTS.hat.map(([p]) => p);
    for (const p of Object.keys(article.parts)) assert.ok(slots.includes(p), p);
  });

  it('show every hair style, under the band from the front and from behind', () => {
    for (const h of catalog.types.hair) {
      for (const frame of [801, 104, 1145]) {
        const order = painted(h.name, frame);
        assert.ok(order.includes('phones'), `${h.name} ${frame}`);
        if (Object.keys(read(`articles/hair/${h.name}.json`).parts).some((p) => p.startsWith(frame === 1145 ? 'back' : 'side'))) assert.ok(order.includes('hair'), `${h.name} ${frame} is hidden`);
        assert.equal(order.at(-1), 'phones', `${h.name} ${frame}: hair over the headphones`);
      }
    }
  });

  it('are worn like any hat, and an older catalog leaves the head bare', () => {
    const look = { outfit: { hat: HEADPHONES.name, hair: 'Curlers' } };
    assert.equal(normalizeVectorFields(look, catalog).outfit.hat, HEADPHONES.name);
    const old = { ...catalog, types: { ...catalog.types, hat: catalog.types.hat.filter((h) => h.name !== HEADPHONES.name) } };
    assert.equal(normalizeVectorFields(look, old).outfit.hat, undefined);
    assert.equal(normalizeVectorFields(look, old).outfit.hair, 'Curlers');
  });

  it('change no random look', () => {
    const old = { ...catalog, types: { ...catalog.types, hat: catalog.types.hat.filter((h) => h.name !== HEADPHONES.name) } };
    const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 1; i <= 200; i++) assert.deepEqual(randomVectorFields(catalog, rng(i)), randomVectorFields(old, rng(i)));
  });

  it('are found by what people call them', () => {
    for (const q of ['crab', 'headphones', 'headset', 'earphones', 'music']) assert.ok(filterOptions(catalog.types.hat, q).some((h) => h.name === HEADPHONES.name), q);
  });

  it("say what Glitch's item says", () => {
    const items = readFileSync(new URL('../public/js/crabs.js', import.meta.url), 'utf8');
    assert.match(items, /crabphones/);
    assert.equal(row.words, 'The sound quality is fabulous, but they really pinch your earlobes.');
  });
});
