/**
 * Player report #821: a reload while visiting another player's home online landed on Hechey Track.
 * The location autosave wrote the visit's scene id (MPH_<owner>, no street) over the saved street,
 * nothing at boot claimed it, and the boot fell back to the starting street.
 *
 * - The class: inside any feature scene (engine.enterScene) the autosave keeps the scene's id with
 *   its way back (js/scene-reload.js), and a scene no feature claims goes back to the street it was
 *   entered from. Every scene id the autosave can write is listed here and checked for a way back.
 * - Another player's home (neighbours-mp-feature reloadLocation, js/neighbours-mp.js visitReloadPlan):
 *   a home street or Tower floor asks for the visit again from the street it came from (the site
 *   and the server check it as any visit; refused, you stay there); a house puts you at its front
 *   door on their home street (inc_houses.js 6-30 houses_logout, 847; tower.js 11); a house reached
 *   through a Quarter lot or an apartment door goes back to that lot or hall.
 * - Le Voyage Violet (purple-journey-feature reloadLocation): back in while the journey runs, else
 *   its end (Purpled Out, the count) on the street it was entered from.
 *
 * Online parts run with a mocked site (fetch) and realtime client. Run: node --test tests/scene-reload-821.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { sceneLocationRecord, sceneWayBack } from '../public/js/scene-reload.js?v=0ee7081b';
import { visitReloadPlan, visitSceneTsid } from '../public/js/neighbours-mp.js?v=e589b21f';
import { FEATURES } from '../public/js/features/index.js?v=25dda4b9';
import { createFeatureHost } from '../public/js/feature-host.js?v=87faaee5';
import { neighboursMpFeature } from '../public/js/features/neighbours-mp-feature.js?v=2903c5dd';
import { purpleJourneyFeature, VOYAGE_SCENE } from '../public/js/features/purple-journey-feature.js?v=932b8442';
import { neighbourSceneTsid, NEIGHBOURS } from '../public/js/neighbours.js?v=13f35acd';
import { questSceneTsid } from '../public/js/quest-instance.js?v=e483cf26';
import { sceneTsid as puzzleSceneTsid } from '../public/js/puzzle-scenes.js?v=5bb118a5';
import { SCENE_TSIDS as NEWXP_SCENES } from '../public/js/newxp.js?v=f25543e2';
import { raceSceneTsid, RACES } from '../public/js/races.js?v=ab22a079';
import { HALL_DOORS, hallSceneTsid } from '../public/js/features/bureaucratic-halls-feature.js?v=ba901ee7';
import { hallRoomTsid as hallClubTsid } from '../public/js/group-hall-social.js?v=36deb20d';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=f386afed';
import { JOURNEY_BUFF, PURPLED_OUT_BUFF } from '../public/js/purple-journey.js?v=5e078ed8';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const index = JSON.parse(read('public/assets/streets/index.json'));
const isStreet = (tsid) => Boolean(index.streets[tsid] || index.streets[String(tsid).replace(/^G/, 'L')] || index.streets[String(tsid).replace(/^L/, 'G')]);
const isPlace = (tsid) => isStreet(tsid) || /^RH_HOME_(EXT|INT)$/.test(String(tsid));
const BACK = { tsid: 'GLI32N0F1UD114O', x: 100, y: 870 };
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/**
 * Every file that enters a feature scene, and the scene ids it can make. A new enterScene caller
 * fails the first check until it is listed here with its ids (and so gets the way-back check).
 * `own`: the scene's feature restarts it on its own terms (the tutorial), not on the way back.
 */
const SCENES = {
  'public/js/features/neighbours-mp-feature.js': [visitSceneTsid(57), visitSceneTsid(57, 'interior'), visitSceneTsid(57, 'interior', 1), visitSceneTsid(57, 'tower', 2)],
  'public/js/features/vine-radio-feature.js': [visitSceneTsid(4242), visitSceneTsid(4242, 'interior')],
  'public/js/features/street-furniture-feature.js': NEIGHBOURS.map((n) => neighbourSceneTsid(n.id)),
  'public/js/features/quest-instances-feature.js': [questSceneTsid('rainbow_run'), questSceneTsid('tile_puzzle', 'two')],
  'public/js/features/puzzle-scenes-feature.js': [puzzleSceneTsid('constellation'), puzzleSceneTsid('beam_me_down')],
  'public/js/features/newxp-feature.js': Object.values(NEWXP_SCENES).map((tsid) => ({ tsid, own: true })),
  'public/js/features/purple-journey-feature.js': [VOYAGE_SCENE],
  'public/js/features/races-feature.js': Object.keys(RACES).map((id) => raceSceneTsid(id)),
  'public/js/features/bureaucratic-halls-feature.js': Object.values(HALL_DOORS).map((d) => ({ tsid: hallSceneTsid(d.tsid), street: d.street })),
  // hallsocial1203: a Group Hall's room (HALLCLUB_<job>); a reload starts at the hall's lot (reloadLocation).
  'public/js/features/group-hall-social-feature.js': ['692', '697'].map((job) => ({ tsid: hallClubTsid(job), street: HALL_STREET_JOBS[job].lot })),
};

function jsFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...jsFiles(p));
    else if (name.endsWith('.js')) out.push(p);
  }
  return out;
}

/** The enterScene({...}) calls in a file's code (comments left out), each call's object text. */
function sceneCalls(src) {
  const calls = [];
  const re = /\bengine\.enterScene\(/g;
  let m;
  while ((m = re.exec(src))) {
    const lineStart = src.lastIndexOf('\n', m.index) + 1;
    if (/^\s*(\*|\/\/)/.test(src.slice(lineStart, m.index))) continue;
    let depth = 0;
    let end = m.index + m[0].length - 1;
    for (; end < src.length; end += 1) {
      if (src[end] === '(') depth += 1;
      else if (src[end] === ')' && --depth === 0) break;
    }
    calls.push(src.slice(m.index, end + 1));
  }
  return calls;
}

describe('#821 the scene record (js/scene-reload.js)', () => {
  it('keeps the scene id with its way back', () => {
    assert.deepEqual(sceneLocationRecord({ tsid: 'MPH_7', x: 900.4, y: 870, back: BACK }), { tsid: 'MPH_7', x: 900, y: 870, back: BACK });
    assert.equal(sceneLocationRecord({ tsid: 'MPH_7', x: 900, y: 870, back: null }), null, 'no way back: the plain record');
    assert.equal(sceneLocationRecord({ tsid: 'MPH_7', x: 900, y: 870, back: { tsid: 'MPH_7', x: 0, y: 0 } }), null);
  });

  it('a saved place that is no street or home goes back the way it came; a street stays itself', () => {
    assert.deepEqual(sceneWayBack({ tsid: 'ZZ_SOME_NEW_SCENE', x: 1, y: 2, back: BACK }, { isPlace }), BACK);
    assert.equal(sceneWayBack({ tsid: BACK.tsid, x: 1, y: 2, back: { tsid: 'GA5101HF7F429V', x: 0, y: 0 } }, { isPlace }), null);
    assert.equal(sceneWayBack({ tsid: 'ZZ_SOME_NEW_SCENE', x: 1, y: 2 }, { isPlace }), null);
  });

  it('game.js: the autosave writes the scene with its way back, and the boot reads it last', () => {
    const game = read('public/game.js');
    const save = game.slice(game.indexOf('const saveResumableLocation = () => {'), game.indexOf('const maybeAutosaveLocation'));
    assert.match(save, /engine\.inScene\(\)\s*\?\s*sceneLocationRecord\(\{[^}]*back: engine\.sceneReturnTo/);
    const boot = game.slice(game.indexOf('const featureStart = legalizeReloadLocation'), game.indexOf('const savedLoc = featureStart'));
    assert.ok(boot.indexOf("features.query('reloadLocation'") < boot.indexOf('sceneWayBack('), 'a feature that owns the scene answers first');
    assert.match(game, /\.\.\.\(override\.back\?\.tsid \? \{ back: override\.back \} : \{\}\)/, 'savePlayerLocation keeps back');
  });
});

describe('#821 every scene the autosave can write has a way back', () => {
  it('the scene table names every file that enters a scene', () => {
    const found = jsFiles(join(root, 'public/js'))
      .filter((p) => sceneCalls(readFileSync(p, 'utf8')).length)
      .map((p) => relative(root, p))
      .sort();
    assert.deepEqual(found, Object.keys(SCENES).sort(), 'a new enterScene caller: add its scene ids to SCENES');
  });

  it('each scene carries its way back (returnTo), the tutorial aside (it restarts itself)', () => {
    for (const [file, ids] of Object.entries(SCENES)) {
      const own = ids.every((s) => s.own);
      const src = read(file);
      for (const call of sceneCalls(src)) {
        if (own) continue;
        // enterScene(scene): the object built before the call.
        const named = /^engine\.enterScene\((\w+)\)$/.exec(call)?.[1];
        const body = named ? src.slice(src.lastIndexOf(`const ${named} = {`, src.indexOf(call)), src.indexOf(call)) : call;
        assert.match(body, /\breturnTo\b/, `${file}: a scene with no returnTo has no way back`);
      }
    }
  });

  for (const mode of ['solo', 'multiplayer']) {
    it(`${mode}: a reload in each scene starts on a street, never silently on the starting street`, () => {
      const host = createFeatureHost(FEATURES);
      const engine = { mode, query: () => null, hasBuff: () => false, streetTsid: BACK.tsid };
      const rows = [...Object.values(SCENES).flat(), 'ZZ_SOME_NEW_SCENE'];
      for (const row of rows) {
        const { tsid, own, street } = typeof row === 'string' ? { tsid: row } : row;
        assert.ok(!isPlace(tsid), `${tsid} is a scene, not a street`);
        const saved = { tsid, x: 500, y: 600, back: BACK };
        const start = host.query('reloadLocation', saved, engine) || sceneWayBack(saved, { isPlace });
        assert.ok(start?.tsid, `${tsid}: no way back`);
        assert.ok(isStreet(start.tsid), `${tsid}: starts on ${start.tsid}, no street`);
        if (own) continue;
        assert.equal(start.tsid, street || BACK.tsid, `${tsid}: back where it was entered`);
      }
    });
  }
});

describe('#821 another player\'s home: the visit plan', () => {
  it('a home street or Tower floor where you stood; a house at its front door; through a lot or apartment, its outside', () => {
    assert.deepEqual(visitReloadPlan({ owner: 7, room: 'street', floor: 0 }, { x: 912.3 }), { owner: 7, room: 'street', floor: 0, at: 912, door: false });
    assert.deepEqual(visitReloadPlan({ owner: 7, room: 'tower', floor: 2 }, { x: 300 }), { owner: 7, room: 'tower', floor: 2, at: 300, door: false });
    assert.deepEqual(visitReloadPlan({ owner: 7, room: 'interior', floor: 1 }, { x: 300 }), { owner: 7, room: 'street', floor: 0, at: null, door: true });
    assert.equal(visitReloadPlan({ owner: 7, room: 'interior', floor: 0 }, { x: 300, through: '1105 Marylpole Mount Quarter' }), null);
    assert.deepEqual(visitReloadPlan({ owner: 7, room: 'street', floor: 0 }, { x: 40, through: '240 Gregarious Towers' }), { owner: 7, room: 'street', floor: 0, at: 40, door: false });
  });
});

const VIEW = (id, name) => ({
  owner: { id, name },
  home: { owned: true, style: 'meadow' },
  homes: { decor: { placed: [] }, cult: { items: [] } },
  key: false,
  pass: { token: 'pass.sig', expiresIn: 1800 },
  butler: { owned: false },
});

describe('#821 online: a reload during a visit asks for it again (mocked site and server)', () => {
  const saved = {};
  let engine;
  let client;
  const toasts = [];

  before(() => {
    for (const k of ['document', 'fetch', 'groddleNeighbours', 'GRODDLE_MP_BOOT', 'PIXI']) saved[k] = globalThis[k];
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      if (!String(url).startsWith('https://groddle.localhost/wp-json/')) return { status: 404, ok: false, headers: { get: () => null }, json: async () => null };
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '').replace(/\?.*$/, '');
      // Owner 8 has blocked this player since the visit: the site refuses (Neighbours.php forVisitor).
      if (path === 'homes/8') return { status: 403, ok: false, headers: { get: () => null }, json: async () => ({ code: 'blocked', message: 'You can\'t visit that home.' }) };
      const out = path === 'homes/7' ? VIEW(7, 'Ada') : path === 'homes/visitors' ? { allow: false } : { given: [], received: [] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => out };
    };
    client = { state: 'online', me: { id: 1, name: 'Bo' }, on: () => () => {}, send: () => true };
    engine = {
      mode: 'multiplayer',
      started: true,
      PIXI: fakePixi,
      entityLayer: new Display(),
      groundY: 870,
      streetTsid: BACK.tsid,
      street: { label: 'Archimedes Acres', hubName: 'Groddle Meadow' },
      player: { x: BACK.x, y: BACK.y },
      interactables: [],
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      param: () => null,
      homeContext: () => ({ inHome: false, room: 'street' }),
      transientInstance: () => false,
      setData() {},
      toast(t) { toasts.push(t); },
      pushActivity() {},
      achievement() {},
      say() {},
      save() {},
      register(t) { engine.interactables.push(t); return t; },
      enterScene(scene) {
        neighboursMpFeature.onStreetClear?.(engine);
        engine.interactables = [];
        engine.streetTsid = scene.tsid;
        engine.scene = scene;
        engine.player.x = scene.spawn.x;
      },
      async enter(tsid, opts = {}) {
        neighboursMpFeature.onStreetClear?.(engine);
        engine.interactables = [];
        engine.streetTsid = tsid;
        engine.player.x = opts.spawnX ?? 0;
        neighboursMpFeature.onStreetEnter(engine.street, engine);
      },
    };
  });

  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  /** The boot: the save restored, the saved place asked about, the player put on the answer; then the ticks. */
  async function reload(location, slice) {
    const session = globalThis.groddleNeighbours;
    if (session?.visit) await session.goBack();
    neighboursMpFeature.restore(slice, engine);
    const start = neighboursMpFeature.reloadLocation(location, engine) || sceneWayBack(location, { isPlace });
    engine.streetTsid = start?.tsid || index.default;
    engine.player.x = start?.x ?? 0;
    neighboursMpFeature.onStreetEnter(engine.street, engine);
    for (let i = 0; i < 4; i += 1) {
      neighboursMpFeature.onTick(16, Date.now(), engine);
      await wait(5);
    }
    return start;
  }

  const kept = (over = {}) => ({ visit: { owner: 7, room: 'street', floor: 0, returnTo: BACK, through: '', ...over } });

  it('on their home street: back on it, where you stood, the visit asked for again', async () => {
    const start = await reload({ tsid: 'MPH_7', x: 912, y: 870, back: BACK }, kept());
    assert.deepEqual(start, BACK, 'the boot starts on the street the visit came from');
    assert.equal(engine.streetTsid, 'MPH_7', 'then the visit again');
    assert.equal(engine.player.x, 912, 'where you stood');
    assert.deepEqual(globalThis.groddleNeighbours.visit.returnTo, BACK, 'its way back is still the street you came from');
    assert.equal(neighboursMpFeature._resumeVisit(), null);
  });

  it('the save keeps the visit (its way back) for the next reload', () => {
    const slice = neighboursMpFeature.save();
    assert.equal(slice.visit.owner, 7);
    assert.deepEqual(slice.visit.returnTo, BACK);
  });

  it('inside their house: at its front door on their home street, not inside', async () => {
    await reload({ tsid: 'MPH_7_IN1', x: 300, y: 590, back: BACK }, kept({ room: 'interior', floor: 1 }));
    assert.equal(engine.streetTsid, 'MPH_7', 'the home street, not the house');
    assert.notEqual(engine.player.x, 300);
    assert.equal(engine.scene.spawn.x, engine.player.x);
  });

  it('on a Tower floor: the visit asked for again', async () => {
    await reload({ tsid: 'MPH_7_T2', x: 300, y: 590, back: BACK }, kept({ room: 'tower', floor: 2 }));
    assert.match(engine.streetTsid, /^MPH_7_T\d$/, 'on their Tower again (the floors it has)');
  });

  it('inside a house reached through a Quarter lot: back at the lot, nothing asked', async () => {
    const lot = { tsid: 'GQRMM1100BLOCK1', x: 2210, y: 870 };
    const start = await reload({ tsid: 'MPH_7_IN', x: 300, y: 590, back: lot }, kept({ room: 'interior', returnTo: lot, through: '1105 Marylpole Mount Quarter' }));
    assert.deepEqual(start, lot);
    assert.equal(engine.streetTsid, lot.tsid);
    assert.equal(neighboursMpFeature._resumeVisit(), null);
  });

  it('refused now (they blocked you since): you stay on the street the visit came from', async () => {
    toasts.length = 0;
    const start = await reload({ tsid: 'MPH_8', x: 500, y: 870, back: BACK }, kept({ owner: 8 }));
    assert.deepEqual(start, BACK);
    assert.equal(engine.streetTsid, BACK.tsid, 'not on their street, not on the starting street');
    assert.equal(globalThis.groddleNeighbours.visit, null);
    assert.ok(toasts.some((t) => /can't visit/.test(t)), 'the site\'s refusal is told');
  });

  it('offline at first: the visit waits for the server, then goes', async () => {
    client.state = 'connecting';
    await reload({ tsid: 'MPH_7', x: 700, y: 870, back: BACK }, kept());
    assert.equal(engine.streetTsid, BACK.tsid);
    assert.equal(neighboursMpFeature._resumeVisit()?.owner, 7, 'still waiting');
    client.state = 'online';
    neighboursMpFeature.onTick(16, Date.now(), engine);
    await wait(10);
    assert.equal(engine.streetTsid, 'MPH_7');
  });

  it('a save from before the visit was kept: the location\'s own way back', async () => {
    const start = await reload({ tsid: 'MPH_7', x: 650, y: 870, back: BACK }, undefined);
    assert.deepEqual(start, BACK);
    assert.equal(engine.streetTsid, 'MPH_7');
  });
});

describe('#821 Le Voyage Violet: per its own rules', () => {
  const kept = {};
  before(() => {
    kept.document = globalThis.document;
    kept.PIXI = globalThis.PIXI;
    globalThis.PIXI = fakePixi;
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
  });
  after(() => {
    for (const [k, v] of Object.entries(kept)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  function voyageEngine(buffs) {
    const set = new Set(buffs);
    return {
      started: true,
      streetTsid: BACK.tsid,
      buffs: set,
      hasBuff: (b) => set.has(b),
      applyBuff(b) { set.add(b); },
      removeBuff(b) { set.delete(b); },
      param: () => null,
      setData() {},
      save() {},
      achievement() {},
      busy: () => false,
      homeContext: () => ({ inHome: false }),
      transientInstance: () => false,
    };
  }

  it('the journey ran out while away: on the street you came from, Purpled Out', () => {
    const engine = voyageEngine([]);
    const start = purpleJourneyFeature.reloadLocation({ tsid: VOYAGE_SCENE, x: 500, y: 600, back: BACK }, engine);
    assert.deepEqual(start, BACK);
    assert.equal(purpleJourneyFeature._reloadInto(), 'ended');
    purpleJourneyFeature.onTick(16, Date.now(), engine);
    assert.ok(engine.buffs.has(PURPLED_OUT_BUFF), 'buff on_remove: Purpled Out');
    assert.equal(purpleJourneyFeature._reloadInto(), '');
  });

  it('the journey still on: back into the room with its own time left', () => {
    const engine = voyageEngine([JOURNEY_BUFF]);
    let entered = null;
    engine.PIXI = fakePixi;
    engine.player = { x: BACK.x, y: BACK.y };
    engine.enterScene = (scene) => { entered = scene; engine.streetTsid = scene.tsid; };
    engine.stopFollowing = () => {};
    engine.closeMap = () => {};
    engine.removeBuff = () => assert.fail('the journey is not started again');
    engine.applyBuff = (b) => assert.fail(`no buff applied on the way back in (${b})`);
    const start = purpleJourneyFeature.reloadLocation({ tsid: VOYAGE_SCENE, x: 500, y: 600, back: BACK }, engine);
    assert.deepEqual(start, BACK);
    assert.equal(purpleJourneyFeature._reloadInto(), 'room');
    purpleJourneyFeature.onTick(16, Date.now(), engine);
    assert.equal(entered?.tsid, VOYAGE_SCENE, 'in the room again');
    assert.deepEqual(entered.returnTo, BACK, 'its way back is the street you came from');
  });
});
