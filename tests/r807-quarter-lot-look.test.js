/**
 * #807 (Austin 2026-11-29): "Default to show the owner's house, with the ability for folks to make it
 * look generic. Also should give ability to list the player's name, name a sign or something."
 * v0.82.0 (#775, 7c4c21f3500) drew every claimed Quarter lot as the lot's own meadow house, so all
 * the claimed lots on Marylpole Mount changed at once. Now:
 * - a claimed lot draws its owner's home-street house by default (as v0.81.0, G796), and stands that
 *   house's lines;
 * - (lane house1205, Austin 2026-12-05) the "Lot look" verb is gone: the lot draws its owner's one house
 *   style, the lot's own house only when they pick it in Customize your house (the site's home_house;
 *   solo the slice's homeHouse), the same on their home street;
 * - a name sign at the lot (Tiny Speck's sign_blank_wide_g1): the owner's name (shown by default)
 *   and an optional short lot name, which the word filter checks as it checks character names.
 * Run: node --test tests/r807-quarter-lot-look.test.js
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { OVERLAY_EMOTES } from '../public/js/realtime-client.js?v=53adae5d';
import { NAME_REFUSED } from '../public/js/word-filter.js?v=bbb92ee0';
import { HOUSE_STYLES, houseLot } from '../public/js/home-house.js?v=836c4cca';
import {
  FOR_SALE_SPAN,
  LOT_LOOK_TEXT,
  LOT_NAME_MAX,
  LOT_MAILBOX,
  QUARTER_LOT_WORD,
  applyLookChange,
  lotNameProblem,
  lotSignLines,
  lotMailboxAt,
  mailboxLine,
  normalizeLotLook,
} from '../public/js/quarter-lot-look.js?v=d3f1cff3';
import { QUARTER_HOUSE_LINE_PREFIX, quarterFeature, setLotHouseShown, setLotLook, _quarterState, _resetQuarter } from '../public/js/features/quarter-feature.js?v=ddcede9f';
import { Display, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const TSID = 'GQRMM1200BLOCK1';
const block = JSON.parse(readFileSync(join(root, `public/assets/streets/${TSID}.json`), 'utf8'));
const spotOf = (lot) => block.quarter.lots.find((l) => l.lot === lot);

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
class FakeSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
class FakeText extends Display { constructor(o = {}) { super(); this.text = o.text; this.style = o.style; this.anchor = { set() {} }; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeSprite, Text: FakeText, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

// The reporter's home street: a Hominid house (#807's trace), a Firebog street style.
const HOMINID = { chassis: 'hominid', config: {}, facingRight: false };
const FIREBOG = { chassis: 'firebog', config: {}, facingRight: false };

function fakeEngine({ home = HOMINID, mode = 'solo', client = null, name = 'Ur' } = {}) {
  const targets = new Set();
  const log = { toasts: [], home: [] };
  return {
    log, targets, mode, started: true, PIXI: testPixi, entityLayer: new Display(), platforms: [],
    streetTsid: TSID, street: block, pc: { name, currants: 100000 }, setData() {}, param: () => null, save() {},
    toast: (t) => log.toasts.push(t), pushActivity() {},
    homeContext: () => ({ owned: true, style: 'firebog', house: home }),
    homeTravel: (a) => { log.home.push(a); return Promise.resolve(true); },
    register(t) { targets.add(t); return t; }, unregister(t) { targets.delete(t); },
    query: (what) => (what === 'realtimeClient' ? client : null),
  };
}
const lotTarget = (engine, lot) => [...engine.targets].find((t) => t.quarterLot === lot);
const isHouse = (art) => !(art instanceof FakeSprite) && art.children?.some((c) => c.houseLayer);
const signOf = (engine) => engine.entityLayer.children.find((c) => c.quarterSign === true);
const signWords = (engine) => signOf(engine)?.children.find((c) => c instanceof FakeText)?.text ?? null;
const houseLinesIn = (engine) => engine.platforms.filter((p) => String(p.id).startsWith(QUARTER_HOUSE_LINE_PREFIX));

let savedPixi;
before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
after(() => { globalThis.PIXI = savedPixi; });
beforeEach(() => _resetQuarter());

/** Customize your house: the lot's own house as the owner's style (true) or their Glitch style (false); the block redrawn. */
function pick(engine, on = true) {
  setLotHouseShown(engine, on);
  quarterFeature.onStreetEnter(block, engine);
}

function claimed(lot = 1205, opts = {}) {
  const engine = fakeEngine(opts);
  quarterFeature.restore(opts.saved, engine);
  quarterFeature.onStreetEnter(block, engine);
  if (!opts.saved) quarterFeature.runVerb(lotTarget(engine, lot), 'quarter_claim', engine);
  return engine;
}

describe('#807 a claimed lot shows its owner\'s house by default', () => {
  it('lot 1205, claimed by a Hominid-house owner, draws the Hominid house (the trace\'s repro)', () => {
    const engine = claimed(1205);
    const art = lotTarget(engine, 1205).sprite;
    assert.ok(isHouse(art), `drew ${art?.texture?.label || 'something else'}, not the owner's house`);
    // Unclaimed neighbours keep their For Sale meadow houses.
    assert.match(String(lotTarget(engine, 1215).sprite.texture.label), /forsale/);
  });

  it('the owner\'s house stands its lines (a Firebog porch), the lot\'s own house its roof (I367)', () => {
    const engine = claimed(1205, { home: FIREBOG });
    // #1008: the block's flat-roofed small houses stand their roofs too, so read lot 1205's own lines.
    const lot1205 = () => houseLinesIn(engine).filter((p) => p.id.startsWith(`${QUARTER_HOUSE_LINE_PREFIX}1205-`));
    assert.ok(lot1205().length > 0, 'the Firebog House\'s lines on the lot');
    const porch = lot1205();
    pick(engine);
    // I367: a pitched meadow house (large 01) stands its roof's slopes (it stood none until then).
    assert.ok(lot1205().length > 0 && lot1205().every((l) => l.roof === true), 'the lot\'s own house: its roof lines');
    assert.notDeepEqual(lot1205(), porch);
  });
});

describe('house1205: the lot\'s house follows the owner\'s house style (no Lot look)', () => {
  it('picking the lot\'s house in Customize your house draws the lot\'s own meadow house; a Glitch style the owner\'s again', () => {
    const engine = claimed(1205);
    assert.equal(quarterFeature.verbsFor(lotTarget(engine, 1205), engine).find((v) => v.id === 'quarter_look'), undefined);
    pick(engine);
    const plain = lotTarget(engine, 1205).sprite;
    assert.ok(plain instanceof FakeSprite);
    assert.match(String(plain.texture.label), new RegExp(spotOf(1205).sprite));
    assert.doesNotMatch(String(plain.texture.label), /forsale/);
    pick(engine, false);
    assert.ok(isHouse(lotTarget(engine, 1205).sprite));
  });

  it('solo: the pick and the name are kept with the lot in the save, and giving the lot up clears them', () => {
    const engine = claimed(1205);
    pick(engine);
    setLotLook(engine, { name: 'The Burrow' });
    const saved = quarterFeature.save();
    assert.deepEqual(saved, { street: TSID, lot: 1205, paid: 4000, name: 'The Burrow', homeHouse: true });
    _resetQuarter();
    const again = claimed(1205, { saved });
    assert.ok(lotTarget(again, 1205).sprite instanceof FakeSprite, 'still the lot\'s house after a reload');
    assert.equal(signWords(again), 'The Burrow\nUr');
    quarterFeature.runVerb(lotTarget(again, 1205), 'quarter_release', again);
    assert.equal(quarterFeature.save(), undefined);
    // #1123 part 2 (js/home-buyback.js): bought back within a game day, the pick and the name come back.
    quarterFeature.runVerb(lotTarget(again, 1205), 'quarter_claim', again);
    assert.ok(lotTarget(again, 1205).sprite instanceof FakeSprite, 'bought straight back: the lot\'s house again');
    assert.equal(signWords(again), 'The Burrow\nUr');
    // After a game day (four real hours) a new claim starts with the owner's house and no name.
    quarterFeature.runVerb(lotTarget(again, 1205), 'quarter_release', again);
    const realNow = Date.now;
    const later = realNow() + 4 * 60 * 60 * 1000 + 1000;
    Date.now = () => later;
    try {
      quarterFeature.runVerb(lotTarget(again, 1205), 'quarter_claim', again);
    } finally {
      Date.now = realNow;
    }
    assert.ok(isHouse(lotTarget(again, 1205).sprite), 'a new claim starts with the owner\'s house');
    assert.equal(signWords(again), 'Ur');
  });

  it('#1026 a hidden apartment door never hides the lot\'s sign, and hiding the sign keeps the door\'s own choice (solo save)', () => {
    const saved = { street: TSID, lot: 1205, paid: 4000, apartment: { street: 'GDOBRNDMU2V2Q34', lot: 240, showName: false } };
    const engine = claimed(1205, { saved });
    assert.equal(signWords(engine), 'Ur', 'the lot\'s sign shows the name');
    assert.equal(quarterFeature.verbsFor(lotTarget(engine, 1205), engine).find((v) => v.id === 'quarter_sign').label, LOT_LOOK_TEXT.hideName);
    quarterFeature.runVerb(lotTarget(engine, 1205), 'quarter_sign', engine);
    assert.equal(signWords(engine), null, 'the sign hidden');
    assert.deepEqual(quarterFeature.save(), { street: TSID, lot: 1205, paid: 4000, showName: false, apartment: { street: 'GDOBRNDMU2V2Q34', lot: 240, showName: false } });
    quarterFeature.runVerb(lotTarget(engine, 1205), 'quarter_sign', engine);
    assert.deepEqual(quarterFeature.save(), saved, 'shown again: the door stays hidden');
  });

  it('only the owner gets the sign verbs', () => {
    const engine = claimed(1205);
    const ids = quarterFeature.verbsFor(lotTarget(engine, 1205), engine).map((v) => v.id);
    assert.deepEqual(ids, ['quarter_visit', 'quarter_house', 'quarter_name', 'quarter_sign', 'quarter_release']);
    assert.deepEqual(quarterFeature.verbsFor(lotTarget(engine, 1215), engine).map((v) => v.id), ['quarter_claim', `quarter_move:${TSID}:1205`], 'a free lot: to claim, or to move to (home-move.test.js)');
  });
});

describe('#807 the name sign', () => {
  it('shows the owner\'s name by default, a lot name over it, and nothing once both are off', () => {
    const engine = claimed(1205);
    const sign = signOf(engine);
    assert.ok(sign, 'a mailbox at the claimed lot');
    const mailbox = sign.children.find((c) => c instanceof FakeSprite);
    assert.match(String(mailbox.texture.label), /street-furniture\/mailbox-left-idle/);
    assert.equal(mailbox.width, LOT_MAILBOX.w);
    assert.equal(signWords(engine), 'Ur');
    const spot = spotOf(1205);
    const screen = { ...spot, x: spot.x - block.bounds.l };
    const W = block.bounds.r - block.bounds.l;
    // #1554: at the lot's one spot, just inside its left edge, the same for the owner's Hominid House
    // and the plain deco.
    assert.equal(sign.x, lotMailboxAt(screen).x);
    assert.equal(sign.x - LOT_MAILBOX.w / 2, screen.x - spot.w / 2 + LOT_MAILBOX.inset, 'at the lot\'s left edge');
    pick(engine);
    assert.equal(signOf(engine).x, sign.x, 'the lot\'s own house: the same spot');
    assert.ok(W > 0);
    pick(engine, false);
    setLotLook(engine, { name: '  The   Burrow ' });
    assert.equal(signWords(engine), 'The Burrow\nUr');
    quarterFeature.runVerb(lotTarget(engine, 1205), 'quarter_sign', engine);
    assert.equal(signWords(engine), 'The Burrow');
    assert.equal(engine.log.toasts.at(-1), LOT_LOOK_TEXT.nameHidden);
    setLotLook(engine, { name: '' });
    assert.equal(signOf(engine), undefined, 'no words, no sign');
    // Only claimed lots have one: a For Sale lot keeps its For Sale board.
    assert.equal(engine.entityLayer.children.filter((c) => c.quarterSign === true).length, 0);
  });

  it('a claimed lot never shows a For Sale sign, in either house; an unclaimed one always does', () => {
    const forSale = (art) => [art, ...(art?.children || [])].some((c) => /forsale/.test(String(c?.texture?.label || '')));
    for (const spot of block.quarter.lots) {
      _resetQuarter();
      const engine = claimed(spot.lot);
      const others = block.quarter.lots.filter((l) => l.lot !== spot.lot);
      assert.ok(!forSale(lotTarget(engine, spot.lot).sprite), `${spot.lot}, the owner's house`);
      pick(engine);
      assert.ok(!forSale(lotTarget(engine, spot.lot).sprite), `${spot.lot}, the lot's own house`);
      for (const o of others) assert.ok(forSale(lotTarget(engine, o.lot).sprite), `${o.lot} unclaimed`);
    }
  });

  it('every block (#1554: one fixed spot per lot, whatever house it draws): inside the street, clear of every other lot\'s house in any style, 150 px clear of every other lot\'s For Sale board and mailbox', () => {
    const looks = [['plain', null], ...Object.keys(HOUSE_STYLES).flatMap((id) => [false, true].map((f) => [`${id}${f ? ' (facing right)' : ''}`, houseLot(id, {}, f).bounds]))];
    const gap = (a, b) => Math.max(a[0] - b[1], b[0] - a[1], 0);
    const overlaps = (a, b) => a[1] > b[0] && a[0] < b[1];
    for (const tsid of ['GQRMM1100BLOCK1', 'GQRMM1200BLOCK1', 'GQRME1100BLOCK1', 'GQRII1100BLOCK1', 'GQRII1200BLOCK1', 'GQRII1300BLOCK1']) {
      const street = JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
      const B = street.bounds;
      const W = B.r - B.l;
      const lots = street.quarter.lots.map((at) => ({ ...at, x: at.x - B.l }));
      const meadow = lots.every((o) => /house_/.test(o.sprite));
      const all = (spot) => { const m = lotMailboxAt(spot); return [Math.min(m.box[0], m.words[0]), Math.max(m.box[1], m.words[1])]; };
      for (const spot of lots) {
        const m = lotMailboxAt(spot);
        const span = all(spot);
        const where = `${tsid} ${spot.lot}: mailbox ${m.box}, words ${m.words}`;
        assert.ok(span[0] >= 8 && span[1] <= W - 8, `${where} inside the street (${W})`);
        for (const o of lots) {
          if (o.lot === spot.lot) continue;
          for (const [look, hb] of looks) {
            const house = hb ? [o.x + hb.l, o.x + hb.r] : [o.x - o.w / 2, o.x + o.w / 2];
            assert.ok(!overlaps(span, house), `${where} clear of ${o.lot}'s house (${look})`);
          }
          // The Alakol houses' boards stand by their doors, inside the house.
          if (meadow) {
            const board = [o.x - o.w / 2 + FOR_SALE_SPAN.from * o.w, o.x - o.w / 2 + FOR_SALE_SPAN.to * o.w];
            assert.ok(gap(span, board) >= 150, `${where} 150 px clear of ${o.lot}'s For Sale board ${board} (${gap(span, board)})`);
          }
          assert.ok(gap(span, all(o)) >= 150, `${where} 150 px clear of ${o.lot}'s mailbox`);
        }
      }
    }
  });

  it('the mailbox says the lot\'s whole name (#2124), over two lines when long, and its owner\'s cut cleanly', () => {
    assert.equal(mailboxLine('The Burrow'), 'The Burrow');
    assert.equal(mailboxLine('Zz Smoke Player Name'), 'Zz Smoke Playe\u2026');
    assert.equal([...mailboxLine('A very long lot name xx')].length, LOT_MAILBOX.lineMax);
    const engine = claimed(1205, { name: 'Ur the Magnificent' });
    setLotLook(engine, { name: 'Twenty Four Characters x' });
    assert.equal(signWords(engine), 'Twenty Four\nCharacters x\nUr the Magnifi\u2026');
  });

  it('a filtered or overlong name is refused, as character names are, and the sign keeps its old name', () => {
    assert.equal(lotNameProblem('The Burrow'), null);
    assert.equal(lotNameProblem('El Jalapeño'), null);
    assert.equal(lotNameProblem('¡Hola, Señor Piña!'), null);
    assert.equal(lotNameProblem('¿Qué tal?'), null);
    assert.equal(lotNameProblem('Café-au-Lait'), null);
    assert.equal(lotNameProblem('Dr. Milkshake'), null);
    assert.equal(lotNameProblem("Mr. O'Malley"), null);
    assert.equal(lotNameProblem('Mr. O\u2019Malley'), null);
    assert.equal(lotNameProblem('¡!?'), LOT_LOOK_TEXT.badName, 'punctuation-only refused');
    assert.equal(lotNameProblem(''), null);
    assert.equal(lotNameProblem('shit shack'), NAME_REFUSED);
    assert.equal(lotNameProblem('x'.repeat(LOT_NAME_MAX + 1)), LOT_LOOK_TEXT.badName);
    assert.equal(lotNameProblem('The — Burrow'), LOT_LOOK_TEXT.badName, 'no em dashes');
    assert.equal(lotNameProblem('<b>Hi</b>'), LOT_LOOK_TEXT.badName);
    const engine = claimed(1205);
    setLotLook(engine, { name: 'Mossy Nook' });
    setLotLook(engine, { name: 'fuck house' });
    assert.equal(engine.log.toasts.at(-1), NAME_REFUSED);
    assert.equal(signWords(engine), 'Mossy Nook\nUr');
    assert.equal(applyLookChange({ name: 'Mossy Nook' }, { name: 'shit' }).next.name, 'Mossy Nook');
  });

  it('lotSignLines and normalizeLotLook read the site\'s fields', () => {
    assert.deepEqual(normalizeLotLook(null), { showName: true, name: '' });
    assert.deepEqual(normalizeLotLook({ look: 'plain', showName: false, name: 'The Burrow' }), { showName: false, name: 'The Burrow' }, 'an old look is dropped');
    assert.deepEqual(lotSignLines({ owner: { id: 7, name: 'Ada' }, showName: false }), []);
    assert.deepEqual(lotSignLines({ owner: { id: 7, name: 'Ada' }, name: 'The Burrow' }), ['The Burrow', 'Ada']);
  });
});

/* ------------------------------------------------------------------ */
/* Online: two players on the block, a fake site and a fake realtime bus */
/* ------------------------------------------------------------------ */

describe('#807 online: the owner\'s choice is seen by everyone on the block', () => {
  let savedDoc;
  let savedFetch;
  let savedBoot;
  before(() => {
    savedDoc = globalThis.document;
    savedFetch = globalThis.fetch;
    savedBoot = globalThis.GRODDLE_MP_BOOT;
    globalThis.document = { baseURI: 'https://groddle.localhost/play/online/' };
  });
  after(() => {
    globalThis.document = savedDoc;
    globalThis.fetch = savedFetch;
    globalThis.GRODDLE_MP_BOOT = savedBoot;
  });
  afterEach(() => { globalThis.GRODDLE_MP_BOOT = savedBoot; });

  /** The site: lot 1205 held by Ada (7), her sign and house style (home_house) kept as Quarter.php keeps them. */
  function fakeSite() {
    const row = { lot: 1205, owner: { id: 7, name: 'Ada' }, homeHouse: false, showName: true, name: '' };
    const calls = [];
    globalThis.fetch = async (url, init = {}) => {
      const who = Number(init.headers?.['X-Groddle-Character']) || 0;
      const path = String(url).split('/wp-json/groddle/v1/')[1] || '';
      calls.push(`${init.method || 'GET'} ${path} ${who}`);
      let status = 200;
      let data;
      if (path === `quarter/${TSID}`) {
        data = { street: TSID, lots: [{ lot: row.lot, owner: row.owner, house: HOMINID, style: 'firebog', homeHouse: row.homeHouse, showName: row.showName, name: row.name }], mine: who === 7 ? { street: TSID, lot: 1205, homeHouse: row.homeHouse } : null };
      } else if (path === 'quarter/look' && init.method === 'POST') {
        const body = JSON.parse(init.body);
        const { next, why } = who === 7 ? applyLookChange(row, body) : { why: "You don't have a lot in the Quarter." };
        if (why) {
          status = 422;
          data = { code: 'groddle_invalid', message: why };
        } else {
          Object.assign(row, next, typeof body.homeHouse === 'boolean' ? { homeHouse: body.homeHouse } : {});
          data = { status: 'saved', street: TSID, lot: 1205, ...next, homeHouse: row.homeHouse };
        }
      } else {
        status = 404;
        data = { code: 'rest_no_route' };
      }
      return { status, ok: status < 300, headers: { get: () => null }, json: async () => data };
    };
    return { row, calls };
  }

  /** The realtime server: an emote word reaches every other client on the street as 'overlay'. */
  function fakeBus() {
    const clients = [];
    const make = (id) => {
      const subs = new Map();
      const c = {
        me: { id },
        sent: [],
        on(kind, fn) { if (!subs.has(kind)) subs.set(kind, new Set()); subs.get(kind).add(fn); return () => subs.get(kind).delete(fn); },
        send(kind, payload) { c.sent.push({ kind, payload }); return true; },
        emote(e) {
          if (!OVERLAY_EMOTES.includes(e)) return false;
          c.sent.push({ kind: 'emote', e });
          for (const o of clients) if (o !== c) for (const fn of o.subs.get('overlay') || []) fn({ id, e });
          return true;
        },
        subs,
      };
      clients.push(c);
      return c;
    };
    return { make };
  }

  const settle = () => new Promise((r) => setTimeout(r, 30));

  async function player(fresh, id, name, bus) {
    const mod = await import(`../public/js/features/quarter-feature.js?fresh=${fresh}`);
    const client = bus.make(id);
    globalThis.GRODDLE_MP_BOOT = { player: { id }, nonce: '0123456789' };
    const engine = fakeEngine({ mode: 'multiplayer', client, name });
    mod.quarterFeature.restore(undefined, engine);
    mod.quarterFeature.onStreetEnter(block, engine);
    await settle();
    return { mod, engine, client };
  }

  it('the owner\'s house style round-trips through the site: a visitor sees the lot\'s own house once picked, then the owner\'s again', async () => {
    const site = fakeSite();
    const bus = fakeBus();
    const ada = await player('r807ada', 7, 'Ada', bus);
    const bo = await player('r807bo', 8, 'Bo', bus);
    assert.ok(isHouse(lotTarget(bo.engine, 1205).sprite), 'the visitor sees Ada\'s house by default');
    assert.equal(signWords(bo.engine), 'Ada', 'and her name on the sign');
    assert.deepEqual(bo.mod.quarterFeature.verbsFor(lotTarget(bo.engine, 1205), bo.engine).map((v) => v.id), ['quarter_visit']);

    // Customize your house (on her home street): the lot's Meadow House as her style.
    assert.equal(await ada.mod.setLotHouseShown(ada.engine, true), true);
    assert.equal(site.row.homeHouse, true, 'kept on the site');
    bo.mod.quarterFeature.onStreetEnter(block, bo.engine);
    await settle();
    assert.ok(lotTarget(bo.engine, 1205).sprite instanceof FakeSprite, 'the visitor sees the lot\'s own house');
    assert.ok(site.calls.filter((c) => c === `GET quarter/${TSID} 8`).length >= 2, 'the visitor read the block again');

    await ada.mod.setLotHouseShown(ada.engine, false);
    bo.mod.quarterFeature.onStreetEnter(block, bo.engine);
    await settle();
    assert.ok(isHouse(lotTarget(bo.engine, 1205).sprite), 'and the owner\'s house again');
  });

  it('a visitor reads the lot name on the sign; a filtered name never reaches the site', async () => {
    const site = fakeSite();
    const bus = fakeBus();
    const ada = await player('r807ada2', 7, 'Ada', bus);
    const bo = await player('r807bo2', 8, 'Bo', bus);
    await ada.mod.setLotLook(ada.engine, { name: 'The Burrow' });
    await settle();
    assert.equal(signWords(bo.engine), 'The Burrow\nAda');
    const posts = site.calls.filter((c) => c.startsWith('POST')).length;
    await ada.mod.setLotLook(ada.engine, { name: 'shit shack' });
    await settle();
    assert.equal(site.calls.filter((c) => c.startsWith('POST')).length, posts, 'refused before asking');
    assert.equal(ada.engine.log.toasts.at(-1), NAME_REFUSED);
    await ada.mod.setLotLook(ada.engine, { showName: false });
    await settle();
    assert.equal(signWords(bo.engine), 'The Burrow');
    // A player without the lot is refused by the site.
    await bo.mod.setLotLook(bo.engine, { name: 'Not Mine' });
    assert.equal(site.row.name, 'The Burrow');
  });

  it('the overlay word is one the server relays and the client takes', () => {
    assert.ok(OVERLAY_EMOTES.includes(QUARTER_LOT_WORD));
    assert.match(QUARTER_LOT_WORD, /^[a-z0-9_]{1,24}$/, 'groddle-afternoon-server hub.go wordRe');
    assert.ok(_quarterState);
  });
});

/* ------------------------------------------------------------------ */
/* The site                                                            */
/* ------------------------------------------------------------------ */

describe('#807 the site keeps the sign with the lot (src/Quarter.php)', { skip: !HAS_SITE ? 'no site checkout' : !HAS_PHP ? 'no php' : false }, () => {
  const php = (body) => JSON.parse(execFileSync(PHP, ['-r', `foreach (["WordFilter", "Neighbours", "Quarter"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\Quarter; ${body}`]).toString());

  it('the table keeps show_name and lot_name, additive with defaults; the look column is no longer declared (house1205)', () => {
    const t = JSON.parse(readFileSync(join(SITE_DIR, 'minn.json'), 'utf8')).tables.groddle_quarter_lots;
    assert.ok(!t.some((c) => c.startsWith('look ')));
    assert.ok(t.includes('show_name tinyint(1) NOT NULL DEFAULT 1'));
    assert.ok(t.includes("lot_name varchar(32) NOT NULL DEFAULT ''"));
  });

  it('lotNameProblem refuses what the game refuses, with the same words', () => {
    const why = (s) => php(`echo json_encode(Quarter::lotNameProblem(${JSON.stringify(s)}));`);
    assert.equal(why('The Burrow'), null);
    assert.equal(why(''), null);
    assert.equal(why('shit shack'), NAME_REFUSED);
    assert.equal(why('x'.repeat(LOT_NAME_MAX + 1)), LOT_LOOK_TEXT.badName);
    assert.equal(why('The — Burrow'), LOT_LOOK_TEXT.badName);
    assert.equal(why('Café du Bois'), null);
    assert.equal(why('El Jalapeño'), null);
    assert.equal(why('¡Hola, Señor Piña!'), null);
    assert.equal(why('¿Qué tal?'), null);
    assert.equal(why('Café-au-Lait'), null);
    assert.equal(why('¡!?'), LOT_LOOK_TEXT.badName);
  });

  it('lookChange reads a change as the game sends it (an old look ignored), and front carries the house style', () => {
    const change = (b) => php(`echo json_encode(Quarter::lookChange(json_decode(${JSON.stringify(JSON.stringify(b))}, true)));`);
    assert.deepEqual(change({ look: 'plain' }), { change: null, why: 'Not a lot look.' }, 'an old look alone changes nothing');
    assert.deepEqual(change({ look: 'own', showName: false, name: '  The   Burrow ' }), { change: { show_name: 0, lot_name: 'The Burrow' }, why: null });
    assert.deepEqual(change({ homeHouse: true }), { change: { home_house: 1 }, why: null });
    assert.deepEqual(change({ name: 'shit' }), { change: null, why: NAME_REFUSED });
    assert.deepEqual(change({}), { change: null, why: 'Not a lot look.' });
    const front = php('echo json_encode(Quarter::front(1205, 7, "Ada", null, "meadow", true, false, "The Burrow"));');
    assert.deepEqual(front, { lot: 1205, owner: { id: 7, name: 'Ada' }, house: null, style: 'meadow', homeHouse: true, showName: false, name: 'The Burrow' });
    // The game reads it back the same.
    assert.deepEqual(normalizeLotLook(front), { showName: false, name: 'The Burrow' });
  });
});
