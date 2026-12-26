/**
 * I403 (ours): the Map's home card has a Hall button while one of your groups has a hall you are not in:
 * straight there with one, a small window to pick from with several.
 * Run: node --test tests/map-hall-shortcut-i403.test.js
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MAP_HALL_TEXT, goMapHall, mapHallShortcut, mapHomeShortcuts, slashCommandsFeature } from '../public/js/features/slash-commands-feature.js?v=6851b603';

const hall = (job, over = {}) => ({ id: `hall:${job}`, job, name: `Group ${job}'s Group Hall`, sub: `Street ${job}`, here: false, tip: `Teleport to Group ${job}'s hall`, ...over });
function fakeEngine(halls, { owned = true } = {}) {
  const went = [];
  return {
    went,
    setData: () => {},
    homeContext: () => ({ owned, inHome: false, room: 'street' }),
    query: (hook, ...args) => {
      if (hook === 'hallPlaces') return halls;
      if (hook === 'hallPlaceGo') { went.push(args[0]); return true; }
      return null;
    },
  };
}
afterEach(() => slashCommandsFeature._reset());

describe('I403: Hall on the Map', () => {
  it('after House, and only with a hall to go to', () => {
    assert.deepEqual(mapHomeShortcuts(fakeEngine([hall('692')])).map((s) => s.label), ['House', 'Hall']);
    assert.deepEqual(mapHomeShortcuts(fakeEngine([])).map((s) => s.label), ['House']);
    assert.deepEqual(mapHomeShortcuts(fakeEngine(null)).map((s) => s.label), ['House'], 'solo');
    assert.equal(mapHallShortcut(fakeEngine([hall('692', { here: true })])), null, 'not in that hall');
    assert.deepEqual(mapHomeShortcuts(fakeEngine([hall('692')], { owned: false })).map((s) => s.label), ['Hall'], 'a hall needs no home');
  });

  it('one hall: straight there, by the hall\'s own trip', () => {
    const engine = fakeEngine([hall('692')]);
    assert.equal(mapHallShortcut(engine).tip, "Teleport to Group 692's hall");
    let asked = 0;
    assert.equal(goMapHall(engine, { pick: () => { asked += 1; } }), true);
    assert.deepEqual(engine.went, ['692']);
    assert.equal(asked, 0);
  });

  it('the hall you stand in is not counted: the other one is the one hall', () => {
    const engine = fakeEngine([hall('692', { here: true }), hall('700')]);
    slashCommandsFeature.mapHomeShortcut('/hall', engine);
    assert.deepEqual(engine.went, ['700']);
  });

  it('several: a window with each group and its street, and the one picked is the trip', () => {
    const engine = fakeEngine([hall('692'), hall('700'), hall('701')]);
    assert.equal(mapHallShortcut(engine).tip, MAP_HALL_TEXT.pickTip);
    let asked = null;
    goMapHall(engine, { pick: (o) => { asked = o; } });
    assert.deepEqual(engine.went, []);
    assert.equal(asked.title, 'Which hall?');
    assert.deepEqual(asked.items.map((i) => [i.label, i.note]), [['Group 692', 'Street 692'], ['Group 700', 'Street 700'], ['Group 701', 'Street 701']]);
    asked.onPick('700');
    assert.deepEqual(engine.went, ['700']);
  });
});
