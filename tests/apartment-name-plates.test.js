/**
 * #854 (Austin 2026-12-01, a player's idea): name plates on apartment doors. In an apartment tower's
 * hall each owned apartment's door carries a small plaque with its owner's name, as a Quarter lot's
 * name sign does (#807: its words and lettering, and the owner's choice to hide the name, show_name).
 * Glitch showed the door's number and "Owned by <name>" on hover (DoorView.as 233-235, doors.js
 * doorTooltip): both stay, but a hidden name is off the hover too (Austin 2026-12-01). An unowned door has no plaque, only its For Sale plaque.
 * js/apartment-name-plate.js, features/quarter-feature.js apartmentView; the site keeps an apartment's
 * own show_name (groddle-afternoon-site src/Quarter.php lookRequest, signKinds).
 *
 * Run: node --test tests/apartment-name-plates.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { Display, fakePixi } from './fake-scene.js';
import { APARTMENT_DOOR, QUARTERS, QUARTER_TEXT, blockLots } from '../public/js/quarter.js?v=175c47e3';
import { DOOR_PLATES } from '../public/js/door-plate-art.js?v=65132bed';
import { LOT_MAILBOX, mailboxLine } from '../public/js/quarter-lot-look.js?v=1563b278';
import { quarterFeature, _resetQuarter } from '../public/js/features/quarter-feature.js?v=1b14b482';

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2
const SD2 = 'GNV6ECKIS2V26JU'; // Sabudana Drama Towers, floor 2 (floor 1 is kept for a coffee shop and sells nothing, Austin 2026-12-12)

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
class FakeSprite extends Display { constructor(texture) { super(); this.texture = texture; this.visible = true; } }
// A text as wide as 8 px a character at 13 px (bold Nunito runs about 7.5), so a long name must shrink.
class FakeText extends Display { constructor(o = {}) { super(); this.text = o.text; this.style = o.style; this.width = String(o.text || '').length * 8; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeSprite, Text: FakeText, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

function fakeEngine(tsid, { mode = 'solo', name = 'Ur', query = null } = {}) {
  const s = street(tsid);
  const decoViews = new Map();
  for (const d of s.layers.flatMap((l) => l.decos)) {
    if (!String(d.id || '').startsWith('apt_')) continue;
    const v = new FakeSprite();
    Object.assign(v, { x: d.x - s.bounds.l, y: d.y - s.bounds.t });
    decoViews.set(d.id, v);
  }
  const targets = new Set();
  const log = { toasts: [], data: {}, saves: 0 };
  return {
    log, targets, mode, started: true, PIXI: testPixi, entityLayer: new Display(), decoViews, street: s, streetTsid: tsid,
    pc: { name, currants: 100000 },
    setData: (k, v) => { log.data[k] = v; },
    param: () => null,
    save() { log.saves += 1; },
    toast: (t) => log.toasts.push(t),
    pushActivity() {},
    playSound() {},
    homeContext: () => ({ owned: true, style: 'meadow' }),
    homeTravel: () => Promise.resolve(true),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: (hook, ...args) => (query ? query(hook, ...args) : null),
  };
}
const target = (engine, lot) => [...engine.targets].find((t) => t.quarterLot === lot);
const plates = (engine) => engine.entityLayer.children.filter((c) => c.aptNamePlate === true && !c.destroyed);
const plateOf = (engine, lot) => {
  const door = target(engine, lot).sprite;
  return plates(engine).find((p) => Math.abs(p.x - door.x) < door.width / 2 && p.y < door.y && p.y > door.y - door.height);
};
const plateText = (p) => p.children.find((c) => c instanceof FakeText);

let savedPixi;
before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
after(() => { globalThis.PIXI = savedPixi; });
beforeEach(() => _resetQuarter());

describe('#854 an owned apartment door carries its owner\'s name (solo)', () => {
  it('claimed: a plaque with the name on that door only; the number and "Owned by" on hover stay', () => {
    const engine = fakeEngine(GT2);
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    assert.equal(plates(engine).length, 0, 'no plaque on a door for sale');
    quarterFeature.runVerb(target(engine, 240), 'quarter_claim', engine);
    assert.equal(plates(engine).length, 1);
    const p = plateOf(engine, 240);
    assert.ok(p, 'the plaque hangs on door 240');
    assert.equal(p.words, 'Ur');
    assert.equal(plateText(p).text, 'Ur');
    assert.equal(engine.log.data.quarterPlates, '240:Ur');
    // The Quarter sign's lettering: cream with the number plate's dark outline.
    assert.equal(plateText(p).style.fill, 0xfff6dc);
    assert.equal(plateText(p).style.stroke.color, 0x3a2a18);
    // Glitch's own: the door's number (its label) and "Owned by <name>" on hover.
    assert.equal(target(engine, 240).label, '240 Gregarious Towers');
    assert.equal(target(engine, 240).subtitle, 'Owned by Ur');
    // Clicks pass through the plaque to the door.
    assert.equal(p.eventMode, 'none');
  });

  it('the plaque fits the door: under its number plate, on its planks, clear of the handle, on both towers', () => {
    for (const tsid of [GT2, SD2]) {
      _resetQuarter();
      const engine = fakeEngine(tsid, { name: 'Bartholomew Quince' });
      const lot = blockLots(QUARTERS.flatMap((q) => q.blocks).find((b) => b.tsid === tsid))[0];
      quarterFeature.restore({ street: tsid, lot }, engine);
      quarterFeature.onStreetEnter(engine.street, engine);
      const door = target(engine, lot).sprite;
      const p = plateOf(engine, lot);
      assert.ok(p, `${tsid}: a plaque`);
      const sx = APARTMENT_DOOR.w / DOOR_PLATES.door_asset_apartment_pol.stage[0];
      const sy = APARTMENT_DOOR.h / DOOR_PLATES.door_asset_apartment_pol.stage[1];
      const doorLeft = door.x - APARTMENT_DOOR.w / 2;
      const doorTop = door.y - APARTMENT_DOOR.h;
      const [, plateY, , plateH] = DOOR_PLATES.door_asset_apartment_pol.plate;
      const half = p.boardW / 2;
      assert.ok(p.y - 11 * sy >= doorTop + (plateY + plateH) * sy - 1, `${tsid}: below the number plate`);
      assert.ok(p.y + 11 * sy <= doorTop + 150 * sy, `${tsid}: above the lower hinge`);
      assert.ok(p.x - half >= doorLeft + 20 * sx, `${tsid}: clear of the hinge side`);
      assert.ok(p.x + half <= doorLeft + 108 * sx, `${tsid}: clear of the handle`);
      // A long name is cut as the Quarter sign cuts it, then shrinks to fit the plaque.
      assert.equal(p.words, mailboxLine('Bartholomew Quince', LOT_MAILBOX.lineMax));
      assert.ok(plateText(p).scale.x < 1, `${tsid}: shrunk to fit`);
      assert.ok(plateText(p).width * plateText(p).scale.x <= p.boardW, `${tsid}: inside its board`);
    }
  });

  it('the owner may hide the name: the plaque goes, the owner\'s own hover keeps "Owned by"; the save keeps it; the lot sign is its own', () => {
    const engine = fakeEngine(GT2);
    quarterFeature.restore({ street: GT2, lot: 240 }, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    const verbs = quarterFeature.verbsFor(target(engine, 240), engine);
    // #1123: Give up (or Sell) is the last row, set apart.
    assert.deepEqual(verbs.map((v) => v.label), ['Enter your apartment', 'Hide my name on the door', 'Give up this apartment']);
    quarterFeature.runVerb(target(engine, 240), 'quarter_sign', engine);
    assert.equal(plates(engine).length, 0);
    assert.equal(engine.log.data.quarterPlates, '');
    assert.equal(engine.log.toasts.at(-1), 'Your name is off your door now.');
    assert.equal(target(engine, 240).subtitle, QUARTER_TEXT.owned('Ur'));
    assert.equal(quarterFeature.verbsFor(target(engine, 240), engine).find((v) => v.id === 'quarter_sign').label, 'Show my name on the door');
    const saved = quarterFeature.save();
    assert.deepEqual(saved, { apartment: { street: GT2, lot: 240, showName: false } });
    // Read back, hidden still.
    _resetQuarter();
    const again = fakeEngine(GT2);
    quarterFeature.restore(saved, again);
    quarterFeature.onStreetEnter(again.street, again);
    assert.equal(plates(again).length, 0);
    quarterFeature.runVerb(target(again, 240), 'quarter_sign', again);
    assert.equal(plateOf(again, 240)?.words, 'Ur');
    // A Quarter lot's hidden sign never hides the apartment's plaque.
    _resetQuarter();
    const both = fakeEngine(GT2);
    quarterFeature.restore({ street: 'GQRMM1100BLOCK1', lot: 1105, showName: false, apartment: { street: GT2, lot: 240 } }, both);
    quarterFeature.onStreetEnter(both.street, both);
    assert.equal(plateOf(both, 240)?.words, 'Ur');
  });
});

describe('#854 a visitor in the hall reads the owners\' plaques (online)', () => {
  const answer = (extra = {}) => ({
    street: GT2,
    lots: [
      { lot: 220, owner: { id: 7, name: 'Ada' }, showName: true },
      // Austin 2026-12-01: the site keeps a hidden name back from a stranger (src/Quarter.php withoutName).
      { lot: 260, owner: { id: 8, name: null, hidden: true }, showName: false },
    ],
    mine: null,
    ...extra,
  });

  async function hall(body, { me = 9 } = {}) {
    globalThis.GRODDLE_MP_BOOT = { player: { id: me }, nonce: '' };
    globalThis.document = globalThis.document || { baseURI: 'https://groddle.localhost/play/online/' };
    const client = { me: { id: me }, on: () => () => {}, send: () => true, emote() {} };
    const sent = [];
    const engine = fakeEngine(GT2, { mode: 'multiplayer', query: (hook) => (hook === 'realtimeClient' ? client : null) });
    const fetchSaved = globalThis.fetch;
    globalThis.fetch = async (url, opts = {}) => {
      if (String(url).includes('quarter/look')) {
        sent.push(JSON.parse(opts.body));
        return new Response(JSON.stringify({ status: 'saved', kind: 'apartment', street: GT2, lot: 240, showName: false, name: '' }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    await new Promise((r) => setTimeout(r, 30));
    return { engine, sent, done: () => { globalThis.fetch = fetchSaved; delete globalThis.GRODDLE_MP_BOOT; } };
  }

  it('a shown name has its plaque and "Owned by" on hover, a hidden one neither (Austin 2026-12-01); unowned doors none', async () => {
    const { engine, done } = await hall(answer());
    try {
      assert.equal(engine.log.data.quarterPlates, '220:Ada');
      assert.equal(plateOf(engine, 220)?.words, 'Ada');
      assert.equal(plateOf(engine, 260), undefined);
      assert.equal(target(engine, 220).subtitle, 'Owned by Ada');
      // Austin 2026-12-01: a hidden name hides the hover too (tests/hidden-owner-name.test.js).
      assert.equal(target(engine, 260).subtitle, 'Already owned');
      assert.equal(plates(engine).length, 1);
    } finally {
      done();
    }
  });

  it('the owner hides it through the site, naming the apartment, once the site keeps it (signKinds)', async () => {
    const old = await hall({ ...answer(), lots: [...answer().lots, { lot: 240, owner: { id: 9, name: 'Ur' } }] });
    try {
      // An older site keeps only the lot's sign: no verb (it would hide the lot's name instead).
      assert.ok(!quarterFeature.verbsFor(target(old.engine, 240), old.engine).some((v) => v.id === 'quarter_sign'));
    } finally {
      old.done();
    }
    _resetQuarter();
    const now = await hall({ ...answer({ signKinds: ['lot', 'apartment'] }), lots: [...answer().lots, { lot: 240, owner: { id: 9, name: 'Ur' } }] });
    try {
      assert.equal(plateOf(now.engine, 240)?.words, 'Ur');
      const v = quarterFeature.verbsFor(target(now.engine, 240), now.engine).find((x) => x.id === 'quarter_sign');
      assert.equal(v?.label, 'Hide my name on the door');
      await quarterFeature.runVerb(target(now.engine, 240), 'quarter_sign', now.engine);
      await new Promise((r) => setTimeout(r, 10));
      assert.deepEqual(now.sent, [{ kind: 'apartment', showName: false }]);
      assert.equal(plateOf(now.engine, 240), undefined);
      assert.equal(now.engine.log.toasts.at(-1), 'Your name is off your door now.');
    } finally {
      now.done();
    }
  });
});

describe('#854 the site keeps an apartment\'s own show_name (src/Quarter.php)', { skip: !HAS_SITE ? 'no site checkout' : !HAS_PHP ? 'no php' : false }, () => {
  const php = (body) => JSON.parse(execFileSync(PHP, ['-r', `foreach (["WordFilter", "Neighbours", "Quarter"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\Quarter; ${body}`]).toString());
  const req = (b) => php(`echo json_encode(Quarter::lookRequest(json_decode(${JSON.stringify(JSON.stringify(b))}, true)));`);

  it('lookRequest: the lot by default; an apartment\'s showName only', () => {
    assert.deepEqual(req({ showName: false }), { kind: 'lot', change: { show_name: 0 }, why: null });
    assert.deepEqual(req({ kind: 'apartment', showName: false }), { kind: 'apartment', change: { show_name: 0 }, why: null });
    assert.equal(req({ kind: 'apartment', name: 'The Burrow' }).change, null, 'an apartment has no name of its own');
    assert.equal(req({ kind: 'apartment', look: 'plain' }).change, null, 'nor an old look (ignored: nothing to change)');
    assert.equal(req({ kind: 'apartment', homeHouse: true }).change, null, 'nor a house style (a door)');
    assert.equal(req({ kind: 'house', showName: true }).change, null);
    // The lot's own change reads as before (#807); an old game's look is dropped (Austin 2026-12-05: no lot look).
    assert.deepEqual(req({ look: 'plain', name: 'The Burrow' }), { kind: 'lot', change: { lot_name: 'The Burrow' }, why: null });
  });

  it('the route updates the row of the kind asked, and the block answer names signKinds', () => {
    const src = readFileSync(join(SITE_DIR, 'src/Quarter.php'), 'utf8');
    assert.deepEqual(php('echo json_encode(Quarter::SIGN_KINDS);'), ['lot', 'apartment', 'treehouse', 'model']);
    assert.match(src, /'signKinds' => self::SIGN_KINDS/);
    // The owner's house style (home_house: the lot's own house) and a treehouse's style (tree_style, lane treestyle)
    // ride along; no look column is written.
    assert.match(src, /WHERE user_id = \? AND kind = \?/);
    assert.match(src, /SET show_name = \?, lot_name = \?, home_house = \?, tree_style = \? WHERE user_id = \? AND street = \? AND lot = \?", \[\$next\['show_name'\], \$next\['lot_name'\], \$next\['home_house'\], \$next\['tree_style'\], \$me, \$rowStreet, \$rowLot\]/);
  });
});
