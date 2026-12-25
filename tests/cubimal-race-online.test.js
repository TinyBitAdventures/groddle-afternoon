/**
 * #896 (register G947, root R3): two players on one street raced Cubimals online and neither saw the
 * other's race or its "went N planks" line. Glitch: verbs.race puts the figure on the location
 * (apiPutItemIntoPosition), the run is server NPC movement every player there sees (apiFindPath +
 * setAndBroadcastState('race')), onRaceEnd's container.sendActivity goes to the whole location
 * (location.js 4068-4080), and isSwarm counts every player's racing figures (npc_cubimal_chick.js
 * 624-643). Now the owner's game tells the realtime server (cubimal_race.go, its own -race tests),
 * and every other game on the street draws the figure and reads the line.
 *
 * Two games in one process: Ada's copy of the feature and Bo's (?fresh=), joined by a fake socket
 * that relays the way cubimal_race.go does (to the street but the owner).
 */
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { addItem, countItem, createInventory } from '../public/js/inventory.js?v=f2b875a0';
import { bindToolInventory, createToolConditionState } from '../public/js/tools.js?v=0bf4588a';
import { cubimalRaceServerData, ensureCubimalItems } from '../public/js/cubimals.js?v=82649e36';
import { cubimalRaceFeature } from '../public/js/features/cubimal-race-feature.js?v=dcf0574d';
import { cubimalBattleFeature } from '../public/js/features/cubimal-battle-feature.js?v=e75a3ada';

const { cubimalRaceFeature: boRaceFeature } = await import('../public/js/features/cubimal-race-feature.js?fresh=cubimal-race-bo');

ensureCubimalItems();

class Sprite {
  constructor() { this.anchor = { set() {} }; this.scale = { x: 1, y: 1, set() {} }; this.x = 0; this.y = 0; this.playing = false; }
  gotoAndStop() { this.playing = false; } gotoAndPlay() { this.playing = true; } play() { this.playing = true; } destroy() { this.destroyed = true; }
}
class Shape extends Sprite { circle() { return this; } fill() { return this; } }

function fakeClient(id, name) {
  const handlers = new Map();
  const sent = [];
  return {
    state: 'online', me: { id, name }, sent, handlers,
    on(kind, fn) { if (!handlers.has(kind)) handlers.set(kind, new Set()); handlers.get(kind).add(fn); return () => handlers.get(kind)?.delete(fn); },
    send(kind, payload) { sent.push({ kind, ...payload }); this.relay?.(kind, payload); return true; },
    hear(kind, msg) { for (const fn of handlers.get(`msg:${kind}`) || []) fn(msg); },
  };
}

function mpEngine({ id = 7, name = 'Ada', params = {} } = {}) {
  const log = [];
  const feats = [];
  const grants = [];
  const client = fakeClient(id, name);
  const queried = [];
  const engine = {
    PIXI: { AnimatedSprite: Sprite, Graphics: Shape, Texture: { EMPTY: {} } },
    mode: 'multiplayer', started: true, inv: createInventory({}), toolState: null,
    player: { x: 300, y: 500 }, platforms: [{ x1: 0, y1: 500, x2: 3000, y2: 500 }], worldW: 3000,
    streetTsid: 'GIF154IEV872JTD', entityLayer: { addChild() {} }, registered: [], busy: () => false,
    register(t) { engine.registered.push(t); return t; },
    unregister(t) { engine.registered = engine.registered.filter((r) => r !== t); },
    playSound: () => {}, playSoundLoop: () => ({ stop() {} }), pushActivity: (m) => log.push(m), toast: () => {},
    refreshPack: () => {}, save: () => {}, say: () => {}, achievement: () => {}, grantAchievement: (g) => grants.push(g),
    setData: () => {}, param: (k) => (k in params ? params[k] : null), scriptedDialogue: () => {},
    featsIncrement: (fid, n) => feats.push([fid, n]),
    query: (k) => { queried.push(k); return k === 'realtimeClient' ? client : null; },
  };
  engine.toolState = bindToolInventory(createToolConditionState(), engine.inv);
  return { engine, client, log, feats, grants, queried };
}

/** cubimal_race.go's relay for one street: the start and the planks line to everyone but the owner. */
function relay(owner, ownerName, others) {
  const R = cubimalRaceServerData();
  const out = new Map();
  owner.client.relay = (kind, p) => {
    const id = `${owner.client.me.id}-${p.ref}`;
    if (kind === 'cubi_race') {
      out.set(id, p);
      for (const o of others) o.client.hear('cubi_race', { race: { id, owner: owner.client.me.id, name: ownerName, c: p.c, label: p.name || 'Trisor Cubimal', x: p.x, y: p.y, speed: p.speed, secs: p.secs, ago: 0 } });
    }
    if (kind === 'cubi_race_end') {
      const start = out.get(id);
      const dx = Math.max(0, Math.min(p.x - start.x, start.speed * R.pxPerSpeed * start.secs));
      const planks = Math.round(dx) / R.plankPx;
      const text = R.went.replace('%s', `${ownerName}'s`).replace('%s', 'Trisor Cubimal').replace('%s', String(planks));
      for (const o of others) o.client.hear('cubi_race_end', { id, x: start.x + dx, planks, text });
    }
  };
}

describe('#896 Cubimal race online', () => {
  const realNow = Date.now;
  let clock = 5_000_000;
  after(() => { Date.now = realNow; });

  it('tells the street a race started and how far it went (failed on 68bbf87f026: nothing was sent)', () => {
    Date.now = () => clock;
    const { engine, client, log, feats } = mpEngine({ params: { cubimalracespeed: '85', cubimalracesecs: '6' } });
    cubimalRaceFeature.restore({}, engine);
    addItem(engine.inv, 'npc_cubimal_trisor', 1);
    assert.equal(cubimalRaceFeature.runPackVerb('npc_cubimal_trisor', 'cubimal_race', engine), true);
    for (const step of [2000, 3000, 3000, 3000]) { clock += step; cubimalRaceFeature.onTick(16, clock, engine); }
    // The owner sees it (local) ...
    assert.ok(log.includes('Your Trisor Cubimal went 10.2 planks before stopping.'));
    // ... and the Feat is reported as before (+2 at 5 planks; solo-feats-feature mpReport -> feat_add) ...
    assert.deepEqual(feats, [['tottlys_toys', 2]]);
    // ... and the realtime server hears the set down (with the roll) and where it stopped.
    assert.ok(client.sent.length > 0, 'no race message reaches the realtime server (others on the street see nothing)');
    assert.deepEqual(client.sent.map((m) => m.kind), ['cubi_race', 'cubi_race_end']);
    assert.deepEqual(client.sent[0], { kind: 'cubi_race', ref: client.sent[0].ref, c: 'npc_cubimal_trisor', name: '', x: 300, y: 500, dir: 1, speed: 85, secs: 6 });
    assert.deepEqual(client.sent[1], { kind: 'cubi_race_end', ref: client.sent[0].ref, x: 1320 });
    clock += 3000;
    cubimalRaceFeature.onTick(16, clock, engine);
    assert.equal(countItem(engine.inv, 'npc_cubimal_trisor'), 1, 'back in the pack');
  });

  it('control: a battle in the same setup goes to the server (cubi_battle)', () => {
    const { engine, client } = mpEngine();
    cubimalBattleFeature.restore({}, engine);
    cubimalBattleFeature.onStreetEnter?.({ tsid: engine.streetTsid }, engine);
    addItem(engine.inv, 'npc_cubimal_trisor', 1);
    cubimalBattleFeature.runPackVerb('npc_cubimal_trisor', 'cubimal_battle_s', engine);
    assert.ok(client.sent.some((m) => m.kind === 'cubi_battle'));
  });

  it("the other player on the street sees Ada's figure race and reads its planks line", () => {
    Date.now = () => clock;
    const ada = mpEngine({ id: 7, name: 'Ada', params: { cubimalracespeed: '85', cubimalracesecs: '6' } });
    const bo = mpEngine({ id: 9, name: 'Bo' });
    bo.engine.player.x = 900;
    cubimalRaceFeature.restore({}, ada.engine);
    boRaceFeature.restore({}, bo.engine);
    // Both games are online on the street (onTick listens to the realtime client).
    cubimalRaceFeature.onTick(16, clock, ada.engine);
    boRaceFeature.onTick(16, clock, bo.engine);
    relay(ada, 'Ada', [bo]);
    addItem(ada.engine.inv, 'npc_cubimal_trisor', 1);
    cubimalRaceFeature.runPackVerb('npc_cubimal_trisor', 'cubimal_race', ada.engine);

    // Bo sees the figure set down at Ada's feet, as Ada's.
    const fig = bo.engine.registered.find((t) => t.classId === 'cubimal_racer');
    assert.ok(fig, "Bo's game draws Ada's figure");
    assert.equal(fig.subtitle, "Ada's Trisor Cubimal");
    assert.equal(fig.sprite.x, 300);
    assert.deepEqual(boRaceFeature.verbsFor(fig), [], 'nothing to do with a racing figure');

    // It winds up, runs, and Bo watches it go right.
    let boX = [];
    for (const step of [2000, 1500, 1500, 1500]) {
      clock += step;
      cubimalRaceFeature.onTick(16, clock, ada.engine);
      boRaceFeature.onTick(16, clock, bo.engine);
      boX.push(fig.sprite.x);
    }
    assert.ok(boX[1] > 300 && boX[2] > boX[1] && boX[3] > boX[2], `it runs on Bo's screen: ${boX}`);
    assert.equal(fig.sprite.playing, true);
    clock += 1500;
    cubimalRaceFeature.onTick(16, clock, ada.engine);
    boRaceFeature.onTick(16, clock, bo.engine);
    assert.ok(ada.log.includes('Your Trisor Cubimal went 10.2 planks before stopping.'));
    assert.ok(bo.log.includes("Ada's Trisor Cubimal went 10.2 planks before stopping."), `Bo reads the line: ${bo.log}`);
    assert.equal(fig.sprite.x, 1320);
    assert.equal(fig.sprite.playing, false);
    assert.deepEqual(bo.feats, [], "Ada's Feat is hers");
    // Three seconds on it is back in Ada's pack and off Bo's street.
    clock += 3000;
    cubimalRaceFeature.onTick(16, clock, ada.engine);
    boRaceFeature.onTick(16, clock, bo.engine);
    assert.equal(bo.engine.registered.filter((t) => t.classId === 'cubimal_racer').length, 0);
    assert.equal(countItem(ada.engine.inv, 'npc_cubimal_trisor'), 1);
  });

  it('a newcomer sees figures already out, a figure leaves with its owner, and The Swarm comes from the server', () => {
    Date.now = () => clock;
    const bo = mpEngine({ id: 9, name: 'Bo' });
    boRaceFeature.restore({}, bo.engine);
    boRaceFeature.onStreetClear(bo.engine);
    boRaceFeature.onTick(16, clock, bo.engine);
    const race = (n, ago) => ({ id: `7-${n}`, owner: 7, name: 'Ada', c: 'npc_cubimal_chick', label: 'Sprocket', x: 400, y: 500, speed: 40, secs: 5, ago });
    bo.client.hear('cubi_races', { street: 'GIF154IEV872JTD', races: [race(1, 3000), race(2, 0)] });
    const figs = () => bo.engine.registered.filter((t) => t.classId === 'cubimal_racer');
    assert.equal(figs().length, 2);
    assert.equal(figs()[0].label, 'Sprocket');
    boRaceFeature.onTick(16, clock, bo.engine);
    // The first has run a second already (3 s since set down, 2 s wind-up): 80 px on.
    assert.equal(figs()[0].sprite.x, 400 + 80);
    assert.equal(figs()[1].sprite.x, 400);
    // A list for another street is not this one's.
    bo.client.hear('cubi_races', { street: 'GA5A', races: [race(3, 0)] });
    assert.equal(figs().length, 2);
    // Ada left: her figures come off.
    bo.client.hear('cubi_race_gone', { id: '7-1' });
    assert.equal(figs().length, 1);
    // A figure whose planks never come goes once it has waited.
    clock += 2000 + 5000 + 8000;
    boRaceFeature.onTick(16, clock, bo.engine);
    assert.equal(figs().length, 0);
    // Bo's own figure never comes back to him as someone else's.
    bo.client.hear('cubi_race', { race: { ...race(4, 0), owner: 9, name: 'Bo' } });
    assert.equal(figs().length, 0);
    bo.client.hear('cubi_swarm', { grant: ['the_swarm'], count: 31 });
    assert.deepEqual(bo.grants, ['the_swarm']);
    // Leaving the street clears what Bo was watching.
    bo.client.hear('cubi_race', { race: race(5, 0) });
    assert.equal(figs().length, 1);
    boRaceFeature.onStreetClear(bo.engine);
    assert.equal(figs().length, 0);
  });

  it('solo sends nothing and still races as before', () => {
    Date.now = () => clock;
    const { engine, client, log } = mpEngine({ params: { cubimalracespeed: '50', cubimalracesecs: '4' } });
    engine.mode = 'solo';
    cubimalRaceFeature.restore({}, engine);
    addItem(engine.inv, 'npc_cubimal_trisor', 1);
    cubimalRaceFeature.runPackVerb('npc_cubimal_trisor', 'cubimal_race', engine);
    for (const step of [2000, 2000, 2000]) { clock += step; cubimalRaceFeature.onTick(16, clock, engine); }
    assert.ok(log.includes('Your Trisor Cubimal went 4 planks before stopping.'), String(log));
    assert.equal(client.sent.length, 0);
  });
});
