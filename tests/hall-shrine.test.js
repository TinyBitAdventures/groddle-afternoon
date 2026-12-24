/**
 * A group hall's shrine (stage 2A of the group halls, lane hallshrine; ours, invention hall-shrine).
 * Ideas from players Friendly and Aaor: a group picks a Giant together and gives to it together.
 *
 * - js/group-hall-shrine.js: spots on each hall street (on the floor, clear of the hut, the Bookcase,
 *   the charter wall, the template halls' garden and rocks, with the dais's room free), the perks,
 *   the vote's rule, the view the server sends, cleaned.
 * - The three repos agree: the Giants, the perks' thresholds, the caps and the vote's length are
 *   the same in the game, the server (group_hall_shrine.go) and the site (src/HallShrine.php).
 * - js/features/group-hall-shrine-feature.js: the shrine in the hall street's ecology once there is
 *   a Giant; a member's donation sends the favor it earned; the member's verbs; the blessing once a
 *   game day; the emblem on the lot sign; the Machine Room's second bonus roll; held with the hall
 *   work off.
 *
 * Run: node --test tests/hall-shrine.test.js (GRODDLE_SERVER_DIR / GRODDLE_SITE_DIR for the others).
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  HALL_SHRINE_BLESSING, HALL_SHRINE_DAIS, HALL_SHRINE_GIANTS, HALL_SHRINE_PERKS, HALL_SHRINE_RULES, HALL_SHRINE_SPOTS,
  daisPlacement, emblemIcon, giantName, groupFavorFrom, hasPerk, nextPerk, perksAt, shrineRows, shrineSub, shrineView, voteWinner,
} from '../public/js/group-hall-shrine.js?v=67b64d35';
import { GIANTS, inEmblemHitbox } from '../public/js/shrines.js?v=1c5dcb47';
import { HALL_LAYOUT, DOON_LAYOUT, HALL_STREET_JOBS, hallStreetEcology, hallUpgradePins } from '../public/js/group-hall-street.js?v=22ed396c';
import { HALL_BOOK_PLACES } from '../public/js/group-hall-books.js?v=f91e741a';
import { OPEN_HALL_STREETS, floorYAt, setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { groupHallShrineFeature as feature, shrinePlace } from '../public/js/features/group-hall-shrine-feature.js?v=747f9f52';
import { FEATURES } from '../public/js/features/index.js?v=02f50530';
import { fakePixi } from './fake-scene.js';
import { GAME_DIR, SERVER_DIR, SITE_DIR } from '../tools/repos.mjs';

setHallFeatures(true);

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const street = (tsid) => JSON.parse(read(`public/assets/streets/${tsid}.json`));
const HALL = 'GA51318ODPB2UF7';

function engineFor({ mode = 'multiplayer', tsid = HALL, owner = { owned: true, group: { id: 12, name: 'Zz Club' } }, groups = [{ id: 12, name: 'Zz Club', role: 'member', hall: { job: '692' } }] } = {}) {
  const sent = [];
  const log = [];
  const data = {};
  const handlers = {};
  const client = { state: 'online', send: (t, body) => sent.push({ t, ...body }), on: (k, fn) => { handlers[k] = fn; } };
  return {
    mode,
    streetTsid: tsid,
    pc: { mood: 50, energy: 50, energyMax: 200 },
    player: { x: 4300, y: 950 },
    PIXI: fakePixi,
    entityLayer: new (fakePixi.Container)(),
    sent,
    log,
    data,
    handlers,
    toast: (t) => log.push(t),
    pushActivity: () => {},
    floatText: () => {},
    updateHud: () => {},
    save: () => log.push('saved'),
    setData: (k, v) => { data[k] = v; },
    param: () => null,
    busy: () => true,
    query: (hook) => (hook === 'realtimeClient' ? client : hook === 'groupHallOwner' ? owner : hook === 'myGroupList' ? groups : null),
  };
}

const COSMA = { giant: 'cosma', favor: 1200, vote: null, nextVote: 0, blessed: false, given: 0 };

afterEach(() => feature._reset());

describe('the shrine\'s rules (js/group-hall-shrine.js)', () => {
  it('names the game\'s eleven Giants, Tii as ti, with their emblems shipped', () => {
    assert.deepEqual([...HALL_SHRINE_GIANTS].sort(), Object.keys(GIANTS).sort());
    assert.equal(giantName('ti'), 'Tii');
    assert.equal(giantName('humbaba'), 'Humbaba');
    assert.equal(giantName('nobody'), '');
    for (const g of HALL_SHRINE_GIANTS) assert.ok(existsSync(join(root, 'public', emblemIcon(g))), g);
  });

  it('keeps the perks small, in order, each saying what it gives', () => {
    assert.deepEqual(HALL_SHRINE_PERKS.map((p) => [p.id, p.favor]), [['blessing', 1000], ['emblem', 2500], ['bonus', 5000], ['blessing2', 10000]]);
    for (const p of HALL_SHRINE_PERKS) assert.ok(p.gives.length > 20 && !/currant/i.test(p.gives), p.id);
    assert.deepEqual(perksAt(999), []);
    assert.deepEqual(perksAt(2500), ['blessing', 'emblem']);
    assert.equal(nextPerk(2500).id, 'bonus');
    assert.equal(nextPerk(10000), null);
    assert.deepEqual(HALL_SHRINE_BLESSING, { mood: 25, energy: 20 });
  });

  it('the vote: the most votes wins, a tie or no votes keeps the Giant', () => {
    assert.deepEqual(voteWinner({ 1: 'alph', 2: 'alph', 3: 'lem' }, 'mab'), { giant: 'alph', kept: false });
    assert.deepEqual(voteWinner({ 1: 'alph', 2: 'lem' }, 'mab'), { giant: 'mab', kept: true });
    assert.deepEqual(voteWinner({}, ''), { giant: '', kept: true });
    assert.deepEqual(voteWinner({ 1: 'nobody' }, 'pot'), { giant: 'pot', kept: true });
  });

  it('a donation adds what it earned the member, within a gift\'s and a day\'s caps', () => {
    assert.equal(groupFavorFrom({ ok: true, dailyFavor: 120, favor: 130 }), 120);
    assert.equal(groupFavorFrom({ ok: true, dailyFavor: 5000 }), HALL_SHRINE_RULES.giveMax);
    assert.equal(groupFavorFrom({ ok: true, dailyFavor: 900 }, 1500), 500);
    assert.equal(groupFavorFrom({ ok: true, dailyFavor: 900 }, 2000), 0);
    assert.equal(groupFavorFrom({ ok: false, dailyFavor: 900 }), 0);
  });

  it('cleans the server\'s view, and reads it as rows', () => {
    const v = shrineView({ giant: 'zille', favor: 2600.7, vote: { ends: Date.UTC(2026, 11, 10), tally: { alph: 2, bogus: 9 }, votes: 2, mine: 'alph' }, blessed: true });
    assert.equal(v.favor, 2600);
    assert.deepEqual(v.perks, ['blessing', 'emblem']);
    assert.deepEqual(v.vote.tally, { alph: 2 });
    assert.ok(hasPerk(v, 'emblem') && !hasPerk(v, 'bonus'));
    const none = shrineView({ giant: 'nobody', favor: 99999 });
    assert.equal(none.giant, '');
    assert.equal(none.favor, 0);
    assert.ok(!hasPerk(none, 'blessing'));
    const rows = shrineRows(v);
    assert.deepEqual(rows.map((r) => r.key), ['giant', 'perk-blessing', 'perk-emblem', 'perk-bonus', 'perk-blessing2', 'vote', 'votes', 'mine']);
    assert.deepEqual([rows[0].name, rows[0].note], ['Zille', '2,600 group favor']);
    assert.deepEqual(rows.slice(1, 5).map((r) => r.note), ['on', 'on', 'at 5,000', 'at 10,000']);
    assert.deepEqual(rows.slice(-2).map((r) => [r.name, r.note]), [['2 votes', 'Alph leads'], ['Your vote', 'Alph']]);
    for (const r of rows) assert.ok(r.name.length <= 20 && r.note.length <= 22, `short enough for the window: ${r.name} / ${r.note}`);
    assert.equal(shrineSub(v), 'Next: Machine room bonus at 5,000 favor');
    assert.deepEqual(shrineRows(shrineView(null)).map((r) => r.key), ['giant']);
  });
});

describe('where the shrine stands', () => {
  const layouts = { 692: HALL_LAYOUT, 697: DOON_LAYOUT, ...Object.fromEntries(Object.entries(HALL_STREET_JOBS).filter(([, r]) => r.compose).map(([j, r]) => [j, r.layout])) };

  it('has a spot on every hall street', () => {
    assert.deepEqual(Object.keys(HALL_SHRINE_SPOTS).sort(), Object.keys(HALL_STREET_JOBS).sort());
  });

  it('each on its street\'s floor, the dais\'s width level enough, clear of the hut, the Bookcase, the charter wall, the garden, the rocks and the signposts', () => {
    const half = HALL_SHRINE_DAIS.w / 2;
    for (const [job, spot] of Object.entries(HALL_SHRINE_SPOTS)) {
      const s = street(HALL_STREET_JOBS[job].tsid);
      const y = floorYAt(s.platforms, spot.x, spot.nearY);
      assert.ok(Math.abs(y - spot.nearY) <= 6, `${job}: on the floor (${y} vs ${spot.nearY})`);
      for (const dx of [-half, half]) assert.ok(Math.abs(floorYAt(s.platforms, spot.x + dx, y) - y) < 24, `${job}: the dais stands on ground`);
      const L = layouts[job];
      if (L?.hut) {
        const growTo = Math.max(L.hut.w, 900) / 2; // the hut grows into a Clubhouse, then a Mansion
        assert.ok(Math.abs(spot.x - L.hut.x) > growTo + half, `${job}: clear of the hut and what it grows into`);
      }
      const places = HALL_BOOK_PLACES[job];
      for (const at of places ? [places.bookcase, places.charter] : []) assert.ok(Math.abs(spot.x - at.x) > half + 150, `${job}: clear of the Bookcase and charter wall`);
      const pins = hallUpgradePins(job);
      if (pins) {
        const bed = pins.gardenBeds[0];
        assert.ok(Math.abs(spot.x + 3000 - bed.x) > half + bed.cols * 60, `${job}: clear of the garden`);
        for (const [rx] of pins.rockSpots) assert.ok(Math.abs(spot.x + 3000 - rx) > half + 60, `${job}: clear of the rocks`);
      }
      for (const sign of s.signposts || []) assert.ok(Math.abs(spot.x - sign.x) > half + 100, `${job}: clear of the signpost`);
    }
  });

  it('is in the ecology only once the group has a Giant, and only with the hall work on', () => {
    const s = street(HALL);
    const engine = engineFor();
    assert.equal(shrinePlace(engine, '692', s), null, 'no Giant yet');
    feature._keep(engine, '692', COSMA);
    const place = shrinePlace(engine, '692', s);
    assert.equal(place.giantId, 'cosma');
    assert.equal(place.shrineSpot.x, 1300 + 3000);
    assert.equal(Math.round(place.shrineSpot.y), Math.round(floorYAt(s.platforms, 1300, -45) + 1000));
    const eco = hallStreetEcology(HALL, {}, place);
    assert.equal(eco.giantId, 'cosma');
    assert.deepEqual(eco.shrineSpot, place.shrineSpot);
    assert.equal(hallStreetEcology(HALL, {}, null).giantId, undefined);
    setHallFeatures(false);
    try {
      assert.equal(shrinePlace(engine, '692', s), null);
    } finally {
      setHallFeatures(true);
    }
  });

  it('street-ecology takes the hall row\'s spot for the shrine', () => {
    const src = read('public/js/street-ecology.js');
    assert.match(src, /entry\?\.shrineSpot\?\.x/);
    assert.match(read('public/js/features/group-hall-street-feature.js'), /query\?\.\('hallShrinePlace', job, street, engine\)/);
  });
});

describe('the feature (js/features/group-hall-shrine-feature.js)', () => {
  it('is registered behind the hall work\'s switch', () => {
    const f = FEATURES.find((x) => x.id === 'group-hall-shrine');
    assert.ok(f, 'registered');
    assert.match(read('public/js/features/index.js'), /hallGatedFeature\(groupHallShrineFeature\)/);
  });

  it('a member\'s donation at the group\'s shrine sends the favor it earned; a visitor\'s or another Giant\'s does not', () => {
    const engine = engineFor();
    feature._keep(engine, '692', COSMA);
    feature.onEvent('favor_daily:cosma', 140, engine);
    feature.onEvent('favor_daily:alph', 140, engine);
    feature.onEvent('favor_earned', 140, engine);
    assert.deepEqual(engine.sent, [{ t: 'hall_shrine_give', job: '692', giant: 'cosma', favor: 140 }]);
    const visitor = engineFor({ groups: [] });
    feature.onEvent('favor_daily:cosma', 140, visitor);
    assert.deepEqual(visitor.sent, []);
    const elsewhere = engineFor({ tsid: 'GA5101HF7F429V5' });
    feature.onEvent('favor_daily:cosma', 140, elsewhere);
    assert.deepEqual(elsewhere.sent, []);
  });

  it('adds look, the blessing and the vote verbs on the group\'s shrine for members only', () => {
    const engine = engineFor();
    const shrine = { classId: 'npc_shrine_cosma', state: { giantId: 'cosma' } };
    assert.equal(feature.decorateVerbs(shrine, [{ id: 'donate' }], engine), null, 'nothing before the view comes');
    feature._keep(engine, '692', { ...COSMA, vote: { ends: Date.now() + 1e6, tally: {}, votes: 0 } });
    assert.deepEqual(feature.decorateVerbs(shrine, [{ id: 'donate' }], engine).map((v) => v.id), ['donate', 'hall_shrine_look', 'hall_shrine_bless', 'hall_shrine_vote']);
    assert.equal(feature.decorateVerbs({ classId: 'npc_shrine_alph', state: { giantId: 'alph' } }, [], engine), null, 'another Giant\'s shrine');
    assert.equal(feature.decorateVerbs(shrine, [], engineFor({ groups: [] })), null, 'a visitor');
    const lead = engineFor({ groups: [{ id: 12, name: 'Zz Club', role: 'officer', hall: { job: '692' } }] });
    feature._keep(lead, '692', COSMA);
    assert.ok(feature.decorateVerbs(shrine, [], lead).some((v) => v.id === 'hall_shrine_open'), 'an officer may open a vote');
    const member = engineFor();
    feature._keep(member, '692', COSMA);
    assert.ok(!feature.decorateVerbs(shrine, [], member).some((v) => v.id === 'hall_shrine_open'), 'a member may not');
  });

  it('the blessing: asked of the server, applied once a game day per hall, saved (#1476)', () => {
    const engine = engineFor();
    feature.onStreetEnter({ tsid: HALL }, engine);
    assert.deepEqual(engine.sent.at(-1), { t: 'hall_shrine_sync', job: '692' });
    engine.handlers['msg:hall_shrine']({ job: '692', shrine: { ...COSMA, favor: 10000 } });
    feature.runVerbOverride({ classId: 'npc_shrine_cosma', state: { giantId: 'cosma' } }, 'hall_shrine_bless', engine);
    assert.deepEqual(engine.sent.at(-1), { t: 'hall_shrine_bless', job: '692' });
    engine.handlers['msg:hall_shrine_blessed']({ job: '692', giant: 'cosma', mood: 25, energy: 20, day: 77, again: false });
    assert.match(engine.data.hallShrineLast, /^blessed:\d+:\d+$/);
    assert.ok(engine.log.includes('saved'));
    assert.deepEqual(feature.save(), { version: 2, blessedDays: { 692: 77 } });
    // Duplicate for the same hall job on the same game day is deduped.
    const moodAfterFirst = engine.pc.mood;
    const energyAfterFirst = engine.pc.energy;
    engine.handlers['msg:hall_shrine_blessed']({ job: '692', giant: 'cosma', mood: 25, energy: 20, day: 77, again: true });
    assert.equal(engine.data.hallShrineLast, 'blessed:again');
    assert.equal(engine.pc.mood, moodAfterFirst);
    assert.equal(engine.pc.energy, energyAfterFirst);
    // A second group hall on the same game day applies cleanly (#1476).
    engine.handlers['msg:hall_shrine_blessed']({ job: '697', giant: 'alph', mood: 25, energy: 20, day: 77, again: false });
    assert.match(engine.data.hallShrineLast, /^blessed:\d+:\d+$/);
    assert.ok(engine.pc.mood > moodAfterFirst, 'second hall blessing increases mood');
    assert.ok(engine.pc.energy > energyAfterFirst, 'second hall blessing increases energy');
    assert.deepEqual(feature.save(), { version: 2, blessedDays: { 692: 77, 697: 77 } });
    // Duplicate for the second hall on the same day is also deduped.
    engine.handlers['msg:hall_shrine_blessed']({ job: '697', giant: 'alph', mood: 25, energy: 20, day: 77, again: true });
    assert.equal(engine.data.hallShrineLast, 'blessed:again');
    // Next game day prunes older hall entries so the map stays small.
    engine.handlers['msg:hall_shrine_blessed']({ job: '692', giant: 'cosma', mood: 25, energy: 0, day: 78, again: false });
    assert.deepEqual(feature.save(), { version: 2, blessedDays: { 692: 78 } });
    // Restore v2 slice.
    feature.restore({ version: 2, blessedDays: { 692: 77, 697: 77 } });
    assert.deepEqual(feature._state().blessedDays, { 692: 77, 697: 77 });
    // Backwards-compatible restore from v1 slice does not block other halls on that day.
    feature.restore({ version: 1, blessedDay: 77 });
    assert.deepEqual(feature._state().blessedDays, {});
    assert.equal(feature._state().legacyBlessedDay, 77);
    engine.handlers['msg:hall_shrine_blessed']({ job: '697', giant: 'alph', mood: 25, energy: 0, day: 77, again: false });
    assert.match(engine.data.hallShrineLast, /^blessed:\d+:\d+$/);
    assert.deepEqual(feature.save(), { version: 2, blessedDays: { 697: 77 } });
    // Legacy v1 day still dedupes a server-marked `again: true` for the previously blessed hall.
    engine.handlers['msg:hall_shrine_blessed']({ job: '692', giant: 'cosma', mood: 25, energy: 0, day: 77, again: true });
    assert.equal(engine.data.hallShrineLast, 'blessed:again');
  });

  it('online, asks the server once the socket is up on the street (the hall work comes on with its hello)', () => {
    const engine = engineFor();
    feature.onTick(16, 0, engine);
    feature.onTick(16, 0, engine);
    assert.deepEqual(engine.sent.filter((m) => m.t === 'hall_shrine_sync'), [{ t: 'hall_shrine_sync', job: '692' }], 'once a street');
    engine.handlers.hello();
    feature.onTick(16, 0, engine);
    assert.equal(engine.sent.filter((m) => m.t === 'hall_shrine_sync').length, 2, 'again on a new hello');
  });

  it('answers the bonus perk for the hall\'s machine room', () => {
    const engine = engineFor();
    feature._keep(engine, '692', { ...COSMA, favor: 4999 });
    assert.equal(feature.hallShrinePerk('bonus', '692'), null);
    feature._keep(engine, '692', { ...COSMA, favor: 5000 });
    assert.equal(feature.hallShrinePerk('bonus', '692'), true);
    assert.match(read('public/js/features/machine-rooms-feature.js'), /hallShrinePerk', 'bonus', hall\) === true \? 2 : 1/);
  });
});

describe('the three repos agree', () => {
  const server = SERVER_DIR && existsSync(join(SERVER_DIR, 'group_hall_shrine.go')) ? readFileSync(join(SERVER_DIR, 'group_hall_shrine.go'), 'utf8') : null;
  const site = SITE_DIR && existsSync(join(SITE_DIR, 'src/HallShrine.php')) ? readFileSync(join(SITE_DIR, 'src/HallShrine.php'), 'utf8') : null;

  it('the server: Giants, perks, caps, the blessing and the vote', { skip: !server && 'no server checkout with the shrine' }, () => {
    const giants = [...server.matchAll(/"([a-z]+)": "[A-Z][a-z]+"/g)].map((m) => m[1]);
    assert.deepEqual(giants.sort(), [...HALL_SHRINE_GIANTS].sort());
    for (const p of HALL_SHRINE_PERKS) assert.match(server, new RegExp(`\\{"${p.id}", ${p.favor},`), p.id);
    assert.match(server, new RegExp(`hallGiveMax\\s+=\\s+${HALL_SHRINE_RULES.giveMax}\\b`));
    assert.match(server, new RegExp(`hallGiveDaily\\s+=\\s+${HALL_SHRINE_RULES.giveDaily}\\b`));
    assert.match(server, new RegExp(`hallBlessMood\\s+=\\s+${HALL_SHRINE_BLESSING.mood}\\b`));
    assert.match(server, new RegExp(`hallBlessEnergy\\s+=\\s+${HALL_SHRINE_BLESSING.energy}\\b`));
    assert.match(server, new RegExp(`hallVoteFor\\s+=\\s+${HALL_SHRINE_RULES.voteDays * 24} \\* time.Hour`));
    assert.match(server, new RegExp(`hallVoteEvery\\s+=\\s+${HALL_SHRINE_RULES.everyDays} \\* 24 \\* time.Hour`));
  });

  it('the site: the Giants', { skip: !site && 'no site checkout with the shrine' }, () => {
    const m = /const GIANTS = \[([^\]]+)\]/.exec(site);
    assert.deepEqual([...m[1].matchAll(/'([a-z]+)'/g)].map((x) => x[1]), [...HALL_SHRINE_GIANTS]);
  });

  it('knows where the repos are', () => {
    assert.ok(GAME_DIR);
  });
});

describe('the demo (js/hall-shrine-demo.js)', () => {
  it('names each state in hall-demo\'s starts and the doc', () => {
    assert.match(read('public/js/hall-demo.js'), /'library', 'shrine'\]/);
    assert.match(read('public/js/hall-shrine-demo.js'), /none \(the default: no Giant yet\) \| vote/);
  });
});

describe('outside the hall work', () => {
  it('only the hall street and the lot ask', () => {
    for (const job of OPEN_HALL_STREETS) assert.ok(HALL_SHRINE_SPOTS[job], job);
  });
});

describe('#1494 Group Hall Shrine manual Claim Emblem perk (dais lift)', () => {
  it('a Group Hall shrine lifted onto its dais does NOT trigger walk-by inEmblemHitbox at floorY', () => {
    const x = 1300;
    const floorY = 955;
    // Normal street shrine standing at floorY triggers walk-by emblem auto-claim.
    assert.equal(inEmblemHitbox({ x, y: floorY }, x, floorY), true);
    // A Group Hall shrine on its dais (features/group-hall-shrine-feature.js dressDais) never reaches,
    // keeping walk-by auto-claim off so members get the manual Claim Emblem vs Learn Faster? choice.
    const at = daisPlacement(x, floorY, 0.78);
    assert.ok(at.shrineY < floorY - 50, `dais lifts shrineY (${at.shrineY}) well above floorY (${floorY})`);
    assert.equal(inEmblemHitbox({ x, y: at.shrineY, _hallDais: {} }, x, floorY), false);
    assert.equal(inEmblemHitbox({ x, y: at.shrineY, _hallDais: {} }, x - 80, floorY), false);
    assert.equal(inEmblemHitbox({ x, y: at.shrineY, _hallDais: {} }, x + 80, floorY), false);
  });
});
