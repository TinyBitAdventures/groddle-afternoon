/**
 * #827: /home (and /house, /tower) typed on another player's home street said "Just finish the quest
 * first! It's easy!" instead of taking you home.
 *
 * The visit is a feature scene (neighbours-mp-feature showScene -> engine.enterScene, tsid MPH_<id>),
 * so game.js engine.transientInstance() is true there, and slashPlan refused any transient place in
 * the skill quest's words. The Home panel's and the Map's Teleport home (game.js teleportHome) go home
 * from the same street (Ticket 57, homeTripSource keeps the street before the visit as the way back),
 * and Glitch refused /home only on a skill quest's street (main.js 1873-1884, inc_houses.js 900-904).
 * Now the slash commands ask Teleport home's own checks (engine.homeTripBlock), so the two can't
 * drift, and a home visit is a place they leave. The other places with their own way out (a Party
 * Space, a race, Crowns, Mayhem) still refuse, in words that don't call them a quest; a quest's
 * street or room keeps the source's line. /stuck on a visit points at the Back to Ur sign (there is
 * no Leave there).
 * Run: node --test tests/home-on-visited-street-827.test.js
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SLASH_TEXT, STUCK_TEXT, slashPlan } from '../public/js/slash-commands.js?v=b506f1e8';
import { slashCommandsFeature, runSlashCommand } from '../public/js/features/slash-commands-feature.js?v=c220ce11';
import { visitSceneTsid } from '../public/js/neighbours-mp.js?v=354a9dd8';

const root = join(import.meta.dirname, '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');

function fnSource(name) {
  const at = Math.max(game.indexOf(`\nfunction ${name}(`), game.indexOf(`\nasync function ${name}(`));
  assert.ok(at >= 0, name);
  return game.slice(at, game.indexOf('\n}\n', at) + 2);
}

/**
 * The engine as game.js has it on another player's home street: a visit scene, your own home owned
 * and away, Teleport home's checks clear (homeTripBlock null), no quest here.
 */
function visitingEngine(room = 'street', extra = {}) {
  const log = [];
  const trips = [];
  const sceneTsid = visitSceneTsid(642, room);
  const engine = {
    mode: 'multiplayer',
    log,
    trips,
    sceneTsid,
    streetTsid: sceneTsid,
    inScene: () => Boolean(engine.sceneTsid && engine.streetTsid === engine.sceneTsid),
    instanceHold: null,
    // game.js engine.transientInstance, its formula (no feature instance is running here).
    transientInstance: () => engine.inScene() || Boolean(engine.instanceHold),
    homeTripBlock: () => null,
    questInstanceHere: () => false,
    homeContext: () => ({ inHome: false, room: 'street', owned: true }),
    whoIsHere: () => ['Ur'],
    acting: () => false,
    setData: () => {},
    pushActivity: (t) => log.push(t),
    toast: () => {},
    save: () => {},
    homeTravel: async (step) => { trips.push(step); return { ok: true }; },
    ...extra,
  };
  return engine;
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const AWAY = { owned: true, inHome: false, room: 'street' };

afterEach(() => slashCommandsFeature._reset());

describe('#827: home slash commands on another player\'s home street', () => {
  for (const room of ['street', 'interior', 'tower']) {
    it(`/home from a visit (${room}) goes home, as the Home panel's Teleport home does`, async () => {
      const engine = visitingEngine(room);
      assert.equal(runSlashCommand(engine, '/home'), true);
      await flush();
      assert.ok(!engine.log.includes(SLASH_TEXT.finishQuest), `said: ${engine.log.join(' | ')}`);
      assert.deepEqual(engine.trips, ['teleport']);
    });
  }

  it('/house from a visit goes inside your own house, /tower up your own tower', async () => {
    const engine = visitingEngine();
    runSlashCommand(engine, '/house');
    await flush();
    assert.ok(!engine.log.includes(SLASH_TEXT.finishQuest), `said: ${engine.log.join(' | ')}`);
    assert.deepEqual(engine.trips, ['teleport-inside']);
    assert.deepEqual(slashPlan('/tower', { home: AWAY, towerBuilt: true, instance: true, homeVisit: true, homeTrip: null }).travel, ['teleport', 'tower']);
  });

  it('Teleport home\'s own refusal wins, a quest\'s in the source\'s words', async () => {
    const quest = visitingEngine('street', { homeTripBlock: () => ({ reason: 'quest', msg: 'Finish or leave this instance before teleporting home.' }) });
    runSlashCommand(quest, '/home');
    await flush();
    assert.ok(quest.log.includes(SLASH_TEXT.finishQuest), quest.log.join(' | '));
    assert.deepEqual(quest.trips, []);
    const tutorial = { reason: 'tutorial', msg: 'Not yet.' };
    assert.equal(slashPlan('/home', { home: AWAY, homeTrip: tutorial }).say, 'Not yet.');
    assert.equal(slashPlan('/tower', { home: AWAY, towerBuilt: true, homeTrip: { reason: 'instance', msg: 'Paradise.' } }).say, 'Paradise.');
  });

  it('the other places with their own way out still refuse, a quest\'s room as the source did', () => {
    // A Party Space, a race, Crowns, Mayhem: Austin's call, left refusing, not called a quest.
    assert.equal(slashPlan('/home', { home: AWAY, instance: true, homeTrip: null }).say, SLASH_TEXT.ownWayOut);
    assert.doesNotMatch(SLASH_TEXT.ownWayOut, /quest|—/i);
    assert.equal(slashPlan('/house', { home: AWAY, instance: true, quest: true }).say, SLASH_TEXT.finishQuest);
    assert.equal(slashPlan('/home', { home: AWAY, instance: true, questRoom: { title: 'A room' } }).say, SLASH_TEXT.finishQuest);
    // A home visit with no home of your own opens the Home panel, as before.
    assert.deepEqual(slashPlan('/home', { home: { owned: false }, instance: true, homeVisit: true }).travel, ['teleport']);
    // Dead or busy on a visit still says so.
    assert.equal(slashPlan('/home', { home: AWAY, instance: true, homeVisit: true, dead: true }).say, SLASH_TEXT.dead);
  });

  it('/stuck on a visit points at the Back to Ur sign, not a Leave that isn\'t there', () => {
    assert.equal(slashPlan('/stuck', { home: AWAY, instance: true, homeVisit: true }).say, STUCK_TEXT.homeVisit);
    assert.match(STUCK_TEXT.homeVisit, /Back to Ur/);
    assert.doesNotMatch(STUCK_TEXT.homeVisit, /Leave|—/);
    assert.equal(slashPlan('/stuck', { home: AWAY, instance: true }).say, STUCK_TEXT.leave);
  });

  it('game.js: one list of refusals for Teleport home and the slash commands; the visit is not the way back', () => {
    const block = fnSource('homeTripBlock');
    for (const fn of ['greedyStreetIsInstanced', 'legalizeIsInstanced', 'summersDayIsInstanced', 'deEmbiggenifyIsInstanced', 'rookWoodsIsInstanced', 'winterWalkIsInstanced', 'fourLetterIsInstanced', 'paradiseIsInstanced']) {
      assert.ok(block.includes(`${fn}()`), fn);
    }
    assert.match(block, /features\.query\('homeTripGate', engine\)/);
    const teleport = fnSource('teleportHome');
    assert.match(teleport, /const blocked = homeTripBlock\(\);\s*if \(blocked\) \{\s*toast\(blocked\.msg\);/);
    assert.doesNotMatch(teleport, /(?<!home)IsInstanced\(\)/, 'teleportHome keeps no list of its own');
    assert.match(teleport, /const source = homeTripSource\(\);/);
    assert.match(fnSource('homeTripSource'), /engine\.inScene\(\) \? engine\.sceneReturnTo : null/);
    assert.match(game, /homeTripBlock: \(\) => homeTripBlock\(\),/);
    assert.match(game, /if \(action === 'teleport' \|\| action === 'teleport-inside'\) return teleportHome\(/);
  });
});
