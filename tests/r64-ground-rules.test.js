/**
 * Root R64, second lane (Austin 2026-12-01): Glitch's own drop and pickup rules the scan
 * (tools/items/drop-pickup-rules.mjs) had left open.
 *
 * 1. "Owner only, like Glitch": a rare item (rare_item canPickup, antique_spigot.js 326-334) on the
 *    shared ground comes up only for its dropper: the game greys Pick up with "This does not belong to
 *    you!", the realtime server (drops.go) and the site (LedgerDrop::give) refuse the take.
 * 2. The seven smaller ones: machine parts beside a machine that takes them (machine_part_base canDrop),
 *    Pig Bait in a race (pig_bait.js canDrop), a Glitchmas Cracker being pulled (verbs.drop), the Conch
 *    after the pilgrimage until blown (verbs.drop / verbs.pickup), notes on a greeting street (note.js
 *    canPickup), a Cup of Water (verbs.pickup {state: null}) and the Faded Heart away from home
 *    (verbs.pickup houses_is_at_home).
 * Run: node --test tests/r64-ground-rules.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { GROUND_RULE_TEXT, RARE_ITEM_CLASSES, groundPickupRule, isGreetingStreet, rarePickupRule } from '../public/js/ground-rules.js?v=0986a9b4';
import { groundRulesFeature } from '../public/js/features/ground-rules-feature.js?v=71907b32';
import { HOME_MACHINE_TEXT, PART_DROP_RADIUS, partDropMachine } from '../public/js/home-machines.js?v=6c068651';
import { createFeatureHost } from '../public/js/feature-host.js?v=b695918d';
import { dropsMpFeature } from '../public/js/features/drops-mp-feature.js?fresh=r64rare';
import { RULES, dropPickupReport, GSJS_ITEMS } from '../tools/items/drop-pickup-rules.mjs';
import { GAME_DIR, HAS_SERVER, HAS_SITE, SITE_DIR, serverPath } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const GSJS = join(GAME_DIR, '..', 'glitch-GameServerJS', 'items');
const noGsjs = existsSync(GSJS) ? false : 'needs glitch-GameServerJS beside the game';
const TRADE = JSON.parse(readFileSync(join(GAME_DIR, 'public/assets/content/trade-items.json'), 'utf8'));

describe('rare items: only the owner, the dropper (rare_item canPickup)', () => {
  it('is every rare_item class in GameServerJS', { skip: noGsjs }, () => {
    const rare = readdirSync(GSJS).filter((f) => f.endsWith('.js') && /^var parent_classes = \[[^\]]*"rare_item"/m.test(readFileSync(join(GSJS, f), 'utf8'))).map((f) => f.slice(0, -3)).sort();
    assert.deepEqual([...RARE_ITEM_CLASSES].sort(), rare);
    const line = readFileSync(join(GSJS, 'antique_spigot.js'), 'utf8');
    assert.match(line, /if \(owner != pc\.tsid\) return \{ok: 0, error: "This does not belong to you!"\};/);
    assert.equal(GROUND_RULE_TEXT.rare, 'This does not belong to you!');
  });

  it('the trade table marks them rare, for the server and (through the economy table) the site', () => {
    const marked = Object.entries(TRADE.items).filter(([, r]) => r.rare).map(([c]) => c).sort();
    assert.deepEqual(marked, RARE_ITEM_CLASSES.filter((c) => TRADE.items[c]).sort());
    assert.ok(marked.includes('stoot_barfield_pullstring_doll') && marked.includes('antique_spigot'));
    if (HAS_SERVER) assert.deepEqual(JSON.parse(readFileSync(serverPath('data', 'trade.json'), 'utf8')).items.antique_spigot.rare, true);
    if (HAS_SITE) assert.equal(JSON.parse(readFileSync(join(SITE_DIR, 'data/economy.json'), 'utf8')).items.antique_spigot.rare, 1);
  });

  it('pure: someone else\'s rare stack is refused, the dropper\'s own and ordinary stacks are not', () => {
    assert.equal(rarePickupRule('stoot_barfield_pullstring_doll', 7, 9), 'This does not belong to you!');
    assert.equal(rarePickupRule('stoot_barfield_pullstring_doll', 7, 7), '');
    assert.equal(rarePickupRule('apple', 7, 9), '');
  });

  describe('online: the shared stack\'s menu and any other way up (drops-mp-feature)', () => {
    const OP = 'drop-00000000000000c1';
    const OP2 = 'drop-00000000000000c2';
    const handlers = {};
    const client = {
      state: 'online',
      street: 'LA5101HF7F429V',
      me: { id: 9, name: 'Bo' },
      sent: [],
      on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; },
      send(kind, payload) { this.sent.push([kind, payload]); return true; },
      emit(ev, msg) { for (const fn of handlers[ev] || []) fn(msg); },
    };
    let host;
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: 'GA5101HF7F429V',
      inv: {},
      player: { x: 1000, y: -100 },
      droppedItems: { version: 1, nextId: 1, streets: {} },
      query(hook, ...args) {
        if (hook === 'realtimeClient') return client;
        return host.query(hook, ...args);
      },
      collect: () => [],
      redrawDroppedStacks: () => {},
      setData: () => {},
      toast: () => {},
      pushActivity: () => {},
      playSound: () => {},
      refreshPack: () => {},
      save: () => {},
    };
    before(async () => {
      globalThis.document = { baseURI: 'https://groddle.localhost/' };
      globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
      globalThis.fetch = async (url) => {
        const body = String(url).includes('trade-items.json') ? TRADE : { drops: [] };
        return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
      };
      host = createFeatureHost([dropsMpFeature]);
      dropsMpFeature.init(engine);
      dropsMpFeature.onTick(16, 0, engine);
      await new Promise((r) => setTimeout(r, 30));
    });
    after(() => {
      delete globalThis.document;
      delete globalThis.GRODDLE_MP_BOOT;
      delete globalThis.fetch;
      delete globalThis.groddleDrops;
    });
    const target = (id, classTsid, byId) => ({ classId: 'dropped_item', worldItemId: id, state: { id, classTsid, count: 1, shared: true, by: { id: byId, name: 'Ada' } } });
    const verbs = () => [{ id: 'pickup', label: 'pick up', enabled: true }, { id: 'pull_string', label: 'pull string', enabled: true }];

    it('greys Pick up on another player\'s rare stack with Glitch\'s line, and refuses every other way up', () => {
      const doll = target(OP, 'stoot_barfield_pullstring_doll', 7);
      const out = dropsMpFeature.decorateVerbs(doll, verbs(), engine);
      assert.deepEqual(out.map((v) => [v.id, v.enabled, v.reason || '']), [['pickup', false, 'This does not belong to you!'], ['pull_string', true, '']], 'Pull string stays anyone\'s');
      assert.equal(dropsMpFeature.groundPickupRefused(doll, engine), 'This does not belong to you!');
    });

    it('leaves the dropper\'s own rare stack and an ordinary stack alone', () => {
      assert.equal(dropsMpFeature.decorateVerbs(target(OP, 'stoot_barfield_pullstring_doll', 9), verbs(), engine), null);
      assert.equal(dropsMpFeature.decorateVerbs(target(OP2, 'apple', 7), verbs(), engine), null);
      assert.equal(dropsMpFeature.groundPickupRefused(target(OP2, 'apple', 7), engine), null);
    });

    it('game.js gives a shared stack\'s target who dropped it', () => {
      const game = readFileSync(join(GAME_DIR, 'public/game.js'), 'utf8');
      assert.match(game, /\.\.\.\(stack\.shared \? \{ shared: true, \.\.\.\(stack\.by\?\.id \? \{ by: \{ id: Number\(stack\.by\.id\) \|\| 0, name: String\(stack\.by\.name \|\| ''\) \} \} : \{\}\) \} : \{\}\),/);
    });
  });

  it('the server refuses the take (drops.go)', { skip: HAS_SERVER ? false : 'no server checkout' }, () => {
    const go = readFileSync(serverPath('drops.go'), 'utf8');
    assert.match(go, /if m\.rareOf\(s\) && s\.By != cl\.ID\(\) \{\n\t\tm\.refusePick\(cl, s\.ID, "rare", pickTextRare\)/);
    assert.match(go, /pickTextRare\s+= "This does not belong to you!"/);
  });
});

describe('the site refuses a take of someone else\'s rare stack (LedgerDrop::give)', () => {
  function mysql() {
    const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
    if (env) {
      const [host, user, ...pass] = env.split(/\s+/);
      return { host, user, pass: pass.join(' ') };
    }
    const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
    if (!existsSync(cfg)) return null;
    const text = readFileSync(cfg, 'utf8');
    const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
    const host = def('DB_HOST');
    const user = def('DB_USER');
    return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
  }
  const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
  const db = mysql();
  const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
  const skip = (!existsSync(join(SITE_DIR, 'src/LedgerDrop.php')) && 'no site repo')
    || phpSkip('mysqli')
    || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
    || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');
  let r;
  before(() => {
    if (skip) return;
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/drops/ledger-drop-rare.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('only the dropper takes a rare stack; anyone takes an ordinary one', { skip }, () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
    assert.deepEqual(r.rare, [true, false]);
    assert.deepEqual(r.dropDoll, { status: 'settled' });
    assert.deepEqual(r.boTakesDoll, { status: 'refused', why: 'rare', text: 'This does not belong to you!' });
    assert.deepEqual(r.boTakesPart, { status: 'refused', why: 'rare', text: 'This does not belong to you!' });
    assert.deepEqual(r.afterBo, { status: 'ground', bo: 0 });
    assert.equal(r.adaTakesDoll.status, 'settled');
    assert.deepEqual(r.afterAda, { status: 'taken', ada: 1 });
    assert.equal(r.boAfter.why, 'gone');
    assert.equal(r.boTakesApples.status, 'settled');
    assert.equal(r.boApples, 3);
  });
});

describe('the seven smaller rules', () => {
  const engine = (over = {}) => ({ streetTsid: 'GA5101HF7F429V', questState: { completed: [] }, homeContext: () => ({ inHome: false, owned: true }), query: () => null, ...over });
  const dropped = (classTsid) => ({ classId: 'dropped_item', state: { id: 'w1', classTsid, count: 1 } });
  const pickupRow = (t, e) => groundRulesFeature.decorateVerbs(t, [{ id: 'pickup', enabled: true }], e)?.[0] ?? null;

  it('notes: none comes up on a greeting street (note.js canPickup; location.js isGreetingLocation)', { skip: noGsjs }, () => {
    assert.match(readFileSync(join(GSJS, 'note.js'), 'utf8'), /if \(c_type == 'street' && this\.container\.isGreetingLocation\(\)\)\{\n\t\treturn \{ok: 0\};/);
    for (const street of ['GA952QGCH3D31E2', 'GA9U0VLRB0D2JES', 'LA9U0VLRB0D2JES']) assert.equal(isGreetingStreet(street), true, street);
    assert.equal(isGreetingStreet('GA5101HF7F429V'), false);
    for (const c of ['note', 'teleportation_script', 'glitchmas_card']) {
      assert.equal(pickupRow(dropped(c), engine({ streetTsid: 'GA952QGCH3D31E2' })).reason, GROUND_RULE_TEXT.note, c);
      assert.equal(pickupRow(dropped(c), engine()), null, `${c} elsewhere`);
    }
    assert.equal(groundRulesFeature.groundPickupRefused(dropped('note'), engine({ streetTsid: 'GA9U0VLRB0D2JES' })), GROUND_RULE_TEXT.note);
    assert.equal(groundPickupRule('apple', { street: 'GA952QGCH3D31E2' }), '');
  });

  it('a Cup of Water is never picked back up (cup_of_water.js verbs.pickup {state: null})', { skip: noGsjs }, () => {
    assert.match(readFileSync(join(GSJS, 'cup_of_water.js'), 'utf8'), /verbs\.pickup = \{[\s\S]*?"conditions"\t\t\t: function\(pc, drop_stack\)\{\n\n\t\treturn \{state:null\};/);
    assert.equal(pickupRow(dropped('cup_of_water'), engine()).enabled, false);
    assert.equal(groundRulesFeature.groundPickupRefused(dropped('cup_of_water'), engine()), GROUND_RULE_TEXT.cup);
  });

  it('the Faded Heart comes up at home only (faded_heart.js houses_is_at_home)', { skip: noGsjs }, () => {
    assert.match(readFileSync(join(GSJS, 'faded_heart.js'), 'utf8'), /if \(pc\.houses_is_at_home\(\)\) return \{state:'enabled'\};\n\t\treturn \{state:null\};/);
    assert.equal(pickupRow(dropped('faded_heart'), engine()).reason, GROUND_RULE_TEXT.heart);
    assert.equal(pickupRow(dropped('faded_heart'), engine({ homeContext: () => ({ inHome: true, owned: true }) })), null);
  });

  it('the Conch: no drop or pickup after the pilgrimage until it is blown (conch.js verbs.drop, verbs.pickup)', { skip: noGsjs }, () => {
    const src = readFileSync(join(GSJS, 'conch.js'), 'utf8');
    const gate = /"conditions"\t\t\t: function\(pc, drop_stack\)\{\n\n\t\tif \(pc\.has_blown_conch \|\| \(pc\.getQuestStatus\('last_pilgrimage_of_esquibeth'\) != 'done'\)\) \{ \n\t\t\treturn \{state:'enabled'\};\n\t\t\}\n\n\t\treturn \{state:null\};/;
    for (const verb of ['drop', 'pickup']) assert.match(src.slice(src.indexOf(`verbs.${verb} = {`)).split('\n};')[0], gate, verb);
    const done = { questState: { completed: ['last_pilgrimage_of_esquibeth'] } };
    const memory = (row) => ({ query: (hook, quest) => (hook === 'questMemory' && quest === 'last_pilgrimage_of_esquibeth' ? row : null) });
    assert.equal(groundRulesFeature.packDropBlockReason('conch', engine(done)), GROUND_RULE_TEXT.conchDrop);
    assert.equal(pickupRow(dropped('conch'), engine(done)).reason, GROUND_RULE_TEXT.conchPickup);
    assert.equal(groundRulesFeature.packDropBlockReason('conch', engine({ ...done, ...memory({ conchBlown: 1 }) })), null, 'blown');
    assert.equal(pickupRow(dropped('conch'), engine({ ...done, ...memory({ conchBlown: 1 }) })), null);
    assert.equal(groundRulesFeature.packDropBlockReason('conch', engine()), null, 'the quest not done');
    assert.equal(groundRulesFeature.packDropBlockReason('apple', engine(done)), null);
  });

  it('a machine part beside a machine that takes it next goes on, not down (machine_part_base canDrop)', { skip: noGsjs }, () => {
    assert.match(readFileSync(join(GSJS, 'fuelmaker_core.js'), 'utf8'), /var machine = this\.getCloseMachine\(pc\);\n\t\tif \(machine\)\{\n\t\t\treturn \{ok:0\};/);
    assert.equal(PART_DROP_RADIUS, 200);
    const learned = ['engineering_1'];
    const fuelmaker = { classTsid: 'fuelmaker', step: 2, loose: false };
    const stand = { classTsid: 'machine_stand', step: 1 };
    const at = { x: 1000, y: 600, learned };
    assert.equal(partDropMachine('fuelmaker_core', [{ m: fuelmaker, x: 1150, y: 600 }], at), fuelmaker, 'its next part, within 200 px');
    assert.equal(partDropMachine('fuelmaker_core', [{ m: fuelmaker, x: 1250, y: 600 }], at), null, 'too far');
    assert.equal(partDropMachine('blockmaker_engine', [{ m: fuelmaker, x: 1100, y: 600 }], at), null, 'not its next part');
    assert.equal(partDropMachine('fuelmaker_core', [{ m: fuelmaker, x: 1100, y: 600 }], { ...at, learned: [] }), null, 'no Engineering: drops');
    assert.equal(partDropMachine('fuelmaker_case', [{ m: stand, x: 1100, y: 600 }], at), stand, 'a first part beside a standing stand');
    assert.equal(partDropMachine('fuelmaker_core', [{ m: { ...fuelmaker, loose: true }, x: 1100, y: 600 }], at), null, 'a part already being placed');
    assert.equal(HOME_MACHINE_TEXT.partDrop('Fuelmaker'), 'This part goes on the Fuelmaker beside you.');
  });

  it('Pig Bait in a race, and a cracker being pulled, can\'t be dropped (pig_bait.js canDrop, glitchmas_cracker.js verbs.drop)', { skip: noGsjs }, async () => {
    assert.match(readFileSync(join(GSJS, 'pig_bait.js'), 'utf8'), /if \(pc\.location\.is_race\) return \{ok: 0, error: "You can't do that here\."\};/);
    assert.match(readFileSync(join(GSJS, 'glitchmas_cracker.js'), 'utf8'), /return \{state:'disabled', reason:"You have to stop pulling the Glitchmas Cracker before you can drop it\."\};/);
    const races = readFileSync(join(GAME_DIR, 'public/js/features/races-feature.js'), 'utf8');
    assert.match(races, /if \(classTsid !== 'pig_bait'\) return null;\n\s+const tsid = engine\?\.streetTsid;\n\s+return isRaceSceneTsid\(tsid\) \|\| tsid === HOG_HAUL_STREET_ID \? GROUND_RULE_TEXT\.pigBait : null;/);
    const seasons = readFileSync(join(GAME_DIR, 'public/js/features/seasons-feature.js'), 'utf8');
    assert.match(seasons, /if \(classTsid === 'glitchmas_cracker' && cracker\) return SOURCE_LINES\.crackerNoDrop;/);
    const { SOURCE_LINES } = await import('../public/js/seasons.js?v=b3046de4');
    assert.equal(SOURCE_LINES.crackerNoDrop, 'You have to stop pulling the Glitchmas Cracker before you can drop it.');
  });

  it('the feature is registered, and game.js asks it for every way a stack comes up', () => {
    assert.match(readFileSync(join(GAME_DIR, 'public/js/features/index.js'), 'utf8'), /FEATURES\.push\(groundRulesFeature\);/);
    const game = readFileSync(join(GAME_DIR, 'public/game.js'), 'utf8');
    assert.match(game, /const refused = features\.query\('groundPickupRefused', target, engine\);/);
  });
});

describe('the scan: no Glitch drop or pickup rule left open (R64)', { skip: existsSync(GSJS_ITEMS) ? false : 'no GSJS' }, () => {
  it('every open row of the first lane is a remake rule now', () => {
    assert.equal(RULES.filter((e) => e.status === 'open').length, 0);
    const rows = dropPickupReport();
    for (const [cls, kind] of [['stoot_barfield_pullstring_doll', 'pickup'], ['antique_spigot', 'pickup'], ['fuelmaker_core', 'drop'], ['pig_bait', 'drop'], ['glitchmas_cracker', 'drop'], ['conch', 'drop'], ['conch', 'pickup'], ['note', 'pickup'], ['teleportation_script', 'pickup'], ['cup_of_water', 'pickup'], ['faded_heart', 'pickup']]) {
      assert.equal(rows.find((r) => r.cls === cls && r.kind === kind)?.entry?.status, 'remake', `${cls} ${kind}`);
    }
  });
});
