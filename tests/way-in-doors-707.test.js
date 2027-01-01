/**
 * Austin 2027-01-01 (mr granberry: some doors open at a click, others ask): a click goes straight in and out of a Group
 * Hall and of somebody else's home you may enter. Your own front door keeps its menu (Enter, Customize, who may come in),
 * and so does a door you would have to knock at (js/world-context-menu.js WAY_IN_DOORS).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { WAY_IN_DOORS, isOneClickDoor, oneClickChoice } from '../public/js/world-context-menu.js?v=461badc8';
import { isWayVerb } from '../public/js/action-timing.js?v=1168ef77';
import { LOT_CLASS } from '../public/js/group-hall-lot.js?v=12bd1d08';
import { doorVerbs } from '../public/js/neighbours-mp.js?v=72fc7790';

const on = (id) => ({ id, enabled: true });
const kind = (classId, verbs, state) => oneClickChoice({ classId, state }, verbs)?.kind;

describe('ways in that take one click', () => {
  it('each listed door runs its one way, by a click or Enter, and a double click never comes straight back', () => {
    for (const [cls, ids] of Object.entries(WAY_IN_DOORS)) {
      assert.ok(isOneClickDoor({ classId: cls }), cls);
      for (const id of ids) {
        assert.deepEqual(oneClickChoice({ classId: cls }, () => [on(id)]), { kind: 'run', verb: on(id) }, id);
        assert.ok(isWayVerb(id), id);
        assert.notEqual(kind(cls, [{ id, enabled: false }]), 'run', `${id} shut`);
      }
    }
  });

  it('somebody\'s front door: in with the key, a menu to knock, and a menu when it also leads to their apartment', () => {
    assert.equal(kind('mp_home_door', doorVerbs({ key: true })), 'run');
    assert.notEqual(kind('mp_home_door', doorVerbs({})), 'run');
    assert.notEqual(kind('mp_home_door', [...doorVerbs({ key: true }), on('go_apartment')]), 'run');
  });

  it('your own doors keep their menu', () => {
    assert.equal(isOneClickDoor({ classId: 'home_door' }), false);
    assert.equal(oneClickChoice({ classId: 'home_door' }, [on('enter_house')]), null);
    for (const id of ['quarter_apt_enter', 'quarter_model_enter', 'quarter_visit']) assert.notEqual(kind('quarter_lot', [on(id), on('quarter_release')]), 'run', id);
    assert.notEqual(kind('treehouse_door', [on('treehouse_enter'), on('treehouse_sell')]), 'run');
  });

  it('nothing is ever bought, and nobody\'s home street visited, at a click', () => {
    for (const id of ['quarter_claim', 'quarter_visit', 'quarter_apt_knock', 'quarter_model_knock']) assert.notEqual(kind('quarter_lot', [on(id)]), 'run', id);
    assert.notEqual(kind('treehouse_door', [on('treehouse_buy')]), 'run');
  });

  it('a Group Hall: a click on the building goes in; its signpost keeps the menu of every way', () => {
    const ways = [on('enter'), on('enter_backyard'), on('enter_library')];
    assert.deepEqual(oneClickChoice({ classId: LOT_CLASS, state: { building: 'mansion' } }, ways), { kind: 'run', verb: ways[0] });
    assert.notEqual(kind(LOT_CLASS, ways, { building: 'mansion', signpost: true }), 'run');
    assert.notEqual(kind(LOT_CLASS, [on('talk_to')], undefined), 'run', 'a lot with no hall yet');
    assert.notEqual(kind(LOT_CLASS, [{ id: 'enter', enabled: false }], { building: 'house' }), 'run');
  });
});
