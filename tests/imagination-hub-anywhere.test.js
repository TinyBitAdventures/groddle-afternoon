/**
 * HUBX (lane hubx1202, root R60/R15): X and the top bar's Imagination button open the Modern hub
 * anywhere you can stand, as Glitch's ImgMenuView did: another player's home street and Tower floor
 * (a visit is a scene: features/neighbours-mp-feature.js engine.enterScene), your own home, a rebuilt
 * room, a quest instance. Before, the hub's canOpen asked engine.busy(), which counts every scene and
 * instance as busy, so on a visit X did nothing and said nothing (a v0.90.0 report from a visited
 * Tower's floor 5). It still stays shut over Decorate and Cultivate, a screen, a verb menu and a
 * conversation, and each no is a notice.
 * Run: node --test tests/imagination-hub-anywhere.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HUB_REFUSAL_LINES, hubRefusal } from '../public/js/ui/imagination-hub.js?v=85d41288';
import { visitSceneTsid } from '../public/js/neighbours-mp.js?v=7b6a37f9';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, 'public', p), 'utf8');
const game = read('game.js');

/** game.js's own imaginationHubRefusal, run against a stub of the game's state. */
function gameRefusal() {
  const start = game.indexOf('function imaginationHubRefusal(');
  assert.ok(start > 0, 'game.js has imaginationHubRefusal');
  const end = game.indexOf('\n}\n', start);
  const src = game.slice(start, end + 2);
  const names = ['document', 'hubRefusal', 'state', 'isScreenViewOpen', 'streetMove', 'features', 'engine', 'isQuestDialogueOpen', 'isVogOpen', 'menuTarget', 'currentAction', 'panelMakesBusy', 'isScreenFxBlocking'];
  return (env) => {
    const fn = new Function(...names, `${src}\nreturn imaginationHubRefusal;`)(...names.map((n) => env[n]));
    return fn;
  };
}

/** A visit: someone else's place drawn as a scene, which engine.busy() always called busy. */
function visitEnv({ room = 'street', floor = 0, editMode = null, menu = null, dialogue = false, action = null, panel = false, screen = false, tutorial = false, moving = false } = {}) {
  const sceneTsid = visitSceneTsid(54, room, floor);
  const engine = {
    sceneTsid,
    inScene: () => true,
    // What the old gate asked: true in every scene and instance.
    busy: () => true,
    transientInstance: () => true,
  };
  return {
    document: {
      getElementById: () => null,
      body: { classList: { contains: (c) => tutorial && c === 'nx-hide-actions' } },
    },
    hubRefusal,
    state: { started: true },
    isScreenViewOpen: () => screen,
    streetMove: { moving: () => moving },
    features: { query: (name) => (name === 'homeEditMode' ? editMode : null) },
    engine,
    isQuestDialogueOpen: () => dialogue,
    isVogOpen: () => false,
    menuTarget: menu,
    currentAction: action,
    panelMakesBusy: () => panel,
    isScreenFxBlocking: () => false,
  };
}

describe('X opens the Imagination hub on a visit', () => {
  const build = gameRefusal();

  it('on a visited Tower floor (the report: floor 5 of another player\'s Tower)', () => {
    const env = visitEnv({ room: 'tower', floor: 5 });
    assert.match(env.engine.sceneTsid, /^MPH_54_T/);
    assert.equal(build(env)(), null);
  });

  it('on another player\'s home street (their yard)', () => {
    const env = visitEnv({ room: 'street' });
    assert.equal(env.engine.sceneTsid, 'MPH_54');
    assert.equal(build(env)(), null);
  });

  it('in their house and their apartment too', () => {
    assert.equal(build(visitEnv({ room: 'interior', floor: 1 }))(), null);
    assert.equal(build(visitEnv({ room: 'apartment' }))(), null);
  });

  it('stays shut over Decorate, a verb menu or a conversation there, and says why', () => {
    assert.deepEqual(build(visitEnv({ editMode: 'decorate' }))(), { id: 'decorate', line: HUB_REFUSAL_LINES.decorate });
    assert.deepEqual(build(visitEnv({ room: 'tower', menu: { label: 'Elevator' } }))(), { id: 'menu', line: HUB_REFUSAL_LINES.menu });
    assert.deepEqual(build(visitEnv({ dialogue: true }))(), { id: 'dialogue', line: HUB_REFUSAL_LINES.dialogue });
    assert.deepEqual(build(visitEnv({ screen: true }))(), { id: 'screen', line: '' });
  });

  it('the hub asks this gate, not engine.busy(), and shows its line as a notice', () => {
    assert.doesNotMatch(game, /canOpen: \(\) => state\.started && !engine\.busy/);
    assert.match(game, /refusal: \(\) => imaginationHubRefusal\(\),\n\s+onRefused: \(line\) => toast\(line, 2600\),/);
    const fn = game.slice(game.indexOf('function imaginationHubRefusal('), game.indexOf('\n}\n', game.indexOf('function imaginationHubRefusal(')));
    for (const where of ['engine.busy', 'inScene', 'anyTransientInstance', 'homeIsInstanced', 'instanceHold']) assert.ok(!fn.includes(where), `the gate does not ask ${where}`);
  });

  it('Classic\'s clouds ask the same gate (verbs and open windows keep Classic\'s old answer)', () => {
    const classic = read('js/classic/classic-hub.js');
    assert.match(classic, /const no = engine\?\.imaginationHubRefusal\?\.\(\{ classic: true \}\);\n\s+if \(no\) \{\n\s+if \(no\.line\) engine\?\.toast\?\.\(no\.line, 2600\);/);
    const env = visitEnv({ room: 'tower', action: { verb: 'harvest' }, panel: true });
    assert.equal(build(env)({ classic: true }), null);
    assert.equal(build(env)().id, 'action');
  });
});

describe('hubRefusal (pure)', () => {
  it('has no word about where you are: only what is in the way', () => {
    assert.equal(hubRefusal({ started: true }), null);
    assert.deepEqual(hubRefusal({ started: false }), { id: 'start', line: '' });
    assert.equal(hubRefusal({ tutorial: true }).line, 'The Imagination menu opens after the tutorial.');
    assert.equal(hubRefusal({ moving: true }).line, 'Wait until you arrive.');
    assert.equal(hubRefusal({ edit: 'cultivate' }).line, 'Finish cultivating first.');
    assert.equal(hubRefusal({ edit: 'chassis' }).id, 'edit');
    assert.equal(hubRefusal({ panel: true }).line, 'Close the open window first.');
  });

  it('every line is short plain words, no em dash', () => {
    for (const line of Object.values(HUB_REFUSAL_LINES)) {
      assert.ok(line.length <= 60, line);
      assert.doesNotMatch(line, /—/);
    }
  });
});
