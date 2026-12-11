/**
 * #1057: a click on the home street's Magic Rock while Build a Tower runs only said "Finish the
 * Tower Project" and never opened its menu. talk to is the rock's one-click verb
 * (world-context-menu.js GLITCH_ONE_CLICK, magic_rock.js 1429), and the running quest kept it
 * enabled as a reminder. In Glitch talk to was enabled only on a new player's street or with iMG
 * to hand over (items/magic_rock.js conditions 378-385), and a click on a one-click item whose verb
 * was off opened the full menu (TSFrontController.as 3755-3758). The Tower offer (a recorded remake
 * change, G231/G232) still brings talk to, so it is reachable from the menu and the click.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { getGameDayKey } from '../public/js/game-day.js?v=1d62b128';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=cf2b304f';
import { oneClickChoice } from '../public/js/world-context-menu.js?v=347092d0';
import { homesFeature } from '../public/js/features/homes-feature.js?v=3be6e480';
import '../public/js/features/home-tower-feature.js?v=a4fc02f7';

await loadContentCatalogsFromDir(new URL('../public/assets/content', import.meta.url).pathname);

const rock = { classId: 'magic_rock', state: { room: 'street' } };
const lessonsRead = { cultivate: 'cultivate_complete', changestyle: 'howto_shown', expand: 'howto_shown' };

function click(engine) {
  const choice = oneClickChoice(rock, () => homesFeature.verbsFor(rock, engine));
  if (choice.kind === 'run') homesFeature.runVerb(rock, choice.verb.id, engine);
  return choice;
}

describe('#1057 a click on the street rock during Build a Tower', () => {
  it('opens the verb menu, and the rock says nothing', () => {
    homesFeature.restore({ decor: {}, cult: {}, magicRock: lessonsRead, rockImgDay: getGameDayKey(Date.now()) });
    const said = [];
    const engine = { pc: { level: 20 }, questState: { active: { build_a_tower: { started: 1 } }, completed: [], offers: {} }, say: (w, t) => said.push(t) };
    const choice = click(engine);
    assert.equal(choice.kind, 'menu', `a click ran ${choice.verb?.id} and the rock said: ${said.join(' | ')}`);
    assert.deepEqual(said, []);
    assert.ok(!homesFeature.verbsFor(rock, engine).some((v) => v.id === 'talk_to'), 'no talk to row while the quest runs');
  });

  it('the Tower offer stays in the menu, and a click opens it', () => {
    homesFeature.restore({ decor: {}, cult: {}, magicRock: lessonsRead, rockImgDay: getGameDayKey(Date.now()) });
    const offers = [];
    const engine = { pc: { level: 20 }, questState: { active: {}, completed: [], offers: {} }, offerQuestDialogue: (d) => offers.push(d), setData() {} };
    const talk = homesFeature.verbsFor(rock, engine).find((v) => v.id === 'talk_to');
    assert.ok(talk && talk.enabled !== false, 'talk to in the menu while Build a Tower is on offer');
    assert.equal(click(engine).kind, 'run');
    assert.equal(offers.length, 1);
    assert.equal(offers[0].kicker, 'Magic Rock');
  });
});
