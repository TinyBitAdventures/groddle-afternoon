/**
 * I1359 (Austin 2026-12-31): a page for each Epic, linked both ways with its Feats, and the world goals and
 * results on every Feat's page (they said the goals did not survive; the players' wiki kept them).
 * Builds the encyclopedia in memory, so it does not read the built pages.
 * Run: node --test tests/encyclopedia-epics-i1359.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { INVENTORY_DB } from '../tools/catalog/build.mjs';
import { EPICS, FEAT_RESULTS, howFar } from '../tools/encyclopedia/epics.mjs';
import { SOLO_FEATS } from '../public/js/solo-feats.js?v=c0bd6509';
import { denied, pageText } from './player-copy-dev-refs.js';

const root = join(import.meta.dirname, '..');
const WIKI = join(root, '../research/community/raw/glitchen/wikitext-main.json');
const n = (x) => x.toLocaleString('en-US');

describe('the Epics in the encyclopedia', { skip: existsSync(INVENTORY_DB) ? false : 'needs the coverage inventory' }, () => {
  let files;
  before(async () => { ({ files } = await (await import('../tools/encyclopedia/build.mjs')).buildEncyclopedia()); });
  const read = (id) => files[`encyclopedia/feats/${id}/index.html`];

  it('each Epic has a page that links its Feats, in order, and each Feat links back', () => {
    for (const [num, epic] of Object.entries(EPICS)) {
      const html = read(epic.id);
      const feats = SOLO_FEATS.filter((f) => f.epic_id === Number(num));
      const at = feats.map((f) => html.indexOf(`encyclopedia/feats/${f.id}/"`));
      assert.ok(at.every((x, i) => x > 0 && (!i || x > at[i - 1])), `${epic.name}: ${at}`);
      for (const f of feats) assert.ok(read(f.id).includes(`encyclopedia/feats/${epic.id}/"`), f.id);
      const have = feats.filter((f) => f.wired || f.mp).length;
      assert.ok(html.includes(`>${have} of ${feats.length} Feats in the remake<`), epic.name);
      for (const k of epic.opened) assert.ok(html.includes(`encyclopedia/${k.replace(/^item:/, 'items/').replace(':', '/')}/"`), `${epic.name}: ${k}`);
      assert.ok(html.includes('assets/sprites/feat_badge_small.svg'), 'the badge is its picture');
    }
    assert.ok(read(EPICS[2].id).includes('can’t be finished yet'));
    assert.deepEqual(SOLO_FEATS.filter((f) => f.epic_id && !EPICS[f.epic_id]), [], 'no Epic without a page');
  });

  it('a Feat in no Epic names none', () => {
    for (const f of SOLO_FEATS.filter((x) => !x.epic_id)) assert.ok(!read(f.id).includes('id="epic-h"'), f.id);
  });

  it('every Feat page gives its world goals and result', () => {
    for (const f of SOLO_FEATS) {
      const html = read(f.id);
      const r = FEAT_RESULTS[f.id];
      for (const x of [...r.goals, r.reached]) assert.ok(html.includes(n(x)), `${f.id}: ${n(x)}`);
      assert.ok(!/did not survive/.test(html), f.id);
    }
    assert.ok(read('inviting_friends').includes('so it failed'));
  });

  it('the words are fit for players', () => {
    for (const id of [...Object.values(EPICS).map((x) => x.id), ...SOLO_FEATS.map((f) => f.id)]) {
      const bad = pageText(read(id)).split('\n').map((l) => denied(l)).filter(Boolean);
      assert.deepEqual(bad.map((d) => d.match), [], id);
    }
    assert.ok(!/[—–]/.test(readFileSync(join(root, 'tools/encyclopedia/epics.mjs'), 'utf8')));
  });
});

it('the numbers are the ones on the players’ wiki', { skip: existsSync(WIKI) ? false : 'needs the wiki copy' }, () => {
  const text = JSON.parse(readFileSync(WIKI, 'utf8')).Feat.text;
  for (const [id, r] of Object.entries(FEAT_RESULTS)) for (const x of [...r.goals, r.reached]) assert.ok(text.includes(n(x)), `${id}: ${n(x)}`);
});

it('says how far each Feat got', () => {
  assert.equal(howFar({ goals: [10], reached: 5 }), 'short of the goal of 10');
  assert.equal(howFar({ goals: [10], reached: 15 }), 'past the goal of 10');
  assert.equal(howFar({ goals: [10, 20, 30], reached: 9 }), 'short of the minimum goal of 10');
  assert.equal(howFar({ goals: [10, 20, 30], reached: 20 }), 'past the bonus goal of 20');
  assert.equal(howFar({ goals: [10, 20, 30], reached: 31 }), 'past the supermegabonus goal of 30');
});
