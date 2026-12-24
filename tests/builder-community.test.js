/**
 * COMMUNITY MAPS phase A (research/coverage/community-maps-plan-2026-11-29.md 2.4, 2.5): the
 * validator's community profile (js/builder/validate.js, profile: 'community') and the player
 * limits (js/builder/limits.js), with the site's twin (groddle-afternoon-site src/BuilderOps.php
 * PLAYER_LIMITS) held equal.
 *
 * One fixture per rule, as tests/builder-validate.test.js does for the admin rules: Mossy Hollow
 * made a player's map (no way in from Hechey Track, no arm out, the reserved hub 899) validates
 * clean in the community profile, and one change to it makes each rule fire.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateZone, RULES, COMMUNITY_RULES, COMMUNITY_LIMITS, LIMITS, communitySeverity } from '../public/js/builder/validate.js?v=87a29722';
import { PLAYER_LIMITS, PLAYER_HUB_ID } from '../public/js/builder/limits.js?v=05ead113';
import { hasBadWord } from '../public/js/word-filter.js?v=bbb92ee0';
import { loadValidatorContext } from '../tools/builder/validator-context.mjs';
import { communityMapZone } from './fixtures/builder/community-map.mjs';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const ctx = loadValidatorContext({ publish: true, zones: false });
const community = { ...ctx, profile: 'community' };

/** Mossy Hollow as a player's map: its own two streets only. */
const base = communityMapZone();
const lane = (z) => z.streets[0].street;
const end = (z) => z.streets[1].street;
/** A word the filter catches, from the shared vectors (so no word is written here). */
const RUDE = JSON.parse(read('tests/fixtures/word-filter-vectors.json')).vectors.find((v) => v.in !== v.out && /^[a-z]+$/i.test(v.in)).in;
const toHechey = { tsid: 'GLI2V0UN7RD1T2J', label: 'Hechey Track', hub_id: '56', arrive: { x: 2026, y: 894 } };

function fire(rule, change = () => {}, extra = community) {
  const zone = structuredClone(base);
  change(zone);
  return validateZone(zone, extra).findings.filter((f) => f.rule === rule);
}

describe('the player limits (js/builder/limits.js, plan 2.4)', () => {
  it('are the plan\'s table, smaller than the admin limits', () => {
    assert.deepEqual({ ...PLAYER_LIMITS }, {
      streets: 8, boundsW: 6000, boundsH: 3000, layers: 12, decos: 800, forkDecos: 1500, forkW: 8000, forkH: 6000, forkLayers: 24, forkPlatforms: 600, platforms: 200, connects: 4,
      zoneBytes: 512 * 1024, opsPerBatch: 200, writesPerMinute: 20, emitters: 10, particles: 150, creatures: 60, gadgets: 16, rumble: 8,
      populationPerClass: 12, population: 40, quoins: 30, textureMB: 160, artPieces: 160, artMB: 32, thumbW: 640, thumbH: 272, thumbBytes: 150 * 1024,
    });
    for (const [k, p] of [['streets', 'streets'], ['width', 'boundsW'], ['height', 'boundsH'], ['layers', 'layers'], ['decos', 'decos'], ['platforms', 'platforms'], ['connects', 'connects'], ['zoneBytes', 'zoneBytes'], ['emitters', 'emitters'], ['particles', 'particles'], ['creatures', 'creatures'], ['gadgets', 'gadgets']]) {
      assert.ok(COMMUNITY_LIMITS[k] <= LIMITS[k], k);
      assert.equal(COMMUNITY_LIMITS[k], PLAYER_LIMITS[p], k);
    }
    assert.equal(COMMUNITY_LIMITS.textureError, 160 * 1024 * 1024);
    assert.ok(Object.isFrozen(PLAYER_LIMITS));
  });

  it('equal the site\'s BuilderOps::PLAYER_LIMITS (php), key for key and in the same order (phase A+: artPieces, artMB)', { skip: skipWithoutSite || (!HAS_PHP && 'no php') }, (t) => {
    const ops = join(SITE_DIR, 'src/BuilderOps.php');
    if (!existsSync(ops) || !/PLAYER_LIMITS\s*=/.test(readFileSync(ops, 'utf8'))) {
      t.skip(`the site at ${SITE_DIR} has no BuilderOps::PLAYER_LIMITS yet (lane mapsa-site adds it)`);
      return;
    }
    const php = `require ${JSON.stringify(ops)}; echo json_encode(\\Groddle\\Minn\\BuilderOps::PLAYER_LIMITS);`;
    const site = JSON.parse(execFileSync(PHP, ['-r', php]).toString());
    assert.deepEqual(site, { ...PLAYER_LIMITS });
    assert.deepEqual(Object.keys(site), Object.keys(PLAYER_LIMITS));
    assert.equal(JSON.stringify(site), JSON.stringify(PLAYER_LIMITS));
  });
});

describe('the validator\'s community profile (plan 2.5): one fixture per rule', () => {
  it('Mossy Hollow as a player\'s map validates clean in the community profile', () => {
    const r = validateZone(structuredClone(base), community);
    assert.deepEqual(r.findings.filter((f) => f.severity !== 'info').map((f) => `${f.rule} ${f.message}`), []);
    assert.equal(r.ok, true);
  });

  it('runs its own rules only in the community profile', () => {
    for (const rule of COMMUNITY_RULES) assert.ok(RULES[rule], rule);
    const zone = structuredClone(base);
    lane(zone).signposts.push({ id: 'signpost_9', x: -1350, y: -60, w: 100, h: 200, connects: [toHechey] });
    lane(zone).label = `Mossy ${RUDE}`;
    zone.assets.gz_moss = { origin: 'new', licence: 'CC0-1.0' };
    const admin = validateZone(zone, ctx).findings.map((f) => f.rule);
    for (const rule of COMMUNITY_RULES) assert.ok(!admin.includes(rule), `${rule} in the admin profile`);
  });

  const cases = [
    // NAV-007: an arm, a door and an edit out of the map.
    ['NAV-007', (z) => { lane(z).signposts.push({ id: 'signpost_9', x: -1350, y: -60, w: 100, h: 200, connects: [toHechey] }); }, 'lane/signpost_9/0'],
    ['NAV-007', (z) => { end(z).doors = [{ id: 'door_1', x: 1500, y: 600, w: 80, h: 200, sprite: 'bush_3', hidden: false, is_locked: false, key_id: 0, requires_level: 0, connect: { tsid: 'GLI2V0UN7RD1T2J', label: 'Hechey Track' } }]; }, 'end/door_1'],
    ['NAV-007', (z) => { z.edits = [{ tsid: 'GLI2V0UN7RD1T2J', op: 'add-connect', signpost: 'signpost_3', connect: { tsid: 'GZ0000000000001', label: 'Mossy Lane', hub_id: PLAYER_HUB_ID, arrive: { x: 150, y: 940 } } }]; }, 'edit/0'],
    // AST-008: new art, and a sprite not in the library.
    ['AST-008', (z) => { lane(z).layers[1].decos[0].sprite = 'gz_moss'; z.assets.gz_moss = { origin: 'new', licence: 'CC0-1.0', sha256: 'a'.repeat(64) }; }, 'asset:gz_moss'],
    ['AST-008', (z) => { lane(z).layers[1].decos[0].sprite = 'no_such_sprite'; }, 'sprite:no_such_sprite'],
    // TXT-003: names, arms, the title and the hub are errors; a sign warns.
    ['TXT-003', (z) => { lane(z).label = `Mossy ${RUDE}`; }, 'lane/label'],
    ['TXT-003', (z) => { lane(z).signposts[0].connects[0].label = `Hollow ${RUDE}`; }, 'lane/signpost_1/0'],
    ['TXT-003', (z) => { z.title = `The ${RUDE} map`; }, 'title'],
    ['TXT-003', (z) => { z.hub.name = `The ${RUDE} map`; }, 'hub'],
  ];
  for (const [rule, change, at] of cases) {
    it(`${rule} (${RULES[rule][1]}) fires at ${at}`, () => {
      assert.deepEqual(fire(rule).map((f) => f.message), [], 'clean');
      const found = fire(rule, change);
      const f = found.find((x) => x.at === at);
      assert.ok(f, `${rule} at ${at}: ${JSON.stringify(found.map((x) => x.at))}`);
      assert.equal(f.severity, 'error');
      assert.match(f.fingerprint, /^[0-9a-f]{16}$/);
      assert.ok(f.message && !/\u2014/.test(f.message) && !/glitch/i.test(f.message), f.message);
      assert.ok(!f.message.includes(RUDE) || rule === 'TXT-003', 'only TXT-003 quotes the words it caught');
    });
  }

  it('TXT-003 on a sign\'s words only warns (the site grawlixes signs on publish)', () => {
    const [f] = fire('TXT-003', (z) => { lane(z).layers[1].decos[0].signText = `Keep ${RUDE} out`; });
    assert.equal(f.severity, 'warn');
    assert.equal(hasBadWord(`Keep ${RUDE} out`), true);
  });

  it('TXT-001 still holds on a player\'s map, its title too; TXT-002 also checks the player\'s other maps', () => {
    assert.equal(fire('TXT-001', (z) => { z.title = 'Glitch Hollow'; })[0].at, 'title');
    assert.equal(fire('TXT-002', (z) => { lane(z).label = 'Hechey Track'; }).length, 1);
    const own = fire('TXT-002', () => {}, { ...community, ownLabels: new Set(['mossy lane']) });
    assert.equal(own.length, 1);
    assert.equal(own[0].data.own, true);
  });

  it('a copy of one of the game\'s streets keeps that street\'s name and size; anything else may not', () => {
    const copy = (z, tsid) => Object.assign(lane(z), { label: 'Hechey Track', source: `groddle-builder m1-aaaaaa (fork of ${tsid})` });
    assert.equal(fire('TXT-002', (z) => copy(z, 'GLI2V0UN7RD1T2J')).length, 0, 'its own name');
    assert.equal(fire('TXT-002', (z) => copy(z, 'GM413RQ6LRG9N')).length, 1, 'another street\'s name');
    assert.equal(fire('TXT-002', (z) => copy(z, 'GLI2V0UN7RD1T2J'), { ...community, profile: undefined }).length, 1, 'not in a zone for the world');
    const wide = (z) => { lane(z).bounds = { ...lane(z).bounds, l: -4000, r: 4000 }; };
    assert.equal(fire('PRF-001', wide).filter((f) => f.at.endsWith('/bounds')).length, 1);
    assert.equal(fire('PRF-001', (z) => { copy(z, 'GLI2V0UN7RD1T2J'); wide(z); }).filter((f) => f.at.endsWith('/bounds')).length, 0);
  });

  it('NAV-008: a ride\'s stops are the map\'s own streets, in order, within the round', () => {
    const t = base.streets.map((s) => s.street.tsid);
    const ride = (over = {}, stop = {}) => (z) => { z.hub.map = { streets: [], ...z.hub.map, rides: [{ id: 'boat', name: 'The Boat', kind: 'boat', round: 60, stops: [{ tsid: t[0], name: 'Here', x: 100, y: 100, from: 0, to: 10 }, { tsid: t[1], name: 'There', x: 300, y: 200, from: 30, to: 40, ...stop }], ...over }] }; };
    assert.deepEqual(fire('NAV-008', ride()).map((f) => f.message), []);
    assert.equal(fire('NAV-008', ride({}, { tsid: 'GZ0000000000000' })).length, 1);
    assert.equal(fire('NAV-008', ride({}, { from: 5 })).length, 1);
    assert.equal(fire('NAV-008', ride({ round: 35 })).length, 1);
    assert.equal(fire('TXT-003', ride({ name: `The ${RUDE} boat` })).length, 1);
  });

  it('NAV-004 is off: a player\'s map is not reached from the world (the admin publish gate still asks for it)', () => {
    assert.equal(fire('NAV-004').length, 0);
    assert.equal(fire('NAV-004', () => {}, ctx).length, 1);
  });

  it('PHY-005 only warns: the banner is always a way out', () => {
    const pit = (z) => {
      const s = end(z);
      s.platforms[0].x2 = 600;
      s.platforms.push({ id: 'plat_2', x1: 610, y1: -10, x2: 980, y2: -10, pc_perm: -1 });
      s.barriers = [{ id: 'wall_1', x: 610, y: -200, h: 190, pc_perm: null }];
    };
    assert.equal(fire('PHY-005', pit)[0].severity, 'warn');
    assert.equal(fire('PHY-005', pit, ctx)[0].severity, 'error');
    // PHY-003 and PHY-004 stay errors (a signpost you cannot reach is a broken map).
    assert.equal(communitySeverity({ rule: 'PHY-003', severity: 'error', data: {} }), 'error');
  });

  it('PRF-001 uses the player limits, and past one is an error', () => {
    const prf = (change, extra) => fire('PRF-001', change, extra);
    // Five arms on one post: fine for an administrator, past a player's four.
    const arms = (z) => { for (let i = 0; i < 4; i += 1) lane(z).signposts[0].connects.push({ ...lane(z).signposts[0].connects[0] }); };
    assert.equal(prf(arms, ctx).length, 0);
    assert.equal(prf(arms)[0].severity, 'error');
    // A street wider than 6000.
    const wide = prf((z) => { lane(z).bounds.r = lane(z).bounds.l + 6500; });
    assert.ok(wide.some((f) => f.at === 'lane/bounds' && f.severity === 'error'), JSON.stringify(wide.map((f) => f.at)));
    // Decos: 801 is too many, unless the street was forked from a shipped one.
    const many = (z) => { const l = lane(z).layers[1]; for (let i = 0; i < 801; i += 1) l.decos.push({ ...l.decos[0], id: `d_many_${i}` }); };
    assert.ok(prf(many).some((f) => f.at === 'lane/decos' && f.severity === 'error'));
    // The draft's basedOn names the forked street (site BuilderOps::check's forkTsid): only that one keeps 1500.
    const basedOn = (street) => ({ ...community, basedOn: { tsid: 'GLI2V0UN7RD1T2J', name: 'Hechey Track', street } });
    assert.ok(!prf(many, basedOn('GZ0000000000001')).some((f) => f.at === 'lane/decos' && !f.data.warn));
    assert.ok(prf(many, basedOn('GZ0000000000002')).some((f) => f.at === 'lane/decos' && f.severity === 'error'));
    // Population: 13 of a class, more than 40 in all, more than 30 quoins.
    const pop = prf((z) => { z.streets[0].population = { counts: { npc_piggy: 13, npc_chicken: 12, wood_tree: 12, rock_metal_1: 5 }, quoins: 31 }; });
    assert.deepEqual(pop.filter((f) => f.at.startsWith('lane/population')).map((f) => [f.at, f.severity]).sort(), [['lane/population', 'error'], ['lane/population/npc_piggy', 'error'], ['lane/population/quoins', 'error']]);
    // The rumble: at most 8 px.
    assert.equal(prf((z) => { lane(z).rumble = { every: [14, 30], duration: 1, strength: 10 }; }).find((f) => f.at === 'lane/rumble').severity, 'error');
    // A near-limit note stays a warning.
    assert.equal(communitySeverity({ rule: 'PRF-001', severity: 'warn', data: { warn: true } }), 'warn');
  });

  it('the editor\'s worker passes the profile and the player\'s other names through', () => {
    const worker = read('public/js/builder/validate-worker.js');
    assert.match(worker, /profile = null, ownLabels = null, basedOn = null, owner = 0, artUsage = null \} = e\.data/);
    assert.match(worker, /\.\.\.\(owner \? \{ owner \} : \{\}\), \.\.\.\(artUsage \? \{ artUsage \} : \{\}\)/);
    assert.match(worker, /\.\.\.\(profile \? \{ profile \} : \{\}\)/);
  });
});
