/**
 * The group hall work (lanes doon1202, hall1203, hallsocial1203, hallbooks1203 and stage 1, lane
 * hallon), held back for v0.91.0 (Austin 2026-12-02), on for stage 1 (2026-12-07) and held back again
 * (Austin 2026-12-08: the halls stay in development and do not turn on in the next release). One
 * switch each in the game (public/js/group-hall-lot.js HALL_FEATURES), the realtime server
 * (hall_features.go, GRODDLE_HALL_FEATURES=1) and the site (src/HallFeatures.php,
 * GRODDLE_HALL_FEATURES defined true), all off by default. Off, every way in is gone and a release
 * built from here shows players nothing new: Doon Way's hall street is closed, the hut's door and the
 * hall rooms shut, no upgrade projects, no Go to my hall in the Home window, no /hall, no Officer
 * controls, no Bind into a Book, no Bookcase or charter wall, the site's routes answer 404,
 * Archimedes Acres's hall street is live v0.90.0's, and the release notes leave the work out. The
 * hall demo (solo ?halldemo=) and &halls=1 turn it on in one page; online only the server's hello does.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

import { OPEN_HALL_STREETS, hallFeatures, hallFeaturesFromPage, hallHeldStreet, hallStreetOpen, setHallFeatures } from '../public/js/group-hall-lot.js?v=ef530fb6';
import { FEATURES } from '../public/js/features/index.js?v=3776e86d';
import { createFeatureHost } from '../public/js/feature-host.js?v=2d7ccc8d';
import { groupHallStreetFeature, hallLevelOf, resetGroupHallStreet } from '../public/js/features/group-hall-street-feature.js?v=10aa125d';
import { COMMAND_HELP, commandHelp, commandHelpLines, slashPlan } from '../public/js/slash-commands.js?v=b5bfbb1c';
import { mergeHalls } from '../public/js/street-jobs-mp.js?v=a372f505';
import { forNotes } from '../tools/release/notes.mjs';
import { HAS_SERVER, HAS_SITE, SERVER_DIR, SITE_DIR } from '../tools/repos.mjs';
import { PHP, HAS_PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const json = (rel) => JSON.parse(readFileSync(join(root, 'public', rel), 'utf8'));
const HALL_692 = 'GA51318ODPB2UF7';
const HALL_697 = 'GA947SLPDPB22IF';

/** A signed-in member of the group that owns every hall, online. */
function member(streetTsid = '') {
  return {
    mode: 'multiplayer',
    streetTsid,
    param: () => null,
    query(hook) {
      if (hook === 'realtimeClient') return { state: 'online', on() {} };
      if (hook === 'groupHallOwner') return { owned: true, group: { id: 7, name: 'Zz Pals' } };
      if (hook === 'myGroupIds') return [7];
      if (hook === 'groupHallLevel') return 2;
      return undefined;
    },
  };
}

/** A realtime client stand-in that keeps its handlers, for the hello. */
function fakeClient() {
  const on = new Map();
  return { state: 'online', on(evt, fn) { on.set(evt, [...(on.get(evt) || []), fn]); }, emit(evt, msg) { for (const fn of on.get(evt) || []) fn(msg); } };
}

describe('the group hall work is off by default (HALL_FEATURES, Austin 2026-12-08)', () => {
  it('the switch is off, and only Archimedes Acres\'s hall street is open', () => {
    setHallFeatures(hallFeaturesFromPage({ location: { search: '' } }));
    assert.equal(hallFeatures(), false);
    assert.deepEqual([...OPEN_HALL_STREETS], ['692']);
    assert.equal(hallStreetOpen('697'), false, 'Doon Way stays closed');
  });

  it('solo QA turns it on (the hall demo, a hall QA route, &halls=1); a streetdemo, &halls=0 and the online page never do', () => {
    const page = (search, extra = {}) => hallFeaturesFromPage({ location: { search }, ...extra });
    assert.equal(page(''), false);
    assert.equal(page('?autostart=1&halls=1'), true);
    for (const p of ['halldemo=built', 'halldemo=mansion&hallrole=outsider', 'hallleveldemo=1', 'hallsocialdemo=room', 'hallbooksdemo=bookcase', 'machineroomdemo=fuelmaker']) assert.equal(page(`?${p}`), true, p);
    assert.equal(page(`?streetdemo=${HALL_692}`), false);
    assert.equal(page(`?streetdemo=${HALL_697}`), false);
    assert.equal(page('?streetdemo=GHALLROOM00692'), false);
    assert.equal(page('?halls=0&halldemo=built'), false);
    assert.equal(page('?halls=1', { GRODDLE_MODE: 'multiplayer' }), false, 'never from the online page');
    assert.equal(page('?halldemo=built', { GRODDLE_MODE: 'multiplayer' }), false, 'nor a hall demo online');
  });

  it('online, only a hello saying halls true turns it on (the server\'s GRODDLE_HALL_FEATURES=1, for groddle.localhost)', () => {
    const client = readFileSync(join(root, 'public/js/realtime-client.js'), 'utf8');
    assert.match(client, /halls: msg\.halls === true/);
    resetGroupHallStreet();
    const c = fakeClient();
    const engine = { ...member(), query: (hook, ...a) => (hook === 'realtimeClient' ? c : member().query(hook, ...a)), setData() {} };
    try {
      setHallFeatures(false);
      groupHallStreetFeature.onTick(16, 0, engine);
      c.emit('hello', { id: 7 });
      assert.equal(hallFeatures(), false, 'a server that says nothing leaves it off');
      c.emit('hello', { id: 7, halls: false });
      assert.equal(hallFeatures(), false);
      c.emit('hello', { id: 7, halls: true });
      assert.equal(hallFeatures(), true, 'the local switch');
      assert.equal(hallStreetOpen('697'), true);
      c.emit('hello', { id: 7, halls: false });
      assert.equal(hallFeatures(), false, 'off again with the server');
    } finally {
      setHallFeatures(false);
      resetGroupHallStreet();
    }
  });

  it('release notes, What\'s new and the restoration history leave the work out', () => {
    const held = JSON.parse(readFileSync(join(root, 'tools/release/held-back.json'), 'utf8')).features.find((f) => f.id === 'group-halls-1203');
    assert.ok(held.subjects.length >= 30);
    for (const subject of held.subjects) assert.equal(forNotes({ subject }), false, subject);
    assert.equal(forNotes({ subject: '📦 NEW: Group chats on the website\'s /chat/, for each group\'s members' }), true, 'the /chat/ group chats still ship');
    const history = JSON.parse(readFileSync(join(root, 'public/restoration/history.json'), 'utf8'));
    const texts = new Set(history.changes.map((c) => c.text));
    for (const subject of held.subjects) assert.equal(texts.has(subject.replace(/^\S+ (NEW|IMPROVE|FIX): /u, '')), false, `history.json lists: ${subject}`);
    const recent = new Set(JSON.parse(readFileSync(join(root, 'public/restoration/data.json'), 'utf8')).git.recent.map((c) => c.text));
    for (const subject of held.subjects) assert.equal(recent.has(subject.replace(/^\S+ (NEW|IMPROVE|FIX): /u, '')), false, `the restoration page's recent changes list: ${subject}`);
  });

  it('every hall commit on this branch is held back (game, server, site)', () => {
    const held = new Set(JSON.parse(readFileSync(join(root, 'tools/release/held-back.json'), 'utf8')).features.find((f) => f.id === 'group-halls-1203').subjects);
    const ours = (dir) => {
      const r = spawnSync('git', ['-C', dir, 'log', '--format=%s', 'main..HEAD'], { encoding: 'utf8' });
      return r.status === 0 ? r.stdout.split('\n').filter((s) => /^(📦 NEW|👌 IMPROVE|🐛 FIX):/u.test(s) && /hall/i.test(s)) : [];
    };
    for (const dir of [root, ...(HAS_SERVER ? [SERVER_DIR] : []), ...(HAS_SITE ? [SITE_DIR] : [])]) {
      for (const subject of ours(dir)) assert.ok(held.has(subject), `${dir}: ${subject} is not in tools/release/held-back.json`);
    }
  });
});

describe('with the hall work off, the halls are as live v0.90.0 had them', () => {
  before(() => setHallFeatures(false));
  after(() => setHallFeatures(false));

  it('only Archimedes Acres\'s hall street is open', () => {
    assert.equal(hallFeatures(), false);
    assert.deepEqual([...OPEN_HALL_STREETS], ['692']);
    assert.equal(hallStreetOpen('692'), true);
    assert.equal(hallStreetOpen('697'), false, 'Doon Way stays closed');
  });

  it('the hall street: the hut\'s door shut, never built up, the room and Doon Way refused', () => {
    const street = { tsid: HALL_692, doors: [{ id: 'door_group_hall_room', connect: { street: 'GHALLROOM00692' } }, { id: 'other' }], layers: [], platforms: [] };
    groupHallStreetFeature.prepareStreet(street, member());
    assert.deepEqual(street.doors.map((d) => d.id), ['other'], 'no door into the machine room');
    assert.equal(street.hallBuilding, undefined, 'the hut stays');
    assert.equal(hallLevelOf(member(), '692'), 0, 'whatever the group built');
    assert.equal(groupHallStreetFeature.travelGate(HALL_692, member()), null, 'Archimedes Acres\'s street lets its members in');
    assert.equal(groupHallStreetFeature.travelGate('GHALLROOM00692', member())?.ok, false, 'the machine room is shut');
    assert.equal(groupHallStreetFeature.travelGate(HALL_697, member())?.ok, false, 'Doon Way\'s street is closed');
  });

  it('no upgrade projects on the board', () => {
    const catalog = json('assets/content/street-jobs.json');
    mergeHalls(catalog);
    assert.deepEqual(Object.keys(catalog.jobs).filter((id) => /^hall\d+-/.test(id)), []);
  });

  it('the hall room, Go to my hall, the Officer controls, the open house, Books, the Bookcase and the charter wall have no hooks', () => {
    const social = FEATURES.find((f) => f.id === 'group-hall-social');
    const books = FEATURES.find((f) => f.id === 'hall-books');
    assert.ok(social && books, 'both are registered');
    for (const f of [social, books]) {
      for (const hook of ['verbsFor', 'packVerbs', 'onStreetEnter', 'prepareStreet', 'placementGroups', 'onTick', 'save', 'restore']) assert.equal(typeof f[hook], 'undefined', `${f.id} ${hook}`);
    }
    const host = createFeatureHost(FEATURES);
    const engine = member(HALL_692);
    assert.equal(host.query('hallPlaces', engine) ?? null, null, 'no Home window entry');
    assert.equal(host.query('hallGo', engine) ?? null, null);
    assert.equal(host.query('groupPersonExtras', { group: { id: 7 }, person: { id: 2 }, me: 1 }, engine) ?? null, null, 'no Officer controls');
    assert.equal(host.query('hallOpenHouse', '692') ?? null, null, 'no open house');
    assert.equal(typeof books.runPackVerb, 'undefined', 'no Bind into a Book');
  });

  it('/hall is an unknown command, and the command list leaves it out', () => {
    assert.equal(slashPlan('/hall', {}), null);
    assert.ok(COMMAND_HELP.some(([c]) => c === '/hall'), 'kept for when it is released');
    assert.equal(commandHelp().some(([c]) => c === '/hall'), false);
    assert.equal(commandHelpLines().some((l) => l.startsWith('/hall')), false);
  });

  it('a solo streetdemo to Doon Way\'s hall street or a hall\'s room is refused while it is off', () => {
    for (const tsid of [HALL_697, 'GHALLROOM00692', 'GHALLROOM00697']) assert.equal(hallHeldStreet(tsid), true, tsid);
    assert.equal(hallHeldStreet(HALL_692), false, 'Archimedes Acres\'s hall street stays a QA route');
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /const streetDemoRefused = Boolean\(streetDemoAsked && hallHeldStreet\(streetDemoAsked\)\);/);
    assert.match(game, /: streetDemoRefused \? null : streetDemoAsked;/);
    setHallFeatures(true);
    try {
      assert.equal(hallHeldStreet(HALL_697), false, 'on, it lets them through');
    } finally {
      setHallFeatures(false);
    }
  });

  it('the encyclopedia has no page for a hall\'s room (Austin 2026-12-07: hall rooms stay out of it)', () => {
    const pages = readdirSync(join(root, 'public/encyclopedia/streets'));
    assert.deepEqual(pages.filter((d) => /ghallroom|hallclub|ga947slpdpb22if/i.test(d)), []);
    assert.doesNotMatch(readFileSync(join(root, 'public/encyclopedia/streets/a-group-hall/index.html'), 'utf8'), /Community Machine Room/, 'Archimedes Acres\'s hall street lists no door into its room');
  });
});

/** Live v0.90.0 (the release before the hall work): what Archimedes Acres's hall street showed then. */
const LIVE_090 = '673e055a6c3';
const HAS_LIVE_090 = spawnSync('git', ['-C', root, 'cat-file', '-e', `${LIVE_090}^{commit}`]).status === 0;

/** The documented solo QA route onto Archimedes Acres's hall street (features/group-hall-street-feature.js). */
const HALL_692_ROUTE = `?autostart=1&questoffer=off&streetdemo=${HALL_692}&streetx=2600&streety=745`;

/** A solo page on `search` standing on `tsid`, for the feature host's street hooks. */
function soloPage(search, tsid) {
  const q = new URLSearchParams(search);
  return { mode: 'solo', streetTsid: tsid, started: false, param: (k) => q.get(k), query: () => undefined, setData() {}, streetExists: () => true };
}

/**
 * What a street is drawn and interacted with (the feature host's street hooks, as game.js runs them on
 * a load): its ground, ladders, doors, signposts, boxes and every layer's decos after prepareStreet,
 * the ecology it spawns and the planner groups the features ask for. A feature that throws on the
 * bare test engine counts as its throw, on both sides alike.
 */
function streetAsDrawn(features, street, engine) {
  const tried = (fn) => {
    try {
      return fn();
    } catch (err) {
      return `throws: ${err.message}`;
    }
  };
  for (const f of features) if (typeof f.prepareStreet === 'function') tried(() => f.prepareStreet(street, engine));
  const ecology = features.map((f) => (typeof f.ecologyOverride === 'function' ? tried(() => f.ecologyOverride(street, engine)) : null)).find((x) => x != null) ?? null;
  const groups = features.flatMap((f) => {
    if (typeof f.placementGroups !== 'function') return [];
    const rows = tried(() => f.placementGroups({}, street, engine));
    return Array.isArray(rows) ? rows.map((g) => `${f.id}:${g?.key}:${g?.count}`) : typeof rows === 'string' ? [`${f.id}:${rows}`] : [];
  });
  const pick = (k) => JSON.stringify(street[k] ?? null);
  return {
    label: street.label,
    ground: ['platforms', 'ladders', 'walls', 'barriers', 'boxes', 'eventBoxes'].map(pick),
    doors: street.doors || [],
    signposts: pick('signposts'),
    decos: (street.layers || []).map((l) => `${l.name}: ${JSON.stringify(l.decos || [])}`),
    ecology: ecology && { counts: ecology.counts, quoins: ecology.quoins },
    groups,
  };
}

describe('Archimedes Acres\'s hall street with the switch off is live v0.90.0\'s', { skip: !HAS_LIVE_090 && `no ${LIVE_090} in this clone` }, () => {
  it('its doors, decos, ground, ecology and planned objects match v0.90.0, and the hut has nothing to click', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hall-off-090-'));
    try {
      const run = spawnSync('sh', ['-c', `git -C "$1" archive ${LIVE_090} public/js public/assets/content public/assets/streets/${HALL_692}.json public/content.js | tar -x -C "$2"`, 'sh', root, dir], { encoding: 'utf8' });
      assert.equal(run.status, 0, run.stderr);
      const old = await import(pathToFileURL(join(dir, 'public/js/features/index.js')).href);
      const street090 = JSON.parse(readFileSync(join(dir, 'public/assets/streets', `${HALL_692}.json`), 'utf8'));
      const street = () => json(`assets/streets/${HALL_692}.json`);
      for (const search of ['?autostart=1', HALL_692_ROUTE, '?autostart=1&halls=0', `${HALL_692_ROUTE}&halls=0`]) {
        // The page's own switch, as js/group-hall-lot.js reads it at boot.
        setHallFeatures(hallFeaturesFromPage({ location: { search } }));
        try {
          const expected = streetAsDrawn(old.FEATURES, structuredClone(street090), soloPage(search, HALL_692));
          const now = streetAsDrawn(FEATURES, street(), soloPage(search, HALL_692));
          assert.deepEqual(now.doors, expected.doors, `${search}: the doors (v0.90.0 had none)`);
          assert.deepEqual(now.decos, expected.decos, `${search}: every layer's decos`);
          assert.deepEqual(now.ground, expected.ground, `${search}: the ground, ladders and boxes`);
          assert.deepEqual(now.signposts, expected.signposts, `${search}: the signposts`);
          assert.equal(now.label, expected.label, search);
          assert.deepEqual(now.ecology, expected.ecology, `${search}: what grows and lives there`);
          assert.deepEqual(now.groups, expected.groups, `${search}: the objects the features place`);
          assert.equal(hallFeatures(), false, `${search}: the hall work stays off`);
          // The hut: no door, box or signpost to click inside it.
          const hut = street090.layers.find((l) => l.name === 'middleground').decos.find((d) => d.id === 'deco_group_hall_hut');
          assert.ok(hut, 'v0.90.0 drew the hut');
          const prepared = street();
          for (const f of FEATURES) if (typeof f.prepareStreet === 'function') try { f.prepareStreet(prepared, soloPage(search, HALL_692)); } catch { /* as above */ }
          const sx = prepared.bounds ? -prepared.bounds.l : 0;
          const inHut = (x) => Math.abs(x - (hut.x + sx)) < hut.w / 2;
          assert.deepEqual([...(prepared.doors || []), ...(prepared.boxes || [])].filter((d) => inHut(d.x)).map((d) => d.id), [], `${search}: nothing to click on the hut`);
          const doors = FEATURES.find((f) => f.id === 'doors');
          assert.deepEqual((prepared.doors || []).flatMap((door) => doors.verbsFor({ door, featureId: 'doors' }, soloPage(search, HALL_692))), [], `${search}: the hut has no verbs`);
        } finally {
          setHallFeatures(false);
        }
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the realtime server\'s and the site\'s switches', () => {
  it('the server: hallFeatures off unless GRODDLE_HALL_FEATURES=1, and its hello says so', { skip: !HAS_SERVER && 'no server repo' }, () => {
    const src = readFileSync(join(SERVER_DIR, 'hall_features.go'), 'utf8');
    assert.match(src, /var hallFeatures = os\.Getenv\("GRODDLE_HALL_FEATURES"\) == "1"/);
    assert.match(readFileSync(join(SERVER_DIR, 'hub.go'), 'utf8'), /"halls": hallFeatures/);
  });

  it('the site: off by default, every hall route refusing with a 404; GRODDLE_HALL_FEATURES defined true opens them', { skip: (!HAS_SITE && 'no site repo') || (!HAS_PHP && 'no php') }, () => {
    for (const [file, only] of [['src/HallSocial.php', null], ['src/HallLibrary.php', null], ['src/Groups.php', 'setMember']]) {
      const src = readFileSync(join(SITE_DIR, file), 'utf8');
      const routes = [...src.matchAll(/#\[Route[^\n]*\]\n\s*public function (\w+)\([^)]*\): Response\n\s*\{\n\s*(\S[^\n]*)/g)].filter((m) => !only || m[1] === only);
      assert.ok(routes.length > 0, file);
      for (const m of routes) assert.equal(m[2], 'HallFeatures::guard();', `${file} ${m[1]}`);
    }
    // Austin 2026-12-08: off unless wp-config defines GRODDLE_HALL_FEATURES true (groddle.localhost, for online testing).
    const guard = (define) => spawnSync(PHP, ['-r', `${define} require '${join(SITE_DIR, 'src/HallFeatures.php')}';
      spl_autoload_register(function ($c) { if ($c === 'Minn\\\\RestError') { eval('namespace Minn; class RestError extends \\\\Exception { public function __construct(public string $errorCode, string $m, public int $status) { parent::__construct($m); } }'); } });
      try { Groddle\\Minn\\HallFeatures::guard(); echo 'open'; } catch (Minn\\RestError $e) { echo $e->status, ' ', $e->errorCode; }
      echo Groddle\\Minn\\HallFeatures::on() ? ' on' : ' off';`], { encoding: 'utf8' });
    for (const define of ['', "define('GRODDLE_HALL_FEATURES', false);", "define('GRODDLE_HALL_FEATURES', 1);"]) {
      const off = guard(define);
      assert.equal(off.stdout.trim(), '404 rest_no_route off', `${define} ${off.stderr}`);
    }
    const on = guard("define('GRODDLE_HALL_FEATURES', true);");
    assert.equal(on.stdout.trim(), 'open on', on.stderr);
  });
});
