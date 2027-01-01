/**
 * Lane hallsocial1203 (Austin 2026-12-02): group roles and a group hall's room, cabinet, shop and
 * open house on the site (groddle-afternoon-site src/Groups.php setMember, src/HallSocial.php).
 * Glitch's role names are reused (groups/group.js:46-50: level 1 "Administrator", level 2
 * "Member"); the officer between them is ours, as Glitch let administrators add their own roles
 * (admin_add_role 586-679). tests/fixtures/hall-social/hall-social.php runs the site's classes on
 * a throwaway MariaDB database (test_groddle_hallsoc_<hex>) and drops it; a fake answers the
 * site's signed calls to the realtime server. Without the site, the engine, php or a database it
 * skips. The halls with a street are the game's OPEN_HALL_STREETS (compared below).
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/hall-social-site.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { OPEN_HALL_STREETS, setHallFeatures } from '../public/js/group-hall-lot.js?v=12bd1d08';

// The group hall work is on (stage 1, Austin 2026-12-07); the tests say so in case a kill switch is thrown.
setHallFeatures(true);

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
const hasPhp = HAS_PHP;
const phpArgs = hasPhp && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && hasPhp && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const hasHallSocial = HAS_SITE && existsSync(join(SITE_DIR, 'src/HallSocial.php'));
const skipDb = (!HAS_SITE && 'no site repo')
  || (!hasHallSocial && 'the site has no src/HallSocial.php (lane hallsocial1203)')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

const ADA = 930;
const BEA = 931;
const CY = 932;
const DI = 933;

describe('hallsocial1203: the site keeps the halls with a street as the game does', { skip: !hasHallSocial && 'no site HallSocial.php' }, () => {
  it('HallSocial::STREETS is OPEN_HALL_STREETS', () => {
    const php = readFileSync(join(SITE_DIR, 'src/HallSocial.php'), 'utf8');
    const m = php.match(/public const STREETS = \[([^\]]*)\]/);
    assert.ok(m, 'STREETS constant');
    assert.deepEqual(m[1].split(',').map((s) => s.trim().replace(/'/g, '')), [...OPEN_HALL_STREETS]);
  });

  it('the new tables and the decorate column are declared', () => {
    const manifest = JSON.parse(readFileSync(join(SITE_DIR, 'minn.json'), 'utf8'));
    for (const t of ['groddle_hall_social', 'groddle_hall_boxes', 'groddle_hall_ops']) assert.ok(manifest.tables[t], t);
    assert.ok(manifest.tables.groddle_group_members.some((c) => c.startsWith('decorate ')));
  });
});

describe('hallsocial1203: group roles and a hall\'s room, cabinet, shop and open house (throwaway database)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/hall-social/hall-social.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_hallsoc_[0-9a-f]{8}$/);
    assert.equal(r.dropped, true);
  });

  it('the administrator names officers; nobody else does, and an administrator stays one', () => {
    const R = r.roles;
    assert.equal(R.adminNamesOfficer.status, 200);
    assert.equal(R.adminNamesOfficer.body.people.find((p) => p.id === CY).role, 'officer');
    assert.equal(R.memberNamesOfficer.code, 'groddle_group_not_admin');
    assert.equal(R.officerNamesOfficer.code, 'groddle_group_not_admin');
    assert.equal(R.officerDemotesAdmin.code, 'groddle_group_not_admin');
    assert.equal(R.adminDemotesSelf.code, 'groddle_group_role');
    assert.equal(R.adminDemotesSelf.message, 'An administrator stays an administrator.');
    assert.equal(R.bad.status, 400);
  });

  it('the administrator and officers choose who decorates; a member or an outsider cannot', () => {
    assert.equal(r.roles.memberSetsDecorate.code, 'groddle_group_not_officer');
    assert.equal(r.roles.outsider.status, 403);
    assert.equal(r.roles.notInGroup.status, 404);
    assert.equal(r.letBea, 200);
  });

  it('the groups list says each member\'s role, whether they decorate and who founded it', () => {
    assert.deepEqual(r.groupsAnswer, {
      [ADA]: { role: 'admin', decorate: true, founder: true },
      [BEA]: { role: 'member', decorate: false, founder: false },
      [CY]: { role: 'officer', decorate: true, founder: false },
    });
  });

  it('a hall is shown to everyone (its shop stands on a public street); the room and cabinet to members', () => {
    const v = r.viewBefore;
    assert.equal(v.ada.body.job, '692');
    assert.equal(v.ada.body.member, true);
    assert.deepEqual(v.ada.body.decor, { placed: [], storage: { furniture_ceilinglamp: 1, hall_furniture_banner: 1, hall_furniture_bench: 1, hall_furniture_coat_stand: 1, hall_furniture_lectern: 1, hall_furniture_plinth: 1, hall_furniture_table: 1 }, fresh: true }, 'a new hall room keeps one of each piece of hall furniture and the lamp every hall is given (I703), marked fresh (the game stands the furniture out)');
    assert.equal(v.ada.body.cabinet.length, 32);
    assert.equal(v.ada.body.boxes.length, 4);
    assert.equal(v.bea.body.decorate, false);
    assert.deepEqual([v.ada.body.lead, v.bea.body.lead, v.di.body.lead], [true, false, false], 'lead: the administrator and officers');
    assert.equal(v.di.body.member, false);
    assert.equal(v.di.body.decor, null);
    assert.equal(v.di.body.cabinet, null);
    assert.equal(v.di.body.boxes[0].income, undefined, 'takings are the stocker\'s');
    assert.deepEqual(v.di.body.boxes[0], { uid: 1, class: '', stock: 0, price: 0, selling: false, stocker: null, mine: false, pays: 'stocker' });
    // quest.js 1849-1854: a private group's hall is "A Private Group" to anyone outside it.
    assert.equal(v.diPrivate.body.group.name, 'A Private Group');
    for (const k of ['far', 'none', 'missing']) assert.equal(v[k].code, 'groddle_hall_none', k);
  });

  it('decorating moves what a decorator places from their ledger into the hall, once per op; what is placed is the hall\'s', () => {
    assert.equal(r.decorBea.code, 'groddle_hall_decorate');
    assert.equal(r.decorPlace.body.status, 'settled');
    assert.equal(r.decorPlace.body.rev, 1);
    assert.deepEqual(r.decorPlace.body.gave, { furniture_chair: 2 });
    assert.deepEqual(r.decorPlace.body.decor.storage, [], 'nothing in the hall\'s storage yet');
    assert.equal(r.decorPlaceTrade.length, 1);
    assert.equal(r.decorPlaceTrade[0].a_id, ADA);
    assert.equal(r.afterPlace[ADA].items.furniture_chair, undefined);
    assert.equal(r.decorAgain.body.again, true);
    assert.equal(r.decorAgain.body.rev, 1);
    assert.equal(r.decorOtherOp.body.status, 'refused');
    // Austin 2026-12-07: what is placed belongs to the hall. Bea, let decorate, cannot take a chair out of it...
    assert.equal(r.decorDrop.body.why, 'halls');
    assert.equal(r.decorDrop.body.text, 'That belongs to the hall.');
    // ...picking it up puts it in the hall's storage, and nobody's ledger changes.
    assert.equal(r.decorTake.body.status, 'settled');
    assert.deepEqual(r.decorTake.body.decor.storage, { furniture_chair: 1 });
    assert.equal(Object.keys(r.decorTake.body.got).length, 0);
    assert.equal(r.afterTake[BEA].items.furniture_chair, undefined);
    assert.deepEqual(r.afterTake[ADA].items, r.afterPlace[ADA].items);
    assert.equal(r.viewAfterDecor.rev, 2);
    assert.deepEqual(r.decorCalls.map((c) => c.body.rev), [1, 2]);
  });

  it('refuses a stale layout (with the hall\'s own), what you lack, what cannot trade, and a bad or huge layout', () => {
    assert.equal(r.decorStale.status, 409);
    assert.equal(r.decorStale.code, 'groddle_hall_rev');
    assert.equal(r.decorStale.top.rev, 1);
    assert.equal(r.decorStale.top.decor.placed.length, 2);
    assert.equal(r.decorShort.body.why, 'short');
    assert.equal(r.decorCant.body.why, 'cant', 'contraband');
    assert.equal(r.decorBad.code, 'groddle_hall_decor');
    assert.equal(r.decorBig.message, 'That hall layout is too big.');
  });

  it('classes the ledger does not carry (furniture, trophies) move in the trade row only, applied once by the save', () => {
    assert.equal(r.decorUntracked.body.status, 'settled');
    assert.deepEqual(r.decorUntracked.body.gave, { bag_trophycase_ok: 1, furniture_painting: 1, trophy_fruit: 1 });
    assert.equal(r.decorUntrackedTrade.length, 1);
    assert.equal(r.decorUntrackedTrade[0].a_id, ADA);
    assert.match(r.decorUntrackedTrade[0].a_gave, /furniture_painting/);
    // Picked up, the painting stays the hall's (its storage, with the pieces' styles): no trade.
    assert.equal(r.decorUntrackedPickUp.body.status, 'settled');
    assert.deepEqual(r.decorUntrackedPickUp.body.decor.storage, { furniture_chair: 1, furniture_painting: 1 });
    assert.deepEqual(r.decorUntrackedPickUp.body.decor.styles, { furniture_chair: 'wood' });
    assert.equal(r.decorUntrackedPickUpTrade.length, 0);
    assert.equal(r.afterUntracked[ADA].items.furniture_painting, undefined, 'never in the ledger');
    assert.equal(r.afterUntracked[BEA].items.furniture_painting, undefined);
    assert.deepEqual(r.afterUntracked[ADA].items, r.afterTake[ADA].items);
  });

  it('a piece placed again from the hall\'s storage moves through nobody\'s ledger; a bad storage is refused', () => {
    assert.equal(r.decorFromStorage.body.status, 'settled');
    assert.equal(r.decorFromStorage.body.decor.placed.length, 3);
    assert.deepEqual(r.decorFromStorage.body.decor.storage, { furniture_painting: 1 });
    assert.deepEqual(r.afterFromStorage, r.afterUntracked);
    assert.deepEqual(r.viewAfterStorage.storage, { furniture_painting: 1 });
  });

  it('Nudgery III, Steward (ours): a member who has learned it may arrange the hall, and only arrange it', () => {
    const v = r.stewardView;
    assert.deepEqual([v.fay.decorate, v.fay.arrange], [false, true], 'Fay: a Steward');
    assert.deepEqual([v.gus.decorate, v.gus.arrange], [false, false], 'Gus: neither');
    assert.deepEqual([v.ada.decorate, v.ada.arrange], [true, true], 'a decorator arranges too');
    assert.equal(r.stewardGus.code, 'groddle_hall_decorate', 'no Steward: no arranging');
    for (const k of ['stewardWall', 'stewardWall2', 'stewardPickUp', 'stewardAdd', 'stewardClass', 'stewardTwice', 'stewardBadX', 'stewardBadTilt']) {
      assert.deepEqual([r[k].status, r[k].code], [403, 'groddle_hall_arrange'], k);
    }
    assert.match(r.stewardWall.message, /Arranging only moves what is already in the hall/);
    assert.deepEqual([r.stewardMove.status, r.stewardMove.body.status], [200, 'settled']);
    const before = v.fay.decor.placed[0];
    const after = r.stewardAfter.decor.placed[0];
    assert.deepEqual([after.x, after.facingRight, after.tilt], [before.x + 40, false, 4]);
    assert.equal(r.stewardAfter.decor.fixtures.vault, 800);
    assert.equal(r.stewardAfter.rev, v.fay.rev + 1);
    assert.deepEqual(r.stewardLedger, r.afterFixtures, 'nothing moves through a ledger');
    assert.equal(r.stewardBack.body.status, 'settled', 'and back again');
  });

  it('lane hallfixtures: the vault\'s and the cabinet\'s spots are kept with the decor, set by a decorator, seen by every member', () => {
    assert.equal(r.fixturesDi.status, 403, 'Di may not decorate');
    for (const k of ['fixturesBadX', 'fixturesBadId', 'fixturesFar']) assert.deepEqual([r[k].status, r[k].code], [400, 'groddle_hall_decor'], k);
    assert.deepEqual([r.fixturesSet.status, r.fixturesSet.body.status, r.fixturesSet.body.rev], [200, 'settled', 6]);
    assert.deepEqual(r.fixturesSet.body.decor.fixtures, { vault: 900, cabinet: 372 });
    assert.equal(Object.keys(r.fixturesSet.body.gave).length, 0, 'nothing moves through a ledger');
    for (const v of [r.fixturesAda, r.fixturesCy]) assert.deepEqual([v.rev, v.decor.fixtures], [6, { vault: 900, cabinet: 372 }]);
    assert.deepEqual(r.fixturesCalls.at(-1).body, { group: r.fixturesCalls.at(-1).body.group, job: '692', kind: 'decor', rev: 6 }, 'the realtime server tells the room (hall_decor)');
    assert.deepEqual(r.afterFixtures, r.afterFromStorage);
    // An open house's visitor reads the same room.
    assert.deepEqual(r.viewOpenDi.decor.fixtures, { vault: 900, cabinet: 372 });
  });

  it('the Library\'s reading room keeps its own decor and rev, its own kit, decorated by the same members (lane library408)', () => {
    const kit = { library_furniture_armchair: 1, library_furniture_card_catalog: 1, library_furniture_globe: 1, library_furniture_ladder: 1, library_furniture_lamp: 1, library_furniture_table: 1 };
    assert.deepEqual([r.libraryFresh.rev, r.libraryFresh.decor.fresh, r.libraryFresh.decor.storage], [0, true, kit]);
    assert.equal(r.libraryDecorDi.status, 403, 'Di is no decorator');
    assert.deepEqual([r.libraryDecor.status, r.libraryDecor.body.status, r.libraryDecor.body.rev], [200, 'settled', 1]);
    assert.deepEqual([r.libraryOut.status, r.libraryOut.body.why], [409, 'halls'], 'what is in the Library is the Library\'s');
    assert.equal(r.libraryRoomBad.status, 400);
    assert.deepEqual(r.libraryCalls.map((c) => [c.body.rev, c.body.room]), [[1, 'library']]);
    assert.deepEqual([r.libraryAfter.library.rev, r.libraryAfter.library.decor.placed.map((p) => p.classTsid), r.libraryAfter.library.decor.floor], [1, ['library_furniture_table'], 'library_room_floor']);
    assert.equal(r.libraryAfter.rev, 5, 'the Hall Room\'s rev is its own');
    assert.equal(r.libraryDi, null, 'only members see the Library');
    assert.equal(r.decorBadStorage.code, 'groddle_hall_decor');
  });

  it('#1559: a room with every kit piece out keeps its empty storage; a save adding kit pieces is refused', () => {
    assert.deepEqual([r.kitAllOut.status, r.kitAllOut.body.status, r.kitAllOut.body.rev], [200, 'settled', 2]);
    assert.deepEqual(r.kitAllOutView.decor.storage, [], 'the empty storage is kept (not read back as the starting kit)');
    assert.equal(r.kitAllOutView.decor.fresh, undefined);
    for (const k of ['kitInventStored', 'kitInventPlaced']) {
      assert.deepEqual([r[k].status, r[k].body?.status, r[k].body?.why], [409, 'refused', 'kit'], k);
      assert.equal(r[k].body.text, 'The hall already has that piece. Reopen the hall to see it as it is.');
    }
    // A room saved before rooms kept a storage gets the pieces it lacks once, never a second copy.
    assert.deepEqual([r.kitLegacy.status, r.kitLegacy.body.status], [200, 'settled']);
    assert.deepEqual([r.kitLegacyAgain.status, r.kitLegacyAgain.body?.why], [409, 'kit']);
    assert.equal(r.kitView.rev, 3);
    assert.deepEqual(r.kitAfter, r.kitBefore, 'nothing moved through anyone\'s ledger');
  });

  it('the administrator or an officer opens the hall for an hour; Global hears it at most every three hours', () => {
    assert.equal(r.openMember.code, 'groddle_hall_open_role');
    assert.equal(r.openOfficer.body.announced, true);
    assert.equal(r.openAgain.body.announced, false);
    assert.equal(r.openAgain.body.open.until, r.openOfficer.body.open.until, 'already open: as it was');
    assert.ok(r.viewOpenDi.open && r.viewOpenDi.decor, 'anyone sees the room while it is open');
    assert.equal(r.viewOpenDi.cabinet, null, 'never the cabinet');
    assert.equal(r.closeMember.status, 403);
    assert.equal(r.close.status, 200);
    assert.equal(r.viewClosedDi.open, null);
    assert.equal(r.viewClosedDi.decor, null);
    assert.equal(r.reopenSoon.body.announced, false);
    assert.equal(r.reopenLater.body.announced, true);
    const calls = r.openCalls.map((c) => [c.body.until > 0, c.body.announce, c.body.by]);
    assert.deepEqual(calls.slice(0, 2), [[true, true, 'Zz Cy'], [true, false, 'Zz Ada']]);
    assert.ok(r.openCalls.some((c) => c.body.until === 0), 'closing tells the server');
    assert.equal(r.openOffline, 200, 'the realtime server not answering changes nothing');
  });

  it('a decorator stocks a free box and it is theirs: only they add more, price, take back and collect', () => {
    assert.equal(r.stockMember.body.status, 'settled');
    // #2015: brand-new wear tools (pick) are allowed in shop boxes (box 1 belongs to CY -> 'theirs'; cabinet still refuses tools below).
    assert.equal(r.stockTool.body.why, 'theirs');
    assert.equal(r.stockFurniture.body.why, 'cant');
    assert.equal(r.stockEmblem.body.why, 'no_sale', 'GSJS sells no no_vendor class (inc_stores.js:497)');
    assert.equal(r.stockShort.body.why, 'short');
    assert.deepEqual([r.stock.body.n, r.stock.body.stock], [10, 10]);
    assert.equal(r.stockAgain.body.again, true);
    // Austin 2026-12-07: a box's currants go to the member who stocked it.
    assert.equal(r.stockTheirs.body.why, 'theirs');
    assert.equal(r.stockTheirs.body.text, "That box is another member's.");
    assert.equal(r.stockOther.body.why, 'other');
    assert.equal(r.stockNoBox.code, 'groddle_hall_box');
    assert.equal(r.afterStock[ADA].items.apple, 10);
    assert.equal(r.priceMember.code, 'groddle_hall_box_theirs');
    assert.equal(r.priceTheirs.code, 'groddle_hall_box_theirs');
    assert.equal(r.priceFree.code, 'groddle_hall_decorate', 'a free box: decorators only');
    assert.deepEqual(r.viewShopDi[0], { uid: 1, class: 'plum', stock: 1, price: 12, selling: true, stocker: { id: CY, name: 'Zz Cy' }, mine: false, pays: 'stocker' });
    assert.deepEqual(r.viewShopCy[0], { uid: 1, class: 'plum', stock: 1, price: 12, selling: true, stocker: { id: CY, name: 'Zz Cy' }, mine: true, income: 0, pays: 'stocker' });
    assert.equal(r.collectMember.status, 403);
    assert.equal(r.collectTheirs.code, 'groddle_hall_box_theirs');
    assert.deepEqual([r.collect.body.status, r.collect.body.currants], ['collected', 12]);
    assert.equal(r.collectAgain.body.again, true);
    assert.equal(r.collectNothing.code, 'groddle_box_nothing');
    assert.deepEqual(r.boxFreed, { uid: 1, class: '', stock: 0, price: 0, selling: false, stocker: null, mine: false, pays: 'stocker' }, 'sold out and collected: free again');
    assert.equal(r.takeTheirs.body.why, 'theirs');
    assert.equal(r.take.body.n, 4);
    assert.equal(r.take.body.stock, 0);
    assert.equal(r.takeEmpty.body.why, 'gone');
    assert.equal(r.boxTakenFree.stocker, null);
    assert.equal(r.afterShop[CY].currants, 34, 'the takings went to Cy, who stocked the plums: 12 at the sell-out, 10 from box 4, 12 from the stuck box');
    assert.equal(r.afterShop[BEA].currants, 100);
    assert.equal(r.afterShop[BEA].items.apple, 12, 'Bea took her own apples back');
    assert.deepEqual(r.shopNotes, [
      "Zz Cy put 1 Plum in the hall's shop.",
      "Zz Ada put 10 Apples in the hall's shop.",
      "Zz Cy priced the hall's Plums at 12 currants each.",
      "Zz Cy collected 5 currants from the hall's shop.",
      "Zz Cy collected 12 currants from the hall's shop.",
      "Zz Bea put 4 Apples in the hall's shop.",
      "Zz Bea took 4 Apples from the hall's shop.",
    ]);
  });

  it('#1256 boxpay (Austin 2026-12-13): taking the last one out pays the takings waiting and frees the box', () => {
    assert.deepEqual([r.payTakeOne.body.stock, r.payTakeOne.body.currants], [1, undefined], 'one left: nothing paid yet');
    assert.equal(r.payBoxHeld.income, 25);
    assert.deepEqual([r.payTakeLast.body.stock, r.payTakeLast.body.currants], [0, 25]);
    assert.equal(r.payTakeAgain.body.again, true);
    assert.equal(r.payTakeAgain.body.currants, 25, 'the same answer again');
    assert.deepEqual(r.payBoxFree, { uid: 2, class: '', stock: 0, price: 0, selling: false, stocker: null, mine: false, pays: 'stocker' }, 'free again');
    assert.equal(r.payAfter.currants, r.payBefore.currants + 25, 'paid once, as Collect pays');
    assert.equal(r.payAfter.items.apple, r.payBefore.items.apple + 2);
    assert.deepEqual(r.payOps.map((o) => [Number(o.actor_id), o.kind, Number(o.n), Number(o.total)]), [[BEA, 'take', 1, 25]]);
    assert.equal(r.stuckView.stocker.id, BEA, 'a stuck box: still hers');
    assert.equal(r.stuckStock.body.status, 'settled', 'she may stock it again');
    assert.deepEqual([r.stuckTake.body.stock, r.stuckTake.body.currants], [0, 30]);
    assert.equal(r.stuckFree.stocker, null);
    assert.equal(r.payAfterStuck.currants, r.payAfter.currants + 30);
    assert.deepEqual(r.payNotes, [
      "Zz Bea put 2 Apples in the hall's shop.",
      "Zz Bea took 1 Apple from the hall's shop.",
      "Zz Bea took 1 Apple from the hall's shop, and collected 25 currants.",
      "Zz Bea put 1 Apple in the hall's shop.",
      "Zz Bea took 1 Apple from the hall's shop, and collected 30 currants.",
    ]);
  });

  it('#1256 boxrelease (Austin 2026-12-13): the administrator or an officer releases a member\'s box; its things go back by mail', () => {
    assert.equal(r.relMember.status, 403, 'a plain member may not');
    assert.equal(r.relMember.code, 'groddle_hall_release_role');
    assert.equal(r.relOutsider.status, 403);
    assert.equal(r.relBad.status, 400);
    assert.equal(r.relMine.body.why, 'mine', 'not your own box: take out or collect');
    assert.equal(r.relFree.body.why, 'free');
    assert.deepEqual([r.relOfficer.status, r.relOfficer.body.status, r.relOfficer.body.items, r.relOfficer.body.currants, r.relOfficer.body.letters], [200, 'released', { apple: 3 }, 15, 2]);
    assert.equal(r.relAgain.body.again, true);
    assert.deepEqual([r.relAdmin.body.status, r.relAdmin.body.items, r.relAdmin.body.currants], ['released', { plum: 2 }, 0], 'the founder too');
    for (const uid of [1, 2]) assert.deepEqual(r.relBoxes[uid - 1], { uid, class: '', stock: 0, price: 0, selling: false, stocker: null, mine: false, pays: 'stocker' }, `box ${uid} free`);
    const mail = r.relMail.map((m) => [Number(m.to_id), m.class_tsid, Number(m.count), Number(m.currants), Number(m.from_id), m.status]);
    assert.deepEqual(mail, [[BEA, '', 0, 15, 0, 'sent'], [BEA, 'apple', 3, 0, 0, 'sent'], [CY, 'plum', 2, 0, 0, 'sent']], 'letters from the Post, as when a member leaves');
    assert.equal(r.relMail[0].text, "An administrator or officer of Sunday Club released your box in the hall's shop, so it sent back what was still in it and the currants it took for you.");
    assert.equal(r.relSubject, 'Your things from the hall shop');
    assert.deepEqual(r.relOps.map((o) => [Number(o.actor_id), o.class_tsid, Number(o.n), Number(o.total)]), [[CY, 'apple', 3, 15], [ADA, 'plum', 2, 0]]);
    assert.deepEqual(r.relNotes.map((n) => [n.kind, n.text]), [
      ['shop', "Zz Cy released Zz Bea's box in the hall's shop, and what was in it went back to them by mail."],
      ['shop', "Zz Ada released Zz Cy's box in the hall's shop, and what was in it went back to them by mail."],
    ], 'a line in the hall\'s activity, once');
  });

  it('the administrator or an officer starts an upgrade; the realtime server decides whether it may start', () => {
    assert.equal(r.upgradeMember.code, 'groddle_hall_upgrade_role');
    assert.equal(r.upgradeBad.code, 'groddle_hall_upgrade');
    assert.deepEqual(r.upgradeOfficer.body, { status: 'started', key: 'garden' });
    assert.equal(r.upgradeRefused.status, 409);
    assert.equal(r.upgradeRefused.body.text, "Your group has to finish the hall's last project first.");
    assert.equal(r.upgradeOffline.status, 503);
    assert.match(r.upgradeUnknown.body.text, /^That upgrade isn't on this hall's board yet/);
    assert.deepEqual(r.upgradeCalls[0], { call: 'hall_up_start', body: { job: '692', key: 'garden', group: r.upgradeCalls[0].body.group, by: 'Zz Cy' } });
    assert.equal(r.upgradeCalls.length, 4, 'the member and the bad key never reach the server');
  });

  it('anyone buys through the realtime server: the price shown, what they can afford, cut to the stock', () => {
    assert.equal(r.buyUnsigned.status, 401);
    assert.equal(r.buyPrice.body.why, 'price');
    assert.equal(r.buyZero.body.why, 'zero');
    assert.equal(r.buyAfford.body.why, 'short');
    assert.deepEqual([r.buy.body.n, r.buy.body.total, r.buy.body.stock], [1, 12, 0], 'three asked, one there');
    assert.equal(r.buy.body.note, "Zz Di bought 1 Plum from the hall's shop for 12 currants.");
    assert.equal(r.buyAgain.body.again, true);
    assert.equal(r.buyAgain.body.note, undefined, 'the group chat heard it once');
    assert.equal(r.buyTrade[0].a_id, DI);
    assert.equal(r.buySoldOut.body.why, 'gone');
    assert.equal(r.afterBuy[DI].currants, 988);
    assert.equal(r.afterBuy[DI].items.plum, 1);
    // "soldout" (Austin 2026-12-13): the last one bought pays its stocker at once and frees the box.
    assert.equal(r.boxAfterBuy.stocker, null, 'sold out: the box is free');
    assert.equal(r.boxAfterBuy.income, undefined);
    assert.equal(r.afterBuy[CY].currants - r.beforeBuy[CY].currants, 12, 'Cy, who stocked it and is not the buyer, got the takings at once');
    assert.deepEqual(r.soldOps.map((o) => [Number(o.actor_id), Number(o.total)]), [[CY, 12]], 'once, though the buy was sent twice');
    assert.equal(r.soldTrades.length, 1);
    assert.equal(Number(r.soldTrades[0].a_id), CY);
    assert.equal(r.soldTrades[0].a_applied_at, null, 'a settled trade her save applies on its next sync (offline too)');
    assert.equal(r.soldCollect.code, 'groddle_box_nothing', 'Collect after it finds nothing');
    assert.equal(r.soldTake.body.why, 'gone', 'and so does taking out');
    assert.equal(r.soldFirst.body.stock, 1);
    assert.equal(r.soldMidCollect.body.currants, 5, 'collected between the sales');
    assert.equal(r.soldLast.body.stock, 0);
    assert.equal(r.soldLast.body.note, "Zz Di bought 1 Plum from the hall's shop for 5 currants.", "the buyer's purchase as before");
    assert.equal(r.soldBox4.stocker, null);
    assert.equal(r.soldCyGained, 10, 'each sale paid once: 5 by Collect, 5 at the sell-out');
    assert.deepEqual(r.soldOps4.filter((o) => Number(o.total) === 5).map((o) => o.kind), ['collect', 'soldout']);
  });

  it('members put in and take out of the group cabinet; tools, outsiders and a full cabinet are refused', () => {
    assert.equal(r.cabOutsider.body.why, 'member');
    assert.equal(r.cabTool.body.why, 'tool');
    assert.equal(r.cabShort.body.why, 'short');
    assert.deepEqual([r.cabUses.body.why, r.cabUses.body.text], ['uses', "Things with uses can't go in the group cabinet."]);
    assert.equal(r.cabPole.body.why, 'short', 'a plain Note Pole may go in (they hold none)');
    assert.equal(r.cabPut.body.note, 'Zz Bea put 3 Apples in the group cabinet.');
    assert.deepEqual(r.cabPut.body.contents[2], { classTsid: 'apple', count: 3 });
    assert.equal(r.cabPutAgain.body.again, true);
    assert.equal(r.cabTake.body.note, 'Zz Cy took 2 Apples from the group cabinet.');
    assert.equal(r.cabTakeTooMany.body.n, 1, 'cut to what is there');
    assert.equal(r.cabEmpty.body.why, 'gone');
    assert.equal(r.afterCab[BEA].items.apple, 9);
    assert.equal(r.afterCab[CY].items.apple, 3);
    assert.equal(r.cabinetView.di, null);
    assert.equal(r.cabFull.body.why, 'full');
  });

  it('a member who leaves gets their unsold stock and takings back by mail, and their box is free again', () => {
    assert.equal(r.stockBeforeLeave.body.status, 'settled');
    assert.equal(r.leaveBea.status, 200);
    assert.deepEqual(r.leaveBea.body.shop, { items: { apple: 3 }, currants: 40 });
    const mail = r.leaveMail.map((m) => [m.class_tsid, Number(m.count), Number(m.currants), m.status]);
    assert.deepEqual(mail, [['', 0, 40, 'sent'], ['apple', 3, 0, 'sent']], 'a letter of apples and one of currants, from the Post');
    assert.ok(r.leaveMail.every((m) => Number(m.from_id) === 0 && Number(m.to_id) === BEA));
    assert.equal(r.leaveMail[0].text, "You left Sunday Club, so the hall's shop sent back what was still in your box and the currants it took for you.");
    assert.equal(r.leaveSubject, 'Your things from the hall shop');
    assert.deepEqual(r.leaveBox, { uid: 2, class: '', stock: 0, price: 0, selling: false, stocker: null, mine: false, pays: 'stocker' }, 'the box is free');
    assert.equal(r.leaveNotes.length, 1, 'one line in the hall\'s activity');
    assert.equal(r.leaveNotes[0].text, "Zz Bea left the group, and what they had in the hall's shop went back to them by mail.");
    assert.equal(r.leaveNotes[0].kind, 'shop');
    assert.deepEqual(r.leaveOps.map((o) => [Number(o.actor_id), Number(o.n), Number(o.total)]), [[BEA, 3, 40]]);
    assert.equal(r.leaveCy.status, 200);
    assert.equal(r.leaveCy.body.shop, undefined, 'nothing in the shop: nothing sent');
  });
});
