/**
 * Apartments (Austin 2026-11-29, his four picks): Sabudana Drama Towers and Gregarious Towers reopen
 * as apartment quarters (js/quarter.js apartmentQuarter, beside Marylpole Mount and Mien Evoke). Each
 * floor is a block of the live hall's eight doors (tower-floors.js apartmentTowerLayout; Louise Pasture
 * Villa's 2011 picture), numbered y10..y40, y60..y90 (groups/quarter.js generate_pol_label 'apartment'
 * "y## <Name>" with the hall's tens markers), drawn as Tiny Speck's door_asset_apartment_pol with its
 * For Sale plaque and its number in its own digits; claimed free, one home across lots and apartments
 * (inc_pols.js pols_canBuy has_other); the door opens the apartment itself (tests/apartment-interior.test.js); the lift plays
 * ELEVATOR_MUSIC and notes how many doors a floor has for sale.
 *
 * Run: node --test tests/apartments.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  APARTMENT_SLOTS,
  APARTMENT_TEXT,
  QUARTERS,
  QUARTER_TEXT,
  QUARTER_TSID,
  apartmentQuarterAt,
  apartmentQuarterField,
  blockLots,
  homeArm,
  homeKind,
  judgeClaim,
  lotArrival,
  lotName,
  quarterTextFor,
  refusalText,
} from '../public/js/quarter.js?v=7400b3be';
import { TOWERS, towerFloorDoorSpots } from '../public/js/tower-floors.js?v=df91afd0';
import { doorPlateDigits, DOOR_PLATES } from '../public/js/door-plate-art.js?v=5bedd30a';
import { doorSaleArt } from '../public/js/door-sign-art.js?v=3731d873';
import { polCardTitle } from '../public/js/screen-fx.js?v=de521774';
import { quarterFeature, _quarterState, _resetQuarter } from '../public/js/features/quarter-feature.js?v=44b8bf0b';
import { towerLoadingMusic } from '../public/js/features/tower-floors-feature.js?v=a8a70d50';
import { Display, fakePixi } from './fake-scene.js';
import { signpostArmRows } from '../public/js/world-context-menu.js?v=347092d0';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2
const SD1 = 'GNV6EBBIS2V2JB8'; // Sabudana Drama Towers, floor 1
const GT_LOBBY = 'GA5134UPLRU29OH';
const OPEN = ['sabudana', 'gregarious'];
const CLOSED = ['hauki', 'egret', 'hakusan'];

describe('apartment quarters (data)', () => {
  it('two towers open, the other three stay abandoned', () => {
    const apt = QUARTERS.filter((q) => q.style === 'apartment');
    assert.deepEqual(apt.map((q) => q.tower), OPEN);
    assert.deepEqual(apt.map((q) => q.name), ['Sabudana Drama Towers', 'Gregarious Towers']);
    for (const id of CLOSED) assert.ok(!QUARTERS.some((q) => q.tower === id), `${id} stays abandoned`);
    // Every floor of an open tower is a block; 7 floors x 8 doors.
    const blocks = apt.flatMap((q) => q.blocks);
    assert.equal(blocks.length, 7);
    assert.equal(blocks.flatMap(blockLots).length, 56);
  });

  it('door numbers: floor then the hall marker, tens, the lift\'s 50 left out (Louise Pasture Villa: 110-140, 160-190)', () => {
    assert.deepEqual([...APARTMENT_SLOTS], [10, 20, 30, 40, 60, 70, 80, 90]);
    const gt = QUARTERS.find((q) => q.tower === 'gregarious');
    assert.deepEqual(blockLots(gt.blocks[0]), [110, 120, 130, 140, 160, 170, 180, 190]);
    assert.deepEqual(blockLots(gt.blocks[1]), [210, 220, 230, 240, 260, 270, 280, 290]);
    assert.equal(lotName(240, GT2), '240 Gregarious Towers');
    assert.equal(lotName(410, 'GNV6EEAJS2V26B2'), '410 Sabudana Drama Towers');
    // The home street's Quarter lot sign never names an apartment (Austin 2026-12-01, #854).
    assert.equal(homeArm({ street: GT2, lot: 240 }), null);
  });

  it('every reopened floor has the live hall\'s eight doors at the shared plan\'s bays 1, 2, 4, 5, 8, 9, 11, 12', () => {
    const xs = [-1255, -1032, -647, -425, 416, 640, 1033, 1258];
    for (const t of TOWERS.filter((x) => OPEN.includes(x.id))) {
      for (const f of t.floors) {
        const spots = towerFloorDoorSpots({ ...f, tower: t }, { open: true });
        assert.deepEqual(spots.map((d) => d.x), xs, f.label);
      }
    }
  });

  it('an open floor\'s street carries its apartments; the door decos replace the boarded doors', () => {
    for (const q of QUARTERS.filter((x) => x.style === 'apartment')) {
      for (const b of q.blocks) {
        const s = street(b.tsid);
        assert.deepEqual(s.quarter, apartmentQuarterField(b.tsid), `${s.label}: the field is the generator's`);
        assert.equal(s.quarter.style, 'apartment');
        assert.deepEqual(s.quarter.lots.map((l) => l.lot), blockLots(b));
        const decos = s.layers.flatMap((l) => l.decos);
        assert.ok(!decos.some((d) => /^hall_door_/.test(String(d.id || ''))), `${s.label}: no boarded hall door`);
        for (const at of s.quarter.lots) {
          const door = decos.find((d) => d.id === `apt_door_${at.lot}`);
          const sale = decos.find((d) => d.id === `apt_sale_${at.lot}`);
          assert.equal(door?.sprite, 'door_asset_apartment_pol');
          assert.equal(sale?.src, doorSaleArt('door_asset_apartment_pol'));
          assert.equal(decos.filter((d) => String(d.id || '').startsWith(`apt_digit_${at.lot}_`)).length, 3, 'three digits on the plate');
          // The door's front is clear: no crate, barrel, post or plank stands in front of it.
          const blocking = decos.filter((d) => ['crate_1', 'crate_2', 'barrel_1', 'wood_cover_middleplus', 'beam_wood_vertical_1', 'cubicle_cabinet_stack', 'nailed_board_single'].includes(d.sprite)
            && Math.abs(d.x - at.x) < (d.w + at.w) / 2 && d.y - d.h < at.y && d.y > at.y - at.h);
          assert.deepEqual(blocking.map((d) => `${d.sprite}@${d.x}`), [], `${s.label} ${at.lot}`);
        }
        // A visit stands on the floor line in front of the door.
        assert.equal(lotArrival(s, s.quarter.lots[3].lot).spawnY, s.quarter.lots[3].ground - s.bounds.t);
      }
    }
  });

  it('closed towers keep their boarded doors and no apartments', () => {
    for (const t of TOWERS.filter((x) => CLOSED.includes(x.id))) {
      for (const f of t.floors) {
        const s = street(f.tsid);
        assert.equal(s.quarter, undefined, f.label);
        const decos = s.layers.flatMap((l) => l.decos);
        assert.ok(decos.some((d) => /^hall_door_/.test(String(d.id || '')) && d.sprite === 'door_asset_abandoned_apt_1'), `${f.label} keeps its boarded doors`);
        assert.ok(!decos.some((d) => String(d.id || '').startsWith('apt_')), f.label);
      }
    }
  });

  // Austin 2026-11-29: the reopened towers get the clean, livable 2011 hall on every open floor, as
  // Louise Pasture Villa's picture shows it (white plaster bays between timber pilasters, the hall's
  // ceiling and flag floor, end walls, D D W D D W | lift | W D D W D D, narrow arched windows in
  // bays 3, 6, 7, 10, the red rug on the lift, nothing in front of the doors); the closed towers stay
  // boarded and ruined.
  const CLEAN_HALL = new Set([
    'apartment_filler', 'apartment_xsection_top_1', 'apartment_hall_floor_piece_1', 'apartment_hall_ceiling_piece_1', 'apartment_hall_ceiling_piece_2',
    'apartment_hall_wall_side', 'apartment_hall_wall_piece_2', 'apartment_hall_wall_piece_window', 'apartment_hall_elevator', 'apartment_rug_red',
    'groddle_bush1', // the green seen through the windows
  ]);
  const DERELICT = /^(nailed_board_single|apartment_brick_wall|partment_brick_wall_crack_|apartment_hall_wood_border|wall_crack_|crack_building_|crate_|barrel_|wood_cover_middleplus|beam_wood|draping_plant|column_1|beam_white|firebog_planter|cubicle_cabinet|hanging_lightbulb|cave_icicle|treemoss|liana_|heights_moss|jar4_empty|deco_table_wooden|deco_chair_wooden|penaltybox_bar|door_asset_abandoned_apt_1|ceiling_tan_ghtest)/;
  const windowXs = [2, 5, 6, 9].map((i) => {
    const P = [-1368, -1142, -923, -760, -534, -316, -146, 146, 304, 527, 753, 923, 1142, 1373];
    const [a, b] = [P[i < 6 ? i : i + 1], P[i < 6 ? i + 1 : i + 2]];
    return Math.round((a + b) / 2);
  });

  it('every open floor is the clean 2011 hall: no derelict dressing, the plaster bays, four windows, the rug', () => {
    for (const q of QUARTERS.filter((x) => x.style === 'apartment')) {
      for (const b of q.blocks) {
        const s = street(b.tsid);
        const mid = s.layers.find((l) => l.name === 'middleground');
        const hall = mid.decos.filter((d) => !String(d.id || '').startsWith('apt_'));
        assert.deepEqual(hall.filter((d) => DERELICT.test(d.sprite)).map((d) => `${d.sprite}@${d.x}`), [], `${s.label}: no derelict dressing`);
        assert.deepEqual([...new Set(hall.map((d) => d.sprite))].filter((sp) => !CLEAN_HALL.has(sp)), [], `${s.label}: only the hall kit`);
        assert.deepEqual(s.layers.filter((l) => l.name !== 'middleground').flatMap((l) => l.decos.map((d) => d.sprite)), [], `${s.label}: nothing in front`);
        assert.ok(!s.layers.some((l) => l.filters), `${s.label}: the hall's own colours, not the abandoned lobby's`);
        // Twelve plaster bays and the plain bay behind the lift; the windows in bays 3, 6, 7, 10.
        assert.deepEqual(hall.filter((d) => d.sprite === 'apartment_hall_wall_piece_window').map((d) => d.x), windowXs, s.label);
        assert.equal(hall.filter((d) => d.sprite === 'apartment_hall_wall_piece_2').length, 9, `${s.label}: eight door bays and the lift's`);
        assert.ok(hall.some((d) => d.sprite === 'apartment_hall_ceiling_piece_1'), `${s.label}: the hall's ceiling`);
        assert.equal(hall.filter((d) => d.sprite === 'apartment_hall_wall_side').length, 2, `${s.label}: both end walls`);
        const rug = hall.find((d) => d.id === 'rug');
        assert.deepEqual([rug?.sprite, rug?.x, rug?.w], ['apartment_rug_red', 10, 1040], `${s.label}: the rug on the lift`);
        // Nothing to climb on: the floor and the ceiling only.
        assert.deepEqual(s.platforms.map((p) => p.id), ['plat_tower_floor', 'plat_tower_ceiling'], s.label);
        assert.equal(s.barriers.length, 0, s.label);
      }
    }
  });

  it('closed towers keep their ruined halls (planks, the tower\'s leftovers, the lobby\'s colours)', () => {
    for (const t of TOWERS.filter((x) => CLOSED.includes(x.id))) {
      for (const f of t.floors) {
        const s = street(f.tsid);
        const decos = s.layers.flatMap((l) => l.decos);
        assert.ok(decos.some((d) => d.sprite === 'nailed_board_single'), `${f.label}: planks`);
        assert.ok(decos.filter((d) => DERELICT.test(d.sprite)).length > 20, `${f.label}: still ruined`);
        assert.ok(!decos.some((d) => d.sprite === 'apartment_hall_ceiling_piece_1'), f.label);
      }
    }
  });

  it('the builder is current', () => {
    execFileSync(process.execPath, ['tools/build-tower-floors.mjs', '--check'], { cwd: root, stdio: 'pipe' });
  });

  it('the number on the plate in the door\'s own digits, as its showNumber laid it out', () => {
    const g = DOOR_PLATES.door_asset_apartment_pol;
    assert.deepEqual(g.plate, [34.05, 58.95, 78, 40]);
    const row = doorPlateDigits('door_asset_apartment_pol', 240);
    assert.deepEqual(row.map((d) => d.digit), ['2', '4', '0']);
    // 2 px apart, the row centred on the plate.
    assert.ok(Math.abs(row[1].x - (row[0].x + row[0].w + 2)) < 0.02);
    const left = row[0].x - g.plate[0];
    const right = g.plate[0] + g.plate[2] - (row[2].x + row[2].w);
    assert.ok(Math.abs(left - right) <= 1, `${left} ${right}`);
    for (const d of row) assert.ok(existsSync(join(root, 'public', d.file)), d.file);
    execFileSync('python3.11', ['-I', 'tools/deco-pipeline/door-plates.py', '--check'], { cwd: root, stdio: 'pipe' });
  });
});

describe('one of each: a Quarter lot and an apartment (judgeClaim, pols_canBuy has_other per kind, Austin 2026-11-30)', () => {
  const none = new Map();
  it('a lot, then an apartment: allowed; a second apartment: refused', () => {
    assert.equal(judgeClaim({ lots: none, me: 7, lot: 240, mine: { street: QUARTER_TSID, lot: 1105 }, street: GT2, all: blockLots(QUARTERS[3].blocks[1]) }), null);
    assert.equal(judgeClaim({ lots: none, me: 7, lot: 240, mine: { street: SD1, lot: 170 }, street: GT2, all: blockLots(QUARTERS[3].blocks[1]) }), 'have');
    assert.equal(homeKind(GT2), 'apartment');
    assert.equal(homeKind(QUARTER_TSID), 'lot');
  });
  it('an apartment, then a lot: allowed; a second lot: refused', () => {
    assert.equal(judgeClaim({ lots: none, me: 7, lot: 1115, mine: { street: GT2, lot: 240 }, street: QUARTER_TSID }), null);
    assert.equal(judgeClaim({ lots: none, me: 7, lot: 1115, mine: { street: 'GQRME1100BLOCK1', lot: 1105 }, street: QUARTER_TSID }), 'have');
  });
  it('the refusal and the claim words are an apartment\'s on an apartment floor', () => {
    assert.equal(refusalText('have', GT2), "This location is for sale. You already own an apartment, which you'll need to sell before you can buy a new one.");
    assert.equal(refusalText('have', QUARTER_TSID), "This location is for sale. You already own a Quarter lot, which you'll need to sell before you can buy a new one.");
    assert.equal(refusalText('taken', GT2), 'Someone else has just claimed that apartment.');
    assert.equal(refusalText('taken', QUARTER_TSID), QUARTER_TEXT.taken);
    assert.equal(quarterTextFor(GT2).claimVerb, 'Buy this apartment');
    assert.equal(quarterTextFor(QUARTER_TSID).claimVerb, QUARTER_TEXT.claimVerb);
  });
});

/* ------------------------------------------------------------------ */
/* The feature, solo and a visitor                                      */
/* ------------------------------------------------------------------ */

class FakeSprite extends Display { constructor() { super(); this.visible = true; } }
class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
// As tests/r775-quarter-lot-look.test.js: a lot draws its house deco through textures.js.
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

function fakeEngine(tsid, { mode = 'solo', me = -1 } = {}) {
  const s = street(tsid);
  const decoViews = new Map();
  for (const d of s.layers.flatMap((l) => l.decos)) {
    if (!String(d.id || '').startsWith('apt_')) continue;
    const v = new FakeSprite();
    Object.assign(v, { x: d.x - s.bounds.l, y: d.y - s.bounds.t });
    decoViews.set(d.id, v);
  }
  const targets = new Set();
  const log = { toasts: [], home: [], visits: [], data: {} };
  return {
    log,
    targets,
    mode,
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    decoViews,
    street: s,
    pc: { name: 'Ur', currants: 100000 }, // enough for a lot (2026-11-30: lots cost currants)
    me,
    setData: (k, v) => { log.data[k] = v; },
    param: () => null,
    save() {},
    toast: (t) => log.toasts.push(t),
    pushActivity() {},
    homeContext: () => ({ owned: true, style: 'meadow' }),
    homeTravel: (a, o) => { log.home.push([a, o]); return Promise.resolve(true); },
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: (hook, ...args) => { if (hook === 'visitHome') { log.visits.push(args); return true; } return null; },
  };
}
const target = (engine, lot) => [...engine.targets].find((t) => t.quarterLot === lot);

let savedPixi;
before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
after(() => { globalThis.PIXI = savedPixi; });
beforeEach(() => _resetQuarter());

describe('claiming an apartment (solo)', () => {
  it('every door For Sale; "Buy this apartment" hides its plaque and its door opens the apartment, named on the card', () => {
    const engine = fakeEngine(GT2);
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    assert.equal(engine.targets.size, 8);
    assert.equal(engine.log.data.quarterDoors, '210:sale,220:sale,230:sale,240:sale,260:sale,270:sale,280:sale,290:sale');
    const t = target(engine, 240);
    assert.equal(t.label, '240 Gregarious Towers');
    assert.equal(t.subtitle, QUARTER_TEXT.forSale);
    // The target is an unseen copy of the door on the entity layer, over the street's own door deco.
    assert.equal(t.sprite.alpha, 0);
    assert.equal(t.sprite.x, engine.decoViews.get('apt_door_240').x);
    assert.equal(t.sprite.y, engine.decoViews.get('apt_door_240').y);
    assert.equal(t.sprite.parent, engine.entityLayer);
    const verbs = quarterFeature.verbsFor(t, engine);
    assert.deepEqual(verbs.map((v) => [v.id, v.label, v.enabled]), [['quarter_claim', 'Buy this apartment', true]]);
    quarterFeature.runVerb(t, 'quarter_claim', engine);
    assert.deepEqual(_quarterState().slice, { lot: { street: '', lot: 0, paid: 0 }, apartment: { street: GT2, lot: 240, paid: 1500 } });
    assert.equal(engine.log.toasts.at(-1), '240 Gregarious Towers is yours! You paid 1,500 currants. Its door leads to your apartment.');
    assert.equal(engine.decoViews.get('apt_sale_240').visible, false, 'its For Sale plaque is gone');
    assert.equal(engine.decoViews.get('apt_sale_230').visible, true, 'its neighbours stay For Sale');
    const mine = target(engine, 240);
    assert.equal(mine.subtitle, 'Owned by Ur');
    // Your apartment's door: Enter first; Sell (it was paid for) last, behind askSell's question (#1123: never next to Enter).
    assert.deepEqual(quarterFeature.verbsFor(mine, engine).map((v) => v.label), ['Enter your apartment', 'Hide my name on the door', 'Sell this apartment']);
    quarterFeature.runVerb(mine, 'quarter_apt_enter', engine);
    assert.deepEqual(engine.log.home, [['teleport-inside', { door: '240 Gregarious Towers' }]]);
    // A second door is refused: one apartment.
    const other = quarterFeature.verbsFor(target(engine, 260), engine)[0];
    assert.equal(other.enabled, false);
    assert.equal(other.reason, APARTMENT_TEXT.hasOther);
  });

  it('one of each (Austin 2026-11-30): a lot held, an apartment may be bought, and the other way round', () => {
    const apt = fakeEngine(GT2);
    quarterFeature.restore({ street: QUARTER_TSID, lot: 1105 }, apt);
    quarterFeature.onStreetEnter(apt.street, apt);
    const v = quarterFeature.verbsFor(target(apt, 210), apt)[0];
    assert.equal(v.enabled, true);
    _resetQuarter();
    const lot = fakeEngine(QUARTER_TSID);
    lot.decoViews = null;
    quarterFeature.restore({ street: GT2, lot: 240 }, lot);
    quarterFeature.onStreetEnter(lot.street, lot);
    const w = quarterFeature.verbsFor(target(lot, 1135), lot)[0];
    assert.equal(w.enabled, true);
  });

  it('the save keeps an apartment, and the home street\'s quarter arm never names it (#854)', () => {
    const engine = fakeEngine(SD1);
    quarterFeature.restore({ street: SD1, lot: 170 }, engine);
    // A save from before held one home at its top; an apartment there is kept as the apartment.
    assert.deepEqual(quarterFeature.save(), { apartment: { street: SD1, lot: 170 } });
    assert.equal(homeArm(quarterFeature.save().apartment), null, 'a Quarter lot sign names Quarter lots only (Austin 2026-12-01)');
  });
});

describe('a visitor at an owned apartment door (online)', () => {
  it('sees the owner\'s name, no plaque, and the house door\'s verbs into the apartment, named on the card', async () => {
    const engine = fakeEngine(GT2, { mode: 'multiplayer' });
    globalThis.GRODDLE_MP_BOOT = { player: { id: 9 }, nonce: '' };
    globalThis.document = globalThis.document || { baseURI: 'https://groddle.localhost/play/online/' };
    const client = { me: { id: 9 }, on: () => () => {}, send: () => true };
    engine.query = (hook, ...args) => {
      if (hook === 'realtimeClient') return client;
      if (hook === 'apartmentDoorVerbs') return [{ id: 'knock', label: 'Knock on the door', tooltip: '', enabled: true, reason: '' }];
      if (hook === 'visitApartment') { engine.log.visits.push(args); return true; }
      return null;
    };
    const fetchSaved = globalThis.fetch;
    globalThis.fetch = async () => new Response(JSON.stringify({ street: GT2, lots: [{ lot: 240, owner: { id: 7, name: 'Ada' } }], mine: null }), { status: 200, headers: { 'content-type': 'application/json' } });
    try {
      quarterFeature.restore(undefined, engine);
      quarterFeature.onStreetEnter(engine.street, engine);
      await new Promise((r) => setTimeout(r, 30));
      const t = target(engine, 240);
      assert.equal(t.subtitle, 'Owned by Ada');
      assert.equal(engine.decoViews.get('apt_sale_240').visible, false);
      const verbs = quarterFeature.verbsFor(t, engine);
      assert.deepEqual(verbs.map((v) => v.label), ['Knock on the door']);
      quarterFeature.runVerb(t, verbs[0].id, engine);
      assert.equal(engine.log.visits.length, 1);
      assert.equal(engine.log.visits[0][0], 7);
      assert.deepEqual(engine.log.visits[0][3], { door: '240 Gregarious Towers', via: 'apartment' });
      // The lift's note for this floor reads the table drawn now.
      assert.equal(quarterFeature.liftArmNote(GT2, engine), '7 for sale');
    } finally {
      globalThis.fetch = fetchSaved;
      delete globalThis.GRODDLE_MP_BOOT;
    }
  });
});

describe('the lift', () => {
  it('plays ELEVATOR_MUSIC between an apartment tower\'s lobby and floors, not in an abandoned tower', () => {
    assert.equal(towerLoadingMusic(GT_LOBBY, GT2), 'assets/audio/ambient/elevator_music_1344997334.mp3');
    assert.equal(towerLoadingMusic(GT2, 'GDOBRLULU2V24DS'), 'assets/audio/ambient/elevator_music_1344997334.mp3');
    assert.equal(towerLoadingMusic(GT2, GT_LOBBY), 'assets/audio/ambient/elevator_music_1344997334.mp3');
    assert.equal(towerLoadingMusic('GA9H1V6OGRU2FSB', 'GDOBRJIEU2V2Q2G'), null, 'Hauki Seeks Manor stays abandoned');
    assert.equal(towerLoadingMusic(GT_LOBBY, 'GLI32G3NUTD100I'), null, 'out of the tower');
    assert.equal(towerLoadingMusic(GT2, SD1), null, 'another tower');
  });

  it('notes how many doors a floor has for sale (solo: all but your own)', () => {
    const engine = fakeEngine(GT2);
    quarterFeature.restore({ street: GT2, lot: 240 }, engine);
    assert.equal(quarterFeature.liftArmNote(GT2, engine), '7 for sale');
    assert.equal(quarterFeature.liftArmNote('GDOBRLULU2V24DS', engine), '8 for sale');
    assert.equal(quarterFeature.liftArmNote(GT_LOBBY, engine), null, 'the lobby has no doors');
    assert.equal(apartmentQuarterAt(GT_LOBBY)?.tower, 'gregarious');
    assert.ok(/liftArmNote/.test(readFileSync(join(root, 'public/game.js'), 'utf8')), 'the lift menu asks for it');
    // The lift menu's rows carry the note on their right (verbRowInner count), the tip says it too.
    const rows = signpostArmRows([{ board: { key: 1, label: { text: 'Gregarious Towers, floor 3' } } }, { board: { key: 2, label: { text: 'Gregarious Towers' } } }], { count: (b) => (b.key === 1 ? '8 for sale' : '') });
    assert.deepEqual(rows.map((r) => [r.label, r.count || '', r.tip]), [
      ['Gregarious Towers, floor 3', '8 for sale', 'Take this road to Gregarious Towers, floor 3 (8 for sale)'],
      ['Gregarious Towers', '', 'Take this road to Gregarious Towers'],
    ]);
  });

  it('the home card names the door it went through', () => {
    assert.deepEqual(polCardTitle({ type: 'exterior', door: '240 Gregarious Towers' }), { entering: 'Entering', name: '240 Gregarious Towers', street: '(Your Home Street)' });
    assert.deepEqual(polCardTitle({ type: 'exterior', ownerName: 'Ada', door: '240 Gregarious Towers' }).street, '(Ada’s Home Street)');
    assert.deepEqual(polCardTitle({ type: 'exterior' }), { entering: 'Entering', name: 'Your', street: 'Home Street' });
  });
});

describe('the realtime server checks claims on the floors', () => {
  it('data/quarters.json names every apartment floor and its doors', { skip: skipWithoutServer }, () => {
    const data = JSON.parse(readFileSync(serverPath('data', 'quarters.json'), 'utf8')).streets;
    for (const q of QUARTERS.filter((x) => x.style === 'apartment')) {
      // `kind: 'apartment'`: homes.go knows a knock in its hall is at an apartment door too (quarter.heldOn).
      // And its parent street (js/home-quarter-road.js, 2026-12-09: a home quarter closes with its parent street's project).
      for (const b of q.blocks) assert.deepEqual(data[b.tsid], { label: street(b.tsid).label, kind: 'apartment', lots: blockLots(b), parent: q.parent, parentLabel: q.parentLabel, quarterLabel: q.name });
    }
    for (const q of QUARTERS.filter((x) => x.style !== 'apartment')) {
      for (const b of q.blocks) assert.equal(data[b.tsid]?.kind, 'lot', `${b.tsid} is a lot block`);
    }
    execFileSync(process.execPath, ['tools/build-realtime-quarters.mjs', '--check'], { cwd: root, stdio: 'pipe' });
  });
});
