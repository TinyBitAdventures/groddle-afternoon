/**
 * Regression tests for #1449 and #1452:
 * - #1449: Visitor butter_up on Chickens (local, no daily limit / no owner-state / 0 Magic Rock pool)
 *          and server-backed sing_to on Butterflies (1/day limit, Butterfly Whisperer badge, lifePoints on owner).
 * - #1452: Mail Dispatcher pickup frog registers as npc_yoga_frog so Give a cubimal to works;
 *          visited home Piggies/Butterflies pass questverb_give_cubimal through yardVerbsMpFeature;
 *          cubimalFor resolves world classId aliases (npc_quest_widget, npc_dustbunny, npc_back_alley_bureaucrat)
 *          while still returning null for npc_chicken; Encyclopedia mini_me_mini_you note clarifies non-NPC cubimals.
 */
import assert from 'node:assert/strict';
import { before, describe, it, mock } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  ANIMAL_VERBS,
  LOCAL_ANIMAL_VERBS,
  YARD_TEXT,
  allowedVerbs,
  animalUses,
  applyYardAct,
  normalizeYardActs,
  normalizeYardView,
  visitorAnimalState,
} from '../public/js/yard-verbs-mp.js?v=878da69b';
import { getGameDayKey } from '../public/js/game-day.js?v=7985047b';
import { PARCEL } from '../public/js/mail-courier.js?v=ff73cd6d';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import {
  CUBIMAL_LIKENESS,
  GIVE_CUBIMAL_VERB,
  cubimalFor,
  giveCubimalVerb,
  questVerbsFeature,
} from '../public/js/features/quest-verbs-feature.js?v=89059c3e';
import { loadContentCatalogsFromDir, resetContentCatalogs } from '../public/js/content-catalogs.js?v=a2436346';
import { createQuestState } from '../public/js/quests.js?v=cf81edba';
import { acceptOffer } from '../public/js/quest-offers.js?v=cb46749e';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;

before(async () => {
  resetContentCatalogs();
  await loadContentCatalogsFromDir(join(root, 'public/assets/content'));
});

function php(classes, body) {
  const code = `foreach (${JSON.stringify(classes)} as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; ${body}`;
  return JSON.parse(execFileSync(PHP, ['-r', code]).toString());
}

function fakePixi() {
  class Base {
    constructor() {
      this.destroyed = false;
      this.visible = true;
      this.scale = { x: 1, y: 1, set() {} };
      this.anchor = { set() {} };
      this.children = [];
      this.parent = null;
    }
    destroy() { this.destroyed = true; }
    on() { return this; }
    once() { return this; }
    off() { return this; }
    emit() { return true; }
    addChild(c) { c.parent = this; this.children.push(c); return c; }
    removeChild(c) {
      const i = this.children.indexOf(c);
      if (i >= 0) this.children.splice(i, 1);
      c.parent = null;
      return c;
    }
  }
  class Texture extends Base {
    constructor(o = {}) { super(); this.source = o.source; this.height = 180; }
  }
  Texture.EMPTY = new Texture();
  class ImageSource extends Base { resize() { return true; } update() {} }
  class Sprite extends Base { constructor(tex) { super(); this.texture = tex; this.x = 0; this.y = 0; } }
  class AnimatedSprite extends Sprite {
    constructor(frames) { super(frames?.[0] || Texture.EMPTY); this.textures = frames || []; this.loop = true; this.animationSpeed = 0.2; }
    play() {}
    stop() {}
    gotoAndPlay() {}
    gotoAndStop() {}
  }
  class Rectangle { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } }
  return { Texture, ImageSource, Sprite, AnimatedSprite, Container: Base, Rectangle };
}

async function waitFor(fn, tries = 40) {
  for (let i = 0; i < tries; i += 1) {
    if (fn()) return true;
    await new Promise((r) => setTimeout(r, 5));
  }
  return false;
}

describe('#1449: visitor butter_up (Chicken) and server-backed sing_to (Butterfly)', () => {
  it('shared yard-verbs-mp rules allow butter_up locally on chickens and sing_to server-backed on butterflies', () => {
    assert.deepEqual(LOCAL_ANIMAL_VERBS.npc_chicken, ['butter_up']);
    assert.ok(ANIMAL_VERBS.npc_butterfly.includes('sing_to'));
    assert.ok(!ANIMAL_VERBS.npc_chicken.includes('butter_up'));

    assert.ok(allowedVerbs('animal', 'npc_chicken').includes('butter_up'));
    assert.ok(allowedVerbs('animal', 'npc_chicken').includes('squeeze'));
    assert.ok(allowedVerbs('animal', 'npc_butterfly').includes('sing_to'));
    assert.ok(allowedVerbs('animal', 'npc_butterfly').includes('massage'));
    assert.ok(allowedVerbs('animal', 'npc_butterfly').includes('milk'));

    assert.equal(YARD_TEXT.acted('Yen', 'sing_to', 'Butterfly'), 'Yen sang to your Butterfly.');

    // normalizeYardView accepts sing_to in mine; normalizeYardActs accepts sing_to acts.
    const view = normalizeYardView({
      owner: 7,
      name: 'Ada',
      animals: [{ id: 'a3', classId: 'npc_butterfly', x: 500, homeX: 500, state: {} }],
      mine: { 'sing_to:a3': 1, 'massage:a3': 2 },
    });
    assert.equal(view.mine['sing_to:a3'], 1);
    assert.equal(view.mine['massage:a3'], 2);

    const acts = normalizeYardActs([
      { id: 'yd-0000000000000011', from: { id: 9, name: 'Yen' }, kind: 'animal', target: 'a3', verb: 'sing_to', at: 1000 },
      { id: 'yd-0000000000000012', from: { id: 9, name: 'Yen' }, kind: 'animal', target: 'b:a4', verb: 'sing_to', at: 2000 },
    ]);
    assert.equal(acts.length, 2);
    assert.equal(acts[0].verb, 'sing_to');
    assert.equal(acts[1].verb, 'sing_to');
    assert.equal(acts[1].place, 'yard');
    assert.equal(acts[1].target, 'a4');
  });

  it('visitorAnimalState restores singToUses from mine (and clears owner uses) and animalUses reads singUsesToday', () => {
    const today = getGameDayKey();
    const row = { id: 'a3', classId: 'npc_butterfly', state: { singToUses: 1, singToDay: today, lifePoints: 350 } };

    // Visitor who has NOT sung today gets 0 uses even if owner sang today.
    const fresh = visitorAnimalState(row, {}, today);
    assert.equal(fresh.singToUses, 0);
    assert.equal(animalUses('npc_butterfly', fresh, today).sing_to, 0);

    // Visitor who HAS sung today gets 1 use on today's game day.
    const used = visitorAnimalState(row, { 'sing_to:a3': 1 }, today);
    assert.equal(used.singToUses, 1);
    assert.equal(used.singToDay, today);
    assert.equal(animalUses('npc_butterfly', used, today).sing_to, 1);
    assert.equal(animalUses('npc_butterfly', used, 'different-day').sing_to, 0);
  });

  it('applyYardAct increments Butterfly lifePoints up to 400 and timesSungTo up to 100', () => {
    const b1 = { id: 'a3', classId: 'npc_butterfly', state: { lifeSince: 1, lifePoints: 350, timesSungTo: 5 } };
    const r1 = applyYardAct({ animals: [b1] }, { kind: 'animal', target: 'a3', verb: 'sing_to', at: 1000 });
    assert.equal(r1?.what, 'Butterfly');
    assert.equal(b1.state.lifePoints, 351);
    assert.equal(b1.state.timesSungTo, 6);

    // Capped at 400 lifePoints (and timesSungTo does not increment if lifePoints was already 400).
    const b2 = { id: 'a4', classId: 'npc_butterfly', state: { lifeSince: 1, lifePoints: 400, timesSungTo: 10 } };
    applyYardAct({ animals: [b2] }, { kind: 'animal', target: 'a4', verb: 'sing_to', at: 1000 });
    assert.equal(b2.state.lifePoints, 400);
    assert.equal(b2.state.timesSungTo, 10);

    // Capped at 100 timesSungTo.
    const b3 = { id: 'a5', classId: 'npc_butterfly', state: { lifeSince: 1, lifePoints: 200, timesSungTo: 100 } };
    applyYardAct({ animals: [b3] }, { kind: 'animal', target: 'a5', verb: 'sing_to', at: 1000 });
    assert.equal(b3.state.lifePoints, 200);
    assert.equal(b3.state.timesSungTo, 100);
  });

  it('visited home Chicken keeps butter_up locally; Butterfly keeps sing_to and quotes badge + 1/day limit + energy; visited Piggy/Butterfly pass questverb_give_cubimal through', async () => {
    const realPixi = globalThis.PIXI;
    const realImage = globalThis.Image;
    const realDoc = globalThis.document;
    const realFetch = globalThis.fetch;

    globalThis.PIXI = fakePixi();
    globalThis.Image = class { set src(v) { this._src = v; } };
    globalThis.document = { baseURI: 'http://groddle.test/', createElement: () => ({ getContext() {} }) };

    const streetYard = {
      owner: 7,
      name: 'Ada',
      patches: [],
      animals: [
        { id: 'a1', classId: 'npc_piggy', x: 400, homeX: 400, state: { mood: 1, hunger: 0 } },
        { id: 'a2', classId: 'npc_chicken', x: 550, homeX: 550, state: {} },
        { id: 'a3', classId: 'npc_butterfly', x: 700, homeX: 700, state: { lifePoints: 350 } },
      ],
      mine: {},
    };

    globalThis.fetch = async (url) => {
      const body = /homes\/7\/yard/.test(String(url)) ? streetYard : { acts: [] };
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => JSON.parse(JSON.stringify(body)),
        text: async () => '',
      };
    };

    const sentFrames = [];
    const toasts = [];
    const registered = [];
    const client = {
      state: 'online',
      me: { id: 9 },
      on() {},
      send(type, payload) { sentFrames.push({ type, payload }); },
    };
    const pc = { energy: 50, maxEnergy: 100, mood: 50, xp: 500, imaginationUpgrades: [] };
    const unlockedAchievements = [];
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: 'MPH_7',
      PIXI: globalThis.PIXI,
      entityLayer: { addChild() {} },
      platforms: [{ x1: 0, y1: 600, x2: 3000, y2: 600 }],
      player: { x: 400, y: 600 },
      pc,
      inv: {},
      toolState: {},
      learnedSkills: [],
      get unlockedAchievements() { return unlockedAchievements; },
      register: (t) => { registered.push(t); return t; },
      unregister() {},
      refreshVerbMenu() {},
      query: (k) => (k === 'realtimeClient' ? client : null),
      setData() {},
      toast: (msg) => toasts.push(msg),
      pushActivity() {},
      floatText() {},
      playSound() {},
      save() {},
      refreshPack() {},
      updateHud() {},
    };

    try {
      const { yardVerbsMpFeature } = await import('../public/js/features/yard-verbs-mp-feature.js?v=dfd6fbaf');
      yardVerbsMpFeature.onStreetClear();
      yardVerbsMpFeature.onTick(16, 1000, engine);
      assert.equal(await waitFor(() => registered.length === 3), true, 'visited home animals drew');

      const piggy = registered.find((t) => t.classId === 'npc_piggy');
      const chicken = registered.find((t) => t.classId === 'npc_chicken');
      const butterfly = registered.find((t) => t.classId === 'npc_butterfly');

      // 1. Chicken decorateVerbs keeps butter_up, squeeze, talk_to; drops owner verbs.
      const chickenMenu = yardVerbsMpFeature.decorateVerbs(chicken, [
        { id: 'squeeze' }, { id: 'butter_up' }, { id: 'talk_to' }, { id: 'incubate' }, { id: 'set_free' },
      ]);
      assert.deepEqual(chickenMenu.map((v) => v.id), ['squeeze', 'butter_up', 'talk_to']);

      // Chicken butter_up runs locally: runVerbOverride returns null, sends nothing, no "That belongs to" toast.
      assert.equal(yardVerbsMpFeature.runVerbOverride(chicken, 'butter_up', engine), null);
      assert.equal(sentFrames.length, 0);
      assert.equal(toasts.length, 0);

      // Owner-only verbs still refuse with "That belongs to Ada."
      assert.equal(yardVerbsMpFeature.runVerbOverride(chicken, 'set_free', engine), true);
      assert.equal(toasts.at(-1), 'That belongs to Ada.');

      // 2. Butterfly decorateVerbs keeps sing_to, massage, milk, talk_to, and questverb_give_cubimal; drops set_free.
      const bflyMenu = yardVerbsMpFeature.decorateVerbs(butterfly, [
        { id: 'massage' }, { id: 'milk' }, { id: 'sing_to' }, { id: 'talk_to' }, { id: 'set_free' }, { id: GIVE_CUBIMAL_VERB },
      ]);
      assert.deepEqual(bflyMenu.map((v) => v.id), ['massage', 'milk', 'sing_to', 'talk_to', GIVE_CUBIMAL_VERB]);

      // Without butterfly_whisperer badge: yardVerbQuote refuses locally (returns null, does not send home_yard).
      assert.equal(yardVerbsMpFeature.runVerbOverride(butterfly, 'sing_to', engine), null);
      assert.equal(sentFrames.length, 0);

      // With badge but low energy (<= 2): refuses locally (returns null).
      unlockedAchievements.push('butterfly_whisperer');
      pc.energy = 2;
      assert.equal(yardVerbsMpFeature.runVerbOverride(butterfly, 'sing_to', engine), null);
      assert.equal(sentFrames.length, 0);

      // With badge and energy > 2, already sung today: refuses locally (returns null).
      pc.energy = 50;
      butterfly.state.singToUses = 1;
      butterfly.state.singToDay = getGameDayKey();
      assert.equal(yardVerbsMpFeature.runVerbOverride(butterfly, 'sing_to', engine), null);
      assert.equal(sentFrames.length, 0);

      // With badge, energy > 2, and 0 uses today: asks server via home_yard!
      butterfly.state.singToUses = 0;
      butterfly.state.singToDay = '';
      assert.equal(yardVerbsMpFeature.runVerbOverride(butterfly, 'sing_to', engine), true);
      assert.equal(sentFrames.length, 1);
      assert.equal(sentFrames[0].type, 'home_yard');
      assert.equal(sentFrames[0].payload.kind, 'animal');
      assert.equal(sentFrames[0].payload.id, 'a3');
      assert.equal(sentFrames[0].payload.verb, 'sing_to');

      // 3. #1452: questverb_give_cubimal passes through yardVerbsMpFeature on visited Piggy and Butterfly!
      toasts.length = 0;
      assert.equal(yardVerbsMpFeature.runVerbOverride(piggy, GIVE_CUBIMAL_VERB, engine), null);
      assert.equal(yardVerbsMpFeature.runVerbOverride(butterfly, GIVE_CUBIMAL_VERB, engine), null);
      assert.equal(toasts.length, 0);

      yardVerbsMpFeature.onStreetClear();
    } finally {
      globalThis.PIXI = realPixi;
      globalThis.Image = realImage;
      globalThis.document = realDoc;
      globalThis.fetch = realFetch;
    }
  });

  it('PHP HomeYard::judge() allows sing_to once/day with 0 pool and refuses the 2nd with limit; usesOf regex accepts underscores', { skip: skipSite }, () => {
    const state = {
      world: {
        streets: {
          RH_HOME_EXT: {
            features: {
              'animal-husbandry': {
                animals: [{ id: 'a3', classId: 'npc_butterfly', x: 500, state: { lifePoints: 350 } }],
              },
            },
          },
        },
      },
    };
    const res = php(['HomePool', 'HomeYard'], `
      use Groddle\\Minn\\HomeYard;
      $rules = HomeYard::rules();
      $state = json_decode(${JSON.stringify(JSON.stringify(state))}, false);
      $first = HomeYard::judge($rules, $state, [], [], [], 'animal', 'a3', 'sing_to', 1700000000000);
      $second = HomeYard::judge($rules, $state, [], ['sing_to:a3' => 1], [], 'animal', 'a3', 'sing_to', 1700000000000);
      $badSpecies = HomeYard::judge($rules, $state, [], [], [], 'animal', 'a3', 'butter_up', 1700000000000);
      $reMark = preg_match('/^y-([a-z_]{2,8})-(.+)-\\d+$/', 'y-sing_to-a3-1', $m1) === 1 ? [$m1[1], $m1[2]] : null;
      $reBack = preg_match('/^y-([a-z_]{2,8})-(.+)-\\d+$/', 'y-sing_to-b:a3-1', $m2) === 1 ? [$m2[1], $m2[2]] : null;
      $poolAmt = (int) ($rules['pool'][$first['pool'] ?? ''] ?? 0);
      echo json_encode(['first' => $first, 'second' => $second, 'badSpecies' => $badSpecies, 'reMark' => $reMark, 'reBack' => $reBack, 'poolAmt' => $poolAmt]);
    `);
    assert.deepEqual(res.first, { pool: '', got: [] });
    assert.equal(res.poolAmt, 0);
    assert.deepEqual(res.second, { why: 'limit', text: 'You already sang to this Butterfly enough today.' });
    assert.equal(res.badSpecies.why, 'gone');
    assert.deepEqual(res.reMark, ['sing_to', 'a3']);
    assert.deepEqual(res.reBack, ['sing_to', 'b:a3']);

    // Also verify HomeYard.php source itself uses [a-z_]{2,8} in both act() and usesOf().
    const phpSrc = readFileSync(join(SITE_DIR, 'src/HomeYard.php'), 'utf8');
    assert.match(phpSrc, /preg_match\('\/\^\[a-z_\]\{2,8\}\$\/', \$verb\)/);
    assert.match(phpSrc, /preg_match\('\/\^y-\(\[a-z_\]\{2,8\}\)-\(\.\+\)-\\d\+\$\/'/);
  });
});

describe('#1452: Mail Dispatcher pickup frog, cubimalFor aliases, and Encyclopedia note', () => {
  it('cubimalFor resolves spawned world classId aliases while keeping npc_chicken null', () => {
    assert.equal(cubimalFor({ classId: 'npc_quest_widget' }), 'npc_cubimal_greeterbot');
    assert.equal(cubimalFor('npc_quest_widget'), 'npc_cubimal_greeterbot');
    assert.equal(cubimalFor({ classId: 'npc_dustbunny' }), 'npc_cubimal_dustbunny');
    assert.equal(cubimalFor('npc_dustbunny'), 'npc_cubimal_dustbunny');
    assert.equal(cubimalFor({ classId: 'npc_back_alley_bureaucrat' }), 'npc_cubimal_bureaucrat');
    assert.equal(cubimalFor('npc_back_alley_bureaucrat'), 'npc_cubimal_bureaucrat');

    // Original GSJS classIds still resolve identically.
    assert.equal(cubimalFor({ classId: 'npc_quest_giver_widget' }), 'npc_cubimal_greeterbot');
    assert.equal(cubimalFor({ classId: 'npc_newxp_dustbunny' }), 'npc_cubimal_dustbunny');
    assert.equal(cubimalFor({ classId: 'npc_bureaucrat' }), 'npc_cubimal_bureaucrat');

    // npc_chicken still has no cubimal likeness (faithful to Glitch).
    assert.equal(cubimalFor({ classId: 'npc_chicken' }), null);
    assert.equal(cubimalFor('npc_chicken'), null);
    assert.ok(!Object.hasOwn(CUBIMAL_LIKENESS, 'npc_chicken'));

    // Give a cubimal verb enables for all three aliases when quest is active and player carries the cubimal.
    const qs = createQuestState();
    acceptOffer(qs, 'mini_me_mini_you', { inv: {}, now: 1 });
    assert.equal(giveCubimalVerb({ classId: 'npc_quest_widget', label: 'Greeterbot' }, qs, { npc_cubimal_greeterbot: 1 }, []).enabled, true);
    assert.equal(giveCubimalVerb({ classId: 'npc_dustbunny', label: 'Dust Bunny' }, qs, { npc_cubimal_dustbunny: 1 }, []).enabled, true);
    assert.equal(giveCubimalVerb({ classId: 'npc_back_alley_bureaucrat', label: 'Bureaucrat' }, qs, { npc_cubimal_bureaucrat: 1 }, []).enabled, true);
    assert.equal(giveCubimalVerb({ classId: 'npc_chicken', label: 'Chicken' }, qs, { npc_cubimal_chick: 1 }, []), null);
  });

  it('Mail Dispatcher pickup frog registers with classId npc_yoga_frog, gets Give a cubimal to via extraVerbs, and unregisters cleanly', async () => {
    const realPixi = globalThis.PIXI;
    const realImage = globalThis.Image;
    const realDoc = globalThis.document;
    mock.timers.enable({ apis: ['Date'], now: 5_000_000 });
    globalThis.PIXI = fakePixi();
    globalThis.Image = class { set src(v) { this._src = v; } };
    globalThis.document = { baseURI: 'http://groddle.test/', createElement: () => ({ getContext() {} }) };

    try {
      const { mailCourierFeature } = await import('../public/js/features/mail-courier-feature.js?v=d6445cee');
      questVerbsFeature.restore({});
      mailCourierFeature.restore({});

      const registered = [];
      const unregistered = [];
      const mailboxSprite = { x: 800, y: 600, destroyed: false };
      const mailbox = { classId: 'npc_mailbox', sprite: mailboxSprite };
      const messages = [];
      let mailOpen = false;
      const qs = createQuestState();
      const inv = { npc_cubimal_frog: 1 };
      const achieved = [];
      const said = [];

      const engine = {
        started: true,
        streetTsid: 'RH_HOME_EXT',
        PIXI: globalThis.PIXI,
        entityLayer: new globalThis.PIXI.Container(),
        player: { x: 700, y: 600 },
        interactables: [mailbox],
        questState: qs,
        inv,
        homeContext: () => ({ inHome: true, place: 'street', owned: true }),
        param: () => null,
        query: () => null,
        mailMessages: () => messages,
        mailboxOpen: () => mailOpen,
        openMailbox: () => { mailOpen = true; },
        register: (t) => { registered.push(t); return t; },
        unregister: (t) => {
          unregistered.push(t);
          if (t?.sprite && !t.sprite.destroyed) t.sprite.destroy();
        },
        say: (target, text) => said.push({ target, text }),
        achievement: (counter, amount) => achieved.push([counter, amount]),
        playSound() {},
        setData() {},
        pushActivity() {},
        toast() {},
        refreshPack() {},
        updateHud() {},
        save() {},
      };

      // 1. Tick on home street -> Mail Dispatcher spawns.
      mailCourierFeature.onStreetClear(engine);
      mock.timers.tick(500);
      mailCourierFeature.onTick(16, Date.now(), engine);
      const stationTarget = registered.find((t) => t.classId === 'npc_mail_dispatcher');
      assert.ok(stationTarget, 'Mail Dispatcher registered');

      // 2. Send a parcel from the Mail Dispatcher to trigger spawnPickup.
      assert.equal(mailCourierFeature.runVerb(stationTarget, 'send_mail', engine), true);
      messages.push({ id: 'm1', outgoing: true, attachment: { classTsid: 'apple', count: 1 } });
      mailOpen = false;
      mailCourierFeature.onTick(16, Date.now(), engine);
      mock.timers.tick(PARCEL.prepareMs + 10);
      mailCourierFeature.onTick(16, Date.now(), engine);
      mock.timers.tick(PARCEL.waitingMs + 10);
      mailCourierFeature.onTick(16, Date.now(), engine);

      const pickupFrog = registered.find((t) => t.classId === 'npc_yoga_frog');
      assert.ok(pickupFrog, 'pickup frog registered with classId npc_yoga_frog');
      assert.equal(pickupFrog.featureId, 'mail-courier');
      assert.equal(pickupFrog.label, 'AFLC Frog');

      // 3. Through feature-host: no quest active -> empty verb list; quest active -> Give a cubimal to attached via extraVerbs!
      const host = createFeatureHost([mailCourierFeature, questVerbsFeature]);
      assert.deepEqual(host.verbsFor(pickupFrog, engine), []);

      acceptOffer(qs, 'mini_me_mini_you', { inv: {}, now: 1 });
      const verbs = host.verbsFor(pickupFrog, engine);
      assert.equal(verbs.length, 1);
      assert.equal(verbs[0].id, GIVE_CUBIMAL_VERB);
      assert.equal(verbs[0].enabled, true);

      // 4. Giving npc_cubimal_frog succeeds!
      assert.equal(questVerbsFeature.runVerbOverride(pickupFrog, GIVE_CUBIMAL_VERB, engine), true);
      assert.equal(inv.npc_cubimal_frog || 0, 0);
      assert.deepEqual(achieved, [['cubimal_given:npc_cubimal_frog', 1]]);
      assert.equal(said.length, 1);

      // 5. Leaving the street unregisters the pickup frog cleanly.
      mailCourierFeature.onStreetClear(engine);
      assert.ok(unregistered.includes(pickupFrog), 'pickup frog unregistered on street clear');
      questVerbsFeature.restore({});
    } finally {
      mock.timers.reset();
      globalThis.PIXI = realPixi;
      globalThis.Image = realImage;
      globalThis.document = realDoc;
    }
  });

  it('Encyclopedia mini_me_mini_you note clarifies Chicks/Chickens, Butlers, and other non-NPC cubimals without em/en-dashes', () => {
    const buildSrc = readFileSync(join(root, 'tools/encyclopedia/build.mjs'), 'utf8');
    const lineMatch = buildSrc.match(/return `<p>(Any \$\{fmt\(num\)\} different cubimals count[^<]+)<\/p>/);
    assert.ok(lineMatch, 'mini_me_mini_you cubimal note found in build.mjs');
    const note = lineMatch[1];
    assert.match(note, /A Butler takes none\./);
    assert.match(note, /Chicks.*Chickens/i);
    assert.match(note, /no recipient/i);
    assert.ok(!/[—–]/.test(note), 'no em-dashes or en-dashes in encyclopedia copy');
  });
});
