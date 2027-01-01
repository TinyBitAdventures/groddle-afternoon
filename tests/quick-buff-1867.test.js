/**
 * #1867 (a phone): a short buff started from the Buffs window or a bag left the window over the street, and
 * Spinach's 7 seconds ran while the player looked for the ×. js/ui/quick-buff.js puts both away when the
 * press starts the item's own short buff; #1879: a phone's caption shows the day's quoins (js/ui/phone-layout.js).
 * Run: node --test tests/quick-buff-1867.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PACK_BUFF_ITEMS } from '../public/js/buffs.js?v=2530b91e';
import { SHORT_BUFF_MS, buffStartedAt, clearsPackFor, runQuickBuff, shortBuffStarted } from '../public/js/ui/quick-buff.js?v=2043b094';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

/** A press on `classTsid` whose buff runs `secs` (null: no clock); returns how often the street was cleared. */
function press(classTsid, secs, { state = { active: {} }, starts = true, more = {} } = {}) {
  let cleared = 0;
  const { buffId } = PACK_BUFF_ITEMS.find((r) => r.classTsid === classTsid);
  runQuickBuff({
    state: () => state,
    classTsid,
    run: () => {
      if (!starts) return;
      const at = Date.now();
      state.active[buffId] = { appliedAt: at, expiresAt: secs == null ? null : at + secs * 1000, activated: true, ...more };
    },
    clear: () => { cleared += 1; },
  });
  return cleared;
}

describe('#1867 a short buff clears a phone\'s street', () => {
  let durations;
  before(() => {
    const raw = JSON.parse(read('public/assets/content/buffs.json'));
    const rows = Array.isArray(raw) ? raw : Object.values(raw.buffs || raw);
    durations = new Map(rows.map((r) => [r.classTsid, Number(r.duration) || null]));
  });

  it('every pack item: cleared when its buff lasts 2 minutes or less, not when longer or with no clock', () => {
    let short = 0;
    for (const row of PACK_BUFF_ITEMS) {
      const secs = durations.get(row.buffId) ?? null;
      const want = secs != null && secs * 1000 <= SHORT_BUFF_MS ? 1 : 0;
      short += want;
      assert.equal(press(row.classTsid, secs), want, `${row.classTsid} (${secs} s)`);
    }
    assert.ok(short >= 15, `${short} items with a short buff`);
    assert.equal(press('spinach', durations.get('high_jumper')), 1);
    assert.equal(press('rubeweed', durations.get('rubeweed')), 0);
  });

  it('a refused press clears nothing, with the buff off or already running', () => {
    assert.equal(press('spinach', 7, { starts: false }), 0);
    const at = Date.now() - 3000;
    const state = { active: { high_jumper: { appliedAt: at, expiresAt: at + 7000, activated: true } } };
    assert.equal(buffStartedAt(state, 'spinach'), at);
    assert.equal(press('spinach', 7, { starts: false, state }), 0);
  });

  it('a drink that restarts its running buff clears again; one still to begin does not', () => {
    const at = Date.now() - 3000;
    assert.equal(press('coffee', 50, { state: { active: { caffeine_buzz: { appliedAt: at, expiresAt: at + 50_000, activated: true } } } }), 1);
    assert.equal(press('spinach', 7, { more: { activated: false } }), 0);
    assert.equal(shortBuffStarted({ active: {} }, 'plank'), false);
  });

  it('food eaten from a bag leaves the bag open; Activate, Munch, Drink and Imbibe put it away', () => {
    for (const cls of ['apple', 'birch_candy', 'pepitas']) assert.equal(clearsPackFor(cls), false, cls);
    for (const cls of ['spinach', 'gandlevery', 'coffee', 'essence_of_hairball']) assert.equal(clearsPackFor(cls), true, cls);
    assert.equal(clearsPackFor('plank'), false);
  });

  it('game.js: the Buffs window closes everywhere (#2220); a bag only on a phone; a chosen count of several leaves the bag', () => {
    const game = read('public/game.js');
    assert.match(game, /\n\s+runQuickBuff\(\{ state: \(\) => buffState, classTsid: item\.classTsid, run: use, clear: clearStreetForBuff \}\);/);
    assert.match(game, /function clearStreetForBuff\(\) \{\n\s+if \(isBuffsOpen\(\)\) closeBuffsPanel\(\);\n[^\n]*\n\s+if \(!TOUCH_PHONE\) return;/);
    assert.match(game, /clearStreetForBuff: \(\) => clearStreetForBuff\(\),/);
    assert.match(game, /if \(!TOUCH_PHONE \|\| !clearsPackFor\(classTsid\)\) return run\(\);/);
    assert.match(game, /else if \(n === 1\) quickPackBuff\(classTsid, \(\) => usePackItem\(classTsid\)\);\n\s+else usePackItem\(classTsid, n\);/);
  });
});

describe('#1879 the day\'s quoins on a phone', () => {
  it('the caption takes favor, then the quoins, and gives them back; the multiplier, favor\'s number and the clock step aside for the name', () => {
    const js = read('public/js/ui/phone-layout.js');
    assert.match(js, /const CAPTION_STATS = \['favor-stat', 'quoin-stat'\];/);
    assert.match(js, /seatStats\(true\)/);
    assert.match(js, /seatStats\(false\)/);
    const css = read('public/style.css');
    assert.match(css, /#street-nameplate > #quoin-stat \{\n\s+display: inline-flex;/);
    assert.match(css, /#street-nameplate\[data-tight\] > #quoin-stat small,/);
    assert.match(css, /#street-nameplate\[data-tight="3"\] > :is\(#dametime-clock, \.street-time-divider\) \{ display: none; \}/);
    assert.match(css, /#street-nameplate > #quoin-stat\.at-limit \{/);
    assert.match(css, /body\.nx-hide-meta #game-root #street-nameplate > #quoin-stat \{ display: none; \}/);
  });
});
