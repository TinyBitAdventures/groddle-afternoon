/**
 * Four reports of 2026-12-22: #1729 a placed Light Switch works with one click; #1731 out of an apartment or a
 * treehouse by its own door is its hall or block (never the Ur street a shortcut left), and Up at the top of a Fen
 * exit ladder leaves by itself; #1732 (and #1738) a refused second home also says how to own another; #1736 the
 * Housing Showroom's own currants earn no badges.
 *
 * Run: node --test tests/dec22-evening-fixes-1729-1731-1732-1736.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { oneClickVerbId } from '../public/js/world-context-menu.js?v=6e0061cb';
import { ABODE_TEXT, abodeDeedHint, abodeDeedModel } from '../public/js/ui/abode-slots.js?v=ff6f7bf5';
import { ABODE_DEED_TIERS, REAL_ESTATE_DEED_1_DEF, REAL_ESTATE_DEED_2_DEF } from '../public/js/abode-deed-quests.js?v=868c8370';
import { abodeSlotSummary } from '../public/js/quarter.js?v=b53308d9';

const read = (p) => readFileSync(join(import.meta.dirname, '..', 'public', p), 'utf8');
const game = read('game.js');
const homes = read('js/features/homes-feature.js');
const fn = (src, head) => { const i = src.indexOf(head); assert.ok(i >= 0, head); return src.slice(i, src.indexOf('\n}\n', i) + 2); };

describe('#1729: a placed Light Switch', () => {
  it('flips on one click as homes-feature registers it (its item class with it)', () => {
    assert.match(homes, /classId: 'home_light_switch'/);
    assert.equal(oneClickVerbId({ classId: 'home_light_switch', state: { uid: 3, itemClass: 'furniture_light_switch' } }), 'home_switch_flip');
    assert.equal(oneClickVerbId({ classId: 'home_light_switch', state: { uid: 3 } }), 'home_switch_flip');
  });
});

describe('#1731: the way out of an apartment and a treehouse', () => {
  it('through its own door, the trip in remembers the street stood on, not the shortcut\'s Ur street', () => {
    const body = fn(game, 'function streetSpotHere() {');
    const spot = new Function('currentStreetTsid', 'currentStreet', 'player', `${body}; return streetSpotHere();`)('HALL', { label: 'Fen, floor 2', hubName: 'Fen' }, { x: 5, y: 6 });
    assert.deepEqual(spot, { tsid: 'HALL', label: 'Fen, floor 2', hubName: 'Fen', x: 5, y: 6 });
    assert.match(fn(game, 'async function teleportHome('), /if \(throughDoor && !engine\.inScene\(\) && !homeIsInstanced\(\)\) Object\.assign\(source, streetSpotHere\(\)\);\n/);
    for (const door of ['spot.label', 'TREEHOUSE_TEXT.label']) assert.ok(homes.includes(`homeTravel('teleport-inside', { door: ${door}, throughDoor: true })`), door);
  });
  it('the ladder\'s top asks only while Up is held or a tapped climb is on', () => {
    assert.match(fn(game, 'function updateLadderTopSignposts() {'), /if \(keys\.has\('ArrowUp'\)[^\n]*climb\.goalY != null\) \{\n\s+if \(features\.query\('leaveByLadderTop', climb\.wall, engine\) === true\)/);
  });
});

describe('#1732, #1738: what comes after "you\'ll need to sell"', () => {
  const hint = (bonus, have) => abodeDeedHint(abodeDeedModel(abodeSlotSummary(['apartment'], bonus), ABODE_DEED_TIERS, have));
  it('names the next deed\'s step', () => {
    assert.equal(hint(0, { level: 30, currants: 1e6 }), 'Or keep it and own another: finish the quest A Second Key.');
    assert.equal(hint(0, { completed: ['real_estate_deed_1'], level: 28, currants: 414998 }), 'Or keep it and own another: buy the A Second Key deed (25,000 currants) in Your places, under Abode slots (X, then Shift+H).');
    assert.equal(hint(0, { completed: ['real_estate_deed_1'], level: 28, currants: 10 }), ABODE_TEXT.hintBuy('A Second Key', 25000));
    assert.equal(hint(1, { completed: ['real_estate_deed_1'], level: 28, currants: 1e6 }), 'Or keep it and own another: finish the quest Master of Many Doors.');
    assert.equal(hint(3, { completed: ['real_estate_deed_1', 'real_estate_deed_2'], level: 40, currants: 0 }), '');
    assert.equal(abodeDeedHint(null), '');
  });
  it('both quests say where their deed is sold', () => {
    for (const q of [REAL_ESTATE_DEED_1_DEF, REAL_ESTATE_DEED_2_DEF]) assert.match(q.completion, /in Your places, under Abode slots \(X, then Shift\+H\)\.$/);
  });
});

describe('#1736: the Housing Showroom', () => {
  it('its currants are marked seen before any badge is counted', () => {
    const calls = [];
    const src = fn(game, 'function noteCurrantsBadges() {');
    const run = new Function('state', 'pc', 'currantsBadgeSeen', 'features', 'engine', 'announceAchievementUpdates', 'currantsAchievementUpdates', 'achieveState', `${src}; noteCurrantsBadges(); return currantsBadgeSeen;`);
    const go = (held) => run({ started: true }, { currants: 999999999 }, 0, { query: (k) => (k === 'currantsBadgesHeld' ? held : null) }, {}, (u) => calls.push(u), () => 'badges', {});
    assert.equal(go(true), 999999999);
    assert.deepEqual(calls, []);
    go(null);
    assert.deepEqual(calls, ['badges'], 'the real game still counts them');
  });
});
