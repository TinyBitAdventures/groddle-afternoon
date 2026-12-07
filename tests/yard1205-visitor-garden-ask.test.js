/**
 * yard1205: a visitor's gardening on a visited home's bed (the balcony's with the apartment's key, the
 * back yard's with the house key, the public street's) asks the site first and pays and counts only
 * on its yes. Before, the garden verb ran and paid at once (energy, mood, iMG, the pick, the game's
 * garden counters), the visit's scan sent the change after, and a refusal put back only the plot.
 *
 * Glitch's garden verbs ran on the server, so a refused tend never paid (main.js doGardenAction
 * 6513-6518 checks the key before garden_new.js tend acts). Here: the verb runs first on copies with
 * the page's draws (neighbours-mp-feature tendTrial); a change goes to the site (HomeTending.php), and
 * on its yes the verb runs with the same draws; a missed roll changes no plot and runs here alone.
 *
 * Run: node --test tests/yard1205-visitor-garden-ask.test.js
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };

const { neighboursMpFeature } = await import('../public/js/features/neighbours-mp-feature.js?v=f6a85e96');
const { createBalconyState } = await import('../public/js/home-cultivation.js?v=d82d672f');
const { createGarden, waterPlot, waterAllPlots } = await import('../public/js/garden.js?v=b43b84de');
const { addItem } = await import('../public/js/inventory.js?v=a765eb41');

const realRandom = Math.random;
after(() => {
  Math.random = realRandom;
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const GT2 = 'GDOBRNDMU2V2Q34';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function balcony() {
  const st = createBalconyState({});
  const item = st.items[0];
  st.gardens = { [item.id]: createGarden({ cols: 2, rows: 2, gardenType: 'default' }) };
  return JSON.parse(JSON.stringify(st));
}

describe("a key-holder's gardening on a visited balcony asks the site first", () => {
  const posted = [];
  const sent = [];
  const listeners = new Map();
  const toasts = [];
  const spawned = [];
  const counted = [];
  /** Each garden verb that ran here (and paid): [verbId, ok, reason]. */
  const ran = [];
  /** The site's answer for each plot (true: yes; a string: its refusal), and a gate to hold answers. */
  const answers = {};
  let gate = null;
  const client = {
    state: 'online',
    me: { id: 9, name: 'Bo' },
    on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
    msg(m) { for (const fn of listeners.get(`msg:${m.t}`) || []) fn(m); },
    send(kind, payload = {}) { sent.push({ t: kind, ...payload }); return true; },
  };
  const view = (owner, name, extra) => ({
    owner: { id: owner, name },
    home: { owned: true, style: 'meadow' },
    homes: { decor: { placed: [] }, cult: { items: [] }, apartment: { placed: [], balcony: balcony() } },
    key: false,
    inside: false,
    pass: { token: 'pass.sig', expiresIn: 1800 },
    ...extra,
  });
  const before = { fetch: globalThis.fetch, boot: globalThis.GRODDLE_MP_BOOT, buddies: globalThis.groddleBuddies };
  globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
  globalThis.groddleBuddies = { list: { buddies: [] } };
  globalThis.fetch = async (url, init = {}) => {
    const method = init.method || 'GET';
    const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '').split('?')[0];
    posted.push(`${method} ${path}${init.body ? ` ${init.body}` : ''}`);
    const ok = (out) => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => out });
    if (method === 'GET' && path === 'homes/7') return ok(view(7, 'Ada', { aptKey: true, insideApartment: true }));
    if (method === 'POST' && /^homes\/\d+\/tend$/.test(path)) {
      if (gate) await gate;
      const acts = JSON.parse(init.body).acts;
      return ok({
        acts: acts.map((a) => (answers[a.plot] === true
          ? { ...a, ok: true, id: `tend-${a.plot}`, at: Date.now() }
          : { ...a, ok: false, text: answers[a.plot] || 'No.', plot: { state: 'clean', wet: true } })),
        tell: 'tend.sig',
      });
    }
    if (path === 'homes/visitors') return ok({ allow: false, can: { ok: true } });
    return ok({ given: [], received: [{ id: 7, name: 'Ada', at: '', place: 'apartment' }], hasHouse: true, hasApartment: false });
  };
  const inv = {};
  addItem(inv, 'watering_can', 1);
  const engine = new Proxy({
    mode: 'multiplayer',
    started: true,
    streetTsid: GT2,
    player: { x: 900, y: 500 },
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    pc: { energy: 100, mood: 50, imaginationUpgrades: [] },
    inv,
    toolState: null,
    learnedSkills: [],
    query: (hook) => (hook === 'realtimeClient' ? client : null),
    homeContext: () => ({ inHome: false, room: 'street', owned: true, style: 'meadow' }),
    homeOwned: () => true,
    transientInstance: () => false,
    setData() {},
    toast: (t) => toasts.push(t),
    pushActivity() {},
    playSound() {},
    prompt: () => 'uid1',
    removePrompt() {},
    enterScene: (s) => { engine.streetTsid = s.tsid; },
    register: (t) => t,
    unregister() {},
    redrawDroppedStacks() {},
    refreshGarden() {},
    spawnGarden: (opts) => {
      const e = { classId: 'garden_new', sprite: { x: opts.x, y: opts.y }, state: { garden: opts.garden || createGarden({ cols: opts.cols, rows: opts.rows }) }, opts };
      spawned.push(e);
      return e;
    },
    param: () => null,
    save() {},
    achievement: (counter, n) => counted.push([counter, n]),
    streetSlot: () => ({}),
    // game.js runVerbFinish: the features' runVerbOverride, then content.js garden_plot / water_all with
    // the grant's draws (sharedVerbGrant: ctx.sharedGarden passes ctx.rng), paying the stats here.
    executeVerb(target, verbId) {
      if (neighboursMpFeature.runVerbOverride(target, verbId, engine) === true) return;
      const grant = neighboursMpFeature.sharedVerbGrant?.(target, verbId, engine);
      const rolls = [...(grant?.rolls || [])];
      const opts = { inv, learned: [], upgrades: [], ...(grant?.garden ? { rng: () => (rolls.length ? rolls.shift() : Math.random()) } : {}) };
      const r = verbId === 'water_all'
        ? waterAllPlots(target.state.garden, engine.pc, opts)
        : waterPlot(target.state.garden, target.state.plotKey, engine.pc, opts);
      ran.push([verbId, r.ok, r.reason || '']);
      if (r.ok) engine.achievement('garden_plot:water', 1);
    },
  }, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });

  let clock = Date.now();
  const tick = () => { clock += 1000; neighboursMpFeature.onTick(16, clock, engine); };
  const tends = () => posted.filter((p) => p.startsWith('POST homes/7/tend'));
  const plotOf = (bed, key) => ({ classId: 'garden_plot', state: { garden: bed.state.garden, plotKey: key, plot: bed.state.garden.plots[key], gardenEntity: bed } });
  let bed = null;

  after(() => {
    globalThis.fetch = before.fetch;
    for (const [k, v] of [['GRODDLE_MP_BOOT', before.boot], ['groddleBuddies', before.buddies]]) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('a refused water pays nothing, counts nothing, and the plot shows as the site holds it', async () => {
    tick();
    await wait(10);
    assert.equal(neighboursMpFeature.visitApartment(7, 'Ada', engine, { door: '240 Gregarious Towers' }), true);
    await wait(30);
    bed = spawned.at(-1);
    assert.ok(bed, "the balcony's garden is drawn");
    answers['1-1'] = 'That plot is already wet.';
    Math.random = () => 0; // the water's roll passes (75% without skills)
    counted.splice(0);
    engine.executeVerb(plotOf(bed, '1-1'), 'water');
    for (let i = 0; i < 3; i++) tick();
    await wait(700);
    Math.random = realRandom;
    assert.equal(tends().length, 1, 'asked once');
    assert.deepEqual(JSON.parse(tends()[0].slice('POST homes/7/tend '.length)).acts.map((a) => [a.yard, a.plot, a.act]), [['balcony', '1-1', 'water']]);
    assert.deepEqual(ran.filter(([, ok]) => ok), [], 'the water never ran here');
    assert.equal(engine.pc.energy, 100, 'no energy spent');
    assert.deepEqual(counted, [], 'no garden counter and no neighbour counter');
    assert.ok(toasts.includes('That plot is already wet.'), toasts.join(' | '));
    assert.equal(bed.state.garden.plots['1-1'].wet, true, "the copy shows the site's plot");
  });

  it('on the yes the water runs once, pays and counts; nothing is paid while the ask is out', async () => {
    answers['1-2'] = true;
    let open;
    gate = new Promise((r) => { open = r; });
    Math.random = () => 0;
    counted.splice(0);
    const asked = tends().length;
    engine.executeVerb(plotOf(bed, '1-2'), 'water');
    await wait(20);
    assert.deepEqual(ran.filter(([, ok]) => ok), [], 'waiting on the site: nothing ran');
    assert.equal(engine.pc.energy, 100);
    // A second go on the same bed while the ask is out is refused here.
    engine.executeVerb(plotOf(bed, '2-1'), 'water');
    assert.equal(tends().length, asked + 1, 'one ask out');
    gate = null;
    open();
    await wait(30);
    Math.random = realRandom;
    assert.deepEqual(ran.filter(([, ok]) => ok), [['water', true, 'watered']], 'ran once, on the yes');
    assert.equal(engine.pc.energy, 98, 'paid once');
    assert.equal(bed.state.garden.plots['1-2'].wet, true);
    assert.deepEqual(counted.filter(([c]) => c === 'garden_plot:water'), [['garden_plot:water', 1]]);
    assert.deepEqual(counted.filter(([c]) => c === 'neighbors_resources_tended'), [['neighbors_resources_tended', 1]]);
    assert.ok(sent.some((m) => m.t === 'home_tend_tell' && m.token === 'tend.sig'), 'the owner hears of it');
    for (let i = 0; i < 3; i++) tick();
    await wait(700);
    assert.equal(tends().length, asked + 1, 'the scan sends it no second time');
  });

  it('a missed roll changes no plot: it runs here alone, as in solo, and nothing is asked', async () => {
    Math.random = () => 0.99;
    const asked = tends().length;
    const at = ran.length;
    engine.executeVerb(plotOf(bed, '2-1'), 'water');
    Math.random = realRandom;
    assert.deepEqual(ran.slice(at), [['water', false, 'failed']]);
    assert.equal(engine.pc.energy, 96, 'a missed water still costs its energy (js/garden.js waterPlot)');
    for (let i = 0; i < 3; i++) tick();
    await wait(700);
    assert.equal(tends().length, asked, 'nothing to ask');
    assert.equal(bed.state.garden.plots['2-1'].wet, false);
  });

  it('Water All pays only for the plots the site said yes to', async () => {
    answers['2-1'] = 'That plot is already wet.';
    answers['2-2'] = true;
    Math.random = () => 0;
    counted.splice(0);
    const at = ran.length;
    engine.executeVerb(bed, 'water_all');
    await wait(30);
    Math.random = realRandom;
    const acts = JSON.parse(tends().at(-1).slice('POST homes/7/tend '.length)).acts.map((a) => a.plot);
    assert.deepEqual(acts, ['2-1', '2-2'], 'both dry plots asked');
    assert.deepEqual(ran.slice(at), [['water_all', true, '']]);
    assert.equal(engine.pc.energy, 94, 'one plot paid');
    assert.deepEqual(Object.keys(bed.state.garden.plots).sort(), ['1-1', '1-2', '2-1', '2-2'], 'the bed keeps every plot');
    assert.equal(bed.state.garden.plots['2-2'].wet, true);
    assert.deepEqual(counted.filter(([c]) => c === 'neighbors_resources_tended'), [['neighbors_resources_tended', 1]]);
  });
});
