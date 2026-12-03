/**
 * The group hall work held back (Austin 2026-12-02: it does not go live in v0.91.0; more feedback on
 * the Ideas board first): the game's switch (public/js/group-hall-lot.js HALL_FEATURES), the
 * realtime server's (hall_features.go) and the site's (src/HallFeatures.php) are off by default,
 * and off every way in is gone: Doon Way's hall street is closed, the hut's door and the hall rooms
 * shut, no upgrade projects, no Go to my hall in the Home window, no /hall, no Officer controls, no
 * Bind into a Book, no Bookcase or charter wall, the site's routes answer 404, and the release notes
 * and the restoration history leave the work out. Solo QA (&halls=1, a hall demo route) turns it on;
 * the online page never does.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

import { OPEN_HALL_STREETS, hallFeatures, hallFeaturesFromPage, hallHeldStreet, hallStreetOpen } from '../public/js/group-hall-lot.js?v=1edeff77';
import { FEATURES } from '../public/js/features/index.js?v=5c47c49f';
import { createFeatureHost } from '../public/js/feature-host.js?v=b695918d';
import { groupHallStreetFeature, hallLevelOf } from '../public/js/features/group-hall-street-feature.js?v=47c9bd85';
import { COMMAND_HELP, commandHelp, commandHelpLines, slashPlan } from '../public/js/slash-commands.js?v=562035ce';
import { mergeHalls } from '../public/js/street-jobs-mp.js?v=3201a230';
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

describe('the group hall work is off by default (HALL_FEATURES)', () => {
  it('the switch is off, and only Archimedes Acres\'s hall street is open', () => {
    assert.equal(hallFeatures(), false);
    assert.deepEqual([...OPEN_HALL_STREETS], ['692']);
    assert.equal(hallStreetOpen('692'), true);
    assert.equal(hallStreetOpen('697'), false, 'Doon Way stays closed');
  });

  it('solo QA turns it on; the online page and &halls=0 never do', () => {
    const page = (search, extra = {}) => hallFeaturesFromPage({ location: { search }, ...extra });
    assert.equal(page(''), false);
    assert.equal(page('?autostart=1&halls=1'), true);
    for (const p of ['hallleveldemo=1', 'hallsocialdemo=room', 'hallbooksdemo=bookcase', 'machineroomdemo=fuelmaker']) assert.equal(page(`?${p}`), true, p);
    assert.equal(page(`?streetdemo=${HALL_692}`), true);
    assert.equal(page('?streetdemo=GHALLROOM00692'), true);
    assert.equal(page('?streetdemo=GLI32N0F1UD114O'), false, 'a lot street is no hall');
    assert.equal(page('?halls=0&hallsocialdemo=room'), false);
    assert.equal(page('?halls=1', { GRODDLE_MODE: 'multiplayer' }), false, 'never online');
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

  it('the encyclopedia has no page for Doon Way\'s hall street or a hall\'s room', () => {
    assert.equal(hallHeldStreet(HALL_697), true);
    assert.equal(hallHeldStreet('GHALLROOM00692'), true);
    assert.equal(hallHeldStreet(HALL_692), false);
    const pages = readdirSync(join(root, 'public/encyclopedia/streets'));
    assert.deepEqual(pages.filter((d) => /ghallroom|ga947slpdpb22if/i.test(d)), []);
    assert.doesNotMatch(readFileSync(join(root, 'public/encyclopedia/streets/a-group-hall/index.html'), 'utf8'), /Community Machine Room/, 'Archimedes Acres\'s hall street lists no door into its room');
  });

  it('release notes, What\'s new and the restoration history leave the work out', () => {
    const held = JSON.parse(readFileSync(join(root, 'tools/release/held-back.json'), 'utf8')).features.find((f) => f.id === 'group-halls-1203');
    assert.ok(held.subjects.length >= 7);
    for (const subject of held.subjects) assert.equal(forNotes({ subject }), false, subject);
    assert.equal(forNotes({ subject: '📦 NEW: Group chats on the website\'s /chat/, for each group\'s members' }), true, 'the /chat/ group chats still ship');
    const history = JSON.parse(readFileSync(join(root, 'public/restoration/history.json'), 'utf8'));
    const texts = new Set(history.changes.map((c) => c.text));
    for (const subject of held.subjects) assert.equal(texts.has(subject.replace(/^\S+ (NEW|IMPROVE|FIX): /u, '')), false, `history.json lists: ${subject}`);
    const recent = new Set(JSON.parse(readFileSync(join(root, 'public/restoration/data.json'), 'utf8')).git.recent.map((c) => c.text));
    for (const subject of held.subjects) assert.equal(recent.has(subject.replace(/^\S+ (NEW|IMPROVE|FIX): /u, '')), false, `the restoration page's recent changes list: ${subject}`);
  });
});

describe('the realtime server\'s and the site\'s switches are off too', () => {
  it('the server: hallFeatures off unless GRODDLE_HALL_FEATURES=1', { skip: !HAS_SERVER && 'no server repo' }, () => {
    const src = readFileSync(join(SERVER_DIR, 'hall_features.go'), 'utf8');
    assert.match(src, /var hallFeatures = os\.Getenv\("GRODDLE_HALL_FEATURES"\) == "1"/);
  });

  it('the site: every hall route refuses with a 404 while off', { skip: (!HAS_SITE && 'no site repo') || (!HAS_PHP && 'no php') }, () => {
    for (const [file, only] of [['src/HallSocial.php', null], ['src/HallLibrary.php', null], ['src/Groups.php', 'setMember']]) {
      const src = readFileSync(join(SITE_DIR, file), 'utf8');
      const routes = [...src.matchAll(/#\[Route[^\n]*\]\n\s*public function (\w+)\([^)]*\): Response\n\s*\{\n\s*(\S[^\n]*)/g)].filter((m) => !only || m[1] === only);
      assert.ok(routes.length > 0, file);
      for (const m of routes) assert.equal(m[2], 'HallFeatures::guard();', `${file} ${m[1]}`);
    }
    const run = spawnSync(PHP, ['-r', `require '${join(SITE_DIR, 'src/HallFeatures.php')}';
      spl_autoload_register(function ($c) { if ($c === 'Minn\\\\RestError') { eval('namespace Minn; class RestError extends \\\\Exception { public function __construct(public string $errorCode, string $m, public int $status) { parent::__construct($m); } }'); } });
      try { Groddle\\Minn\\HallFeatures::guard(); echo 'open'; } catch (Minn\\RestError $e) { echo $e->status, ' ', $e->errorCode; }
      echo Groddle\\Minn\\HallFeatures::on() ? ' on' : ' off';`], { encoding: 'utf8' });
    assert.equal(run.stdout.trim(), '404 rest_no_route off', run.stderr);
  });
});
