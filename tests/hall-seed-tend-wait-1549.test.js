/**
 * #1549 (live check 12-18): at the hall's Mystery Seed, keyboard only, a tend done by Enter and the next
 * Enter pressed as its 1500 ms bar ended opened the menu before the server's answer landed. The menu's
 * rows came from the last copy of the goals (the tend still undone), nothing drew the open menu again
 * when the answer came, so the tend just done stayed lit and focused and Enter sent it again (the server
 * refused it: hall_goals.go tend "tended").
 *
 * Fixed as #586 fixed street trees: while a seed verb waits on the server its rows show greyed with the
 * busy line and marked waiting (js/street-objects.js greyWaitingVerbs; the menu lights no row and takes
 * no choice, js/ui/verb-menu.js verbMenuWaiting), and the answer draws an open menu again
 * (engine.refreshVerbMenu). A tend the server took is marked on the copy here at once, so it stays greyed
 * with its reason (Glitch kept a done verb greyed with a reason, trant_bean.js 609-614), not removed.
 *
 * Browser part: the hall demo's seed, keyboard only, the trace's order (scratchpad trace1218
 * seed-stale-1549.mjs). Holds the browser lock.
 * Run: node --test tests/hall-seed-tend-wait-1549.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { join } from 'node:path';

import { gameWeek, setHallGoals } from '../public/js/hall-goals.js?v=0664c72c';
import { setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { setHallDemo } from '../public/js/hall-demo.js?v=dbdc0f36';
import { hallGoalsFeature as feature } from '../public/js/features/hall-goals-feature.js?v=d0a1aede';
import { fakePixi } from './fake-scene.js';

globalThis.PIXI = fakePixi;
const PUB = join(import.meta.dirname, '..', 'public');

let chromium = null;
try {
  ({ chromium } = await import('playwright'));
} catch {}

afterEach(() => {
  feature._reset();
  setHallFeatures(false);
  setHallGoals(false);
  setHallDemo(null);
});

function fakeClient() {
  const handlers = new Map();
  const sent = [];
  return {
    state: 'online',
    me: { id: 1, name: 'Ada' },
    sent,
    on(evt, fn) {
      if (!handlers.has(evt)) handlers.set(evt, []);
      handlers.get(evt).push(fn);
      return () => {};
    },
    send(t, body) {
      sent.push({ t, ...body });
      return true;
    },
    emit(evt, msg) {
      for (const fn of handlers.get(evt) || []) fn(msg);
    },
  };
}

function engineFor() {
  const targets = [];
  const refreshed = [];
  return {
    mode: 'multiplayer',
    inv: {},
    pc: { metabolics: { mood: 100, energy: 100 }, max: { mood: 1000 }, giantFavor: {}, addGiantFavor: () => {} },
    log: [],
    data: {},
    targets,
    refreshed,
    streetTsid: 'GA51318ODPB2UF7',
    platforms: [],
    PIXI: fakePixi,
    entityLayer: new (fakePixi.Container)(),
    refreshPack: () => {},
    playSound: () => {},
    toast() {},
    pushActivity: () => {},
    setData(k, v) { this.data[k] = v; },
    save: () => {},
    param: () => null,
    query: (hook) => {
      if (hook === 'myGroupList') return [{ id: 12, name: 'Zz Pals', hall: { job: '692' } }];
      if (hook === 'groupHallOwner') return { owned: true, group: { id: 12, name: 'Zz Pals' } };
      return null;
    },
    register: (t) => { targets.push(t); return t; },
    unregister: (t) => { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); },
    refreshVerbMenu: (t) => { refreshed.push(t?.hallGoal || ''); return true; },
  };
}

const seedAt = (tends) => ({ stage: 1, planted: 1, stageAt: 1, growAt: 0, helpers: 2, tends, by: [] });
const answer = (seed) => ({ t: 'hall_goals', on: true, group: 12, job: '692', week: gameWeek(Date.now()), active: 2, fulfilled: 1, req: { id: 'zille_mine', giant: 'zille', target: 80, total: 10, mine: 0, done: 0, by: [] }, seed, garden: true, canPlant: false, plantedWeek: true });
const rows = (engine) => Object.fromEntries(feature.verbsFor(engine.targets.find((t) => t.hallGoal === 'seed'), engine).map((v) => [v.id, v.waiting ? 'wait' : v.enabled ? 'on' : 'off']));

describe('#1549: the seed\'s tend rows wait on the server, and its answer draws the menu again', () => {
  it('a tend sent: its rows grey and wait (examine stays); the answer marks it done and redraws the open menu', () => {
    setHallFeatures(true);
    const engine = engineFor();
    const c = fakeClient();
    feature._setClient(c, engine);
    c.emit('msg:hall_goals', answer(seedAt({ water: [], fertilize: [], sing: [] })));
    const seed = engine.targets.find((t) => t.hallGoal === 'seed');
    assert.deepEqual(rows(engine), { hall_seed_water: 'on', hall_seed_fertilize: 'on', hall_seed_sing: 'on', hall_seed_look: 'on' });
    feature.runVerb(seed, 'hall_seed_sing', engine);
    assert.deepEqual(c.sent.at(-1), { t: 'hall_seed_tend', group: 12, verb: 'sing' });
    // The bar ended, Enter opened the menu: nothing there can be chosen until the answer.
    assert.deepEqual(rows(engine), { hall_seed_water: 'wait', hall_seed_fertilize: 'wait', hall_seed_sing: 'wait', hall_seed_look: 'on' });
    engine.refreshed.length = 0;
    c.emit('msg:hall_goal_said', { t: 'hall_goal_said', what: 'tend', group: 12, ok: true, verb: 'sing' });
    assert.ok(engine.refreshed.includes('seed'), 'the open menu is drawn again when the answer lands');
    // Taken: Sing to stays greyed with its reason before the goals that follow land; the others are back.
    const v = feature.verbsFor(seed, engine);
    assert.deepEqual(rows(engine), { hall_seed_water: 'on', hall_seed_fertilize: 'on', hall_seed_sing: 'off', hall_seed_look: 'on' });
    assert.ok(v.find((x) => x.id === 'hall_seed_sing').reason, 'a done tend says why');
    // The goals that follow agree, and draw the menu again too.
    engine.refreshed.length = 0;
    c.emit('msg:hall_goals', answer(seedAt({ water: [], fertilize: [], sing: [1] })));
    assert.ok(engine.refreshed.includes('seed'));
    assert.equal(rows(engine).hall_seed_sing, 'off');
  });

  it('a refused tend ends the wait without marking it; a new connection ends it too', () => {
    setHallFeatures(true);
    const engine = engineFor();
    const c = fakeClient();
    feature._setClient(c, engine);
    c.emit('msg:hall_goals', answer(seedAt({ water: [], fertilize: [], sing: [] })));
    const seed = engine.targets.find((t) => t.hallGoal === 'seed');
    feature.runVerb(seed, 'hall_seed_water', engine);
    c.emit('msg:hall_goal_said', { t: 'hall_goal_said', what: 'tend', group: 12, ok: false, verb: 'water', why: 'tended', text: 'x' });
    assert.equal(rows(engine).hall_seed_water, 'on');
    feature.runVerb(seed, 'hall_seed_water', engine);
    assert.equal(rows(engine).hall_seed_water, 'wait');
    c.emit('hello', {});
    assert.equal(rows(engine).hall_seed_water, 'on');
  });

  it('Plant waits until the goals that follow land (its answer alone has no seed to show)', () => {
    setHallFeatures(true);
    const engine = engineFor();
    const c = fakeClient();
    feature._setClient(c, engine);
    c.emit('msg:hall_goals', { ...answer(null), canPlant: true, plantedWeek: false });
    const seed = engine.targets.find((t) => t.hallGoal === 'seed');
    feature.runVerb(seed, 'hall_seed_plant', engine);
    assert.equal(rows(engine).hall_seed_plant, 'wait');
    c.emit('msg:hall_goal_said', { t: 'hall_goal_said', what: 'plant', group: 12, ok: true });
    assert.equal(rows(engine).hall_seed_plant, 'wait');
    c.emit('msg:hall_goals', answer({ ...seedAt({ water: [], fertilize: [], sing: [] }), stage: 0 }));
    assert.deepEqual(rows(engine), { hall_seed_water: 'on', hall_seed_fertilize: 'on', hall_seed_sing: 'on', hall_seed_look: 'on' });
  });
});

describe('#1549 in the browser: Enter as the bar ends never repeats the tend', { skip: !chromium && 'no Playwright' }, () => {
  it('Sing to, Fertilize, Water by Enter, the next Enter as each bar ends: no tend refused, the done one greyed', { timeout: 180_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: PUB });
    const chrome = await openBrowser({ label: 'hall-seed-tend-wait-1549', waitMs: 30 * 60_000 });
    const log = [];
    try {
      const ctx = await chrome.browser.newContext({ viewport: { width: 1621, height: 922 } });
      const tab = await ctx.newPage();
      await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&questoffer=off&halldemo=garden&hallstart=street&hallseed=sprout`);
      await tab.waitForFunction(() => /,/.test(document.querySelector('canvas')?.dataset?.hallGoalsAt || ''), null, { timeout: 60_000 });
      await tab.waitForTimeout(800);
      const s = await tab.evaluate(() => window.groddleQA.snapshot().interactables.find((t) => t.classId === 'hall_mystery_seed'));
      await tab.evaluate(([x, y]) => window.groddleQA.placeAvatar(x - 40, y - 10), [s.x, s.y]);
      await tab.mouse.move(5, 5);
      await tab.waitForTimeout(600);
      const look = () => tab.evaluate(() => {
        const m = document.getElementById('verb-menu');
        const rows = m && !m.hidden ? [...m.querySelectorAll('.vm-row')].map((b) => `${b === document.activeElement ? '>' : ''}${b.dataset.verb || ''}${b.getAttribute('aria-disabled') === 'true' ? '(x)' : ''}`).join('|') : 'closed';
        return { rows, last: document.querySelector('canvas').dataset.hallGoalsLast || '' };
      });
      const press = async (wait) => {
        await tab.keyboard.press('Enter');
        await tab.waitForTimeout(wait);
        const at = await look();
        log.push(`${at.rows} :: ${at.last}`);
        return at;
      };
      // Menu, then the first lit row, each next Enter as the 1500 ms bar ends (the trace's order). The
      // demo's other members did the rest of the stage, so Sing to and Fertilize grow it a stage and
      // the next menu is the new stage's.
      for (let i = 0; i < 3; i += 1) {
        await press(400);
        await press(1540);
      }
      const all = log.join('\n');
      // The server never refused a tend sent twice.
      assert.doesNotMatch(all, /:tended/, `a tend was sent again:\n${all}`);
      // The menu opened as Sing to's bar ended: Sing to greyed, the light on the next tend (before the
      // fix: Sing to lit and focused, from the copy before the answer).
      assert.match(log[2], /^hall_seed_sing\(x\)\|>hall_seed_fertilize/, all);
      assert.match(log[4], /tend:fertilize:ok/, all);
      await ctx.close();
    } finally {
      await chrome.close();
      await server.stop();
    }
  });
});
