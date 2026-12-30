/**
 * I414 (ours): a Group Hall's guestbook. The game's words and the stand's place in the room (js/hall-guestbook.js),
 * and the site's rules (HallGuestbook: who reads, who signs, once a day a login, removing, reports, blocks, the
 * newest hundred), on a throwaway database.
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/hall-guestbook-i414.test.js
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { before, describe, it } from 'node:test';

import { applyHallSide, hallDiff, hallSnapshot } from '../public/js/hall-arrange.js?v=acc235d7';
import { DOOR_KEEP_CLEAR, HALL_TEXT, decorForSite, flipHallFixture, hallFixtureDy, hallFixtureHalf, hallFixtureSpots, hallFixtureZ, hallRoomDecor, hallRoomDoors, moveHallFixture } from '../public/js/group-hall-social.js?v=f20572a7';
import { GUEST_MAX, GUEST_STAND, guestDay, hallBookSpot, normalizeGuestbook } from '../public/js/hall-guestbook.js?v=6931e7a9';
import { furnitureSize, interiorWidth } from '../public/js/home-decor.js?v=f1b358f0';
import { runGuests, skip } from './fixtures/hall-guests/run.mjs';

const clearOfAll = (decor) => {
  const w = interiorWidth(decor);
  const { x } = hallBookSpot(decor, w);
  const half = GUEST_STAND.w / 2;
  for (const d of hallRoomDoors(w, decor)) assert.ok(Math.abs(x - d.x) >= d.w / 2 + DOOR_KEEP_CLEAR + half, `door ${d.id} at ${d.x}, book ${x}`);
  const spots = hallFixtureSpots(decor, w);
  for (const id of ['vault', 'cabinet']) assert.ok(Math.abs(x - spots[id]) >= hallFixtureHalf(id, decor) + DOOR_KEEP_CLEAR + half, `${id} at ${spots[id]}, book ${x}`);
};

describe('I414: the stand keeps its place', () => {
  const room = (placed = [], more = {}) => hallRoomDecor({ placed, storage: {}, place: 'hall', ...more });

  it('off the doors, the vault and the cabinet, in a bare room, a new one and one with those two moved', () => {
    for (const d of [room(), hallRoomDecor({ placed: [], storage: {}, fresh: true }), room([], { fixtures: { vault: 1000, cabinet: 560 } }), room([], { fixtures: { vault: 900, cabinet: 1150 } })]) clearOfAll(d);
    assert.equal(hallBookSpot(room(), 1500).clear, true);
  });

  it('steps past furniture on the floor, not past a rug, and still finds a spot in a full room', () => {
    const bare = hallBookSpot(room(), 1500).x;
    const chair = { id: 1, classTsid: 'furniture_chair', x: bare, y: 620, plat: 'bookshelf' };
    const by = room([chair]);
    const at = hallBookSpot(by, 1500);
    const chairX = by.placed[0].x;
    assert.ok(Math.abs(at.x - chairX) >= furnitureSize('furniture_chair').w / 2 + GUEST_STAND.w / 2, `chair ${chairX}, book ${at.x}`);
    assert.equal(hallBookSpot(room([{ id: 1, classTsid: 'furniture_rug', x: bare, y: 620 }]), 1500).x, bare);
    const full = room(Array.from({ length: 28 }, (_, i) => ({ id: i + 1, classTsid: 'furniture_bookcase', x: 100 + i * 50, y: 620, plat: 'bookshelf' })), { geo: 2 });
    clearOfAll(full);
    assert.equal(hallBookSpot(full, 1500).clear, false);
  });

  it('#1989: once anything is moved it has a place of its own: the vault moves without it', () => {
    const d = room();
    const was = hallBookSpot(d, 1500).x;
    moveHallFixture(d, 'vault', 1000, 'front');
    assert.equal(hallBookSpot(d, 1500).x, was);
    moveHallFixture(d, 'vault', 300, 'bookshelf');
    assert.equal(hallBookSpot(d, 1500).x, was);
  });

  it('#1989: it stands where it is let go, at any depth, off the doors; a vault or cabinet at its own depth is stepped round', () => {
    const d = room();
    const half = GUEST_STAND.w / 2;
    const { vault, cabinet } = hallFixtureSpots(d);
    assert.deepEqual(moveHallFixture(d, 'guestbook', 1000), { ok: true, x: 1000, plat: 'bookshelf' });
    moveHallFixture(d, 'guestbook', cabinet);
    assert.ok(Math.abs(d.fixtures.guestbook - cabinet) >= hallFixtureHalf('cabinet', d) + half);
    assert.equal(moveHallFixture(d, 'guestbook', cabinet, 'front').x, cabinet, 'in front of the cabinet');
    assert.deepEqual([d.fixtures.vault, d.fixtures.cabinet], [vault, cabinet], 'they stay put');
    assert.deepEqual([hallBookSpot(d, 1500).dy, hallBookSpot(d, 1500).z], [hallFixtureDy('front'), hallFixtureZ('guestbook', 'front')]);
    const mid = hallRoomDoors(1500, d)[1];
    moveHallFixture(d, 'guestbook', mid.x);
    assert.ok(Math.abs(d.fixtures.guestbook - mid.x) >= mid.w / 2 + DOOR_KEEP_CLEAR + half);
    // The vault set down on it at its depth: it steps aside while the vault is there, and goes back.
    const e = room();
    moveHallFixture(e, 'guestbook', 1000);
    moveHallFixture(e, 'vault', 1000);
    assert.equal(e.fixtures.vault, 1000);
    assert.notEqual(hallBookSpot(e, 1500).x, 1000);
    moveHallFixture(e, 'vault', 300);
    assert.equal(hallBookSpot(e, 1500).x, 1000);
  });

  it('#1989: it turns the other way, kept with the room, undone as a move is; the vault does not turn', () => {
    const d = room();
    const before = hallSnapshot(d);
    assert.deepEqual(flipHallFixture(d, 'guestbook'), { ok: true, flip: true });
    assert.equal(hallBookSpot(d, 1500).flip, true);
    assert.equal(hallRoomDecor(decorForSite(d)).fixtures.guestbookFlip, true);
    moveHallFixture(d, 'cabinet', 900);
    assert.equal(d.fixtures.guestbookFlip, true, 'kept when another moves');
    const parts = hallDiff(before, hallSnapshot(d), ['fx:guestbook']);
    assert.equal(applyHallSide(d, parts, 'before').ok, true);
    assert.equal(hallBookSpot(d, 1500).flip, false);
    assert.equal(applyHallSide(d, parts, 'after').ok, true);
    assert.equal(hallBookSpot(d, 1500).flip, true);
    assert.equal(flipHallFixture(d, 'vault').ok, false);
  });

  it('#1989: Decorate says it moves', () => {
    assert.equal(HALL_TEXT.decorateFixturesHint(true, true), 'The vault, the cabinet and the guestbook move too: drag them along the room, to the back, middle or front.');
  });

  it('its picture is there at both sizes', () => {
    for (const f of [GUEST_STAND.art, GUEST_STAND.art.replace('@3x', '')]) assert.ok(existsSync(new URL(`../public/${f}`, import.meta.url)), f);
  });
});

describe('I414: the words', () => {
  it('a line\'s day as the reader has it', () => {
    const now = new Date(2026, 11, 24, 0, 30).getTime();
    assert.deepEqual([now, now - 3600e3, new Date(2026, 11, 19, 12).getTime(), new Date(2025, 11, 19, 12).getTime()].map((t) => guestDay(t, now)), ['Today', 'Yesterday', 'Dec 19', 'Dec 19, 2025']);
  });

  it('an answer with nothing in it, or odd rows, is an empty book nobody may sign', () => {
    assert.deepEqual(normalizeGuestbook(null), { group: { id: 0, name: '' }, member: false, sign: { ok: false, text: '' }, pages: [] });
    assert.deepEqual(normalizeGuestbook({ pages: [{ id: 0, text: 'x' }, { id: 4 }, 7] }).pages, []);
  });
});

describe('I414: the site keeps the book (throwaway database)', { skip }, () => {
  let r;
  before(() => { r = runGuests('book'); });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('a visitor signs one line a day; their other character does not get another', () => {
    assert.equal(r.empty.body.sign.ok, true);
    assert.equal(r.blank.status, 400);
    assert.equal(r.first.status, 201);
    const { text } = r.first.body.pages[0];
    assert.ok(text.startsWith('Lovely hall! Back ') && [...text].length <= GUEST_MAX && !/[\n\u202e]/.test(text), text);
    assert.equal(r.first.body.sign.ok, false);
    assert.deepEqual([r.twice.code, r.alt.code], ['groddle_guestbook_today', 'groddle_guestbook_today']);
  });

  it('below level 3 reads and does not sign; the word filter runs', () => {
    assert.equal(r.low[0].code, 'groddle_guestbook_level');
    assert.deepEqual(r.low[1], { ok: false, text: 'You can sign guestbooks once you reach level 3.' });
    assert.equal(r.level3, true);
    assert.equal(/shit/i.test(r.swear), false);
  });

  it('members see how many lines are new until they look; a visitor and a line\'s writer do not', () => {
    assert.deepEqual(r.card, { ada: { read: true, new: 2 }, di: { read: true, new: 0 } });
    assert.deepEqual(r.ada.fresh, [true, true]);
    assert.deepEqual([r.seen[0].body.new, r.seen[1].new], [0, 0]);
    assert.deepEqual(r.newer, [1, 2], 'a number past the end hides nothing still to come, and your own line is not new to you');
  });

  it('the administrator and officers remove any line, a writer their own, and a removed line still counts for the day', () => {
    assert.deepEqual([r.ada.remove, r.diRemove, r.cyRemove], [[true, true], [false, true], [false, false]]);
    assert.equal(r.removeCy.status, 403);
    assert.equal(r.removeWrongHall.status, 404);
    assert.equal(r.removeBea.includes(r.ids[0]), false);
    assert.deepEqual(r.removedAgain, [404, 404, 'groddle_guestbook_today']);
  });

  it('a report opens a ticket with the words, once, never of your own login\'s line, and keeps them when the line is gone', () => {
    assert.equal(r.reportOwn.status, 409);
    assert.equal(r.report.body.status, 'reported');
    assert.equal(r.reportAgain.body.status, 'already');
    assert.equal(r.ticket.length, 1);
    assert.match(r.ticket[0].body, /^Reporting a guestbook line in Sunday Club's Group Hall\n\nSigned by: Zz Ed \(player \d+\)[\s\S]*Why: Rude/);
    assert.equal(r.ticketStill, true);
  });

  it('a reader never sees a player they block; the administrator\'s and officers\' blocks keep a player from signing, a member\'s does not', () => {
    assert.deepEqual(r.readerBlocks, [1, 2]);
    assert.equal(r.memberBlock, true);
    assert.equal(r.officerBlock.code, 'groddle_guestbook_blocked');
  });

  it('a muted player does not sign; a suspended login does not either, and its lines are not shown', () => {
    assert.equal(r.muted, 'groddle_chat_silenced');
    assert.deepEqual(r.banned, ['groddle_suspended', 1]);
  });

  it('a private group\'s book is its members\', and anyone\'s while the hall is open, its name kept', () => {
    const [closed, sign, member, outCard, inCard] = r.private;
    assert.deepEqual([closed.status, sign, member, outCard.read, inCard.read], [403, 'groddle_guestbook_private', 200, false, true]);
    assert.deepEqual([r.privateOpen[0].name, r.privateOpen[1], r.privateOpen[2].read], ['A Private Group', 201, true]);
    assert.deepEqual(r.privateReport, [201, false], 'the reporter reads the ticket too');
  });

  it('keeps the newest hundred, tells no chat and no letter, and goes with a released hall', () => {
    assert.deepEqual(r.kept, [201, 100, 100, 'The newest']);
    assert.deepEqual(r.calls, []);
    assert.equal(r.released, 0);
  });
});
