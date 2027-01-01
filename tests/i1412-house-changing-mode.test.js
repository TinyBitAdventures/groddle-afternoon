// I1412: you step out of sight while you change your house, a banner names the mode, and every way out brings you back.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HOUSE_PICKER_TEXT } from '../public/js/ui/house-picker.js?v=4faec9f6';

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
const homes = read('js/features/homes-feature.js');
const picker = read('js/ui/house-picker.js');

describe('I1412: House Changing Mode', () => {
  it('the banner says what it is and how to leave', () => {
    assert.equal(HOUSE_PICKER_TEXT.modeHint, 'Press Esc to exit');
    assert.equal(HOUSE_PICKER_TEXT.modeExit, 'Leave House Changing Mode');
    assert.doesNotMatch(Object.values(HOUSE_PICKER_TEXT).filter((v) => typeof v === 'string').join(' '), /[—–]|\bGlitch\b/);
  });
  it('shown with the window and put away in its one close', () => {
    const close = picker.slice(picker.indexOf('export function closeHousePicker('));
    assert.match(close.slice(0, close.indexOf('\n}\n')), /banner\.hidden = true/);
  });
  it('opening and closing both go through syncHouseMode, and a tick catches any other way out', () => {
    assert.equal((homes.match(/syncHouseMode\(engine\);/g) || []).length, 2);
    const tick = homes.slice(homes.indexOf('\n  onTick(dtMs, now, engine) {'));
    const net = tick.indexOf('if (hidAvatar && !avatarAway()) setAvatarHidden(engine, false);');
    assert.ok(net > 0 && net < tick.indexOf('if (!scene) return;'), 'before the no-scene return: a street change too');
  });
});
