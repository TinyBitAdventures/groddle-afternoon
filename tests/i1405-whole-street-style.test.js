// I1405: the whole street in a style, one picture, drawn only when asked for (js/ui/style-shot-window.js).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHOT_MIN_H, shotShownWidth } from '../public/js/ui/style-shot-window.js?v=84b9875e';
import { STYLE_TEXT, YARD_STYLE_TEXT } from '../public/js/home-styles.js?v=b142872e';

const homes = readFileSync(new URL('../public/js/features/homes-feature.js', import.meta.url), 'utf8');

describe('I1405: See the whole street', () => {
  it('fills the window, and scrolls sideways where it would be too low to see', () => {
    assert.equal(shotShownWidth(3000, 900, 920), 920);
    assert.equal(shotShownWidth(6000, 600, 360), SHOT_MIN_H * 10);
    assert.equal(shotShownWidth(800, 500, 800, 250), 400, 'a tall yard on a low screen shows whole');
    assert.equal(shotShownWidth(0, 0, 360), 360);
  });
  it('the words, for the street and for the yard', () => {
    assert.equal(STYLE_TEXT.whole, 'See the whole street');
    assert.equal(YARD_STYLE_TEXT.whole, 'See the whole yard');
    for (const t of [STYLE_TEXT, YARD_STYLE_TEXT]) for (const k of ['whole', 'wholeCaption', 'wholeWait', 'wholeFailed']) assert.doesNotMatch(t[k], /[—–]|\bGlitch\b|\bI\b/);
  });
  it('drawn from the button alone, after the preview, without players; picking a style still only previews', () => {
    const fn = homes.slice(homes.indexOf('function openStyleWhole('), homes.indexOf('function closeStyleDialog('));
    assert.match(fn, /await styleRedraw;\s+if \(stylePick !== pick\.key \|\| !scene\) return null;/);
    assert.match(fn, /public: true/);
    assert.match(fn, /onChange: \(\) => confirmStyle\(engine, pick\.key\)/, 'the same question and the same price as the list');
    const pick = homes.slice(homes.indexOf('function pickStyle('), homes.indexOf('function confirmStyle('));
    assert.doesNotMatch(pick, /openStyleWhole|renderHomeShot/);
    assert.match(pick, /refreshHomeScene/);
    assert.equal((homes.match(/openStyleWhole\(engine\)/g) || []).length, 2, 'its own declaration and the one button');
  });
  it('wherever the list goes away, the picture goes with it', () => {
    assert.equal((homes.match(/styles\.hidden = true/g) || []).length, 1, 'only hideStyles hides the list');
    assert.match(homes, /function hideStyles\(\) \{\s+closeStyleShot\(\);/);
  });
});
