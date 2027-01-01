/**
 * G1290 (report #669): the whole-house picture draws the machines and the Crafty Bot on the floors
 * the player is not standing on, from the saved home (homes-feature floorShotContainer asks
 * home-machines-feature drawHomeShotMachines and craftybot-feature drawHomeShotBot). It left them
 * out before, so a picture taken downstairs lost the machines upstairs.
 * #846 (online): the machines are the site's there, not the save's; the picture reads them for every
 * floor first (homeShotPrepare, awaited by home-shot-render renderHomeLocation) and draws those.
 * Run: node --test tests/g1290-whole-house-machines.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homeMachinesFeature, homeShotMachineSprite } from '../public/js/features/home-machines-feature.js?v=cce1a8a0';
import { craftybotFeature } from '../public/js/features/craftybot-feature.js?v=33e0ab9b';
import { MACHINE_ART_SHEETS } from '../public/js/machine-art-sheets.js?v=3d207dc3';
import { INTERIOR, createHomeDecorState } from '../public/js/home-decor.js?v=98fc17ea';
import { roomPieces } from '../public/js/home-wallpaper.js?v=95782d61';
import { renderHomeLocation } from '../public/js/home-shot-render.js?v=43c0505a';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

class Obj {
  constructor(texture) {
    this.texture = texture;
    this.children = [];
    this.anchor = { set: (x, y) => { this.anchor.x = x; this.anchor.y = y ?? x; } };
    this.scale = { x: 1, y: 1, set: (x, y) => { this.scale.x = x; this.scale.y = y ?? x; } };
  }
  addChild(c) { this.children.push(c); return c; }
}
const PIXI = {
  Container: Obj,
  Sprite: Obj,
  AnimatedSprite: Obj,
  Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, width: w, height: h }); } },
  ImageSource: class { on() {} emit() {} once() {} },
  Texture: class { constructor(o) { Object.assign(this, o); } once() {} },
};

function withPixi(fn) {
  const prev = globalThis.PIXI;
  globalThis.PIXI = PIXI;
  try { return fn(); } finally { globalThis.PIXI = prev; }
}

const row = (id, classTsid, place, rx) => ({ id: `hm-${String(id).replace('hm-', '').padStart(16, '0')}`, classTsid, place, rx, fuel: 50, music: true, job: null, contents: {} });

describe('the machines a floor keeps are drawn into its picture', () => {
  it('each machine on that floor, at its room x on the walk line, from its own sheet; none from other floors', () => withPixi(() => {
    homeMachinesFeature._reset();
    homeMachinesFeature.restore({ machines: [row('hm-1', 'woodworker', 'house:2', 273), row('hm-2', 'fuelmaker', 'house:2', 158), row('hm-3', 'woodworker', 'house:1', 600), row('hm-4', 'blockmaker', 'street', 900)] });
    const layer = new Obj();
    const n = homeMachinesFeature.drawHomeShotMachines('house:2', layer, 0, { PIXI });
    assert.equal(n, 2);
    assert.deepEqual(layer.children.map((s) => [s.x, s.y]), [[273, INTERIOR.floorY], [158, INTERIOR.floorY]]);
    const s = MACHINE_ART_SHEETS.woodworker;
    const wood = layer.children[0];
    assert.equal(wood.texture.frame.width, s.fw, 'one frame of the machine\'s sheet');
    assert.equal(wood.texture.frame.x, 0, 'the assembled (idle) frame');
    assert.deepEqual([wood.anchor.x, wood.anchor.y], [s.ax / s.fw, s.ay / s.fh], 'its registration point on the walk line');
    // The ground floor's room x 0 is past the back yard.
    const ground = new Obj();
    homeMachinesFeature.restore({ machines: [row('hm-5', 'woodworker', 'house', 300)] });
    homeMachinesFeature.drawHomeShotMachines('house', ground, 1200, { PIXI });
    assert.equal(ground.children[0].x, 1500);
    homeMachinesFeature._reset();
  }));

  it('a running job shows the machine working', () => withPixi(() => {
    const t = 1_000_000;
    const busy = homeShotMachineSprite(PIXI, { ...row('hm-6', 'woodworker', 'house:1', 400), job: { user: 'me', startedAt: t - 10_000, readyAt: t + 60_000, qty: 1 } }, 0, t);
    const s = MACHINE_ART_SHEETS.woodworker;
    const k = (busy.texture.frame.y / s.fh) * s.cols + busy.texture.frame.x / s.fw;
    assert.ok(k >= s.states.active[0] && k < s.states.active[0] + s.states.active[1], `frame ${k} is in the active state`);
  }));
});

describe('the Crafty Bot is drawn into the picture of the floor it stands on', () => {
  it('standing, or folded asleep (sleepMode), at its x on the walk line; not on another floor', () => withPixi(() => {
    const engine = { PIXI };
    craftybotFeature.restore({ owned: true, where: 'interior', floor: 2, x: 1555, dir: 'left', craftState: 'idle', anim: 'idle0' });
    const other = new Obj();
    assert.equal(craftybotFeature.drawHomeShotBot(1, other, INTERIOR.floorY, engine), 0);
    assert.equal(other.children.length, 0);
    const top = new Obj();
    assert.equal(craftybotFeature.drawHomeShotBot(2, top, INTERIOR.floorY, engine), 1);
    const bot = top.children[0];
    assert.deepEqual([bot.x, bot.y], [1555, INTERIOR.floorY + 2]);
    assert.match(bot.texture.source?.[Object.getOwnPropertySymbols(bot.texture.source).find((k) => bot.texture.source[k]?.url)]?.url || '', /craftybot_idle0/);
    craftybotFeature.restore({ owned: true, where: 'interior', floor: 2, x: 1555, craftState: 'sleep', anim: 'sleepMode', collapsed: true });
    const asleep = new Obj();
    craftybotFeature.drawHomeShotBot(2, asleep, INTERIOR.floorY, engine);
    const src = asleep.children[0].texture.source;
    assert.match(src[Object.getOwnPropertySymbols(src).find((k) => src[k]?.url)].url, /craftybot_sleepMode/, 'folded, as the 2012 picture shows it');
    craftybotFeature.restore(undefined);
  }));
});

describe('homes-feature asks for them on every floor it draws from the saved home', () => {
  it('floorShotContainer draws the floor\'s machines and the bot', () => {
    const homes = readFileSync(join(import.meta.dirname, '..', 'public/js/features/homes-feature.js'), 'utf8');
    const at = homes.indexOf('function floorShotContainer(');
    const body = homes.slice(at, homes.indexOf('\n}\n', at));
    assert.match(body, /engine\.query\?\.\('drawHomeShotMachines', place, root, x0, engine\)/);
    assert.match(body, /engine\.query\?\.\('drawHomeShotBot', houseFloor, root, INTERIOR\.floorY, engine\)/);
    assert.match(body, /towerFloor != null \? towerPlace\(towerFloor\) : houseFloor != null \? housePlace\(houseFloor\)/);
  });
});

describe('#846 online: the machines come from the site, read before the picture', () => {
  const OWNER = 41;
  const site = [
    { id: 'hm-00000000000000a1', class: 'woodworker', place: 'tower:0', rx: 300, fuel: 10 },
    { id: 'hm-00000000000000a2', class: 'fuelmaker', place: 'house:1', rx: 420, fuel: 10 },
    { id: 'hm-00000000000000a3', class: 'blockmaker', place: 'street', rx: 900, fuel: 10 },
  ];
  function online(t) {
    const saved = {};
    for (const k of ['document', 'fetch', 'GRODDLE_MP_BOOT', 'groddleHomeMachines', 'PIXI']) saved[k] = globalThis[k];
    t.after(() => {
      homeMachinesFeature._reset();
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete globalThis[k];
        else globalThis[k] = v;
      }
    });
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (tag) => new FakeEl(tag), body: new FakeEl('body'), head: new FakeEl('head'), getElementById: () => null, querySelector: () => null };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = fakePixi;
    const asked = [];
    let release = () => {};
    const gate = new Promise((r) => { release = r; });
    globalThis.fetch = async (url) => {
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      asked.push(path);
      if (path.startsWith(`homes/${OWNER}/machines`)) await gate;
      const body = path.startsWith(`homes/${OWNER}/machines`) ? { now: Date.now(), machines: site, mayTake: true } : { placed: site.map((m) => ({ id: m.id, class: m.class })), taken: [] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => body };
    };
    const client = { state: 'online', me: { id: OWNER, name: 'Owner' }, on() { return () => {}; }, send() { return true; } };
    homeMachinesFeature._reset();
    // The save's solo store holds a machine the site does not: online it is never drawn.
    homeMachinesFeature.restore({ machines: [row('hm-9', 'woodworker', 'tower:0', 777)] });
    const engine = {
      mode: 'multiplayer', started: true,
      PIXI: { ...PIXI, Sprite: Display, Container: Display },
      entityLayer: new Display(),
      streetTsid: 'LA5TESTSTREET00', platforms: [], inv: {},
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      param: () => null, transientInstance: () => false, homeContext: () => ({ inHome: false }),
      setData() {}, toast() {}, register(x) { return x; }, unregister() {},
    };
    homeMachinesFeature.onTick(16, Date.now(), engine);
    return { engine, asked, release };
  }

  it('drawn from the site\'s list for every place, never from the solo store', async (t) => {
    const { engine, release, asked } = online(t);
    const pending = homeMachinesFeature.homeShotPrepare(engine);
    assert.equal(pending.length, 1);
    release();
    await Promise.all(pending);
    assert.ok(asked.includes(`homes/${OWNER}/machines?rooms=1`), 'the owner\'s route answers every place to the owner');
    const tower0 = new Display();
    assert.equal(homeMachinesFeature.drawHomeShotMachines('tower:0', tower0, 0, engine), 1);
    assert.deepEqual(tower0.children.map((s) => s.x), [300], 'the site\'s, not the save\'s at 777');
    const house1 = new Display();
    assert.equal(homeMachinesFeature.drawHomeShotMachines('house:1', house1, 0, engine), 1);
    assert.equal(homeMachinesFeature.drawHomeShotMachines('tower:1', new Display(), 0, engine), 0);
  });

  it('solo asks for nothing, and keeps drawing the save', () => withPixi(() => {
    homeMachinesFeature._reset();
    homeMachinesFeature.restore({ machines: [row('hm-7', 'woodworker', 'tower:0', 210)] });
    assert.deepEqual(homeMachinesFeature.homeShotPrepare({ mode: 'solo', PIXI }), []);
    assert.equal(homeMachinesFeature.drawHomeShotMachines('tower:0', new Obj(), 0, { PIXI }), 1);
    homeMachinesFeature._reset();
  }));

  it('renderHomeLocation waits for the site\'s list before it draws a floor nobody stands on', async (t) => {
    const { engine, release } = online(t);
    const state = createHomeDecorState({ layout: 'tower', wallSegments: 6, wall: 'grey_unfinished', floor: 'starter_crappy', ceiling: 'starter_crappy_ceiling' });
    const room = roomPieces(state, { floorY: INTERIOR.floorY });
    let drawnMachines = -1;
    let drawnAt = [];
    const floor = {
      index: 0, top: room.top, bottom: room.bottom, frameTop: room.frameTop, bound: room.bound, pitch: room.pitch, width: room.width, x0: 0,
      build: () => {
        const c = new Display();
        drawnMachines = homeMachinesFeature.drawHomeShotMachines('tower:0', c, 0, engine);
        drawnAt = c.children.map((m) => m.x);
        return c;
      },
    };
    const canvas = (w, h) => ({ width: w, height: h, getContext: () => ({ fillRect() {}, drawImage() {} }) });
    const shotEngine = Object.assign(Object.create(engine), {
      query: (hook, ...args) => (hook === 'homeShotSource' ? { kind: 'tower', width: room.width, floors: [floor] } : engine.query(hook, ...args)),
      collect: (hook, ...args) => (hook === 'homeShotPrepare' ? homeMachinesFeature.homeShotPrepare(...args) : []),
      homeShotIo: { read: (c, o) => canvas(Math.round(o.width * o.resolution), Math.round(o.height * o.resolution)), canvas },
    });
    setTimeout(release, 20);
    const shot = await renderHomeLocation(shotEngine, { kind: 'tower', width: 720, timeoutMs: 2000 });
    assert.ok(shot?.canvas, 'drawn');
    assert.equal(drawnMachines, 1, 'the floor was drawn after the site answered, with its machine');
    assert.deepEqual(drawnAt, [300], 'the site\'s machine, not the solo store\'s');
  });
});
