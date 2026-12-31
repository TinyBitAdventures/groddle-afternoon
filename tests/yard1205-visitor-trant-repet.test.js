/**
 * Live v0.93.0 (Austin, no ticket): visiting another player's home street, Pet and Water on their
 * trees worked endlessly: "You pet a Spice Plant +5 iMG", then "I don't want to be petted!", then
 * Pet worked again, over and over.
 *
 * Cause: with the owner not online since the game day turned, the site's yard view (HomeYard
 * plotNow) clears the stored tree's old marks and lays the visitor's waiting pet on today's, so it
 * reads petted; the visitor's copy (visitorTreeState) saw the stored tree's old day turn (resetAt)
 * and cleared the marks again, so Pet was offered again. Each time the verb ran on the copy and
 * paid, the site refused, R31 took back the energy, mood and iMG, but the quest and achievement
 * counters (trees_petted, trants_petted:<class>) stayed. Siblings: a Wood Tree copy dropped my own
 * 5-minute clocks on every read, and another visitor's act on a tree wiped my marks on my copy.
 *
 * Glitch: include/trants.js 28 performPetting `if (this.pettings) return false;` (117 the same for
 * watering) ran on the server, which refused before anything was paid; wood_tree.js canPet /
 * canWater 614-640 keep each player's own 5-minute clock (pet_intervals[pc]).
 *
 * Now the copy keeps the site's word (it clears marks only when the game day turned since the read),
 * a Wood Tree copy carries my own clocks from the site (mine "petat:" / "waterat:"), another visitor's
 * act lands on my copy's own day, and every tree, animal and Patch verb on a visit asks the site
 * first and runs (and pays, and counts) only on its yes.
 *
 * Run: node --test tests/yard1205-visitor-trant-repet.test.js
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';

import { applyYardAct, gameDayStart, normalizeYardView, turnVisitorTreeDay, visitorTreeState } from '../public/js/yard-verbs-mp.js?v=0e638a38';
import { GAME_DAY_MS } from '../public/js/game-day.js?v=fbd5cf0d';
import { quoteTrantCare } from '../public/js/trant-care.js?v=e1fe2fe3';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;
const now = gameDayStart(Date.now()) + GAME_DAY_MS / 2;
const MIN = 60_000;

function php(body) {
  const code = `foreach (["HomePool", "HomeYard"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\HomeYard as Y; ${body}`;
  return JSON.parse(execFileSync(PHP, ['-r', code]).toString());
}

/** The owner's Spice Plant, its last day turn on an earlier game day (the owner offline since). */
function staleSpice() {
  return {
    stage: 'tree',
    tree: {
      classId: 'trant_spice',
      grownAt: now - 3 * GAME_DAY_MS,
      resetAt: gameDayStart(now) - GAME_DAY_MS + MIN,
      state: { classTsid: 'trant_spice', maturity: 10, health: 7, fruitCount: 192, fruitCapacity: 200, harvestsToday: 0, petted: false, watered: false },
    },
  };
}

describe('the visitor\'s copy keeps the site\'s word on a trant', () => {
  it('a waiting pet on an owner-offline Spice Plant keeps the copy petted, and Pet is refused locally', { skip: skipSite }, () => {
    const waiting = [{ id: 'yd-0000000000000001', kind: 'tree', target: 'patch:0', verb: 'pet', took: 0, what: null, at_ms: now - 10_000 }];
    const view = php(`echo json_encode(Y::plotNow(json_decode(${JSON.stringify(JSON.stringify(staleSpice()))}), 'patch:0', json_decode(${JSON.stringify(JSON.stringify(waiting))}, true), ${now}, Y::rules()));`);
    assert.equal(view.tree.state.petted, true, 'the site: petted (it refuses a second pet)');
    const copy = visitorTreeState(view, 'patch:0', {}, now);
    assert.equal(copy.petted, true, 'the visitor copy stays petted');
    const q = quoteTrantCare(copy, 'trant_spice', 'pet', { pc: { energy: 500 }, learned: [] });
    assert.equal(q.ok, false, 'Pet is refused locally, not run and paid before the site refuses');
    assert.equal(q.msg, "I don't want to be petted!");
  });

  it('clears the marks only when the game day turned since the site read them', () => {
    const plot = staleSpice();
    plot.tree.state.petted = true;
    assert.equal(visitorTreeState(plot, 'patch:0', {}, now, now - MIN).petted, true, 'read today: today\'s marks');
    assert.equal(visitorTreeState(plot, 'patch:0', {}, now, gameDayStart(now) - MIN).petted, false, 'read yesterday: gone');
    const state = { petted: true, watered: true, harvestsToday: 2 };
    assert.equal(turnVisitorTreeDay('trant_spice', state, gameDayStart(now), now), false, 'the same day: kept');
    assert.deepEqual(state, { petted: true, watered: true, harvestsToday: 2 });
    assert.equal(turnVisitorTreeDay('trant_spice', state, gameDayStart(now) - GAME_DAY_MS, now), true);
    assert.deepEqual(state, { petted: false, watered: false, harvestsToday: 0 });
    const wood = { harvestedToday: true, petAt: now - MIN };
    turnVisitorTreeDay('wood_tree', wood, gameDayStart(now) - GAME_DAY_MS, now);
    assert.deepEqual(wood, { harvestedToday: false, petAt: now - MIN }, 'a Wood Tree\'s day harvest opens; my clock stays');
  });

  it('another visitor\'s water lands on my copy\'s own day and keeps my pet', () => {
    const state = { classTsid: 'trant_spice', maturity: 10, health: 7, fruitCount: 5, harvestsToday: 0, petted: true, watered: false };
    const act = { id: 'yd-0000000000000002', kind: 'tree', target: 'patch:0', verb: 'water', took: 0, at: now };
    applyYardAct({ plots: { 'patch:0': { stage: 'tree', tree: { classId: 'trant_spice', state, resetAt: gameDayStart(now) } } } }, act);
    assert.deepEqual([state.petted, state.watered, state.health], [true, true, 8], 'both marks: the health tick');
    const old = { ...state, petted: true, watered: false, health: 7 };
    applyYardAct({ plots: { 'patch:0': { stage: 'tree', tree: { classId: 'trant_spice', state: old, resetAt: 0 } } } }, act);
    assert.equal(old.petted, false, 'resetAt 0 (before) wiped my pet: Pet was offered again');
  });
});

describe('a Wood Tree copy keeps my own 5-minute clocks', () => {
  it('reads my last pet and water from the site\'s `mine`, never one from before the tree grew', () => {
    const plot = { stage: 'tree', tree: { classId: 'wood_tree', grownAt: now - 30 * MIN, state: { maturity: 3, petAt: now - 1000, waterAt: now - 1000 } } };
    const mine = { 'petat:patch:0': now - 2 * MIN, 'waterat:patch:0': now - 40 * MIN };
    const s = visitorTreeState(plot, 'patch:0', mine, now);
    assert.equal(s.petAt, now - 2 * MIN, 'my pet two minutes ago');
    assert.equal(s.waterAt, 0, 'my water was the Seedling\'s (before it grew)');
    assert.equal(quoteTrantCare(s, 'wood_tree', 'pet', { pc: { energy: 500 }, now }).ok, false, 'refused here, as the site refuses it');
    assert.equal(visitorTreeState(plot, 'patch:0', {}, now).petAt, 0, 'not the owner\'s clock');
    const view = normalizeYardView({ owner: 7, mine: { ...mine, 'pet:patch:0': 1 } });
    assert.deepEqual(view.mine, { ...mine, 'pet:patch:0': 1 }, 'the view keeps the clocks');
  });

  it('the site sends them (HomeYard::careMine, mineOf)', { skip: skipSite }, () => {
    const out = php(`echo json_encode(Y::careMine(['pet:patch:0' => 1700000000000, 'water:b:patch:1' => 1700000001000, 'bad' => 5, 'pet:patch:2' => 0]));`);
    assert.deepEqual(out, { 'petat:patch:0': 1700000000000, 'waterat:b:patch:1': 1700000001000 });
    const back = php(`echo json_encode(Y::placeKeyed(Y::careMine(['water:b:patch:1' => 1700000001000]), 'yard'));`);
    assert.deepEqual(back, { 'waterat:patch:1': 1700000001000 }, 'the back yard\'s, bare');
  });
});

/** A stand-in PIXI for the visit's drawing (tests/r200-visitor-seedling.test.js). */
function fakePixi() {
  class Base {
    constructor() {
      this.destroyed = false;
      this.scale = { set() {} };
      this.anchor = { set() {} };
      this.children = [];
    }
    destroy() { this.destroyed = true; }
    on() { return this; }
    once() { return this; }
    off() { return this; }
    emit() { return true; }
    addChild(c) { this.children.push(c); return c; }
  }
  class Texture extends Base {
    constructor(o = {}) { super(); this.source = o.source; this.height = 210; }
  }
  Texture.EMPTY = new Texture();
  class ImageSource extends Base { resize() { return true; } update() {} }
  class Sprite extends Base { constructor(tex) { super(); this.texture = tex; this.x = 0; this.y = 0; } }
  class AnimatedSprite extends Sprite { play() {} gotoAndPlay() {} gotoAndStop() {} }
  class Rectangle { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } }
  return { Texture, ImageSource, Sprite, AnimatedSprite, Container: Base, Rectangle };
}

describe('a visit\'s tree, animal and Patch verbs ask first and pay only on the site\'s yes', () => {
  const saved = { fetch: globalThis.fetch, document: globalThis.document, random: Math.random };
  after(() => {
    globalThis.fetch = saved.fetch;
    if (saved.document === undefined) delete globalThis.document;
    else globalThis.document = saved.document;
    Math.random = saved.random;
    delete globalThis.groddleYard;
  });

  it('Pet, Water and Tend: an ask, nothing run or counted; a refusal pays nothing; a yes runs once and counts once', async () => {
    globalThis.PIXI = fakePixi();
    globalThis.Image = class { set src(v) { this._src = v; } };
    globalThis.document = { baseURI: 'http://groddle.test/', createElement: () => ({ getContext() {} }) };
    const t = Date.now();
    const spice = { stage: 'tree', since: t, dueAt: 0, tree: { classId: 'trant_spice', grownAt: t - GAME_DAY_MS, resetAt: t, state: { classTsid: 'trant_spice', maturity: 10, health: 7, fruitCount: 9, harvestsToday: 0, petted: false, watered: false } } };
    const patch = { classTsid: 'patch', kind: 'patch', stage: 'dirty', since: t - 60 * MIN, dueAt: 0 };
    const yard = { owner: 7, name: 'Kit', patches: [{ key: 'patch:0', rx: 100, plot: spice }, { key: 'patch:1', rx: 300, plot: patch }], animals: [], mine: {} };
    globalThis.fetch = async (url) => {
      const body = /homes\/7\/yard/.test(String(url)) ? yard : /homes\/yard/.test(String(url)) ? { acts: [] } : {};
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(JSON.stringify(body)), text: async () => '' };
    };
    const sent = [];
    const handlers = {};
    const client = { state: 'online', me: { id: 9 }, on: (ev, fn) => { handlers[ev] = fn; }, send: (type, m) => sent.push({ t: type, ...m }) };
    const counted = [];
    const toasts = [];
    const { yardVerbsMpFeature } = await import('../public/js/features/yard-verbs-mp-feature.js?v=2aeb4a1c');
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: 'MPH_7',
      PIXI: globalThis.PIXI,
      entityLayer: { addChild() {} },
      register: (target) => target,
      unregister() {},
      query: (k) => (k === 'realtimeClient' ? client : null),
      setData() {},
      toast: (line) => toasts.push(line),
      pushActivity() {},
      floatText() {},
      playSound() {},
      refreshPack() {},
      achievement: (counter, n) => counted.push(`${counter}=${n}`),
      save() {},
      activeBuffIds: () => [],
      homeContext: () => ({ inHome: false }),
      inv: { hoe: 1 },
      pc: { energy: 500, mood: 50, xp: 0 },
      toolState: null,
      learnedSkills: [],
      worldW: 3000,
      // game.js executeVerb, cut down: the overrides first, then the verb on the copy with the grant's roll.
      executeVerb(target, verbId) {
        if (yardVerbsMpFeature.runVerbOverride(target, verbId, engine) === true) return;
        const grant = yardVerbsMpFeature.sharedVerbGrant(target, verbId);
        counted.push(`ran:${verbId}:${grant?.yard ? 'yard' : '-'}:${grant?.roll}`);
        target.state[verbId === 'pet' ? 'petted' : 'watered'] = true;
        counted.push('trees_petted=1');
      },
    };
    yardVerbsMpFeature.onTick(16, 1, engine);
    for (let i = 0; i < 40 && !globalThis.groddleYard?.visit; i += 1) await new Promise((r) => setTimeout(r, 5));
    const visit = globalThis.groddleYard.visit;
    assert.ok(visit, 'the visit is drawn');
    const tree = visit.trees.get('patch:0');
    const asks = () => sent.filter((m) => m.t === 'home_yard');

    // Pet: asked; nothing ran, nothing counted.
    Math.random = () => 0.2;
    assert.equal(yardVerbsMpFeature.runVerbOverride(tree.target, 'pet', engine), true);
    assert.deepEqual(asks().map((m) => `${m.kind}:${m.id}:${m.verb}`), ['tree:patch:0:pet']);
    assert.deepEqual(counted, []);
    assert.equal(tree.state.petted, false);
    // A second Pet while the first waits: no second ask.
    assert.equal(yardVerbsMpFeature.runVerbOverride(tree.target, 'pet', engine), true);
    assert.equal(asks().length, 1);

    // The site refuses (someone else's pet landed first): nothing ran, nothing to take back.
    handlers['msg:home_yard_done']({ req: asks()[0].req, owner: 7, status: 'refused', why: 'tended', text: "I don't want to be petted!" });
    assert.deepEqual(counted, [], 'no counter for a refused pet');
    assert.ok(toasts.includes("I don't want to be petted!"));

    // Asked again, the site says yes: the verb runs once with the roll drawn before asking, and counts once.
    yardVerbsMpFeature.runVerbOverride(tree.target, 'pet', engine);
    handlers['msg:home_yard_done']({ req: asks()[1].req, owner: 7, status: 'settled', act: { kind: 'tree', target: 'patch:0', verb: 'pet', took: 0 }, added: 3 });
    assert.deepEqual(counted, ['ran:pet:yard:0.2', 'trees_petted=1', 'neighbors_resources_tended=1']);
    // The site has it: the copy's mark is not sent again.
    yardVerbsMpFeature.onTick(16, 10_000, engine);
    assert.equal(asks().length, 2, 'no second act from the scan');

    // Another visitor's water: my pet stays on my copy.
    handlers['msg:home_yard_acted']({ owner: 7, from: { id: 11, name: 'Bo' }, act: { id: 'yd-00000000000000aa', kind: 'tree', target: 'patch:0', verb: 'water', took: 0, at: Date.now() } });
    assert.deepEqual([tree.state.petted, tree.state.watered], [true, true]);
    // Pet now: refused here, never asked.
    assert.equal(yardVerbsMpFeature.runVerbOverride(tree.target, 'pet', engine), null, 'the game\'s own refusal runs');
    assert.equal(asks().length, 2);

    // A missed success roll (no Light Green Thumb: 60%) is mine alone: it runs here, nothing is asked.
    tree.state.petted = false;
    Math.random = () => 0.9;
    assert.equal(yardVerbsMpFeature.runVerbOverride(tree.target, 'pet', engine), null);
    assert.deepEqual(yardVerbsMpFeature.sharedVerbGrant(tree.target, 'pet'), { roll: 0.9, yard: true });
    assert.equal(asks().length, 2);
    await Promise.resolve();
    assert.equal(yardVerbsMpFeature.sharedVerbGrant(tree.target, 'pet'), null, 'held for that one run');

    // Tend a weedy Patch: asked first; the copy and the counters wait for the yes.
    Math.random = () => 0.1;
    const pe = visit.plots.get('patch:1');
    assert.equal(yardVerbsMpFeature.runVerb(pe.target, 'tend'), true);
    const tend = asks().at(-1);
    assert.equal(`${tend.kind}:${tend.id}:${tend.verb}`, 'plot:patch:1:tend');
    assert.equal(pe.plot.stage, 'dirty');
    assert.equal(counted.filter((c) => c.startsWith('patches:')).length, 0);
    handlers['msg:home_yard_done']({ req: tend.req, owner: 7, status: 'refused', why: 'stage', text: 'Nope, no tending needed.' });
    assert.equal(pe.plot.stage, 'dirty');
    assert.equal(counted.filter((c) => c.startsWith('patches:')).length, 0, 'a refused tend counts nothing');
    yardVerbsMpFeature.runVerb(pe.target, 'tend');
    handlers['msg:home_yard_done']({ req: asks().at(-1).req, owner: 7, status: 'settled', act: { kind: 'plot', target: 'patch:1', verb: 'tend', took: 0 }, added: 3 });
    assert.equal(pe.plot.stage, 'clean');
    assert.deepEqual(counted.filter((c) => c.startsWith('patches:')), ['patches:tended=1']);
    assert.equal(engine.pc.energy < 500, true, 'paid on the yes');
  });
});
