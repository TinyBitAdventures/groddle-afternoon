/**
 * I1380 (Austin 2026-12-31): Go inside on the house's row of the Home window: the trip of /house, with its
 * own checks and refusals (features/slash-commands-feature.js homeTripRun), away from home only.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { HOME_PLACE_TEXT } from '../public/js/homes.js?v=c4c316c8';
import { SLASH_TEXT, slashPlan } from '../public/js/slash-commands.js?v=9bec2ec9';

const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');

describe('I1380 Go inside in the Home window', () => {
  it('is on the house row alone, and only when you are not at home', () => {
    assert.equal(game.match(/inside: !atHome/g)?.length, 1);
    assert.ok(/id: 'home', pic: 'house',[^;]{0,400}inside: !atHome,\n/.test(game));
    assert.ok(/const inside = p\.inside \? `<span class="home-place-inside"><button type="button" data-home-action="house"/.test(game));
    assert.equal(HOME_PLACE_TEXT.goInside, 'Go inside');
  });

  it('runs /house itself, not a second trip of its own', () => {
    assert.ok(/action === 'house'\) await features\.query\('homeTripRun', '\/house', \{\}, engine\)/.test(game));
  });

  it('has the limits /house has', () => {
    const home = { owned: true, inHome: false };
    assert.deepEqual(slashPlan('/house', { home }).travel, ['teleport-inside']);
    assert.equal(slashPlan('/house', { home, dead: true }).say, SLASH_TEXT.dead);
    assert.equal(slashPlan('/house', { home, busy: true }).say, SLASH_TEXT.busy);
    assert.equal(slashPlan('/house', { home, homeTrip: { reason: 'quest', msg: 'x' } }).say, SLASH_TEXT.finishQuest);
    assert.deepEqual(slashPlan('/house', { home: { owned: true, inHome: true, room: 'interior', place: 'apartment' } }).travel, ['teleport-inside']);
  });
});
