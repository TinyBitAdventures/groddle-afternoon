/**
 * #1176: /home, /house (typed, or the Map home card's House button) in a group hall's room
 * (HALLCLUB_<job>, group-hall-social-feature showRoom -> engine.enterScene) refuse with
 * "This place has its own way out", while the Map card's Teleport home (game.js teleportHome)
 * goes home from the same room. Glitch refused /home only on a skill quest's street.
 * Run: systemd-run --user --scope -q -p MemoryMax=6G -- node --test <this file>
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const S = '../public/js';
const { SLASH_TEXT } = await import(`${S}/slash-commands.js`);
const { slashCommandsFeature, runSlashCommand, mapHomeShortcuts } = await import(`${S}/features/slash-commands-feature.js`);
const { hallRoomTsid } = await import(`${S}/group-hall-social.js`);

/** The engine as game.js has it in a hall room: a feature scene, your own home owned and away, homeTripBlock null. */
function hallRoomEngine({ leaveFree = true } = {}) {
  const log = [];
  const trips = [];
  const sceneTsid = hallRoomTsid(697);
  const engine = {
    mode: 'multiplayer', log, trips, sceneTsid,
    streetTsid: sceneTsid,
    inScene: () => engine.streetTsid === engine.sceneTsid,
    instanceHold: null,
    sceneLeaveFree: leaveFree, // the hall room enters with scene.leaveFree (group-hall-social-feature showRoom)
    sceneLeavesFree: () => engine.inScene() && engine.sceneLeaveFree === true, // game.js's formula
    transientInstance: () => engine.inScene() || Boolean(engine.instanceHold), // game.js:17334's formula
    homeTripBlock: () => null, // game.js:30063: no quest, no Paradise, no tutorial in a hall room
    questInstanceHere: () => false,
    homeContext: () => ({ inHome: false, room: 'street', owned: true }),
    whoIsHere: () => ['Ur'],
    acting: () => false,
    setData: () => {},
    pushActivity: (t) => log.push(t),
    toast: () => {},
    save: () => {},
    homeTravel: async (step) => { trips.push(step); return { ok: true }; },
  };
  return engine;
}
const flush = () => new Promise((r) => setTimeout(r, 0));
afterEach(() => slashCommandsFeature._reset());

describe('#1176: going home from a group hall room', () => {
  assert.equal(hallRoomTsid(697), 'HALLCLUB_697');
  for (const cmd of ['/home', '/house']) {
    it(`${cmd} goes home, as the Map card's Teleport home does`, async () => {
      const engine = hallRoomEngine();
      assert.equal(runSlashCommand(engine, cmd), true);
      await flush();
      assert.ok(!engine.log.includes(SLASH_TEXT.ownWayOut), `said: ${engine.log.join(' | ')}`);
      assert.deepEqual(engine.trips, [cmd === '/house' ? 'teleport-inside' : 'teleport']);
    });
  }
  it("the Map home card's House button goes home", async () => {
    const engine = hallRoomEngine();
    const shown = mapHomeShortcuts(engine).map((s) => s.command);
    assert.ok(shown.includes('/house'), `card shows ${shown}`);
    slashCommandsFeature.mapHomeShortcut('/house', engine);
    await flush();
    assert.deepEqual(engine.trips, ['teleport-inside'], `said: ${engine.log.join(' | ')}`);
  });
  it('a scene that holds you (a quest room, a race) still refuses: only rooms marked leaveFree are left', async () => {
    const engine = hallRoomEngine({ leaveFree: false });
    assert.equal(runSlashCommand(engine, '/home'), true);
    await flush();
    assert.ok(engine.log.includes(SLASH_TEXT.ownWayOut), `said: ${engine.log.join(' | ')}`);
    assert.deepEqual(engine.trips, []);
  });

  it('lane hallobby: the hall room leads back to the hall\'s lot (the way in), so a trip home remembers a public street', () => {
    const feature = readFileSync(new URL('../public/js/features/group-hall-social-feature.js', import.meta.url), 'utf8');
    assert.match(feature, /returnTo: \{ tsid: hall\.lot, x: hall\.lotOut\.x, y: hall\.lotOut\.y \},/);
  });

  it('the hall room and the Bureaucratic Hall enter as rooms you may leave; the engine keeps it per scene', () => {
    const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
    for (const f of ['js/features/group-hall-social-feature.js', 'js/features/bureaucratic-halls-feature.js']) assert.match(src(f), /enterScene\(\{[^]*?leaveFree: true,[^]*?\}\);/, f);
    const game = src('game.js');
    assert.match(game, /engine\.sceneLeaveFree = scene\.leaveFree === true;/);
    assert.match(game, /sceneLeavesFree\(\) \{\n\s*return engine\.inScene\(\) && engine\.sceneLeaveFree === true;/);
    assert.match(src('js/features/teleportation-feature.js'), /const noExit = [^\n]*engine\.sceneLeavesFree\?\.\(\) !== true;/);
  });
});

describe('#1176: the hall room and its bar stay behind when you go home', async () => {
  const { hallPlaceLeft } = await import(`${S}/features/group-hall-social-feature.js`);
  const ROOM = hallRoomTsid(697);
  it('a home scene after the hall room clears the room', () => {
    for (const home of ['LHOMESTREET_X', 'GHOUSE_INSIDE', '']) assert.equal(hallPlaceLeft({ roomJob: '697', barShown: true, tsid: home }), true, home);
  });
  it('the hall room itself keeps it', () => {
    assert.equal(hallPlaceLeft({ roomJob: '697', barShown: true, tsid: ROOM }), false);
  });
  it('a bar left up away from every hall place goes', () => {
    assert.equal(hallPlaceLeft({ roomJob: null, barShown: true, tsid: 'LHOMESTREET_X' }), true);
    assert.equal(hallPlaceLeft({ roomJob: null, barShown: false, tsid: 'LHOMESTREET_X' }), false);
  });
  it('the feature checks it every tick, online (a home announces no onStreetEnter)', () => {
    const src = readFileSync(new URL('../public/js/features/group-hall-social-feature.js', import.meta.url), 'utf8');
    const tick = src.slice(src.indexOf('  onTick(dtMs, now, engine) {'), src.indexOf('  verbsFor(target, engine) {'));
    assert.match(tick, /bind\(engine\);\n\s+if \(hallPlaceLeft\(/);
  });
});
