/**
 * Lane hallident (group halls stage 3, Austin 2026-12-08): a group's bank, the hall's hopper and the
 * crest on the site (groddle-afternoon-site src/HallExtras.php). tests/fixtures/hall-extras/hall-extras.php
 * runs the site's classes on a throwaway MariaDB database and drops it. The races start several php
 * processes at the same moment against one database (each its own connection and transaction), so the
 * row locks are what is tested, not a loop. Without the site, the engine, php or a database it skips.
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/hall-extras-site.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { CREST_COLOURS, CREST_SHAPES, CREST_SYMBOLS, POOL_RULE } from '../public/js/hall-extras.js?v=8ef5f898';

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
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const hasExtras = HAS_SITE && existsSync(join(SITE_DIR, 'src/HallExtras.php'));
const skipDb = (!HAS_SITE && 'no site repo')
  || (!hasExtras && 'the site has no src/HallExtras.php (lane hallident)')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

const FIXTURE = join(GAME_DIR, 'tests/fixtures/hall-extras/hall-extras.php');
const ADA = 940;
const BEA = 941;
const CY = 942;
const ED = 944;
const base = () => [...phpArgs, FIXTURE, engineDir, SITE_DIR, db.host, db.user, db.pass];
const run = (args, env = {}) => JSON.parse(execFileSync(PHP, [...base(), ...args], { timeout: 90000, env: { ...process.env, ...env } }).toString());
const op = (p) => `${p}-${randomBytes(8).toString('hex')}`;

/** Every worker at once: each its own php, all waiting for the same moment, then racing. */
function race(dbName, gid, moves) {
  const at = String(Date.now() / 1000 + 1.5);
  return Promise.all(moves.map(([kind, actor, n, id]) => new Promise((resolve, reject) => {
    const child = spawn(PHP, [...base(), 'act', dbName, String(gid), kind, String(actor), String(n), id], { env: { ...process.env, RACE_AT: at } });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.on('error', reject);
    child.on('close', () => {
      try { resolve(JSON.parse(out)); } catch (err) { reject(new Error(`worker said: ${out}`)); }
    });
  })));
}

describe('hallident: the site and the game agree on the crest and the rule', { skip: !hasExtras && 'no site HallExtras.php' }, () => {
  const php = hasExtras ? readFileSync(join(SITE_DIR, 'src/HallExtras.php'), 'utf8') : '';
  const list = (name) => php.match(new RegExp(`public const ${name} = \\[([^\\]]*)\\]`))[1].split(',').map((s) => s.trim().replace(/'/g, ''));
  it('shapes, symbols and colours are the same keys', () => {
    assert.deepEqual(list('SHAPES'), [...CREST_SHAPES]);
    assert.deepEqual(list('SYMBOLS'), ['', ...CREST_SYMBOLS]);
    assert.deepEqual(list('COLOURS'), CREST_COLOURS.map((c) => c.key));
  });
  it('the hopper rule is said the same way', () => {
    assert.ok(php.includes(`POOL_RULE = "${POOL_RULE}"`));
  });
  it('the switch is on unless wp-config turns it off (released in v0.100.0)', () => {
    assert.match(php, /!defined\('GRODDLE_HALL_EXTRAS'\) \|\| constant\('GRODDLE_HALL_EXTRAS'\) !== false/);
  });
  it('the new tables and the box column are declared', () => {
    const m = JSON.parse(readFileSync(join(SITE_DIR, 'minn.json'), 'utf8'));
    for (const t of ['groddle_group_extras', 'groddle_group_bank_log', 'groddle_hall_pool', 'groddle_hall_pool_runs']) assert.ok(m.tables[t], t);
    assert.ok(m.tables.groddle_hall_boxes.some((c) => c.startsWith('pays_to ')));
  });
});

describe('hallident: off with the kill switch', { skip: skipDb }, () => {
  it('routes are missing and a box set to the bank still pays its stocker', () => {
    const r = run(['off'], { HALL_EXTRAS_OFF: '1' });
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.on, false);
    assert.equal(r.show, 404);
    assert.equal(r.box.pays, undefined, 'no pays field while off');
    assert.equal(r.buy.status, 'settled');
    assert.equal(r.income, 14, 'the takings wait on the box for its stocker');
    assert.equal(r.balance, null, 'no bank row');
  });
});

describe('hallident: the bank, the hopper and the crest (throwaway database)', { skip: skipDb }, () => {
  let r;
  before(() => { r = run(['all']); });
  const body = (k) => r[k].body;

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('members see the bank, the hopper and their card; others only the crest', () => {
    const ada = r.viewEmpty.ada.body;
    assert.deepEqual(ada.bank, { balance: 0, mayWithdraw: true, log: [] });
    assert.equal(ada.pool.job, '692');
    const di = r.viewEmpty.di.body;
    assert.equal(di.member, false);
    assert.equal(di.bank, null);
    assert.equal(di.pool, null);
    assert.equal(di.card, null);
  });

  it('a deposit is the member\'s own currants, once per op', () => {
    assert.equal(body('deposit').status, 'settled');
    assert.equal(body('deposit').balance, 120);
    assert.equal(body('depositAgain').again, true);
    assert.equal(r.afterDeposit.balance, 120, 'asked twice, banked once');
    assert.equal(r.afterDeposit.players[BEA].currants, 380);
    assert.equal(body('depositOtherActor').why, 'gone', 'another player cannot reuse an op');
    for (const k of ['depositShort', 'depositZero', 'depositNegative', 'depositString', 'depositOutsider']) assert.equal(body(k).status, 'refused', k);
    assert.equal(body('depositShort').why, 'short');
    assert.equal(body('depositOutsider').why, 'member');
    assert.equal(r.depositBadOp.status, 400);
  });

  it('only the founder and officers withdraw, with a reason, never past the balance', () => {
    assert.equal(body('withdrawMember').why, 'lead');
    assert.equal(body('withdrawNoWhy').why, 'why');
    assert.equal(body('withdrawTooMuch').why, 'balance');
    assert.equal(body('withdrawOfficer').status, 'settled');
    assert.equal(body('withdrawOfficer').why, 'Seeds for the garden', 'one line');
    assert.equal(body('withdrawAgain').again, true);
    assert.equal(body('withdrawFounder').balance, 0);
    assert.equal(body('withdrawEmpty').why, 'balance');
    assert.equal(r.afterWithdraw.players[CY].currants, 150);
    assert.equal(r.afterWithdraw.players[ADA].currants, 2070);
  });

  it('every member reads the ledger: who, how much, why, the balance after', () => {
    assert.deepEqual(r.afterWithdraw.log.map((l) => [l.actor_id, l.kind, l.amount, l.balance, l.why]), [
      [BEA, 'deposit', 120, 120, ''],
      [CY, 'withdraw', 50, 70, 'Seeds for the garden'],
      [ADA, 'withdraw', 70, 0, 'Party'],
    ]);
    const log = r.viewBank.bea.body.bank.log;
    assert.equal(log.length, 3);
    assert.equal(log[0].who.name, 'Zz Ada', 'newest first');
    assert.equal(r.viewBank.bea.body.bank.mayWithdraw, false);
    assert.equal(r.viewBank.di.body.bank, null);
    assert.deepEqual(r.bankNotes.map((c) => c.body.text), [
      "Zz Bea put 120 currants in the group's bank.",
      "Zz Cy took 50 currants from the group's bank: Seeds for the garden",
      "Zz Ada took 70 currants from the group's bank: Party",
    ]);
  });

  it('a shop box pays the bank only when its stocker says so', () => {
    assert.equal(r.paysOther.status, 403);
    assert.equal(r.paysBea.status, 200);
    assert.equal(r.buy.status, 'settled');
    assert.match(r.buy.note, /into the group's bank\.$/);
    assert.equal(r.afterBuy.balance, 14);
    assert.deepEqual(r.boxAfterBuy, { stock: 3, income: 0, pays_to: 'bank' });
    assert.equal(r.boxesView.pays, 'bank');
    assert.equal(r.afterBuy.log.at(-1).kind, 'shop');
    assert.equal(r.afterBuy.log.at(-1).actor_id, BEA, 'in the stocker\'s name');
    assert.equal(r.buyRest.status, 'settled');
    assert.deepEqual(r.boxSoldOut, { class_tsid: '', stock: 0, income: 0, stocked_by: 0, pays_to: 'stocker' }, 'sold out with nothing waiting: free again, back to the stocker rule');
  });

  it('the hopper takes recipe inputs and Fuel Cells from members, and gives back only your own', () => {
    assert.equal(body('putCant').why, 'cant');
    assert.equal(body('putShort').why, 'short');
    assert.equal(body('putOutsider').why, 'member');
    assert.equal(body('putNoHall').why, 'hall');
    for (const k of ['putAda', 'putBea', 'putCy', 'putFuel', 'takeBack']) assert.equal(body(k).status, 'settled', k);
    assert.equal(body('runNoFuel').why, 'fuel');
    assert.equal(body('takeOthers').why, 'yours');
    const pool = r.viewPool;
    assert.deepEqual(pool.hopper, [{ class: '@fuel', n: 50, mine: 0 }, { class: 'plank', n: 16, mine: 4 }]);
    assert.deepEqual(pool.shares.map((s) => s.id).sort(), [ADA, BEA, ED].sort());
  });

  it('a batch needs the skill, the recipe, the count and what it takes', () => {
    assert.equal(body('runSkill').why, 'skill');
    assert.equal(body('runRecipe').why, 'recipe');
    assert.equal(body('runQty').why, 'qty');
    assert.equal(body('runNeed').why, 'need');
    assert.equal(body('runOutsider').why, 'member');
  });

  it('a batch is shared by the value each member\'s things gave it, by mail, once', () => {
    const b = body('run');
    assert.equal(b.status, 'settled');
    assert.deepEqual(b.made, { board: 4 });
    const given = Object.fromEntries(b.shares.map((s) => [s.id, s.items.board || 0]));
    assert.equal(Object.values(given).reduce((a, n) => a + n, 0), 4, 'every board goes to someone');
    // First in, first out: Ada's 12 planks, then Bea's 4; Ed's fuel ran the machine.
    assert.deepEqual(given, { [ADA]: 2, [BEA]: 1, [ED]: 1 });
    assert.equal(body('runAgain').again, true);
    assert.deepEqual(r.runMail.map((m) => [m.to_id, m.class_tsid, m.count]), [[ADA, 'board', 2], [BEA, 'board', 1], [ED, 'board', 1]], 'one letter each, sent once');
    assert.ok(r.runMail.every((m) => m.text === 'Your share of a batch from the hall hopper for Sunday Club.'));
    assert.equal(r.runMailSubject, 'Your share from the hopper');
    assert.deepEqual(r.afterRun.pool, [{ user_id: ED, class_tsid: '@fuel', n: 46 }]);
  });

  it('the founder or an officer may send batches to the group cabinet instead', () => {
    assert.equal(r.modeMember.status, 403);
    assert.equal(r.modeOfficer.status, 200);
    assert.equal(body('runCabinet').mode, 'cabinet');
    assert.deepEqual(r.cabinet[0], { classTsid: 'board', count: 2 });
    assert.deepEqual(body('runCabinet').cabinet?.[0], { classTsid: 'board', count: 2 }, '#1924: cabinet-mode run returns updated cabinet contents');
    assert.equal(body('runCabinet').job, undefined, 'internal job id is stripped from JSON response');
    assert.equal(r.viewRuns[0].mode, 'cabinet');
  });

  it('#1924: cabinet-mode hopper run notifies hall_note (kind=cabinet) and client refreshes cabinet on open', () => {
    const php = readFileSync(join(SITE_DIR, 'src/HallExtras.php'), 'utf8');
    assert.match(php, /post\('hall_note',\s*\['group'\s*=>\s*\$gid,\s*'job'\s*=>\s*\$job,\s*'kind'\s*=>\s*'cabinet'\]\)/);
    const socialJs = readFileSync(join(GAME_DIR, 'public/js/features/group-hall-social-feature.js'), 'utf8');
    assert.match(socialJs, /function openCabinet[\s\S]*?cabinetChanged\(engine,\s*\{\s*group:\s*room\.group\s*\}\)/);
    assert.match(socialJs, /hallCabinetChanged\(gid,\s*contents,\s*engine\)/);
    const extrasJs = readFileSync(join(GAME_DIR, 'public/js/features/hall-extras-feature.js'), 'utf8');
    assert.match(extrasJs, /engine\.query\?\.\('hallCabinetChanged'/);
  });

  it('the crest: founder and officers set it from our keys, anyone sees it', () => {
    assert.equal(r.crestMember.status, 403);
    assert.equal(r.crestBad.status, 400);
    assert.equal(r.crestSame.status, 400, 'two different colours');
    assert.equal(r.crestSet.status, 200);
    assert.deepEqual(r.crestOutsider, { shape: 'heater', symbol: 'leaf', field: 'blue', charge: 'gold' });
    // Job 14's art: the placeholder keys are not taken any more, and a crest kept with them reads as the shield, no symbol.
    assert.equal(r.crestGiant.status, 400);
    assert.deepEqual(r.legacy, { shape: 'heater', symbol: '', field: 'red', charge: 'cream' });
    assert.deepEqual(Object.keys(r.crests.body.crests), ['1']);
    assert.equal(r.crestClear.status, 200);
    const four = { shape: 'heater', symbol: 'leaf', field: 'blue', charge: 'gold' };
    const c = r.cloth;
    assert.equal(c.none, 'heater:leaf:blue:gold', 'white is kept as no cloth');
    assert.deepEqual([c.set.status, c.kept], [200, 'heater:leaf:blue:gold:plum']);
    for (const seen of [c.set.body.crest, c.seen, c.list]) assert.deepEqual(seen, { ...four, cloth: 'plum' });
    assert.deepEqual([c.member, c.bad, c.list2], [403, 400, 400]);
    assert.deepEqual([c.oldGame, c.oldKept], [{ ...four, field: 'red', cloth: 'plum' }, 'heater:leaf:red:gold:plum'], 'four parts from an older game leave the cloth as it was');
    assert.deepEqual([c.white, c.whiteKept], [four, 'heater:leaf:blue:gold']);
    assert.deepEqual([c.six, c.odd], [null, null]);
    assert.equal(r.crestClear.body.crest, null);
    assert.deepEqual(r.kinds, ['bank', 'pool', 'crest']);
  });

  it('the ID card: the charter wall\'s title, else the role; member since', () => {
    assert.equal(r.cards.ada.title, 'Administrator');
    assert.equal(r.cards.bea.title, 'Head Gardener');
    assert.equal(r.cards.cy.title, 'Officer');
    assert.match(r.cards.bea.since, /^\d{4}-\d\d-\d\dT/);
  });
});

describe('hallident: races (many players at once, one database)', { skip: skipDb }, () => {
  let setup;
  before(() => { setup = run(['setup']); });
  after(() => { if (setup?.db) run(['drop', setup.db]); });

  it('ten withdrawals of 150 from a bank of 1,000: six settle, the balance never goes under 0', async () => {
    const moves = Array.from({ length: 10 }, (_, i) => ['withdraw', i % 2 ? CY : ADA, 150, op('hbk')]);
    const answers = await race(setup.db, setup.gid, moves);
    assert.deepEqual(answers.filter((a) => a.status === 'error'), []);
    assert.equal(answers.filter((a) => a.status === 'settled').length, 6);
    assert.equal(answers.filter((a) => a.status === 'refused' && a.why === 'balance').length, 4);
    const p = run(['peek', setup.db, String(setup.gid)]);
    assert.equal(p.balance, 100);
    const outs = p.log.filter((l) => l.kind === 'withdraw');
    assert.equal(outs.length, 6);
    assert.deepEqual(outs.map((l) => l.balance).sort((a, b) => b - a), [850, 700, 550, 400, 250, 100], 'each line saw the one before it');
  });

  it('one op sent eight times at once settles once', async () => {
    const id = op('hbk');
    const before = run(['peek', setup.db, String(setup.gid)]);
    const answers = await race(setup.db, setup.gid, Array.from({ length: 8 }, () => ['withdraw', ADA, 40, id]));
    assert.deepEqual(answers.filter((a) => a.status === 'error'), []);
    assert.ok(answers.every((a) => a.status === 'settled'), JSON.stringify(answers));
    assert.equal(answers.filter((a) => !a.again).length, 1);
    const p = run(['peek', setup.db, String(setup.gid)]);
    assert.equal(p.balance, before.balance - 40);
    assert.equal(p.players[ADA].currants, before.players[ADA].currants + 40);
  });

  it('a member\'s deposits racing their own purse never spend currants they do not have', async () => {
    const before = run(['peek', setup.db, String(setup.gid)]);
    const purse = before.players[BEA].currants;
    const answers = await race(setup.db, setup.gid, Array.from({ length: 8 }, () => ['deposit', BEA, 100, op('hbk')]));
    const settled = answers.filter((a) => a.status === 'settled').length;
    assert.equal(settled, Math.min(8, Math.floor(purse / 100)));
    const p = run(['peek', setup.db, String(setup.gid)]);
    assert.equal(p.players[BEA].currants, purse - settled * 100);
    assert.equal(p.balance, before.balance + settled * 100, 'what left the purse is what the bank holds');
  });

  it('two batches racing for one hopper take each plank once', async () => {
    const before = run(['peek', setup.db, String(setup.gid)]);
    const planks = before.pool.filter((r) => r.class_tsid === 'plank').reduce((a, r) => a + r.n, 0);
    assert.equal(planks, 32);
    // Each batch of 5 boards takes 20 planks: only one of two fits.
    const answers = await race(setup.db, setup.gid, [['run', ED, 5, op('hpl')], ['run', ED, 5, op('hpl')]]);
    assert.deepEqual(answers.map((a) => a.status).sort(), ['refused', 'settled']);
    const p = run(['peek', setup.db, String(setup.gid)]);
    assert.equal(p.pool.filter((r) => r.class_tsid === 'plank').reduce((a, r) => a + r.n, 0), 12);
  });
});
