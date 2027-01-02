/**
 * The Homes page (Austin 2026-11-29): "a visual map overlay showing all of the people's mini houses
 * or apartments ... property boundaries and apartment/floor capacity. Will give visitors some sense
 * of how full the game is. Also useful for me to see when new apartments or streets should be opened
 * up." The site draws /homes/ (every Quarter block as a strip of lots, every reopened tower as its
 * floors of eight doors, the totals on top) and /homes/admin/ for administrators (share marked at
 * 80%, claims a day, "time to open more?" per area).
 *
 * - the site (groddle-afternoon-site): src/HomesMap.php (the places from this repo's street JSON,
 *   the one claims query, the privacy rules, the advice), src/HomesPages.php (the routes and the
 *   drawing), homes/homes.css, src/Extension.php (registered)
 * - privacy: a lot's owner name only with show_name on and a public character (level 5 up, not
 *   retired or suspended), its lot name unless suspended; an apartment's owner name by the same rule
 *   from the apartment's own show_name (its door plaque, #854; Austin 2026-12-01: "show player names
 *   on the apartments and make them clickable for ones that allow it. If a player hides their name,
 *   it should be unlisted on the website"); never an email, a login, an IP or a user id
 * - a claimed lot's house (Austin 2026-12-03: "fix the house thumbnails on the website to match their
 *   real thumbnails, like shown in my places popup. The generic house icon should only be used for
 *   folks that want to hide their name"): the owner's own house as the game draws it (src/HouseArt.php
 *   from data/home-house.json, written by tools/house-art/site-data.mjs from js/home-house.js, laid
 *   out as housePicture, which the places window's houseThumb uses) where the lot shows their name;
 *   the lot's own house for a hidden or unshown name, or where it is the owner's house style (home_house)
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/homes-map-page.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { GAME_DIR, SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const site = (rel) => readFileSync(join(SITE_DIR, rel), 'utf8');
const PUB = join(GAME_DIR, 'public');
const skip = skipWithoutSite || phpSkip();

/** Runs PHP with the site's classes loaded; the body echoes JSON. */
const php = (body) => JSON.parse(execFileSync(PHP, ['-r', `foreach (["WordFilter", "Quarter", "HouseArt", "HomesMap", "HomesScenes", "HomesPages"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\HomesMap; use Groddle\\Minn\\HomesPages; use Groddle\\Minn\\HomesScenes; use Groddle\\Minn\\HouseArt;
  $pub = ${JSON.stringify(PUB)};
  $places = HomesMap::placesFrom(json_decode(file_get_contents("$pub/assets/streets/index.json"), true)["streets"], fn ($f) => json_decode((string) @file_get_contents("$pub/$f"), true));
  ${body}`], { maxBuffer: 1 << 26 }).toString());

const NOW = Date.UTC(2026, 10, 29, 12) / 1000;
const day = (ago) => new Date((NOW - ago * 86400) * 1000).toISOString().slice(0, 19).replace('T', ' ');
const row = (street, lot, o = {}) => ({ street, lot, claimed_at: day(o.ago ?? 0), home_house: o.lotHouse ? 1 : 0, show_name: o.show ?? 1, lot_name: o.lotName ?? '', name: o.name ?? 'Ada', listed: o.listed ?? 1, barred: o.barred ?? 0, slug: o.slug ?? 'ada', house: o.house ?? null, style: o.style ?? 'meadow' });
const build = (rows) => php(`echo json_encode(HomesMap::build($places, json_decode(${JSON.stringify(JSON.stringify(rows))}, true), ${NOW}));`);
const cardOf = (html, kind) => html.split('</section>')[0].split('<li class="homes-kind" ').find((c) => c.startsWith(`data-kind="${kind}"`));
const lotOf = (snap, street, lot) => snap.areas.flatMap((a) => a.parts).find((p) => p.street === street).lots.find((l) => l.lot === lot);

describe('the Homes page: the places come from the game\'s own street JSON (HomesMap::placesFrom)', { skip }, () => {
  it('the Quarters\' three blocks of ten lots and Isalan Interval Quarter\'s three of seven, and the two reopened towers\' seven floors of eight doors', () => {
    const places = php('echo json_encode($places);');
    const byId = Object.fromEntries(places.areas.map((a) => [a.id, a]));
    assert.deepEqual(places.areas.map((a) => [a.id, a.kind]), [
      ['alakol-estates', 'model'], ['snowfall-quarter', 'model'],
      ['isalan-interval-quarter', 'quarter'], ['marylpole-mount-quarter', 'quarter'], ['mien-evoke-quarter', 'quarter'],
      ['doon-way-treehouses', 'treehouse'],
      // Lane treeq (Austin 2026-12-08): the other three treehouse quarters, Doon Way's still first.
      ['fairgower-lane-treehouses', 'treehouse'], ['pasha-s-place-treehouses', 'treehouse'], ['tii-street-treehouses', 'treehouse'],
      // Bortola's quarter and the three later Bottletree buildings (Austin 2026-12-21).
      ['vuos-bosca-treehouses', 'treehouse'],
      ['amerran-villa-apartments', 'tower'], ['coci-villa-apartments', 'tower'], ['egret-taun-towers', 'tower'], ['froughtful-villa-apartments', 'tower'], ['gregarious-towers', 'tower'], ['oulanka-villa-apartments', 'tower'], ['sabudana-drama-towers', 'tower'],
    ], 'quarters first, then the treehouse quarters (Austin 2026-12-06, 2026-12-08), then towers, by name');
    assert.deepEqual(byId['fairgower-lane-treehouses'].parts.map((p) => [p.label, p.lots.length]), [['1100 block', 7]], 'fairgower-lane-treehouses: one block of seven');
    for (const [id, tall] of [['pasha-s-place-treehouses', [['3100 block', 12]]], ['vuos-bosca-treehouses', []]]) assert.deepEqual(byId[id].parts.map((p) => [p.label, p.lots.length]), [['1100 block', 7], ['1200 block', 7], ...tall], `${id}: two blocks of seven`);
    assert.deepEqual(byId['tii-street-treehouses'].parts.map((p) => [p.street, p.label, p.lots.length]), [['GTRTS1100BLOCK1', '1100 block', 7], ['GTRTS1200BLOCK1', '1200 block', 7], ['GTRTS1300BLOCK1', '1300 block', 7], ['GTRTS1400BLOCK1', '1400 block', 7]], '#1687, W316: four blocks of seven');
    assert.deepEqual(byId['tii-street-treehouses'].parts[0].lots.map((l) => l.sprite.slice(-2)), ['07', '08', '09', '07', '08', '09', '07'], "Tii Street's Ground treehouses");
    // Austin 2026-12-07: two more blocks of seven, in a row after the 1100; 2026-12-30 (dec-30-evening-check): a fourth.
    assert.deepEqual(byId['doon-way-treehouses'].parts.map((p) => [p.street, p.label, p.lots.length]), [['GTRDW1100BLOCK1', '1100 block', 7], ['GTRDW1200BLOCK1', '1200 block', 7], ['GTRDW1300BLOCK1', '1300 block', 7], ['GTRDW1400BLOCK1', '1400 block', 7]], 'four blocks of seven');
    assert.deepEqual(byId['doon-way-treehouses'].parts[0].lots.map((l) => [l.lot, l.sprite]), [[1105, 'door_asset_treehouse_01'], [1115, 'door_asset_treehouse_04'], [1125, 'door_asset_treehouse_02'], [1135, 'door_asset_treehouse_05'], [1145, 'door_asset_treehouse_03'], [1155, 'door_asset_treehouse_06'], [1165, 'door_asset_treehouse_01']], 'the 1100 block as it was');
    assert.deepEqual(byId['marylpole-mount-quarter'].parts.map((p) => [p.street, p.label, p.lots.length]), [['GQRMM1100BLOCK1', '1100 block', 10], ['GQRMM1200BLOCK1', '1200 block', 10], ['GQRMM1300BLOCK1', '1300 block', 10]]);
    assert.deepEqual(byId['marylpole-mount-quarter'].parts[0].lots.map((l) => l.lot), [1105, 1115, 1125, 1135, 1145, 1155, 1165, 1175, 1185, 1195], 'left to right along the street');
    assert.equal(byId['marylpole-mount-quarter'].parts[0].lots[0].sprite, 'door_asset_house_medium_03', 'the lot\'s own house art');
    assert.deepEqual(byId['sabudana-drama-towers'].parts.map((p) => p.label), ['Floor 1', 'Floor 2', 'Floor 3', 'Floor 4']);
    assert.deepEqual(byId['gregarious-towers'].parts[1].lots.map((l) => l.lot), [210, 220, 230, 240, 260, 270, 280, 290]);
    const doors = places.areas.filter((a) => a.kind === 'tower').flatMap((a) => a.parts).reduce((n, p) => n + p.lots.length, 0);
    const lots = places.areas.filter((a) => a.kind === 'quarter').flatMap((a) => a.parts).reduce((n, p) => n + p.lots.length, 0);
    assert.equal(doors, 128, '11 floors x 8 doors + 10 doors in each of the four Bottletree buildings');
    assert.equal(lots, 85);
    // Isalan Interval Quarter (Alakol): 1100-1500 blocks, seven lots each.
    assert.deepEqual(byId['isalan-interval-quarter'].parts.map((p) => [p.street, p.label, p.lots.length]), [['GQRII1100BLOCK1', '1100 block', 7], ['GQRII1200BLOCK1', '1200 block', 7], ['GQRII1300BLOCK1', '1300 block', 7], ['GQRII1400BLOCK1', '1400 block', 7], ['GQRII1500BLOCK1', '1500 block', 7]]);
    assert.deepEqual(byId['isalan-interval-quarter'].parts[0].lots.map((l) => l.sprite), ['door_asset_alakol_1', 'door_asset_alakol_4', 'door_asset_alakol_3', 'door_asset_alakol_2', 'door_asset_alakol_5', 'door_asset_alakol_1', 'door_asset_alakol_5']);
  });

  it('towers with floors but no lots are listed as not reopened yet (for the administrators)', () => {
    const places = php('echo json_encode($places);');
    assert.deepEqual(places.unopened, [{ name: 'Hakusan Heaps Towers', floors: 2 }, { name: 'Hauki Seeks Manor', floors: 3 }]);
  });

  it('the server\'s quarter blocks are the same streets and doors (data/quarters.json)', { skip: false }, async () => {
    const { quartersData } = await import('../tools/build-realtime-quarters.mjs');
    const places = php('echo json_encode($places);');
    // Group p.lots by p.street: single-street multi-floor towers (e.g. Froughtful Villa Apartments GQF0100000001) split floors into separate parts sharing one street.
    const ours = {};
    for (const p of places.areas.flatMap((a) => a.parts)) {
      (ours[p.street] ??= []).push(...p.lots.map((l) => l.lot));
    }
    for (const k of Object.keys(ours)) ours[k].sort((a, b) => a - b);
    const theirs = Object.fromEntries(Object.entries(quartersData().streets).map(([t, s]) => [t, [...s.lots].sort((a, b) => a - b)]));
    assert.deepEqual(ours, theirs);
  });
});

describe('the Homes page: counts and privacy (HomesMap::build)', { skip }, () => {
  it('counts each part, area and kind; for sale is a null claim', () => {
    const snap = build([row('GQRMM1100BLOCK1', 1105), row('GQRMM1200BLOCK1', 1205), row('GDOBRLULU2V24DS', 110), row('GDOBRLULU2V24DS', 120)]);
    assert.deepEqual(snap.lots, { claimed: 2, total: 85 });
    assert.deepEqual(snap.apartments, { claimed: 2, total: 120 }, '128 doors less floor 1 of Sabudana Drama Towers, kept for something new (Austin 2026-12-12)');
    const greg = snap.areas.find((a) => a.id === 'gregarious-towers');
    assert.deepEqual([greg.claimed, greg.total, greg.parts[0].claimed, greg.parts[0].total], [2, 32, 2, 8]);
    assert.equal(lotOf(snap, 'GQRMM1100BLOCK1', 1115).claim, null);
  });

  it('a lot\'s owner name only with show_name on and a public character; its lot name unless suspended', () => {
    const snap = build([
      row('GQRMM1100BLOCK1', 1105, { name: 'Ada', slug: 'ada', lotName: 'The  Burrow', lotHouse: true }),
      row('GQRMM1100BLOCK1', 1115, { name: 'Bo', show: 0, lotName: 'Nook' }),
      row('GQRMM1100BLOCK1', 1125, { name: 'Clem', listed: 0 }),
      row('GQRMM1100BLOCK1', 1135, { name: 'Dot', barred: 1, lotName: 'Rude' }),
    ]);
    assert.deepEqual(lotOf(snap, 'GQRMM1100BLOCK1', 1105).claim, { lotHouse: true, house: null, name: 'Ada', slug: 'ada', lotName: 'The Burrow' });
    assert.deepEqual(lotOf(snap, 'GQRMM1100BLOCK1', 1115).claim, { lotHouse: false, house: null, name: '', slug: '', lotName: 'Nook' }, 'name hidden by its owner, the lot name they chose still shows');
    assert.deepEqual(lotOf(snap, 'GQRMM1100BLOCK1', 1125).claim, { lotHouse: false, house: null, name: '', slug: '', lotName: '' }, 'no public page (under level 5): Claimed');
    assert.deepEqual(lotOf(snap, 'GQRMM1100BLOCK1', 1135).claim, { lotHouse: false, house: null, name: '', slug: '', lotName: '' }, 'suspended: nothing of theirs');
  });

  it('2026-12-01: an apartment names its owner by the lot\'s rule, from its own door plaque setting; never a house or lot name', () => {
    const snap = build([
      row('GNV6ECKIS2V26JU', 210, { name: 'Ada', slug: 'ada', lotName: 'Flat', lotHouse: true }),
      row('GNV6ECKIS2V26JU', 220, { name: 'Bo', slug: 'bo', show: 0 }),
      row('GNV6ECKIS2V26JU', 230, { name: 'Clem', listed: 0 }),
      row('GNV6ECKIS2V26JU', 240, { name: 'Dot', barred: 1 }),
    ]);
    assert.deepEqual(lotOf(snap, 'GNV6ECKIS2V26JU', 210).claim, { lotHouse: false, name: 'Ada', slug: 'ada', lotName: '', house: null }, 'plaque on, public page: named and linked');
    assert.deepEqual(lotOf(snap, 'GNV6ECKIS2V26JU', 220).claim, { lotHouse: false, name: '', slug: '', lotName: '', house: null }, 'plaque hidden: unlisted');
    assert.deepEqual(lotOf(snap, 'GNV6ECKIS2V26JU', 230).claim, { lotHouse: false, name: '', slug: '', lotName: '', house: null }, 'no public page (under level 5): unlisted');
    assert.deepEqual(lotOf(snap, 'GNV6ECKIS2V26JU', 240).claim, { lotHouse: false, name: '', slug: '', lotName: '', house: null }, 'suspended: unlisted');
    assert.equal(snap.apartments.claimed, 4, 'every one still counts as taken');
  });

  it('claims a day over the last 30 days, the area\'s last 7 and 30', () => {
    const snap = build([row('GQRMM1100BLOCK1', 1105, { ago: 0 }), row('GQRMM1100BLOCK1', 1115, { ago: 0 }), row('GQRMM1100BLOCK1', 1125, { ago: 6 }), row('GQRMM1100BLOCK1', 1135, { ago: 7 }), row('GQRMM1100BLOCK1', 1145, { ago: 40 })]);
    const days = Object.entries(snap.days);
    assert.equal(days.length, 30);
    assert.equal(days.at(-1)[0], '2026-11-29');
    assert.equal(days.at(-1)[1], 2);
    assert.equal(days.reduce((n, [, v]) => n + v, 0), 4, 'the 40-day-old claim is outside the window');
    const mm = snap.areas.find((a) => a.id === 'marylpole-mount-quarter');
    assert.deepEqual([mm.claimed, mm.week, mm.recent], [5, 3, 4]);
  });
});

describe('the Homes page: "time to open more?" (HomesMap::advice)', { skip }, () => {
  const advice = (a) => php(`echo json_encode(HomesMap::advice(json_decode(${JSON.stringify(JSON.stringify(a))}, true)));`);
  it('full, over 80%, filling soon, slow and quiet', () => {
    assert.deepEqual(advice({ kind: 'tower', claimed: 8, total: 8, week: 0, recent: 0 }), { hot: true, text: 'Full. Time to open more: reopen another tower.' });
    const over = advice({ kind: 'quarter', claimed: 17, total: 20, week: 0, recent: 0 });
    assert.equal(over.hot, true);
    assert.match(over.text, /^85% full, 3 lots left, but none claimed in the last 30 days/);
    const soon = advice({ kind: 'quarter', claimed: 10, total: 20, week: 7, recent: 12 });
    assert.deepEqual(soon, { hot: true, text: 'Time to open more: 10 lots left, about 10 days at 7 claims a week. Plan to open another block or street.' });
    assert.deepEqual(advice({ kind: 'tower', claimed: 4, total: 32, week: 1, recent: 4 }), { hot: false, text: 'Not yet: 28 apartments left, about 196 days at 1 claim a week.' });
    assert.deepEqual(advice({ kind: 'quarter', claimed: 0, total: 10, week: 0, recent: 0 }), { hot: false, text: '10 lots left. None claimed in the last 30 days: no need to open more yet.' });
  });
});

describe('the Homes page: drawing (HomesPages::body)', { skip }, () => {
  const rows = [
    row('GQRMM1100BLOCK1', 1105, { name: 'Ada', slug: 'ada', lotName: '<b>Burrow</b>', lotHouse: true }),
    row('GQRMM1100BLOCK1', 1115, { name: 'Bo', show: 0 }),
    ...[110, 120, 130, 140, 160, 170].map((n) => row('GDOBRLULU2V24DS', n, { name: 'Secret', show: 0 })),
    row('GDOBRLULU2V24DS', 180, { name: 'Lowly', listed: 0 }),
    row('GDOBRLULU2V24DS', 190, { name: 'Wilhelmina Featherstonehaugh', slug: 'wilhelmina-featherstonehaugh' }),
    row('GDOBRNDMU2V2Q34', 210, { name: 'Eve <i>', slug: 'eve' }),
  ];
  const doorOf = (html, n) => html.slice(html.indexOf('id="gregarious-towers"')).match(new RegExp(`<li class="homes-door"[^>]*><img[^>]*/><span class="homes-door-no">${n}</span>.*?</li>`))[0];
  const draw = (admin, more = []) => php(`echo json_encode(HomesPages::body(HomesMap::build($places, json_decode(${JSON.stringify(JSON.stringify([...rows, ...more]))}, true), ${NOW}), ${admin}));`);

  it('public: totals, strips of lots with their boundaries and houses, floors with "N of 8", no administrators\' part', () => {
    const html = draw('false');
    assert.match(html, /<h1>Homes<\/h1>/);
    assert.match(cardOf(html, 'quarters'), /<strong>83<\/strong> for sale[\s\S]*2 of 85 taken<\/p>/);
    assert.match(cardOf(html, 'towers'), /<strong>71<\/strong> for sale[\s\S]*9 of 80 taken<\/p>/);
    assert.match(cardOf(html, 'bogs'), /0 of 40 taken<\/p>/);
    assert.match(html, /<li class="homes-lot" data-state="claimed"><span class="homes-lot-no">1105<\/span><img class="homes-house" src="\/assets\/decos\/groddle\/door_asset_house_medium_03\.webp"/, 'the lot\'s own house as the owner\'s style draws it');
    assert.match(html, /<span class="homes-lot-no">1115<\/span><img class="homes-house" src="\/assets\/decos\/groddle\/door_asset_house_[a-z0-9_]+\.webp"[^>]*\/><span class="homes-lot-who">Claimed<\/span>(?:(?!<\/li>).)*, the lot's house</, 'their own style, name hidden: the lot\'s own house, never theirs');
    assert.doesNotMatch(html, /furniture_chassis/, 'no stand-in house mark');
    assert.match(html, /<a href="\/players\/ada\/">Ada<\/a>/);
    assert.match(html, /&lt;b&gt;Burrow&lt;\/b&gt;/, 'a lot name is escaped');
    assert.doesNotMatch(html, /<b>Burrow/);
    assert.match(html, /data-state="free"><span class="homes-lot-no">1125<\/span>.*?For sale/);
    assert.match(html, /Floor 1 <span class="homes-count">8 of 8<\/span>/);
    assert.match(html, /Floor 2 <span class="homes-count">1 of 8<\/span>/);
    assert.match(html, /<li class="homes-floor" data-full="">/);
    assert.doesNotMatch(html, /Secret|Bo\b|Lowly/, 'no hidden names anywhere, title or screen-reader words included');
    assert.doesNotMatch(html, /For administrators|homes-admin|% full/);
    assert.doesNotMatch(html, /<script/i, 'reads without JavaScript');
    assert.doesNotMatch(html, /—/, 'no em dashes');
  });

  it('2026-12-01: a taken door names its owner where they show it, linked to their page; hidden ones are taken doors with no name, link or title', () => {
    const html = draw('false');
    assert.equal(doorOf(html, 190), '<li class="homes-door" data-state="claimed" title="Wilhelmina Featherstonehaugh"><img src="/assets/decos/groddle/door_asset_apartment_pol.webp" alt="" loading="lazy" /><span class="homes-door-no">190</span><span class="visually-hidden">, taken by </span><span class="homes-door-who"><a href="/players/wilhelmina-featherstonehaugh/">Wilhelmina Featherstonehaugh</a></span></li>', 'the whole name in the title for when the door cuts it short');
    assert.match(doorOf(html, 210), /title="Eve &lt;i&gt;".*<a href="\/players\/eve\/">Eve &lt;i&gt;<\/a>/, 'escaped');
    for (const n of [110, 120, 130, 140, 160, 170, 180]) {
      assert.equal(doorOf(html, n), `<li class="homes-door" data-state="claimed"><img src="/assets/decos/groddle/door_asset_apartment_pol.webp" alt="" loading="lazy" /><span class="homes-door-no">${n}</span><span class="visually-hidden">, taken</span></li>`, `door ${n} unlisted`);
    }
    assert.match(html, /Floor 1 <span class="homes-count">8 of 8<\/span>/, 'unlisted doors still count as taken');
  });

  it('homes.css: a door\'s name is cut short with an ellipsis and its link covers the door, as a lot\'s', () => {
    const css = site('homes/homes.css');
    assert.match(css, /\.homes-door-who \{[^}]*overflow: hidden; text-overflow: ellipsis; white-space: nowrap;/);
    assert.match(css, /\.homes-door \{ position: relative;/);
    assert.match(css, /\.homes-door-who a::after \{ content: ""; position: absolute; inset: 0;/);
  });

  it('2026-11-30: a For sale box names its price, the street JSON\'s (Quarter::priceOf); a claimed one never does', () => {
    const html = draw('false');
    assert.match(html, /data-state="free"><span class="homes-lot-no">1125<\/span>.*?<span class="homes-lot-who">For sale<\/span><span class="homes-lot-price">4,000 currants<\/span><\/li>/);
    assert.match(html, /<span class="homes-lot-no">1105<\/span>(?:(?!<\/li>).)*<\/li>/);
    assert.doesNotMatch(html.match(/<span class="homes-lot-no">1105<\/span>(?:(?!<\/li>).)*<\/li>/)[0], /currants/, 'a claimed lot shows no price');
    assert.match(html, /Floor 2 <span class="homes-count">1 of 8<\/span> <span class="homes-floor-price">1,500 currants each<\/span>/);
    assert.doesNotMatch(html, /Floor 1 <span class="homes-count">8 of 8<\/span> <span class="homes-floor-price">/, 'a full floor has nothing for sale');
    assert.match(html, /<li class="homes-door" data-state="free" title="For sale, 1,500 currants">/);
    assert.match(html, /<\/span>For sale <span class="homes-count">\d+<\/span><\/a><\/li>/, 'the key no longer says free');
    assert.doesNotMatch(html, /For sale \(free\)/);
    const places = php('echo json_encode($places);');
    for (const a of places.areas) for (const p of a.parts) for (const l of p.lots) assert.equal(l.price, a.kind === 'tower' ? 1500 : a.kind === 'treehouse' ? 2000 : a.kind === 'model' ? (p.street.startsWith('GQRAM1') ? 200000 : 120000) : 4000, `${p.street} ${l.lot}`); // a treehouse nobody holds is for sale too (2026-12-07); Alakol Estates blocks carry their estate prices (2026-12-27)
  });

  it('#1713: the key filters the homes: a plain link each with its count, the one picked marked, any other word shows all', () => {
    const show = (word) => php(`echo json_encode(HomesPages::body(HomesMap::build($places, json_decode(${JSON.stringify(JSON.stringify(rows))}, true), ${NOW}), false, '/', '', '${word}'));`);
    const all = draw('false');
    const count = (html, state) => (html.match(new RegExp(`<li class="homes-(?:lot|door)" data-state="${state}"`, 'g')) || []).length;
    assert.match(all, /<li><a href="\/homes\/#homes-key" aria-current="true">All homes<\/a><\/li>/);
    assert.match(all, new RegExp(`<a href="/homes/\\?show=for-sale#homes-key"><span class="homes-key" data-state="free" aria-hidden="true"></span>For sale <span class="homes-count">${count(all, 'free')}</span></a>`));
    assert.match(all, new RegExp(`Claimed <span class="homes-count">${count(all, 'claimed')}</span>`));
    assert.match(all, /<div class="homes-list">/);
    const sale = show('for-sale');
    assert.match(sale, /<div class="homes-list" data-show="free">/);
    assert.match(sale, /<a href="\/homes\/\?show=for-sale#homes-key" aria-current="true">/);
    assert.equal((sale.match(/aria-current="true"/g) || []).length, 1);
    assert.equal(show('"><b>x'), all, 'a word that is no filter is the whole page');
    assert.match(all, /two later quests make room for up to three more/, 'extra homes (I502)');
    const css = site('homes/homes.css');
    for (const s of ['claimed', 'free', 'soon']) assert.ok(css.includes(`.homes-list[data-show="${s}"] :is(.homes-lot, .homes-door):not([data-state="${s}"])`), s);
  });

  it('2026-12-28: the top is a card for each kind of home: its scene, what is left and from what price, its streets as links', () => {
    const html = draw('false');
    assert.match(html, /<p class="homes-all"><strong>11<\/strong> of <strong>338<\/strong> homes are taken\. <strong>327<\/strong> are for sale\.<\/p>/);
    assert.deepEqual([...html.matchAll(/<li class="homes-kind" data-kind="(\w+)">/g)].map((m) => m[1]), ['estates', 'winter', 'quarters', 'towers', 'treehouses', 'bogs']);
    assert.deepEqual([...html.matchAll(/<div class="homes-group" data-kind="(\w+)">/g)].map((m) => m[1]), ['estates', 'winter', 'quarters', 'towers', 'treehouses', 'bogs'], 'the page below in the same order');
    const ids = new Set([...html.matchAll(/<section class="homes-area[^"]*" id="([^"]+)"/g)].map((m) => m[1]));
    const links = [...html.slice(0, html.indexOf('homes-key')).matchAll(/<a href="#([^"]+)">/g)].map((m) => m[1]);
    assert.deepEqual(new Set(links), ids, 'every street and building is on a card, and every link has its place');
    assert.match(cardOf(html, 'estates'), /From 120,000 currants\.[\s\S]*Large homes, 1100 block<\/a> <span class="homes-count">4 for sale[\s\S]*Large homes, 1200 block<\/a> <span class="homes-count">4 for sale[\s\S]*Medium homes, 2100 block<\/a> <span class="homes-count">7 for sale[\s\S]*Medium homes, 2200 block<\/a> <span class="homes-count">7 for sale/);
    assert.match(cardOf(html, 'winter'), /Winter houses[\s\S]*120,000 currants each\.[\s\S]*1100 block<\/a> <span class="homes-count">10 for sale[\s\S]*1200 block<\/a> <span class="homes-count">10 for sale/);
    assert.match(html, /homes-winter" id="snowfall-quarter"[\s\S]*?0 of 20 houses claimed[\s\S]*?pick from four winter houses/);
    assert.match(cardOf(html, 'treehouses'), /2,000 currants each\.[\s\S]*>Doon Way<\/a> <span class="homes-count">28 for sale/);
    // The scenes: hidden from screen readers, their houses the game's own files, a sign only with something for sale.
    for (const k of ['estates', 'winter', 'quarters', 'towers', 'treehouses', 'bogs']) {
      const svg = cardOf(html, k).match(/<svg class="homes-scene"[\s\S]*?<\/svg>/)[0];
      assert.match(svg, /aria-hidden="true"/);
      assert.match(svg, /class="hs-sign"/);
      const files = [...svg.matchAll(/<image href="\/(assets\/decos\/groddle\/[a-z0-9_]+\.webp)"/g)].map((m) => m[1]);
      assert.ok(files.length >= 2, k);
      for (const f of files) assert.ok(existsSync(join(PUB, f)), f);
      assert.doesNotMatch(svg, /#[0-9a-f]{6}/i, 'coloured by art.css, day and night');
    }
    assert.doesNotMatch(php("echo json_encode(HomesScenes::draw('estates', '/', false));"), /hs-sign/);
    const full = php(`echo json_encode(HomesPages::summary(['areas' => [['id' => 'a-quarter', 'kind' => 'quarter', 'name' => 'A Quarter', 'claimed' => 1, 'total' => 1, 'parts' => [['label' => '1100 block', 'claimed' => 1, 'total' => 1, 'lots' => [['lot' => 1105, 'price' => 4000, 'claim' => ['name' => '']]]]]]]]));`);
    assert.match(full, /None are for sale right now\.[\s\S]*homes-kind-left">All taken<[\s\S]*<li data-full=""><a href="#a-quarter">A<\/a> <span class="homes-count">All taken/);
    assert.doesNotMatch(full, /hs-sign|currants/);
  });

  it('administrators: each area\'s share marked from 80%, claims a day, the note, the closed towers', () => {
    // Two more floors of Gregarious Towers taken: 26 of its 32.
    const more = [...[220, 230, 240, 260, 270, 280, 290].map((n) => ['GDOBRNDMU2V2Q34', n]), ...[310, 320, 330, 340, 360, 370, 380, 390].map((n) => ['GDOBROOMU2V2GCK', n]), ['GGTOWERSFLOOR04', 410], ['GGTOWERSFLOOR04', 420]];
    const html = draw('true', more.map(([street, n]) => row(street, n, { name: 'Secret', show: 0 })));
    assert.match(html, /<h2 id="homes-admin-h">For administrators<\/h2>/);
    assert.match(html, /<li class="homes-admin-area" data-hot=""><p class="homes-admin-name"><a href="#gregarious-towers">Gregarious Towers<\/a> <strong>81%<\/strong>/, '26 of 32');
    assert.match(html, /<ol class="homes-days">/);
    assert.equal((html.match(/<li style="--h: /g) || []).length, 30);
    assert.match(html, /Towers not reopened yet: Hakusan Heaps Towers \(2 floors\), Hauki Seeks Manor \(3 floors\)\./);
    assert.match(html, /<p class="homes-advice" data-hot=""><strong>\d+% full\.<\/strong> /);
    assert.doesNotMatch(html, /@|user_id|user_login|\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/, 'no email, login, id or IP');
    assert.doesNotMatch(html, /—/);
  });
});

describe('the Homes page: Sabudana Drama Towers\' floor 1, kept for a coffee shop, reads Coming soon (Austin 2026-12-12)', { skip }, () => {
  const SD1 = 'GNV6EBBIS2V2JB8';
  const SD2 = 'GNV6ECKIS2V26JU';
  // Sabudana Drama Towers' own section (Gregarious Towers has a Floor 1 too, drawn first).
  const floorOf = (whole, n) => whole.slice(whole.indexOf('id="sabudana-drama-towers"')).match(new RegExp(`<li class="homes-floor"[^>]*>\\s*<p class="homes-floor-name">Floor ${n} (?:(?!<li class="homes-floor").)*?</ol>\\s*(?:<div class="homes-bar".*?</div>\\s*)?</li>`, 's'))?.[0] ?? '';
  const draw = (rows, admin = 'false') => php(`echo json_encode(HomesPages::body(HomesMap::build($places, json_decode(${JSON.stringify(JSON.stringify(rows))}, true), ${NOW}), ${admin}));`);

  it('the place: floor 1 alone is marked soon, its eight doors still listed (its street JSON\'s quarter.soon, Quarter::soonOf)', () => {
    const places = php('echo json_encode($places);');
    const parts = places.areas.flatMap((a) => a.parts);
    // Austin 2027-01-01: and Pasha's tall treehouse block, open to walk round before its homes are sold.
    assert.deepEqual(parts.filter((p) => p.soon).map((p) => p.street).sort(), [SD1, 'GTRPP3100BLOCK1'].sort());
    assert.deepEqual(parts.find((p) => p.street === SD1).lots.map((l) => l.lot), [110, 120, 130, 140, 160, 170, 180, 190]);
    assert.equal(php(`echo json_encode([\\Groddle\\Minn\\Quarter::soonOf(["quarter" => ["soon" => true]]), \\Groddle\\Minn\\Quarter::soonOf(["quarter" => ["soon" => 1]]), \\Groddle\\Minn\\Quarter::soonOf(["quarter" => []]), \\Groddle\\Minn\\Quarter::soonOf(null)]);`).join(), 'true,false,false,false', 'only a true soon');
  });

  it('counts: its doors in no claimed or total, its tower\'s or the page\'s (a held door there would still show, counted nowhere)', () => {
    const snap = build([row(SD1, 140, { name: 'Ada', slug: 'ada' }), row(SD2, 210)]);
    assert.deepEqual(snap.apartments, { claimed: 1, total: 120 });
    const sab = snap.areas.find((a) => a.id === 'sabudana-drama-towers');
    assert.deepEqual([sab.claimed, sab.total], [1, 24]);
    assert.deepEqual([sab.parts[0].label, sab.parts[0].soon, sab.parts[0].claimed, sab.parts[0].total], ['Floor 1', true, 0, 0]);
    assert.equal(sab.parts[1].soon, undefined);
    assert.equal(lotOf(snap, SD1, 140).claim.name, 'Ada');
  });

  it('drawn: "Floor 1" with Coming soon where "0 of 8" and its price were, its doors greyed with no For sale, price or title, no bar', () => {
    const html = draw([]);
    const f1 = floorOf(html, 1);
    assert.ok(f1, 'Sabudana\'s floor 1 is drawn');
    assert.match(f1, /^<li class="homes-floor" data-soon="">\s*<p class="homes-floor-name">Floor 1 <span class="homes-floor-soon">Coming soon<\/span><\/p>/);
    assert.doesNotMatch(f1, /homes-count|homes-floor-price|currants|For sale|title=|data-state="free"|homes-bar/);
    for (const n of [110, 120, 130, 140, 160, 170, 180, 190]) {
      assert.ok(f1.includes(`<li class="homes-door" data-state="soon"><img src="/assets/decos/groddle/door_asset_apartment_pol.webp" alt="" loading="lazy" /><span class="homes-door-no">${n}</span><span class="visually-hidden">, coming soon</span></li>`), `door ${n}`);
    }
    // Gregarious Towers' floor 1 sells as before; Sabudana's floor 2 too.
    assert.match(html, /<p class="homes-floor-name">Floor 1 <span class="homes-count">0 of 8<\/span> <span class="homes-floor-price">1,500 currants each<\/span>/);
    assert.match(cardOf(html, 'towers'), /0 of 80 taken<\/p>/, 'the coffee shop floor counts nowhere');
    assert.equal((html.match(/data-soon=""/g) || []).length, 1);
    assert.match(html, /<li><a href="\/homes\/\?show=coming-soon#homes-key"><span class="homes-key" data-state="soon" aria-hidden="true"><\/span>Coming soon <span class="homes-count">20<\/span><\/a><\/li>/, 'the key says so');
    assert.doesNotMatch(html, /—/);
  });

  it('administrators: the tower\'s share is of its 24 doors for sale; the page draws the floor the same', () => {
    const html = draw([row(SD2, 210), row(SD2, 220), row(SD2, 230)], 'true');
    assert.match(html, /<a href="#sabudana-drama-towers">Sabudana Drama Towers<\/a> <strong>13%<\/strong>/, '3 of 24');
    assert.match(floorOf(html, 1), /Floor 1 <span class="homes-floor-soon">Coming soon<\/span>/);
  });

  it('homes.css: the Coming soon floor and doors in the site\'s tokens, apart from For sale\'s dashes', () => {
    const css = site('homes/homes.css');
    assert.match(css, /\.homes-door\[data-state="soon"\] \{[^}]*var\(--track\)/);
    assert.match(css, /\.homes-floor-soon \{/);
    assert.match(css, /\.homes-key\[data-state="soon"\] \{[^}]*solid/);
    assert.doesNotMatch(css.match(/\.homes-door\[data-state="soon"\][^}]*\}/g).join(''), /dashed/);
  });
});

describe('the Homes page: each lot shows its owner\'s own house, as the places window does (lane homethumbs1203)', { skip }, () => {
  const HOMINID = { chassis: 'hominid', config: { base: 2, door: 4, roof: 5 }, facingRight: false };

  it('data/home-house.json is current (tools/house-art/site-data.mjs --check)', { skip: false }, () => {
    const r = spawnSync('node', ['tools/house-art/site-data.mjs', '--check'], { cwd: GAME_DIR, env: { ...process.env, GRODDLE_SITE_DIR: SITE_DIR } });
    assert.equal(r.status, 0, String(r.stderr));
  });

  it('HouseArt::picture lays out every style, every choice of every part and both facings exactly as housePicture (the places window\'s houseThumb)', async () => {
    const { HOUSE_ART, HOUSE_STYLE_IDS, housePicture } = await import('../public/js/home-house.js?v=836c4cca');
    const houses = [];
    for (const id of HOUSE_STYLE_IDS) {
      for (const facingRight of [false, true]) {
        houses.push({ chassis: id, config: {}, facingRight });
        for (const part of HOUSE_ART[id].parts) for (let c = 1; c <= part.choices.length; c++) houses.push({ chassis: id, config: { [part.key]: c }, facingRight });
      }
    }
    // An unknown chassis and old saves with no house: the house their home style moved to.
    const seeds = [...houses.map((h) => [h, 'meadow']), [{ chassis: 'castle', config: {} }, 'uralia'], [null, 'firebog'], [null, 'meadow'], [{ chassis: 'frog', config: { door: 99, lip: 0 } }, 'meadow']];
    const theirs = php(`$out = []; foreach (json_decode(${JSON.stringify(JSON.stringify(seeds))}, true) as [$h, $st]) { $n = HouseArt::normalize($h, $st); $out[] = ['house' => $n, 'pic' => HouseArt::picture($n)]; } echo json_encode($out);`);
    assert.equal(theirs.length, seeds.length);
    seeds.forEach(([seed, style], i) => {
      const ours = housePicture(seed, style);
      const got = theirs[i];
      const where = `${JSON.stringify(seed)} ${style}`;
      assert.equal(got.house.chassis, ours.house.chassis, where);
      assert.deepEqual(got.house.config, ours.house.config, where);
      assert.equal(got.house.facingRight, ours.house.facingRight, where);
      assert.equal(got.pic.name, ours.name, where);
      assert.ok(Math.abs(got.pic.w - ours.w) < 1e-9 && Math.abs(got.pic.h - ours.h) < 1e-9, where);
      assert.deepEqual(got.pic.pieces.map((p) => p.file), ours.pieces.map((p) => p.file), where);
      got.pic.pieces.forEach((p, j) => {
        const q = ours.pieces[j];
        for (const k of ['left', 'top', 'width', 'height']) assert.ok(Math.abs(p[k] - q[k]) < 1e-9, `${where} ${p.file} ${k}`);
        assert.equal(p.flip, q.flip, `${where} ${p.file} flip`);
      });
    });
    assert.ok(seeds.length > 400, `${seeds.length} houses compared`);
  });

  it('every piece is a file of the built game (Tiny Speck\'s CC0 house chassis), with its 3x twin where the data says so', () => {
    const data = JSON.parse(site('data/home-house.json'));
    let n = 0;
    for (const st of Object.values(data.styles)) {
      for (const l of st.layers) {
        for (const p of l.band ? [l.art] : l.art) {
          if (!p) continue;
          n++;
          assert.ok(existsSync(join(PUB, data.dir, p[0])), p[0]);
          if (p[5] === 1) assert.ok(existsSync(join(PUB, data.dir, p[0].replace(/\.webp$/, '@3x.webp'))), `${p[0]} 3x`);
        }
      }
    }
    assert.ok(n > 400);
    assert.equal(data.dir, 'assets/sprites/home-house/');
  });

  it('the house only where the lot shows its owner\'s name: hidden, unshown, suspended, the lot\'s own house as their style and apartments keep none', async () => {
    const snap = build([
      row('GQRMM1100BLOCK1', 1105, { name: 'Ada', slug: 'ada', house: HOMINID, style: 'firebog' }),
      row('GQRMM1100BLOCK1', 1115, { name: 'Bo', show: 0, house: HOMINID }),
      row('GQRMM1100BLOCK1', 1125, { name: 'Clem', listed: 0, house: HOMINID }),
      row('GQRMM1100BLOCK1', 1135, { name: 'Dot', barred: 1, house: HOMINID }),
      row('GQRMM1100BLOCK1', 1145, { name: 'Eve', slug: 'eve', lotHouse: true, house: HOMINID }),
      row('GQRMM1100BLOCK1', 1155, { name: 'Fay', slug: 'fay', style: 'uralia' }),
      row('GNV6ECKIS2V26JU', 210, { name: 'Gus', slug: 'gus', house: HOMINID }),
    ]);
    const house = (lot, street = 'GQRMM1100BLOCK1') => lotOf(snap, street, lot).claim.house;
    const { normalizeHouse } = await import('../public/js/home-house.js?v=836c4cca');
    assert.deepEqual(house(1105), normalizeHouse(HOMINID, 'firebog'), 'their house, its start config filling in the parts left out (as js/homes.js keeps it)');
    assert.deepEqual([house(1105).config.base, house(1105).config.door, house(1105).config.roof], [2, 4, 5]);
    for (const lot of [1115, 1125, 1135, 1145]) assert.equal(house(lot), null, `lot ${lot}`);
    assert.equal(house(1155).chassis, 'hominid', 'a save with no house: the house its home style moved to (uralia: the Tiny Hominid House)');
    assert.equal(house(210, 'GNV6ECKIS2V26JU'), null, 'apartments are unchanged');
  });

  it('drawn as the house\'s pieces, lazy, with no words of their own; the lot\'s house for a hidden name or as their style; no stand-in mark', async () => {
    const { housePicture } = await import('../public/js/home-house.js?v=836c4cca');
    const rows = [
      row('GQRMM1100BLOCK1', 1105, { name: 'Ada', slug: 'ada', house: HOMINID }),
      row('GQRMM1100BLOCK1', 1115, { name: 'Bo', show: 0, house: HOMINID }),
      row('GQRMM1100BLOCK1', 1125, { name: 'Eve', slug: 'eve', lotHouse: true, house: HOMINID }),
    ];
    const html = php(`echo json_encode(HomesPages::body(HomesMap::build($places, json_decode(${JSON.stringify(JSON.stringify(rows))}, true), ${NOW}), false));`);
    const lot = (n) => html.match(new RegExp(`<li class="homes-lot" data-state="claimed"><span class="homes-lot-no">${n}</span>.*?</li>`))[0];
    const ada = lot(1105);
    const pic = housePicture(HOMINID);
    assert.match(ada, new RegExp(`^<li class="homes-lot" data-state="claimed"><span class="homes-lot-no">1105</span><span class="homes-house homes-house-own" aria-hidden="true"><i style="--ar: ${(pic.w / pic.h).toFixed(4).replace(/0+$/, '')}">`));
    const imgs = [...ada.matchAll(/<img src="\/assets\/sprites\/home-house\/([a-z0-9_]+\.webp)" srcset="\/assets\/sprites\/home-house\/([a-z0-9_]+@3x\.webp) 3x" alt="" loading="lazy" style="left: ([-\d.]+)%; top: ([-\d.]+)%; width: ([\d.]+)%; height: ([\d.]+)%(; transform: scaleX\(-1\))?" \/>/g)];
    assert.deepEqual(imgs.map((m) => m[1]), pic.pieces.map((p) => p.file), 'the pieces the places window draws, back to front');
    imgs.forEach((m, i) => {
      const p = pic.pieces[i];
      assert.equal(m[2], p.file.replace('.webp', '@3x.webp'));
      assert.ok(Math.abs(Number(m[3]) - 100 * p.left / pic.w) < 0.001 && Math.abs(Number(m[4]) - 100 * p.top / pic.h) < 0.001, p.file);
      assert.ok(Math.abs(Number(m[5]) - 100 * p.width / pic.w) < 0.001 && Math.abs(Number(m[6]) - 100 * p.height / pic.h) < 0.001, p.file);
      assert.equal(Boolean(m[7]), p.flip, `${p.file} mirrored as it faces`);
    });
    assert.match(ada, /<a href="\/players\/ada\/">Ada<\/a><\/span><span class="visually-hidden">, their Tiny Hominid House<\/span><\/li>$/);
    for (const n of [1115, 1125]) {
      assert.match(lot(n), /<img class="homes-house" src="\/assets\/decos\/groddle\/door_asset_house_[a-z0-9_]+\.webp" alt="" loading="lazy" \/>/, `lot ${n}: the lot's house`);
      assert.doesNotMatch(lot(n), /home-house|homes-house-own|Hominid/, `lot ${n}: never theirs`);
      assert.match(lot(n), /, the lot's house<\/span><\/li>$/);
    }
    assert.doesNotMatch(html, /furniture_chassis|Bo\b/);
  });

  it('homes.css: the house fills the lot\'s picture box from its bottom middle, as houseThumb stands it', () => {
    const css = site('homes/homes.css');
    assert.match(css, /\.homes-house \{ --hh: 42px;[^}]*height: var\(--hh\);/);
    assert.match(css, /\.homes-house-own i \{ position: absolute; bottom: 0; left: 50%; width: min\(100%, calc\(var\(--hh\) \* var\(--ar\)\)\); aspect-ratio: var\(--ar\); transform: translateX\(-50%\); \}/);
    assert.match(css, /\.homes-house-own img \{ position: absolute; display: block; max-width: none; \}/);
    assert.match(css, /@media \(min-width: 900px\) \{[^}]*\}[^@]*\.homes-house \{ --hh: 52px; \}/s);
  });
});

describe('the Homes page: routes, query and stylesheet (site repo)', { skip: skipWithoutSite }, () => {
  it('registered after the Players pages; /homes/ public, /homes/admin/ for manage_options only, never stored', () => {
    assert.match(site('src/Extension.php'), /\$minn->routes\(new PlayerPages\(\$minn, \$root\)\);\n.*\n\s+\$minn->routes\(new HomesPages\(\$minn, \$root\)\);/);
    const pages = site('src/HomesPages.php');
    assert.match(pages, /public const PATH = '\/homes\/';/);
    assert.match(pages, /public const ADMIN_PATH = '\/homes\/admin\/';/);
    const admin = pages.slice(pages.indexOf('public function admin('), pages.indexOf('private function document('));
    assert.match(admin, /if \(\$user === null\) \{\s+return Response::redirect\('\/minn-admin\/login/);
    assert.match(admin, /if \(!Capabilities::fromDb\(\$this->minn->db\)->can\(\$user->id, 'manage_options'\)\) \{\s+return Response::html\(AdminConsolePage::refused\(\), 403\)/);
    assert.ok(admin.indexOf("'manage_options'") < admin.indexOf('->snapshot('), 'nothing is counted before the check');
    assert.match(admin, /->withHeader\('Cache-Control', 'no-store'\)\s+->withHeader\('X-Robots-Tag', 'noindex'\)/);
  });

  it('one claims query: the lots, the character name and whether it is public; never an email, login or IP', () => {
    const map = site('src/HomesMap.php');
    const claims = map.slice(map.indexOf('public function claims('), map.indexOf('private function indexKey('));
    assert.equal((claims.match(/\$db->rows\(/g) || []).length, 1);
    assert.doesNotMatch(claims, /user_email|user_login|display_name|\bip\b|remote_addr/i);
    assert.doesNotMatch(claims, /'user_id' =>|'id' =>/, 'the id never leaves the query');
    assert.match(map, /public const KEEP = 60;/);
    assert.match(map, /public const FULL_AT = 80;/);
  });

  it('homes.css: colours only from the site\'s tokens, phone first', () => {
    const css = site('homes/homes.css');
    assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i, 'no raw colours');
    for (const t of css.match(/var\(--[a-z-]+/g)) {
      assert.ok(['--bg', '--surface', '--fg', '--muted', '--border', '--accent', '--lead', '--track', '--moss', '--sun', '--sand', '--radius', '--radius-lg', '--font-title', '--font-body', '--font-mono', '--lots', '--h', '--hh', '--ar', '--round', '--sky', '--sky-low', '--up', '--from', '--to', '--foot', '--label', '--top', '--col', '--row', '--bar', '--edge', '--bark'].includes(t.slice(4)) || t.startsWith('var(--art-'), t);
    }
    // The drawing colours (the scenes, the hollow Bottletrees) are art.css's, every one of them there.
    const art = site('homes/art.css');
    for (const t of new Set(css.match(/var\(--art-[a-z-]+/g))) assert.ok(art.includes(`${t.slice(4)}:`), t);
    assert.match(css, /@media \(min-width: 641px\)/);
    assert.doesNotMatch(css, /max-width: \d+px\)/, 'no desktop-first queries');
  });

  it('php -l', { skip: phpSkip() }, () => {
    for (const f of ['src/HomesMap.php', 'src/HomesPages.php', 'src/Extension.php']) {
      assert.match(execFileSync(PHP, ['-l', join(SITE_DIR, f)]).toString(), /No syntax errors/);
    }
  });
});
