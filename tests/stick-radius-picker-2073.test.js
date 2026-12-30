/**
 * #2073 (Yen, 2026-12-29): "a lot more intuitive for the pig/chicken/butterfly sticks to use a bubble chat to change
 * their radius. Currently I have to keep tweak and press the stick itself". Glitch's change_radius was a conversation on
 * the stick with five choices (items/magic_*_stick.js verbs.change_radius, onConversation); the remake stepped one size
 * a press. Now the stick asks in the game's own talk bubble (questRoomConverse size 'bubble'), the size it has now
 * marked, the same five values as ever (js/stick-radius.js).
 * Run: node --test tests/stick-radius-picker-2073.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STICK_DISTANCE, STICK_RADIUS_CHOICES } from '../public/js/animal-husbandry.js?v=ef359583';
import { STICK_RADIUS_TEXT, pickStickRadius, stickRadiusAskText, stickRadiusChoices, stickRadiusSubtitle } from '../public/js/stick-radius.js?v=6a20e417';

const GSJS = join(import.meta.dirname, '../../glitch-GameServerJS/items');
const FEATURE = readFileSync(join(import.meta.dirname, '../public/js/features/animal-husbandry-feature.js'), 'utf8');

describe("#2073 Glitch's five sizes", () => {
  it('each stick asked "How wide should I let the animals roam?" with Very wide 300 to Very Tight 50', () => {
    for (const file of ['magic_pig_stick.js', 'magic_chicken_stick.js', 'magic_butterfly_stick.js']) {
      const src = readFileSync(join(GSJS, file), 'utf8');
      assert.ok(src.includes(`txt: "${STICK_RADIUS_TEXT.ask}"`), file);
      const list = [...src.matchAll(/\{txt:"([^"]+)", value:"?(\d+)"?\}/g)].map((m) => ({ label: m[1], value: Number(m[2]) }));
      assert.deepEqual(list, STICK_RADIUS_CHOICES.map((c) => ({ ...c })), file);
      assert.match(src, /this\.conversation_start\(pc, conversation\[0\]\.txt, conversation\[0\]\.choices/, file);
    }
  });
});

describe('#2073 the bubble', () => {
  it('the five in order, the one it has now marked, then Never mind as the way out', () => {
    const list = stickRadiusChoices({ distance: 150 });
    assert.deepEqual(list.map((c) => c.label), ['Very wide', 'Kinda wide', 'Medium', 'Tight', 'Very Tight', 'Never mind']);
    assert.deepEqual(list.filter((c) => c.current).map((c) => [c.label, c.hint]), [['Medium', STICK_RADIUS_TEXT.now]]);
    assert.equal(list.filter((c) => c.hint).length, 1);
    assert.deepEqual(list.at(-1), { label: 'Never mind', value: 'cancel', cancel: true });
    assert.equal(stickRadiusAskText({ distance: 150 }), STICK_RADIUS_TEXT.ask);
  });

  it('a new stick (250, none of the five) says where it sits, with nothing marked', () => {
    assert.equal(STICK_DISTANCE, 250);
    for (const row of [{}, { distance: 250 }, { distance: 'x' }]) {
      assert.equal(stickRadiusChoices(row).some((c) => c.current), false);
      assert.equal(stickRadiusAskText(row), `${STICK_RADIUS_TEXT.ask}\n${STICK_RADIUS_TEXT.between('Very wide', 'Kinda wide')}`);
    }
    assert.match(stickRadiusAskText({ distance: 400 }), /a little wider than Very wide/);
    assert.match(stickRadiusAskText({ distance: 20 }), /a little tighter than Very Tight/);
  });

  it('only the five set anything: same limits as before (50 to 300)', () => {
    assert.deepEqual(['300', 200, '150', 100, 50].map((v) => pickStickRadius(v)?.value), [300, 200, 150, 100, 50]);
    for (const v of ['cancel', null, undefined, '', 'ok', true, 0, 99999, -50, '250', 250]) assert.equal(pickStickRadius(v), null, String(v));
  });

  it('the stick names its size in words, Piggies and Butterflies spelled right', () => {
    assert.equal(stickRadiusSubtitle({ classTsid: 'magic_pig_stick', distance: 300 }), 'Piggies roam: Very wide');
    assert.equal(stickRadiusSubtitle({ classTsid: 'magic_butterfly_stick', distance: 50 }), 'Butterflies roam: Very Tight');
    assert.equal(stickRadiusSubtitle({ classTsid: 'magic_chicken_stick' }), 'Chickens roam: as it came');
  });

  it('player words: no dashes', () => {
    const all = JSON.stringify([stickRadiusChoices({ distance: 100 }), stickRadiusAskText({}), STICK_RADIUS_TEXT.under('Very Tight'), STICK_RADIUS_TEXT.over('Very wide')]);
    assert.doesNotMatch(all, /[–—]/);
  });
});

describe('#2073 wired in the game', () => {
  it('change radius opens the talk bubble beside the stick, no more stepping a size each press', () => {
    assert.match(FEATURE, /verb === 'change_radius'\) askStickRadius\(engine, entity\)/);
    const fn = FEATURE.slice(FEATURE.indexOf('function askStickRadius('), FEATURE.indexOf('function stickFor('));
    assert.match(fn, /questRoomConverse\(engine, \{/);
    assert.match(fn, /size: 'bubble',\s*look: 'plain',\s*speaker: entity\.target/);
    assert.match(fn, /pickStickRadius\(value\)/);
    // A stick picked up while the bubble was open changes nothing.
    assert.match(fn, /if \(!next \|\| !placed\.includes\(entity\)\) return;/);
    assert.doesNotMatch(FEATURE, /STICK_RADIUS_CHOICES\[\(i \+ 1/);
  });

  it('still the owner\'s alone, with the Herdkeeping card, as Glitch (conditions: imagination_has_upgrade)', () => {
    assert.match(FEATURE, /imaginationUpgrades \|\| \[\]\)\.includes\(def\.upgrade\)\) \{\s*out\.unshift\(\{ id: 'change_radius'/);
  });

  it('highlights the size it has now, not the first one (ChoicesDialog default_choice_index)', () => {
    const qi = readFileSync(new URL('../public/js/features/quest-instances-feature.js', import.meta.url), 'utf8');
    assert.match(qi, /const primaryAt = Math\.max\(0, opts\.findIndex\(\(o\) => o\.current\)\);/);
    assert.match(qi, /class: i === primaryAt \? 'btn-glitch-primary'/);
  });
});
