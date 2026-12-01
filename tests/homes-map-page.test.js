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
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/homes-map-page.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { GAME_DIR, SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const site = (rel) => readFileSync(join(SITE_DIR, rel), 'utf8');
const PUB = join(GAME_DIR, 'public');
const skip = skipWithoutSite || phpSkip();

/** Runs PHP with the site's classes loaded; the body echoes JSON. */
const php = (body) => JSON.parse(execFileSync(PHP, ['-r', `foreach (["WordFilter", "Quarter", "HomesMap", "HomesPages"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\HomesMap; use Groddle\\Minn\\HomesPages;
  $pub = ${JSON.stringify(PUB)};
  $places = HomesMap::placesFrom(json_decode(file_get_contents("$pub/assets/streets/index.json"), true)["streets"], fn ($f) => json_decode((string) @file_get_contents("$pub/$f"), true));
  ${body}`], { maxBuffer: 1 << 26 }).toString());

const NOW = Date.UTC(2026, 10, 29, 12) / 1000;
const day = (ago) => new Date((NOW - ago * 86400) * 1000).toISOString().slice(0, 19).replace('T', ' ');
const row = (street, lot, o = {}) => ({ street, lot, claimed_at: day(o.ago ?? 0), look: o.look ?? '', show_name: o.show ?? 1, lot_name: o.lotName ?? '', name: o.name ?? 'Ada', listed: o.listed ?? 1, barred: o.barred ?? 0, slug: o.slug ?? 'ada' });
const build = (rows) => php(`echo json_encode(HomesMap::build($places, json_decode(${JSON.stringify(JSON.stringify(rows))}, true), ${NOW}));`);
const lotOf = (snap, street, lot) => snap.areas.flatMap((a) => a.parts).find((p) => p.street === street).lots.find((l) => l.lot === lot);

describe('the Homes page: the places come from the game\'s own street JSON (HomesMap::placesFrom)', { skip }, () => {
  it('the Quarter\'s three blocks of ten lots and the two reopened towers\' seven floors of eight doors', () => {
    const places = php('echo json_encode($places);');
    const byId = Object.fromEntries(places.areas.map((a) => [a.id, a]));
    assert.deepEqual(places.areas.map((a) => [a.id, a.kind]), [
      ['marylpole-mount-quarter', 'quarter'], ['mien-evoke-quarter', 'quarter'],
      ['gregarious-towers', 'tower'], ['sabudana-drama-towers', 'tower'],
    ], 'quarters first, then towers, by name');
    assert.deepEqual(byId['marylpole-mount-quarter'].parts.map((p) => [p.street, p.label, p.lots.length]), [['GQRMM1100BLOCK1', '1100 block', 10], ['GQRMM1200BLOCK1', '1200 block', 10]]);
    assert.deepEqual(byId['marylpole-mount-quarter'].parts[0].lots.map((l) => l.lot), [1105, 1115, 1125, 1135, 1145, 1155, 1165, 1175, 1185, 1195], 'left to right along the street');
    assert.equal(byId['marylpole-mount-quarter'].parts[0].lots[0].sprite, 'door_asset_house_medium_03', 'the lot\'s own house art');
    assert.deepEqual(byId['sabudana-drama-towers'].parts.map((p) => p.label), ['Floor 1', 'Floor 2', 'Floor 3', 'Floor 4']);
    assert.deepEqual(byId['gregarious-towers'].parts[1].lots.map((l) => l.lot), [210, 220, 230, 240, 260, 270, 280, 290]);
    const doors = places.areas.filter((a) => a.kind === 'tower').flatMap((a) => a.parts).reduce((n, p) => n + p.lots.length, 0);
    const lots = places.areas.filter((a) => a.kind === 'quarter').flatMap((a) => a.parts).reduce((n, p) => n + p.lots.length, 0);
    assert.equal(doors, 56, '7 floors x 8 doors');
    assert.equal(lots, 30);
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
    assert.deepEqual(snap.lots, { claimed: 2, total: 30 });
    assert.deepEqual(snap.apartments, { claimed: 2, total: 56 });
    const greg = snap.areas.find((a) => a.id === 'gregarious-towers');
    assert.deepEqual([greg.claimed, greg.total, greg.parts[0].claimed, greg.parts[0].total], [2, 24, 2, 8]);
    assert.equal(lotOf(snap, 'GQRMM1100BLOCK1', 1115).claim, null);
  });

  it('a lot\'s owner name only with show_name on and a public character; its lot name unless suspended', () => {
    const snap = build([
      row('GQRMM1100BLOCK1', 1105, { name: 'Ada', slug: 'ada', lotName: 'The  Burrow', look: 'plain' }),
      row('GQRMM1100BLOCK1', 1115, { name: 'Bo', show: 0, lotName: 'Nook' }),
      row('GQRMM1100BLOCK1', 1125, { name: 'Clem', listed: 0 }),
      row('GQRMM1100BLOCK1', 1135, { name: 'Dot', barred: 1, lotName: 'Rude' }),
    ]);
    assert.deepEqual(lotOf(snap, 'GQRMM1100BLOCK1', 1105).claim, { look: 'plain', name: 'Ada', slug: 'ada', lotName: 'The Burrow' });
    assert.deepEqual(lotOf(snap, 'GQRMM1100BLOCK1', 1115).claim, { look: 'own', name: '', slug: '', lotName: 'Nook' }, 'name hidden by its owner, the lot name they chose still shows');
    assert.deepEqual(lotOf(snap, 'GQRMM1100BLOCK1', 1125).claim, { look: 'own', name: '', slug: '', lotName: '' }, 'no public page (under level 5): Claimed');
    assert.deepEqual(lotOf(snap, 'GQRMM1100BLOCK1', 1135).claim, { look: 'own', name: '', slug: '', lotName: '' }, 'suspended: nothing of theirs');
  });

  it('2026-12-01: an apartment names its owner by the lot\'s rule, from its own door plaque setting; never a look or lot name', () => {
    const snap = build([
      row('GNV6EBBIS2V2JB8', 110, { name: 'Ada', slug: 'ada', lotName: 'Flat', look: 'plain' }),
      row('GNV6EBBIS2V2JB8', 120, { name: 'Bo', slug: 'bo', show: 0 }),
      row('GNV6EBBIS2V2JB8', 130, { name: 'Clem', listed: 0 }),
      row('GNV6EBBIS2V2JB8', 140, { name: 'Dot', barred: 1 }),
    ]);
    assert.deepEqual(lotOf(snap, 'GNV6EBBIS2V2JB8', 110).claim, { look: '', name: 'Ada', slug: 'ada', lotName: '' }, 'plaque on, public page: named and linked');
    assert.deepEqual(lotOf(snap, 'GNV6EBBIS2V2JB8', 120).claim, { look: '', name: '', slug: '', lotName: '' }, 'plaque hidden: unlisted');
    assert.deepEqual(lotOf(snap, 'GNV6EBBIS2V2JB8', 130).claim, { look: '', name: '', slug: '', lotName: '' }, 'no public page (under level 5): unlisted');
    assert.deepEqual(lotOf(snap, 'GNV6EBBIS2V2JB8', 140).claim, { look: '', name: '', slug: '', lotName: '' }, 'suspended: unlisted');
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
    row('GQRMM1100BLOCK1', 1105, { name: 'Ada', slug: 'ada', lotName: '<b>Burrow</b>', look: 'plain' }),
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
    assert.match(html, /<p class="homes-figure-n">2 <span>of 30<\/span><\/p><p class="homes-figure-label">Quarter lots claimed/);
    assert.match(html, /<p class="homes-figure-n">9 <span>of 56<\/span><\/p><p class="homes-figure-label">Apartments taken/);
    assert.match(html, /<li class="homes-lot" data-state="claimed"><span class="homes-lot-no">1105<\/span><img class="homes-house" src="\/assets\/decos\/groddle\/door_asset_house_medium_03\.webp"/, 'a plain look draws the lot\'s own house');
    assert.match(html, /<span class="homes-lot-no">1115<\/span><img class="homes-house homes-house-own" src="\/assets\/sprites\/icons\/furniture_chassis\.webp"[^>]*\/><span class="homes-lot-who">Claimed<\/span>/, 'own look, name hidden');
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
    for (const a of places.areas) for (const p of a.parts) for (const l of p.lots) assert.equal(l.price, a.kind === 'tower' ? 1500 : 4000, `${p.street} ${l.lot}`);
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
      assert.ok(['--bg', '--surface', '--fg', '--muted', '--border', '--accent', '--lead', '--track', '--moss', '--sun', '--sand', '--radius', '--radius-lg', '--font-title', '--font-body', '--font-mono', '--lots', '--h'].includes(t.slice(4)), t);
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
