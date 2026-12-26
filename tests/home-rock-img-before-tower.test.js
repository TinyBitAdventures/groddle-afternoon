/**
 * #1264: on the home street the Magic Rock's bubble says it has iMG, but every click opened the
 * Build a Tower offer and closing it records nothing, so the next click offered it again and the
 * day's iMG never came. Glitch handed players the iMG (magic_rock.js 427-446); its quest branch
 * ahead of it (418-422) ran for gods only. Now: the iMG first, the Tower offer on a later click.
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';

const spike = join(import.meta.dirname, '..');
const { loadContentCatalogsFromDir } = await import('../public/js/content-catalogs.js?v=a2436346');
await loadContentCatalogsFromDir(join(spike, 'public/assets/content'));
const { homesFeature } = await import('../public/js/features/homes-feature.js?v=b757a89c');

it('#1264: a click on the street rock with iMG waiting hands it over; the next click offers Build a Tower', () => {
  homesFeature.restore({ decor: {}, cult: {}, magicRock: { cultivate: 'cultivate_complete', changestyle: 'howto_shown', expand: 'howto_shown' } });
  const street = { classId: 'magic_rock', state: { room: 'street' } };
  const offers = [];
  const pc = { level: 47, imagination: 0, xp: 0 };
  const engine = {
    pc,
    questState: { active: {}, completed: [], offers: {} },
    learnedSkills: new Set(), unlockedAchievements: new Set(), inv: [],
    offerQuestDialogue: (card) => offers.push(card.title), // the player closes it (X): no onAccept
    scriptedDialogue: () => {},
    achievement: () => {}, setData: () => {}, say: () => null, pushActivity: () => {},
    homeContext: () => ({ inHome: false }),
  };
  homesFeature.runVerb(street, 'talk_to', engine);
  assert.ok(pc.imagination > 0, 'the first click hands over the iMG');
  assert.deepEqual(offers, [], 'no Tower offer while iMG waits');
  const got = pc.imagination;
  homesFeature.runVerb(street, 'talk_to', engine);
  assert.deepEqual(offers, ['Build a Tower'], 'with no iMG waiting the rock offers the Tower');
  assert.equal(pc.imagination, got, 'iMG once a game day');
});
