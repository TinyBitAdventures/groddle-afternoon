/**
 * Evening check fixes (2026-12-21):
 * - #1698 (R6): Master of Many Doors (real_estate_deed_2) online boot-order race left base abode
 *   count at 0/3 when loading directly into Your House before realtimeClient attached.
 * - #1700 (R89): Bureaucratic Hall left exit door / right wall one-way room barriers so avatars
 *   stop cleanly in front of the angled glass doors instead of clipping off-screen.
 * - Chat (montuos, Bunny): harden realtimeTicket() and save-store.js to retry once with a fresh
 *   nonce on 401 rest_not_logged_in before declaring signed-out.
 *
 * Run: node --test tests/dec21-evening-fixes.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, it } from 'node:test';
import { HALL, HALL_BARRIERS, HALL_LAYOUT } from '../public/js/bureaucratic-hall.js?v=ba77b1c8';
import { HALL_ENTER_VERB, bureaucraticHallsFeature } from '../public/js/features/bureaucratic-halls-feature.js?v=b76b0f71';
import { quarterFeature, _resetQuarter } from '../public/js/features/quarter-feature.js?v=a063957f';
import { ABODE_DEED_EVENTS, REAL_ESTATE_DEED_2 } from '../public/js/abode-deed-quests.js?v=7de118f0';
import { HELL_BAR_ARRIVE, HELL_BAR_TSID, HELL_BAR_WALK_LEFT, HELL_BAR_WALK_RIGHT, STOOLS, hellBarStreet } from '../public/js/hell-bar.js?v=326bbba4';
import { barriersScreen, platformsScreen } from '../public/js/street-model.js?v=4ded635c';
import { stepAvatar } from '../public/js/avatar-step.js?v=3ace8bc7';
import { createMinnAccount } from '../public/js/minn-account.js?v=e97e2ee1';
import { createMultiplayerSaveStore } from '../public/js/save-store.js?v=73050a51';

const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));

describe('#1698 Master of Many Doors online holdings sync on boot', () => {
  beforeEach(() => _resetQuarter());

  it('fetches holdings in syncAbodeDeedQuests after boot when onStreetEnter ran before realtimeClient attached', async () => {
    const achievements = [];
    let client = null;
    const engine = {
      mode: 'multiplayer',
      started: true,
      pc: { level: 55, currants: 800000 },
      street: { tsid: 'RH_HOME_INT' },
      questState: {
        active: {
          [REAL_ESTATE_DEED_2]: {
            progress: {
              [ABODE_DEED_EVENTS.level35]: 35,
              [ABODE_DEED_EVENTS.allThreeAbodes]: 0,
              [ABODE_DEED_EVENTS.towerMultiFloor]: 1,
              [ABODE_DEED_EVENTS.streets150]: 150,
            },
          },
        },
        completed: ['real_estate_deed_1'],
      },
      visitedStreets: () => Array.from({ length: 200 }, (_, i) => `S${i}`),
      homeContext: () => ({ owned: true, inHome: true, room: 'interior' }),
      homeShortcutsChanged() {},
      setData() {},
      param: () => null,
      achievement: (name, amt) => {
        achievements.push([name, amt]);
        const p = engine.questState.active[REAL_ESTATE_DEED_2].progress;
        p[name] = (p[name] || 0) + amt;
      },
      query: (hook) => (hook === 'realtimeClient' ? client : null),
    };

    const keep = { document: globalThis.document, boot: globalThis.GRODDLE_MP_BOOT, fetch: globalThis.fetch };
    globalThis.document = { baseURI: 'https://groddle.localhost/play/online/' };
    globalThis.GRODDLE_MP_BOOT = { player: { id: 520 }, nonce: 'abcdef0123' };
    let quarterFetches = 0;
    globalThis.fetch = async () => {
      quarterFetches += 1;
      return new Response(
        JSON.stringify({
          street: 'GDOBRNDMU2V2Q34',
          lots: [],
          mine: null,
          held: {
            lot: { street: 'GQRMM1100BLOCK1', lot: 1105, paid: 4000 },
            apartment: { street: 'GDOBRNDMU2V2Q34', lot: 240, paid: 1500 },
            treehouse: { street: 'GTRFL1100BLOCK1', lot: 1125, paid: 2000 },
          },
          holdings: [
            { street: 'GQRMM1100BLOCK1', lot: 1105, kind: 'lot', paid: 4000 },
            { street: 'GDOBRNDMU2V2Q34', lot: 240, kind: 'apartment', paid: 1500 },
            { street: 'GTRFL1100BLOCK1', lot: 1125, kind: 'treehouse', paid: 2000 },
          ],
          slots: { bonusUnlocked: 1, counts: { lot: 1, apartment: 1, treehouse: 1 }, tiers: [{ tier: 1, unlocked: true }] },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    };

    try {
      // Boot step 1: onStreetEnter runs BEFORE realtimeClient attaches (Dr Flavius's boot race)
      quarterFeature.onStreetEnter({ tsid: 'RH_HOME_INT' }, engine);
      assert.equal(quarterFetches, 0, 'no realtimeClient yet during boot onStreetEnter');

      // Boot step 2: realtimeClient attaches, next tick runs syncAbodeDeedQuests
      client = { me: { id: 520 }, on: () => () => {}, send: () => true };
      quarterFeature.onTick(16, Date.now() + 2000, engine);
      await wait(40);

      assert.equal(quarterFetches, 1, 'syncAbodeDeedQuests fetched online holdings once realtimeClient attached');
      assert.equal(
        engine.questState.active[REAL_ESTATE_DEED_2].progress[ABODE_DEED_EVENTS.allThreeAbodes],
        3,
        'allThreeAbodes immediately updated from 0/3 to 3/3'
      );
    } finally {
      globalThis.document = keep.document;
      globalThis.GRODDLE_MP_BOOT = keep.boot;
      globalThis.fetch = keep.fetch;
    }
  });
});

describe('#1700 Bureaucratic Hall one-way room barriers', () => {
  beforeEach(() => bureaucraticHallsFeature._reset());

  it('defines one-way left and right room end walls inside the angled exit doorframe and right edge', () => {
    assert.equal(HALL_BARRIERS.length, 2);
    const left = HALL_BARRIERS.find((b) => b.id === 'wall_bhall_left');
    const right = HALL_BARRIERS.find((b) => b.id === 'wall_bhall_right');
    assert.ok(left && right);
    assert.equal(left.x, HALL_LAYOUT.walkLeft);
    assert.equal(left.pc_perm, 1, 'stops leftward walk, lets saved spot left of wall walk back in');
    assert.ok(left.x > HALL_LAYOUT.exitX && left.x < HALL_LAYOUT.arrival.x, 'between exit door center and arrival');
    assert.equal(right.x, HALL_LAYOUT.walkRight);
    assert.equal(right.pc_perm, -1, 'stops rightward walk at right room edge');
    assert.equal(left.h, HALL.height);
    assert.equal(right.h, HALL.height);
  });

  it('enterHall passes HALL_BARRIERS into enterScene', () => {
    const scenes = [];
    const sprite = () => ({ anchor: { set() {} }, position: { set() {} }, scale: { set() {} } });
    const engine = {
      streetTsid: 'GLI32G3NUTD100I',
      player: { x: 1101, y: 847 },
      interactables: [],
      entityLayer: { addChild() {} },
      transientInstance: () => false,
      travelGate: () => ({ ok: true }),
      bureaucraticHall: () => ({ layer: { platformsScreen: [{ id: 'floor' }] }, clerk: sprite, sprite }),
      enterScene: (scene) => scenes.push(scene),
      register: (t) => t,
      playSound() {},
      setData() {},
      param: () => null,
    };
    const ok = bureaucraticHallsFeature.runVerbOverride(
      { classId: 'street_door', door: { id: 'door_1300484753304', x: 1101, y: 847 } },
      HALL_ENTER_VERB,
      engine
    );
    assert.equal(ok, true);
    assert.equal(scenes.length, 1);
    assert.deepEqual(scenes[0].barriers.map((b) => [b.id, b.x, b.pc_perm]), [
      ['wall_bhall_left', HALL_LAYOUT.walkLeft, 1],
      ['wall_bhall_right', HALL_LAYOUT.walkRight, -1],
    ]);
  });
});

describe('Mid-game sign-in hardening: 401 rest_not_logged_in refreshes nonce once before signing out', () => {
  it('realtimeTicket refreshes nonce on 401 rest_not_logged_in instead of immediately throwing 401', async () => {
    let calls = 0;
    const acct = createMinnAccount({
      baseUri: 'https://groddle.localhost/play/online/',
      nonce: '0000000000',
      fetch: async (url) => {
        if (String(url).includes('action=rest-nonce')) {
          return { ok: true, status: 200, headers: { get: () => null }, text: async () => 'fedcba9876' };
        }
        calls += 1;
        if (calls === 1) {
          return {
            ok: false,
            status: 401,
            headers: { get: () => null },
            json: async () => ({ code: 'rest_not_logged_in', message: 'Not logged in' }),
          };
        }
        return {
          ok: true,
          status: 200,
          headers: { get: () => null },
          json: async () => ({ ticket: 'fresh-ticket', expiresIn: 60, path: '/ws' }),
        };
      },
    });
    const res = await acct.realtimeTicket();
    assert.equal(res.ticket, 'fresh-ticket');
    assert.equal(calls, 2);
  });

  it('save-store retries once with fresh nonce on 401 rest_not_logged_in before transitioning to signed-out', async () => {
    let saves = 0;
    const states = [];
    const boot = {
      saveUrl: 'https://groddle.localhost/wp-json/groddle/v1/save',
      nonceUrl: 'https://groddle.localhost/wp-admin/admin-ajax.php?action=rest-nonce',
      nonce: '0000000000',
      version: 1,
      updatedAt: null,
      serverNow: null,
      entries: {},
      player: { id: 7, name: 'Ada' },
      writer: 'dev-1',
    };
    const store = createMultiplayerSaveStore({
      boot,
      scope: {},
      onState: (s) => states.push(s),
      fetch: async (url, init) => {
        if (String(url).includes('action=rest-nonce')) {
          return { ok: true, status: 200, headers: { get: () => null }, text: async () => '1234567890' };
        }
        if (init?.method === 'PUT') {
          saves += 1;
          if (saves === 1) {
            return {
              ok: false,
              status: 401,
              headers: { get: () => null },
              json: async () => ({ code: 'rest_not_logged_in' }),
            };
          }
          return {
            ok: true,
            status: 200,
            headers: { get: () => null },
            json: async () => ({ version: 2, savedAt: Date.now() }),
          };
        }
        return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ version: 1, data: {} }) };
      },
    });
    store.set('playerState', JSON.stringify({ level: 10 }));
    const endState = await store.flush();
    assert.equal(endState, 'saved');
    assert.equal(saves, 2);
    assert.ok(!states.includes('signed-out'));
  });
});

describe('#1703 Hell Bar one-way corner barriers', () => {
  it('places one-way barriers inside the left and right dark corners and stops walking past them', () => {
    const street = hellBarStreet();
    const left = street.barriers.find((b) => b.id === 'wall_hb_left');
    const right = street.barriers.find((b) => b.id === 'wall_hb_right');
    assert.ok(left && right);
    assert.equal(left.x, HELL_BAR_WALK_LEFT);
    assert.equal(left.pc_perm, 1, 'blocks walking left into left dark corner, allows walking back in');
    assert.equal(right.x, HELL_BAR_WALK_RIGHT);
    assert.equal(right.pc_perm, -1, 'blocks walking right into right dark corner, allows walking back in');
    assert.ok(left.x < HELL_BAR_ARRIVE.x, 'left wall sits left of arrival');
    assert.ok(right.x > Math.max(...STOOLS), 'right wall sits right of all stools');

    const plats = platformsScreen(street);
    const barriers = barriersScreen(street);
    const floorY = plats.find((p) => p.id === 'plat_hb_floor').y1;
    const worldW = street.bounds.r - street.bounds.l;
    const worldH = street.bounds.b - street.bounds.t;
    const stepOpts = { platforms: plats, barriers, worldW, worldH, ground: () => floorY };

    // Walking left from arrival stops at HELL_BAR_WALK_LEFT:
    const bL = { x: HELL_BAR_ARRIVE.x, y: floorY, vx: -4, vy: 0, onGround: true };
    for (let i = 0; i < 120; i += 1) {
      bL.vx = -4;
      stepAvatar(bL, stepOpts);
    }
    assert.ok(bL.x >= HELL_BAR_WALK_LEFT - 1, `walked past left wall: x=${bL.x}`);

    // Walking right from arrival stops at HELL_BAR_WALK_RIGHT:
    const bR = { x: HELL_BAR_ARRIVE.x, y: floorY, vx: 4, vy: 0, onGround: true };
    for (let i = 0; i < 400; i += 1) {
      bR.vx = 4;
      stepAvatar(bR, stepOpts);
    }
    assert.ok(bR.x <= HELL_BAR_WALK_RIGHT + 1, `walked past right wall: x=${bR.x}`);

    // One-way recovery: an avatar saved in the right dark corner can still walk back left into the bar:
    const bRecover = { x: 1430, y: floorY, vx: -4, vy: 0, onGround: true };
    for (let i = 0; i < 120; i += 1) {
      bRecover.vx = -4;
      stepAvatar(bRecover, stepOpts);
    }
    assert.ok(bRecover.x < HELL_BAR_WALK_RIGHT - 20, `stuck behind right one-way wall: x=${bRecover.x}`);

    // Built street JSON matches hellBarStreet():
    const built = JSON.parse(readFileSync(new URL(`../public/assets/streets/${HELL_BAR_TSID}.json`, import.meta.url), 'utf8'));
    assert.deepEqual(built.barriers, street.barriers);
  });
});

describe('#1702 Visitor home-street mailbox opens your inbox to receive packages', () => {
  it('registers spots.mailbox on visited home streets and opens the mail panel atMailbox=true', () => {
    const nbSrc = readFileSync(new URL('../public/js/features/neighbours-mp-feature.js', import.meta.url), 'utf8');
    const homesSrc = readFileSync(new URL('../public/js/features/homes-feature.js', import.meta.url), 'utf8');
    assert.match(nbSrc, /t\.mailbox\s*=\s*engine\.register\(\{\s*classId:\s*'npc_mailbox',\s*featureId:\s*NEIGHBOURS_MP_FEATURE_ID/);
    assert.match(nbSrc, /target\.classId === 'npc_mailbox' && target\.featureId === NEIGHBOURS_MP_FEATURE_ID[\s\S]*?id:\s*'view_inbox',\s*label:\s*'Check Mail'/);
    assert.match(nbSrc, /verbId === 'view_inbox' && target\.classId === 'npc_mailbox' && target\.featureId === NEIGHBOURS_MP_FEATURE_ID[\s\S]*?engine\.openMailbox\?\.\(\{\s*atMailbox:\s*true\s*\}\)/);
    assert.match(homesSrc, /mailbox\._worldHitW = 70;\s*mailbox\._worldHitH = 140;/);
  });
});

describe('Pre-release red-team hardening: abode sale packs husbandry sticks/machines + drops ground_eat guard', () => {
  it('apartmentGiveBack and treehouseGiveBack pack placed Magic Sticks, Remote Herdkeeping machines, and collected output into Moving Boxes and clear the slot', () => {
    const homesSrc = readFileSync(new URL('../public/js/features/homes-feature.js', import.meta.url), 'utf8');
    assert.match(homesSrc, /function husbandryGiveBackStacks\(engine, tsid\)/);
    // One packing for every kind of home, given that room's own key (run whole in tests/home-giveback-lossless.test.js).
    assert.match(homesSrc, /function homePacking\(engine, \{ key,[\s\S]{0,900}const herd = husbandryGiveBackStacks\(engine, key\);/);
    for (const name of ['apartmentGiveBack', 'treehouseGiveBack']) {
      const at = homesSrc.indexOf(`export function ${name}(`);
      const body = homesSrc.slice(at, homesSrc.indexOf('\n}\n', at));
      assert.match(body, /homePacking\(engine, \{ key/, name);
      assert.match(body, /clearHusbandrySlot\(engine, key\);/, name);
    }
  });

  it('drops-mp-feature tracks in-flight eating set and restores stack on ground_eat_denied', () => {
    const dropsSrc = readFileSync(new URL('../public/js/features/drops-mp-feature.js', import.meta.url), 'utf8');
    assert.match(dropsSrc, /const eating = new Map\(\);/);
    assert.match(dropsSrc, /client\.on\('msg:ground_eat_denied'/);
    assert.match(dropsSrc, /eating\.has\(s\.id\)/);
  });
});
