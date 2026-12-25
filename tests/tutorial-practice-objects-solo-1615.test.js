/**
 * #1615: online, a new player found every tree on Light Green Thumb's practice street locked
 * ("I'm thirsty!" / "Please pet me." and no verb). Its three trees were the realtime server's shared
 * street trees (data/objects.json GUVCT29PSU53G9V), whose pet and water last the game day
 * (trees.go), so the first newcomer of the day used them up for everyone after, and the street's
 * step gating (js/newxp.js lgtTrantVerbRefusal) then refused the rest. Animal Kinship's practice
 * street (GHFRK14DDU53RQQ) shared its one Chicken the same way. Glitch ran each practice street as
 * a private instance and reset its events for every player (skillquest_lgt_v2.js reset 102-110,
 * skillquest_ak.js reset 99-100).
 *
 * Now tools/build-realtime-objects.mjs leaves the practice streets out (js/newxp.js FIRST_SKILLS
 * and js/practice-streets.js), the server answers "none" there (objects.go handleSync), and the
 * page keeps its own trees and Chicken, gated from its own state.
 * Run: node --test tests/tutorial-practice-objects-solo-1615.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PRACTICE_STREET_TSIDS, plannedStreet, setCreatureEcology, sharedObjectsStreet, streetObjectLayout } from '../tools/build-realtime-objects.mjs';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs';
import { FIRST_SKILLS, GENTLE_ISLAND, LGT_PRACTICE_TSID } from '../public/js/newxp.js?v=9a7156c8';
import { EZ_COOKIN_TSID, SOIL_TSID } from '../public/js/practice-streets.js?v=35465121';
import { STREET_INDEX, applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../public/js/street-loader.js?v=d2ec8002';
import { setStreetEcologyCatalog } from '../public/js/street-ecology.js?v=c5988860';
import { createTrantState } from '../public/js/trants.js?v=b9577da7';
import { getVerbsFor } from '../public/content.js?v=74ce319e';
import { newxpFeature } from '../public/js/features/newxp-feature.js?v=c1316607';
import { streetObjectsFeature } from '../public/js/features/street-objects-feature.js?fresh=t1615';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const AK_PRACTICE_TSID = 'GHFRK14DDU53RQQ';

describe('#1615 the builder leaves the practice streets out', () => {
  it('lists every practice street the tutorial and the skill quests name', () => {
    const want = [...new Set([...FIRST_SKILLS.map((s) => s.street), EZ_COOKIN_TSID, SOIL_TSID])].sort();
    assert.deepEqual([...PRACTICE_STREET_TSIDS], want);
    for (const tsid of [LGT_PRACTICE_TSID, AK_PRACTICE_TSID, EZ_COOKIN_TSID, SOIL_TSID]) {
      assert.ok(PRACTICE_STREET_TSIDS.includes(tsid), tsid);
      assert.equal(sharedObjectsStreet(tsid), false, tsid);
    }
  });

  it('still shares an ordinary street, Gentle Island included', () => {
    applyStreetIndex(JSON.parse(read('public/assets/streets/index.json')));
    assert.equal(sharedObjectsStreet(STREET_INDEX.default), true);
    assert.equal(sharedObjectsStreet(GENTLE_ISLAND.surveyors_stroll), true);
  });

  it('the streets have trees and a Chicken to lay out, so leaving them out is what keeps them per player', async () => {
    setZoneStreetsShown(false);
    applyStreetIndex(JSON.parse(read('public/assets/streets/index.json')));
    const ecology = JSON.parse(read('public/assets/content/street-ecology.json'));
    setStreetEcologyCatalog(ecology);
    setCreatureEcology(ecology);
    const lay = async (tsid) => streetObjectLayout(plannedStreet(await loadStreetDataFromFs(tsid, join(root, 'public/assets/streets'))));
    assert.deepEqual((await lay(LGT_PRACTICE_TSID)).trees.map((t) => t[1]).sort(), ['trant_bean', 'trant_bubble', 'trant_fruit']);
    assert.equal((await lay(AK_PRACTICE_TSID)).chickens.length, 1);
  });

  it('the server\'s data file has none of them (and still has the island\'s trees)', { skip: skipWithoutServer }, () => {
    const file = serverPath('data', 'objects.json');
    if (!existsSync(file)) return;
    const { streets } = JSON.parse(readFileSync(file, 'utf8'));
    for (const tsid of PRACTICE_STREET_TSIDS) assert.equal(streets[tsid], undefined, `${tsid} is shared: node tools/build-realtime-objects.mjs`);
    assert.ok(streets[GENTLE_ISLAND.surveyors_stroll]?.trees?.length);
  });
});

/** A realtime client stand-in on a practice street, with its three trees and a Chicken. */
function practiceRig(tsid) {
  const sent = [];
  const listeners = new Map();
  const client = {
    state: 'online',
    wanted: tsid,
    street: tsid,
    reconnecting: false,
    me: { id: 7 },
    probe() { return true; },
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
      return () => {};
    },
    send(kind, payload = {}) {
      sent.push({ t: kind, ...payload });
      return true;
    },
    emit(type, detail) {
      for (const fn of listeners.get(type) || []) fn(detail);
    },
  };
  const trees = ['trant_fruit', 'trant_bean', 'trant_bubble'].map((classId, i) => {
    const state = createTrantState(classId, { maturity: 10, health: 7 });
    return { classId, label: classId, state, treeIndex: i };
  });
  const chickenT = { classId: 'npc_chicken', classIndex: 0, label: 'Chicken', state: {} };
  const engine = {
    mode: 'multiplayer',
    started: true,
    streetTsid: tsid,
    inv: { watering_can: 1 },
    pc: { energy: 75, mood: 93, level: 1, imaginationUpgrades: [] },
    learnedSkills: ['light_green_thumb_1', 'animalkinship_1'],
    toolState: null,
    interactables: [...trees, chickenT],
    data: {},
    toasts: [],
    activeBuffIds: () => [],
    setData(k, v) { this.data[k] = String(v); },
    toast(line) { this.toasts.push(line); },
    pushActivity() {},
    playSound() {},
    say() {},
    refreshVerbMenu() {},
    query(hook) { return hook === 'realtimeClient' ? client : null; },
    executeVerb() {},
  };
  streetObjectsFeature._reset();
  streetObjectsFeature.onTick(16, 0, engine);
  client.emit('roster', { street: tsid, players: [] });
  // objects.go handleSync for a street it does not list.
  client.emit('msg:objs', { t: 'objs', street: tsid, snap: true, none: true, objs: [] });
  streetObjectsFeature.onTick(16, 0, engine);
  return { engine, client, sent, trees, chickenT };
}

const byClass = (r, cls) => r.trees.find((t) => t.classId === cls);
const menu = (r, t) => {
  const learned = r.engine.learnedSkills;
  const ctx = { pc: r.engine.pc, inv: r.engine.inv, tools: null, skills: { learned }, learned, imaginationUpgrades: [], achievements: [], streetTsid: r.engine.streetTsid, ownsPlace: false };
  const verbs = getVerbsFor(t, ctx);
  return newxpFeature.decorateVerbs(t, verbs, r.engine) || verbs;
};
const open = (verbs) => verbs.filter((v) => v.enabled !== false && v.id !== 'talk_to').map((v) => v.id);

describe('#1615 online, the practice street\'s trees and Chicken are the page\'s own', () => {
  it('a tree\'s pet and water run on the page, never waiting on the server', () => {
    const r = practiceRig(LGT_PRACTICE_TSID);
    assert.equal(r.engine.data.streetObjects, `${LGT_PRACTICE_TSID}:none`);
    for (const t of r.trees) {
      for (const verb of ['water', 'pet']) {
        assert.equal(streetObjectsFeature.verbRefusedNow?.(t, verb, r.engine) ?? null, null, `${t.classId} ${verb}`);
        assert.equal(streetObjectsFeature.runVerbOverride(t, verb, r.engine), null, `${t.classId} ${verb} is local`);
      }
    }
    assert.equal(r.sent.filter((m) => m.t === 'obj_act').length, 0);
    assert.deepEqual(r.engine.toasts, []);
  });

  it('the step gating reads the page\'s own trees: a new player can water the Fruit Tree and pet the Bean Tree', () => {
    const r = practiceRig(LGT_PRACTICE_TSID);
    assert.ok(open(menu(r, byClass(r, 'trant_fruit'))).includes('water'));
    assert.ok(open(menu(r, byClass(r, 'trant_bean'))).includes('pet'));
    assert.equal(menu(r, byClass(r, 'trant_fruit')).find((v) => v.id === 'pet')?.reason, 'Water it first.');
    assert.equal(menu(r, byClass(r, 'trant_bean')).find((v) => v.id === 'water')?.reason, 'Pet it first.');
    // Watered here (the local verb's own flag), the Fruit Tree's other verbs open, for this player only.
    byClass(r, 'trant_fruit').state.watered = true;
    assert.ok(open(menu(r, byClass(r, 'trant_fruit'))).includes('pet'));
    streetObjectsFeature.onTick(16, 0, r.engine);
    assert.equal(byClass(r, 'trant_fruit').state.watered, true, 'no server copy freshens it back');
  });

  it('the Animal Kinship practice Chicken is squeezed on the page', () => {
    const r = practiceRig(AK_PRACTICE_TSID);
    assert.equal(streetObjectsFeature.runVerbOverride(r.chickenT, 'squeeze', r.engine), null);
    assert.equal(r.sent.filter((m) => m.t === 'obj_act').length, 0);
  });
});
