/**
 * Player-memories audit M33: tree health on the leaves. Glitch drew a tree by its health 1-10, one look
 * per health with no bands (glitch-items updateTrantDisplay: trant_bean.as setHealth(health), trant_egg.as
 * gotoAndStop(health), trant_bubble.as gotoAndPlay(health), trant_spice.as and trant_gas.as
 * gotoAndStop(11 - health), trant_fruit.as each fol_N leaf gotoAndStop(health +/- jitter) clamped 1-10),
 * so a sick tree looked sick and a healthy one full. The remake drew every tree at health 10. Now every
 * species, maturity and health below 10 has its picture from Tiny Speck's SWFs
 * (tools/vector-sprites/trant-fruit-levels.mjs --health 1-9), chosen in js/trant-looks.js.
 * QA: /play/?autostart=1&questoffer=off&treehealth=2,5,8,10 (canvas data-tree-health).
 * Run: node --test tests/tree-health-m33.test.js
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { TRANT_META, setTrantTables } from '../public/js/trants.js?v=cf0fe1a3';
import { TRANT_STAGES, trantFruitShown, trantFrameUrl, trantLook, trantLookFiles } from '../public/js/trant-looks.js?v=43d7e800';
import { TRANT_FRUIT_PIECES } from '../public/js/trant-fruit-pieces.js?v=9aaba213';
import { fruitState } from '../tools/vector-sprites/trant-states.mjs';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
setTrantTables(JSON.parse(read('public/assets/content/trants.json')));
const SPECIES = Object.keys(TRANT_META);
const file = (url) => join(root, 'public', String(url).split('?')[0]);
const at3x = (url) => file(url).replace(/\.webp$/, '@3x.webp');

/** Width and height of a lossless WebP (VP8L). */
function webpSize(path) {
  const b = readFileSync(path);
  assert.equal(b.toString('ascii', 12, 16), 'VP8L', path);
  const bits = b.readUInt32LE(21);
  return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
}

describe('M33: a tree shows its health on its leaves, as Glitch drew it', () => {
  it('a sick tree and a healthy one draw different pictures, one per health 1-10', () => {
    for (const cls of SPECIES) {
      for (const m of TRANT_STAGES) {
        const keys = new Set();
        for (let h = 1; h <= 10; h++) {
          const look = trantLook(cls, m, { classTsid: cls, maturity: m, health: h, fruitCount: 0, fruitCapacity: 0 });
          keys.add(look.key.replace(/_(n\d+|f0)$/, ''));
          if (h < 10) {
            assert.equal(look.health, h, `${cls} m${m} h${h}`);
            assert.match(look.base, new RegExp(`${cls}_m${m}_h${h}\\.webp`), `${cls} m${m} h${h} draws its health still`);
          }
        }
        assert.equal(keys.size, 10, `${cls} m${m}: ten healths, ten looks`);
      }
    }
  });

  it('health 10, and a tree with no state, keep the health-10 stills', () => {
    const full = trantLook('trant_gas', 10, { maturity: 10, health: 10, fruitCount: 0, fruitCapacity: 0 });
    assert.equal(full.key, 'trant_gas_m10_f0');
    assert.equal(trantLook('trant_gas', 10).key, 'trant_gas_m10');
    assert.equal(trantLook('trant_gas', 10, { maturity: 10, fruitCount: 0, fruitCapacity: 0 }).key, 'trant_gas_m10_f0', 'no health reads as 10');
  });

  it('every health look has its art, 1x and 3x, the size of the health-10 still; it stands on that still', () => {
    for (const cls of SPECIES) {
      for (const m of TRANT_STAGES) {
        const ten = trantLook(cls, m);
        const [w, h] = webpSize(file(ten.url));
        for (let hp = 1; hp <= 9; hp++) {
          const st = TRANT_FRUIT_PIECES[cls].byHealth?.[hp]?.[m];
          assert.ok(st, `${cls} m${m} h${hp}: pieces listed`);
          const look = trantLook(cls, m, { maturity: m, health: hp, fruitCount: 999, fruitCapacity: 999 });
          for (const url of trantLookFiles(look)) {
            assert.ok(existsSync(file(url)), `${url}`);
            assert.ok(existsSync(at3x(url)), `${url} @3x`);
          }
          assert.deepEqual(webpSize(file(look.base)), [w, h], `${look.base} is the still's size`);
          assert.deepEqual(webpSize(at3x(look.base)), [w * 3, h * 3], `${look.base} @3x`);
          assert.ok(look.ref && existsSync(file(look.ref)), `${cls} m${m} h${hp} stands on its health-10 still`);
        }
      }
    }
  });

  it('a full tree below health 10 shows the fruit that health allows, from that health\'s pieces', () => {
    for (const cls of SPECIES) {
      const sp = TRANT_FRUIT_PIECES[cls];
      for (const m of [4, 7, 10]) {
        for (let h = 1; h <= 9; h++) {
          const look = trantLook(cls, m, { maturity: m, health: h, fruitCount: 999, fruitCapacity: 999 });
          const slots = sp.slots[m - 1][h - 1];
          assert.ok(look.shown <= slots, `${cls} m${m} h${h}: ${look.shown} of ${slots} slots`);
          assert.equal(look.pieces.length, look.shown);
          assert.equal(look.shown, trantFruitShown(cls, { maturity: m, health: h, fruitCount: 999, fruitCapacity: 999 }));
        }
      }
    }
    // Glitch: no fruit below health 4 on a maturity-10 fruit tree (fruitPosArray row 10).
    assert.equal(trantLook('trant_fruit', 10, { maturity: 10, health: 3, fruitCount: 50, fruitCapacity: 50 }).shown, 0);
  });

  it('fruit tree leaves stand on their health frame (the OGA stills\' one-step-down leaves stay one down)', () => {
    const kids = [{ name: 'fol_1', frames: 20 }, { name: 'fol_2', frames: 20 }];
    assert.deepEqual(fruitState(kids, 1, 5), { fol_1: 5, fol_2: 4 });
    assert.deepEqual(fruitState(kids, 1, 1), { fol_1: 1, fol_2: 1 });
    assert.deepEqual(fruitState(kids, 1, 10), { fol_1: 20, fol_2: 9 }, 'health 10 as the OGA still');
  });

  it('the street QA route sets the healths (treehealth)', () => {
    const game = read('public/game.js');
    assert.match(game, /bootParams\.has\('treehealth'\)/);
    assert.match(game, /dataset\.treeHealth/);
    assert.ok(trantFrameUrl('trant_gas_m10_h5').includes('trant_gas_m10_h5.webp'));
  });
});
