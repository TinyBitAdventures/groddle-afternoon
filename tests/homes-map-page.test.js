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
const php = (body) => JSON.parse(execFileSync(PHP, ['-r', `foreach (["WordFilter", "Quarter", "HouseArt", "HomesMap", "HomesPages"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\HomesMap; use Groddle\\Minn\\HomesPages; use Groddle\\Minn\\HouseArt;
  $pub = ${JSON.stringify(PUB)};
  $places = HomesMap::placesFrom(json_decode(file_get_contents("$pub/assets/streets/index.json"), true)["streets"], fn ($f) => json_decode((string) @file_get_contents("$pub/$f"), true));
  ${body}`], { maxBuffer: 1 << 26 }).toString());

const NOW = Date.UTC(2026, 10, 29, 12) / 1000;
const day = (ago) => new Date((NOW - ago * 86400) * 1000).toISOString().slice(0, 19).replace('T', ' ');
const row = (street, lot, o = {}) => ({ street, lot, claimed_at: day(o.ago ?? 0), home_house: o.lotHouse ? 1 : 0, show_name: o.show ?? 1, lot_name: o.lotName ?? '', name: o.name ?? 'Ada', listed: o.listed ?? 1, barred: o.barred ?? 0, slug: o.slug ?? 'ada', house: o.house ?? null, style: o.style ?? 'meadow' });
const build = (rows) => php(`echo json_encode(HomesMap::build($places, json_decode(${JSON.stringify(JSON.stringify(rows))}, true), ${NOW}));`);
const lotOf = (snap, street, lot) => snap.areas.flatMap((a) => a.parts).find((p) => p.street === street).lots.find((l) => l.lot === lot);

describe('the Homes page: the places come from the game\'s own street JSON (HomesMap::placesFrom)', { skip }, () => {
  it('the Quarters\' three blocks of ten lots and Isalan Interval Quarter\'s three of seven, and the two reopened towers\' seven floors of eight doors', () => {
    const places = php('echo json_encode($places);');
    const byId = Object.fromEntries(places.areas.map((a) => [a.id, a]));
    assert.deepEqual(places.areas.map((a) => [a.id, a.kind]), [
      ['isalan-interval-quarter', 'quarter'], ['marylpole-mount-quarter', 'quarter'], ['mien-evoke-quarter', 'quarter'],
      ['doon-way-treehouses', 'treehouse'],
      // Lane treeq (Austin 2026-12-08): the other three treehouse quarters, Doon Way's still first.
      ['fairgower-lane-treehouses', 'treehouse'], ['pasha-s-place-treehouses', 'treehouse'], ['tii-street-treehouses', 'treehouse'],
      ['gregarious-towers', 'tower'], ['sabudana-drama-towers', 'tower'],
    ], 'quarters first, then the treehouse quarters (Austin 2026-12-06, 2026-12-08), then towers, by name');
    for (const id of ['fairgower-lane-treehouses', 'pasha-s-place-treehouses', 'tii-street-treehouses']) assert.deepEqual(byId[id].parts.map((p) => [p.label, p.lots.length]), [['1100 block', 7]], `${id}: one block of seven`);
    assert.deepEqual(byId['tii-street-treehouses'].parts[0].lots.map((l) => l.sprite.slice(-2)), ['07', '08', '09', '07', '08', '09', '07'], "Tii Street's Ground treehouses");
    // Austin 2026-12-07: two more blocks of seven, in a row after the 1100 (unchanged).
    assert.deepEqual(byId['doon-way-treehouses'].parts.map((p) => [p.street, p.label, p.lots.length]), [['GTRDW1100BLOCK1', '1100 block', 7], ['GTRDW1200BLOCK1', '1200 block', 7], ['GTRDW1300BLOCK1', '1300 block', 7]], 'three blocks of seven');
    assert.deepEqual(byId['doon-way-treehouses'].parts[0].lots.map((l) => [l.lot, l.sprite]), [[1105, 'door_asset_treehouse_01'], [1115, 'door_asset_treehouse_04'], [1125, 'door_asset_treehouse_02'], [1135, 'door_asset_treehouse_05'], [1145, 'door_asset_treehouse_03'], [1155, 'door_asset_treehouse_06'], [1165, 'door_asset_treehouse_01']], 'the 1100 block as it was');
    assert.deepEqual(byId['marylpole-mount-quarter'].parts.map((p) => [p.street, p.label, p.lots.length]), [['GQRMM1100BLOCK1', '1100 block', 10], ['GQRMM1200BLOCK1', '1200 block', 10]]);
    assert.deepEqual(byId['marylpole-mount-quarter'].parts[0].lots.map((l) => l.lot), [1105, 1115, 1125, 1135, 1145, 1155, 1165, 1175, 1185, 1195], 'left to right along the street');
    assert.equal(byId['marylpole-mount-quarter'].parts[0].lots[0].sprite, 'door_asset_house_medium_03', 'the lot\'s own house art');
    assert.deepEqual(byId['sabudana-drama-towers'].parts.map((p) => p.label), ['Floor 1', 'Floor 2', 'Floor 3', 'Floor 4']);
    assert.deepEqual(byId['gregarious-towers'].parts[1].lots.map((l) => l.lot), [210, 220, 230, 240, 260, 270, 280, 290]);
    const doors = places.areas.filter((a) => a.kind === 'tower').flatMap((a) => a.parts).reduce((n, p) => n + p.lots.length, 0);
    const lots = places.areas.filter((a) => a.kind === 'quarter').flatMap((a) => a.parts).reduce((n, p) => n + p.lots.length, 0);
    assert.equal(doors, 56, '7 floors x 8 doors');
    assert.equal(lots, 51);
    // Isalan Interval Quarter (Alakol, 2026-12-04): its seven lots, each the lot's own Alakol house; its 1200 block's seven (2026-12-07); its 1300 block's seven (2026-12-08).
    assert.deepEqual(byId['isalan-interval-quarter'].parts.map((p) => [p.street, p.label, p.lots.length]), [['GQRII1100BLOCK1', '1100 block', 7], ['GQRII1200BLOCK1', '1200 block', 7], ['GQRII1300BLOCK1', '1300 block', 7]]);
    assert.deepEqual(byId['isalan-interval-quarter'].parts[0].lots.map((l) => l.sprite), ['door_asset_alakol_1', 'door_asset_alakol_4', 'door_asset_alakol_3', 'door_asset_alakol_2', 'door_asset_alakol_5', 'door_asset_alakol_1', 'door_asset_alakol_5']);
  });

  it('towers with floors but no lots are listed as not reopened yet (for the administrators)', () => {
    const places = php('echo json_encode($places);');
    assert.deepEqual(places.unopened, [{ name: 'Egret Taun Towers', floors: 3 }, { name: 'Hakusan Heaps Towers', floors: 2 }, { name: 'Hauki Seeks Manor', floors: 3 }]);
  });

  it('the server\'s quarter blocks are the same streets and doors (data/quarters.json)', { skip: false }, async () => {
    const { quartersData } = await import('../tools/build-realtime-quarters.mjs');
    const places = php('echo json_encode($places);');
    const ours = Object.fromEntries(places.areas.flatMap((a) => a.parts).map((p) => [p.street, p.lots.map((l) => l.lot).sort((a, b) => a - b)]));
    const theirs = Object.fromEntries(Object.entries(quartersData().streets).map(([t, s]) => [t, [...s.lots].sort((a, b) => a - b)]));
    assert.deepEqual(ours, theirs);
  });
});

describe('the Homes page: counts and privacy (HomesMap::build)', { skip }, () => {
  it('counts each part, area and kind; for sale is a null claim', () => {
    const snap = build([row('GQRMM1100BLOCK1', 1105), row('GQRMM1200BLOCK1', 1205), row('GDOBRLULU2V24DS', 110), row('GDOBRLULU2V24DS', 120)]);
    assert.deepEqual(snap.lots, { claimed: 2, total: 51 });
    assert.deepEqual(snap.apartments, { claimed: 2, total: 56 });
    const greg = snap.areas.find((a) => a.id === 'gregarious-towers');
    assert.deepEqual([greg.claimed, greg.total, greg.parts[0].claimed, greg.parts[0].total], [2, 24, 2, 8]);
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
      row('GNV6EBBIS2V2JB8', 110, { name: 'Ada', slug: 'ada', lotName: 'Flat', lotHouse: true }),
      row('GNV6EBBIS2V2JB8', 120, { name: 'Bo', slug: 'bo', show: 0 }),
      row('GNV6EBBIS2V2JB8', 130, { name: 'Clem', listed: 0 }),
      row('GNV6EBBIS2V2JB8', 140, { name: 'Dot', barred: 1 }),
    ]);
    assert.deepEqual(lotOf(snap, 'GNV6EBBIS2V2JB8', 110).claim, { lotHouse: false, name: 'Ada', slug: 'ada', lotName: '', house: null }, 'plaque on, public page: named and linked');
    assert.deepEqual(lotOf(snap, 'GNV6EBBIS2V2JB8', 120).claim, { lotHouse: false, name: '', slug: '', lotName: '', house: null }, 'plaque hidden: unlisted');
    assert.deepEqual(lotOf(snap, 'GNV6EBBIS2V2JB8', 130).claim, { lotHouse: false, name: '', slug: '', lotName: '', house: null }, 'no public page (under level 5): unlisted');
    assert.deepEqual(lotOf(snap, 'GNV6EBBIS2V2JB8', 140).claim, { lotHouse: false, name: '', slug: '', lotName: '', house: null }, 'suspended: unlisted');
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
  const doorOf = (html, n) => html.match(new RegExp(`<li class="homes-door"[^>]*><img[^>]*/><span class="homes-door-no">${n}</span>.*?</li>`))[0];
  const draw = (admin) => php(`echo json_encode(HomesPages::body(HomesMap::build($places, json_decode(${JSON.stringify(JSON.stringify(rows))}, true), ${NOW}), ${admin}));`);

  it('public: totals, strips of lots with their boundaries and houses, floors with "N of 8", no administrators\' part', () => {
    const html = draw('false');
    assert.match(html, /<h1>Homes<\/h1>/);
    assert.match(html, /<p class="homes-figure-n">2 <span>of 51<\/span><\/p><p class="homes-figure-label">Quarter lots claimed/);
    assert.match(html, /<p class="homes-figure-n">9 <span>of 56<\/span><\/p><p class="homes-figure-label">Apartments taken/);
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
    assert.match(html, /For sale<\/li>/, 'the key no longer says free');
    assert.doesNotMatch(html, /For sale \(free\)/);
    const places = php('echo json_encode($places);');
    for (const a of places.areas) for (const p of a.parts) for (const l of p.lots) assert.equal(l.price, a.kind === 'tower' ? 1500 : a.kind === 'treehouse' ? 2000 : 4000, `${p.street} ${l.lot}`); // a treehouse nobody holds is for sale too (2026-12-07)
  });

  it('administrators: each area\'s share marked from 80%, claims a day, the note, the closed towers', () => {
    const html = draw('true');
    assert.match(html, /<h2 id="homes-admin-h">For administrators<\/h2>/);
    assert.match(html, /<li class="homes-admin-area" data-hot=""><p class="homes-admin-name"><a href="#gregarious-towers">Gregarious Towers<\/a> <strong>38%<\/strong>/, '9 of 24 filling fast at this pace');
    assert.match(html, /<ol class="homes-days">/);
    assert.equal((html.match(/<li style="--h: /g) || []).length, 30);
    assert.match(html, /Towers not reopened yet: Egret Taun Towers \(3 floors\), Hakusan Heaps Towers \(2 floors\), Hauki Seeks Manor \(3 floors\)\./);
    assert.match(html, /<p class="homes-advice" data-hot=""><strong>\d+% full\.<\/strong> /);
    assert.doesNotMatch(html, /@|user_id|user_login|\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/, 'no email, login, id or IP');
    assert.doesNotMatch(html, /—/);
  });
});

describe('the Homes page: each lot shows its owner\'s own house, as the places window does (lane homethumbs1203)', { skip }, () => {
  const HOMINID = { chassis: 'hominid', config: { base: 2, door: 4, roof: 5 }, facingRight: false };

  it('data/home-house.json is current (tools/house-art/site-data.mjs --check)', { skip: false }, () => {
    const r = spawnSync('node', ['tools/house-art/site-data.mjs', '--check'], { cwd: GAME_DIR, env: { ...process.env, GRODDLE_SITE_DIR: SITE_DIR } });
    assert.equal(r.status, 0, String(r.stderr));
  });

  it('HouseArt::picture lays out every style, every choice of every part and both facings exactly as housePicture (the places window\'s houseThumb)', async () => {
    const { HOUSE_ART, HOUSE_STYLE_IDS, housePicture } = await import('../public/js/home-house.js?v=385b1f46');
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
      row('GNV6EBBIS2V2JB8', 110, { name: 'Gus', slug: 'gus', house: HOMINID }),
    ]);
    const house = (lot, street = 'GQRMM1100BLOCK1') => lotOf(snap, street, lot).claim.house;
    const { normalizeHouse } = await import('../public/js/home-house.js?v=385b1f46');
    assert.deepEqual(house(1105), normalizeHouse(HOMINID, 'firebog'), 'their house, its start config filling in the parts left out (as js/homes.js keeps it)');
    assert.deepEqual([house(1105).config.base, house(1105).config.door, house(1105).config.roof], [2, 4, 5]);
    for (const lot of [1115, 1125, 1135, 1145]) assert.equal(house(lot), null, `lot ${lot}`);
    assert.equal(house(1155).chassis, 'hominid', 'a save with no house: the house its home style moved to (uralia: the Tiny Hominid House)');
    assert.equal(house(110, 'GNV6EBBIS2V2JB8'), null, 'apartments are unchanged');
  });

  it('drawn as the house\'s pieces, lazy, with no words of their own; the lot\'s house for a hidden name or as their style; no stand-in mark', async () => {
    const { housePicture } = await import('../public/js/home-house.js?v=385b1f46');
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
      assert.ok(['--bg', '--surface', '--fg', '--muted', '--border', '--accent', '--lead', '--track', '--moss', '--sun', '--sand', '--radius', '--radius-lg', '--font-title', '--font-body', '--font-mono', '--lots', '--h', '--hh', '--ar'].includes(t.slice(4)), t);
    }
    assert.match(css, /@media \(min-width: 641px\)/);
    assert.doesNotMatch(css, /max-width: \d+px\)/, 'no desktop-first queries');
  });

  it('php -l', { skip: phpSkip() }, () => {
    for (const f of ['src/HomesMap.php', 'src/HomesPages.php', 'src/Extension.php']) {
      assert.match(execFileSync(PHP, ['-l', join(SITE_DIR, f)]).toString(), /No syntax errors/);
    }
  });
});
