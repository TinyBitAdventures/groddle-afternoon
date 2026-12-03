/**
 * R3 (the #896 follow-up): setting a Cubimal free (the poof and the flight) and its naming bubble were
 * seen only by the owner online. In Glitch the location saw both: onConversation 855 puts the new
 * figure on the location with a poof (createItemStackWithPoof) and setFree 1041 moves it 1000 px up
 * (apiMoveToXY, setAndBroadcastState('race')); include/animal_naming.js 49 says 'And they shall call
 * me "<name>"' with sendBubble and no pc, so location.apiSendMsg (item.js 562-599). The goodbye
 * (sendResponse, to the pc) and SPINACHJUMP (pc.announce_sound) were the owner's only.
 *
 * Two games in one process, joined by a fake socket that relays as cubimal_free.go does (to the street
 * but the owner); the server's own test is groddle-afternoon-server cubimal_free_test.go.
 */
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { addItem, countItem, createInventory } from '../public/js/inventory.js?v=3be7988a';
import { bindToolInventory, createToolConditionState } from '../public/js/tools.js?v=566a4559';
import { CUBIMAL_FREE, ensureCubimalItems } from '../public/js/cubimals.js?v=e2411bbd';
import { applyCubimalName, cubimalRaceFeature } from '../public/js/features/cubimal-race-feature.js?v=a29e0b4b';

const { cubimalRaceFeature: boFeature } = await import('../public/js/features/cubimal-race-feature.js?fresh=cubimal-free-bo');

ensureCubimalItems();

class Sprite {
  constructor() { this.anchor = { set() {} }; this.scale = { x: 1, y: 1, set() {} }; this.x = 0; this.y = 0; this.alpha = 1; }
  gotoAndStop() {} gotoAndPlay() {} play() {} stop() {} destroy() { this.destroyed = true; }
  addChild() {} removeChild() {}
}
class Shape extends Sprite { circle() { return this; } fill() { return this; } rect() { return this; } }

function game(id, name) {
  const said = [];
  const sounds = [];
  const handlers = new Map();
  const client = {
    state: 'online', me: { id, name }, sent: [],
    on(kind, fn) { if (!handlers.has(kind)) handlers.set(kind, new Set()); handlers.get(kind).add(fn); return () => handlers.get(kind)?.delete(fn); },
    send(kind, payload) { this.sent.push({ kind, ...payload }); this.relay?.(kind, payload); return true; },
    hear(kind, msg) { for (const fn of handlers.get(`msg:${kind}`) || []) fn(msg); },
  };
  const avatars = new Map();
  const data = {};
  const phases = [];
  const engine = {
    PIXI: { AnimatedSprite: Sprite, Graphics: Shape, Sprite, Container: Sprite, Texture: { EMPTY: {}, from: () => ({}) } },
    mode: 'multiplayer', started: true, inv: createInventory({}), toolState: null,
    player: { x: 512, y: -60, sprite: new Sprite() }, platforms: [{ x1: 0, y1: -60, x2: 3000, y2: -60 }], worldW: 3000,
    streetTsid: 'GIF154IEV872JTD', entityLayer: new Sprite(), fxLayer: new Sprite(), busy: () => false,
    register: (t) => t, unregister: () => {},
    playSound: (k) => sounds.push(k), playSoundLoop: () => ({ stop() {} }), pushActivity: () => {}, toast: () => {},
    refreshPack: () => {}, save: () => {}, say: (target, text, ms) => said.push({ target, text, ms }), achievement: () => {},
    setData: (k, v) => { data[k] = v; if (k === 'cubimalFlight' && phases.at(-1) !== v) phases.push(v); }, param: () => null,
    scriptedDialogue: (d) => d.onComplete(),
    query: (k, arg) => (k === 'realtimeClient' ? client : k === 'remoteAvatar' ? avatars.get(Number(arg)) || null : null),
  };
  engine.toolState = bindToolInventory(createToolConditionState(), engine.inv);
  return { engine, client, said, sounds, avatars, data, phases };
}

/** cubimal_free.go for one street: to everyone but the owner, the name through the Cubimal name's rules. */
function relay(owner, others) {
  owner.client.relay = (kind, p) => {
    const msg = { owner: owner.client.me.id, name: owner.client.me.name, c: p.c, label: p.name || 'Chick Cubimal' };
    if (kind === 'cubi_free') for (const o of others) o.client.hear('cubi_free', { ...msg, x: p.x, y: p.y });
    if (kind === 'cubi_named') for (const o of others) o.client.hear('cubi_named', msg);
  };
}

describe('R3: a Cubimal set free and a Cubimal named, seen by the street', () => {
  const realNow = Date.now;
  let clock = 9_000_000;
  after(() => { Date.now = realNow; });

  it("names a figure: the street hears it and Bo sees the bubble over Ada (failed on 673e055a6c3: nothing was sent)", () => {
    Date.now = () => clock;
    const ada = game(7, 'Ada');
    const bo = game(9, 'Bo');
    const adaAvatar = new Sprite();
    bo.avatars.set(7, adaAvatar);
    cubimalRaceFeature.restore({}, ada.engine);
    boFeature.restore({}, bo.engine);
    cubimalRaceFeature.onTick(16, clock, ada.engine);
    boFeature.onTick(16, clock, bo.engine);
    relay(ada, [bo]);
    addItem(ada.engine.inv, 'npc_cubimal_chick', 1);
    assert.equal(applyCubimalName(ada.engine, 'npc_cubimal_chick', 'Sprocket'), true);
    // Ada's own bubble, as before.
    assert.equal(ada.said.at(-1).text, 'And they shall call me "Sprocket"');
    assert.deepEqual(ada.client.sent.filter((m) => m.kind === 'cubi_named'), [{ kind: 'cubi_named', c: 'npc_cubimal_chick', name: 'Sprocket' }]);
    const heard = bo.said.find((s) => s.text === 'And they shall call me "Sprocket"');
    assert.ok(heard, "Bo's game says the bubble");
    assert.equal(heard.target.sprite, adaAvatar, 'over Ada');
    assert.equal(heard.ms, 5000, 'animal_naming.js 49: 5 s');
  });

  it('sets a figure free: Bo sees the poof and the flight, not the goodbye or the sound, and is paid nothing', () => {
    Date.now = () => clock;
    const ada = game(7, 'Ada');
    const bo = game(9, 'Bo');
    cubimalRaceFeature.restore({}, ada.engine);
    boFeature.restore({}, bo.engine);
    cubimalRaceFeature.onTick(16, clock, ada.engine);
    boFeature.onTick(16, clock, bo.engine);
    relay(ada, [bo]);
    addItem(ada.engine.inv, 'npc_cubimal_chick', 1);
    let paid = 0;
    assert.equal(cubimalRaceFeature.confirmCubimalFree('npc_cubimal_chick', ada.engine, () => { paid += 1; return { ok: true }; }), true);
    assert.equal(countItem(ada.engine.inv, 'npc_cubimal_chick'), 0);
    const sent = ada.client.sent.filter((m) => m.kind === 'cubi_free');
    assert.deepEqual(sent, [{ kind: 'cubi_free', c: 'npc_cubimal_chick', name: '', x: 512 + CUBIMAL_FREE.offsetX, y: -60 + CUBIMAL_FREE.offsetY }]);
    // Bo's game draws it where Ada's game put it: a poof, then at 2.5 s it rises 1000 px in 1.5 s and is gone.
    assert.equal(bo.data.cubimalFreeHeard, `7:npc_cubimal_chick:${512 + CUBIMAL_FREE.offsetX},${-60 + CUBIMAL_FREE.offsetY}`);
    for (const step of [400, 2200, 800, 800]) {
      clock += step;
      cubimalRaceFeature.onTick(16, clock, ada.engine);
      boFeature.onTick(16, clock, bo.engine);
    }
    assert.equal(paid, 1, "Ada's game pays Ada");
    assert.ok(ada.said.some((s) => s.ms > 0 && s.target?.label), "Ada's figure says goodbye to Ada");
    assert.ok(ada.sounds.includes(CUBIMAL_FREE.sound));
    assert.equal(bo.said.length, 0, 'the goodbye was the owner\'s (sendResponse to the pc)');
    assert.ok(!bo.sounds.includes(CUBIMAL_FREE.sound), 'SPINACHJUMP was the owner\'s (pc.announce_sound)');
    assert.deepEqual(bo.phases, ['poof', 'farewell', 'rising', 'gone'], 'Bo sees the poof, the wait and the flight off');
    assert.deepEqual(ada.phases, ['poof', 'farewell', 'rising', 'gone']);
    assert.equal(countItem(bo.engine.inv, 'npc_cubimal_chick'), 0);
  });
});
