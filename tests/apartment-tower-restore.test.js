/**
 * Lane apttower (Austin 2026-12-12: "Make restoring the tower a street project"; ours, tools/inventions
 * apt-tower-restore). Gregarious Towers and Sabudana Drama Towers start as Glitch's 2012 ruin; each has a
 * street project (a street upgrade with one option) offered on its street and in its lobby, and once it is
 * built the street shows the 2011 tower (Tiny Speck's clean apartment_exterior, two apartment_topper_1 floors,
 * door_asset_apartment_exterior, the sign it always had), the lobby Louise Pasture Villa's 2011 hall, and the
 * Home window's picture the same. Online the realtime server's table carries both (tools/build-realtime-projects.mjs;
 * the server's own projects_apt_towers_test.go proves the shared state). Doors, connects, the lift and the
 * floor keep working both ways.
 * Dormant (Austin 2026-12-12, Glitchmas first): until a tower is started (online an admin's Start in the console,
 * told in its hello, solo APT_TOWER_PROJECTS_SOLO, QA &aptproject=) nothing of it reaches a player and the towers are
 * exactly as before the lane.
 * Run: node --test tests/apartment-tower-restore.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { after, before, describe, it } from 'node:test';
import {
  APT_RESTORE_OPTION,
  APT_RESTORED_MEMO_KEY,
  APT_TOWER_PROJECTS_SOLO,
  RESTORED_PIECES,
  TOWER_RESTORES,
  TOWER_RESTORE_CLASSES,
  TOWER_RESTORE_ONLINE_DELAY_SECONDS,
  TOWER_RESTORE_ONLINE_DIVISOR,
  applyTowerLobbyLook,
  applyTowerStreetLook,
  mergeTowerRestores,
  qaRestoredTowers,
  readRestoredMemo,
  restoreForLobby,
  restoreForStreet,
  restoredTowerPieces,
  writeRestoredMemo,
  onTowerProjects,
  setTowerProjects,
  towerProjectOn,
  towerProjectsFromPage,
  towerProjectsOn,
} from '../public/js/apartment-tower-restore.js?v=f0ef2589';
import {
  appliedUpgrade,
  jobStatus,
  normalizeStreetJobState,
  phaseBaseCost,
  phaseRequirements,
  settlePhase,
  streetJobs,
  upgradeFeatures,
  upgradeOption,
} from '../public/js/street-jobs.js?v=3b80f664';
import { towerLook } from '../public/js/apartment-tower-look.js?v=4c83c7d6';
import { TOWERS } from '../public/js/tower-floors.js?v=8126f02d';
import { applyWorld } from '../public/js/street-jobs-mp.js?v=afa4c4b8';
import { projectTable } from '../tools/build-realtime-projects.mjs';
import { obtainableItems } from '../tools/job-obtainable.mjs';
import { apartmentTowerRestoreFeature } from '../public/js/features/apartment-tower-restore-feature.js?v=45b48730';

const root = join(import.meta.dirname, '..');
const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const freshCatalog = () => read('public/assets/content/street-jobs.json');
const street = (tsid) => read(`public/assets/streets/${tsid}.json`);
const index = read('public/assets/streets/index.json');
const manifest = new Set(read('public/assets/decos/manifest.json'));
const mg = (s) => s.layers.find((l) => l.id === 'middleground');
const sprites = (s) => s.layers.flatMap((l) => (l.decos || []).map((d) => d.sprite));

const ALL = ['gregarious', 'sabudana'];

describe('switch control (Gregarious Towers open solo; Sabudana Drama dormant until switched on)', () => {
  it('opens Gregarious Towers solo while keeping Sabudana Drama dormant and online waiting for hello', () => {
    assert.deepEqual(APT_TOWER_PROJECTS_SOLO, ['gregarious']);
    assert.deepEqual(towerProjectsOn(), ['gregarious']);
    assert.deepEqual(towerProjectsFromPage({ location: { search: '' } }), ['gregarious']);
    assert.deepEqual(towerProjectsFromPage({ GRODDLE_MODE: 'multiplayer', location: { search: '?aptproject=all' } }), [], 'online waits for the hello');
    // QA preview, solo: &aptproject=
    assert.deepEqual(towerProjectsFromPage({ location: { search: '?aptproject=gregarious' } }), ['gregarious']);
    assert.deepEqual(towerProjectsFromPage({ location: { search: '?aptproject=all' } }), ALL);
  });

  it('leaves dormant towers out of the street projects catalog (no board, no "Project available", nothing featured)', () => {
    const plain = freshCatalog();
    const catalog = freshCatalog();
    // With all switched off (e.g. online before any tower is started), catalog is unchanged.
    assert.equal(mergeTowerRestores(catalog, []), false);
    assert.deepEqual(catalog, plain);
    for (const r of Object.values(TOWER_RESTORES)) {
      const state = normalizeStreetJobState({ initialized: true });
      assert.deepEqual(streetJobs(state, catalog, r.lobby, 1000), []);
      assert.ok(!streetJobs(state, catalog, r.street, 1000).some((row) => row.jobId === r.jobId));
    }
    // Solo default merges Gregarious Towers only, leaving Sabudana Drama dormant.
    assert.equal(mergeTowerRestores(catalog), true);
    assert.ok(catalog.jobs['apt-gregarious']);
    assert.equal(catalog.jobs['apt-sabudana'], undefined);
    // Switched on and off again (a hello that changes its mind): back to exactly the same.
    assert.equal(mergeTowerRestores(catalog, ALL), true);
    assert.ok(catalog.jobs['apt-gregarious']);
    assert.ok(catalog.jobs['apt-sabudana']);
    assert.equal(mergeTowerRestores(catalog, ['sabudana']), true);
    assert.equal(catalog.jobs['apt-gregarious'], undefined);
    assert.equal(mergeTowerRestores(catalog, []), true);
    assert.deepEqual(JSON.parse(JSON.stringify(catalog)), JSON.parse(JSON.stringify(plain)));
  });

  it('keeps both towers the ruin, the lobby and the Home window as before, whatever the world says', () => {
    setTowerProjects([]);
    const engine = { mode: 'multiplayer', param: () => null, query: (hook) => (hook === 'streetUpgradeOn' ? APT_RESTORE_OPTION : null), setData() {} };
    apartmentTowerRestoreFeature.init(engine);
    for (const r of Object.values(TOWER_RESTORES)) {
      for (const tsid of [r.street, r.lobby]) {
        const s = street(tsid);
        const plain = street(tsid);
        apartmentTowerRestoreFeature.prepareStreet(s, engine);
        assert.deepEqual(JSON.parse(JSON.stringify(s)), plain, `${tsid} as on main`);
      }
      assert.equal(apartmentTowerRestoreFeature.apartmentTowerRestored(r.tower), false);
    }
  });

  it('follows the switch: listeners hear each change once', () => {
    const heard = [];
    const off = onTowerProjects((list) => heard.push(list.join()));
    assert.equal(setTowerProjects(['gregarious', 'hauki']), true);
    assert.equal(towerProjectOn('gregarious'), true);
    assert.equal(towerProjectOn('sabudana'), false);
    assert.equal(setTowerProjects(['gregarious']), false);
    assert.equal(setTowerProjects([]), true);
    off();
    assert.deepEqual(heard, ['gregarious', '']);
  });

  it('the server learns its towers from the table, and the game hears the hello', () => {
    const t = projectTable(freshCatalog());
    for (const r of Object.values(TOWER_RESTORES)) {
      assert.equal(t.jobs[r.jobId].tower, r.tower);
      assert.equal(t.jobs[r.jobId].divisor, TOWER_RESTORE_ONLINE_DIVISOR);
      assert.deepEqual(t.jobs[r.jobId].phases.map((p) => p.delay), [0, TOWER_RESTORE_ONLINE_DELAY_SECONDS, TOWER_RESTORE_ONLINE_DELAY_SECONDS]);
    }
    const onlineCat = freshCatalog();
    mergeTowerRestores(onlineCat, ALL, { online: true });
    for (const r of Object.values(TOWER_RESTORES)) {
      const job = onlineCat.jobs[r.jobId];
      assert.equal(job.divisor, 10);
      assert.deepEqual(job.phases.map((p) => p.delaySeconds), [0, 28800, 28800]);
      const reqs = Object.fromEntries(phaseRequirements(normalizeStreetJobState({ initialized: true }), onlineCat, r.jobId, 0).map((q) => [q.id, q.need]));
      assert.equal(reqs.rat1, 60);
      assert.equal(reqs.rat2, 100);
      assert.equal(reqs.rat5, 6);
    }
    const src = (p) => readFileSync(join(root, p), 'utf8');
    assert.match(src('public/js/realtime-client.js'), /aptTowers: Array\.isArray\(msg\.aptTowers\)/);
    assert.match(src('public/js/features/apartment-tower-restore-feature.js'), /c\.on\('hello', follow\)/);
    assert.match(src('public/js/features/street-jobs-feature.js'), /onTowerProjects\(\(\) => \{\n  if \(catalog\) mergeTowerRestores\(catalog\);/);
  });
});

describe('the restoration projects (js/apartment-tower-restore.js)', () => {
  const catalog = freshCatalog();
  mergeTowerRestores(catalog, ALL);

  it('are the two apartment towers, by their streets, lobbies and doors', () => {
    assert.deepEqual(Object.keys(TOWER_RESTORES).sort(), ['gregarious', 'sabudana']);
    for (const r of Object.values(TOWER_RESTORES)) {
      const tower = TOWERS.find((t) => t.id === r.tower);
      assert.equal(tower.lobby, r.lobby, r.tower);
      assert.equal(index.streets[r.street].label, r.streetLabel);
      assert.equal(index.streets[r.street].hubName, r.hub);
      assert.equal(String(index.streets[r.street].hubId), r.hubId);
      // The street's door into the lobby is where the look says (world x the middle, y the foot).
      const s = street(r.street);
      const door = s.doors.find((d) => d.id === r.door.id);
      assert.equal(door.connect.street, r.lobby);
      assert.equal(door.x + s.bounds.l, r.door.x);
      assert.equal(door.y + s.bounds.t, r.door.y);
      assert.ok(street(r.lobby).doors.find((d) => d.id === r.lobbyDoor).connect.street === r.street);
      // The realtime server takes job ids of at most 16 characters (projects.go give / work).
      assert.ok(r.jobId.length <= 16, r.jobId);
      assert.equal(restoreForStreet(r.street.replace(/^G/, 'L')), r);
      assert.equal(restoreForLobby(r.lobby), r);
    }
  });

  it('are street upgrades of three phases, offered on the street and in the lobby, with one option', () => {
    for (const r of Object.values(TOWER_RESTORES)) {
      const job = catalog.jobs[r.jobId];
      assert.equal(job.kind, 'upgrade');
      assert.equal(job.street, r.street);
      assert.equal(job.title, `Restore ${r.label}`);
      assert.deepEqual(job.phases.map((p) => p.label), ['Clear Out the Tower', 'Mend the Walls', 'Hang the Doors and Windows']);
      assert.deepEqual(job.phases.map((p) => p.delaySeconds), [0, 600, 600]);
      assert.ok(catalog.byStreet[r.street].includes(r.jobId));
      assert.deepEqual(catalog.byStreet[r.lobby], [r.jobId]);
      const up = catalog.upgrades[r.street];
      assert.equal(up.options.length, 1);
      assert.equal(up.options[0].id, APT_RESTORE_OPTION);
      // The option is no archived upgrade: it adds no shrine, animals, rocks or flowers to the street's ecology.
      assert.deepEqual(upgradeFeatures(up.options[0]), { giantId: null, moreAnimals: false, piggies: false, rocks: false, flora: [] });
    }
    // Once per catalog; the source counts are untouched.
    assert.equal(mergeTowerRestores(catalog, ALL), false);
    assert.equal(catalog.counts.playableJobs, Object.keys(catalog.jobs).length - Object.keys(TOWER_RESTORES).length);
  });

  it('ask for Glitch items and tools a player can get, at Glitch base costs, sized like street upgrades', async () => {
    const { items, tools } = await obtainableItems();
    const source = freshCatalog();
    const baseCosts = new Map();
    for (const def of Object.values(source.classes)) for (const q of def.requirements) if (q.type === 'item') baseCosts.set(q.classId, q.baseCost);
    const upgrade = phaseBaseCost(source.classes.job_standard3_for_street_upgrades, 1);
    for (const [id, def] of Object.entries(TOWER_RESTORE_CLASSES)) {
      for (const q of def.requirements) {
        if (q.type === 'item') {
          assert.ok(items.has(q.classId), `${id} ${q.classId} can be had`);
          assert.equal(q.baseCost, baseCosts.get(q.classId), `${id} ${q.classId}: Glitch's base cost`);
        } else {
          assert.ok(q.classIds.some((t) => tools.has(t)), `${id} ${q.classIds} can be had`);
        }
        assert.doesNotMatch(q.desc, /—|Glitch/);
      }
      // Each phase about one street upgrade's worth (27,655): within a fifth.
      const total = phaseBaseCost(def, 1);
      assert.ok(Math.abs(total - upgrade) / upgrade < 0.2, `${id}: ${total} vs ${upgrade}`);
      assert.deepEqual(def.rewards, source.classes.job_standard3_for_street_upgrades.rewards);
    }
    for (const r of Object.values(TOWER_RESTORES)) {
      assert.doesNotMatch(`${catalog.jobs[r.jobId].desc} ${catalog.upgrades[r.street].options[0].desc}`, /—|Glitch/);
      assert.match(catalog.jobs[r.jobId].desc, /14 years/);
    }
  });

  it('run solo from the lobby board to the restored street (the save keeps it)', () => {
    const r = TOWER_RESTORES.gregarious;
    const state = normalizeStreetJobState({ initialized: true });
    const lobbyRows = streetJobs(state, catalog, r.lobby, 1000);
    assert.equal(lobbyRows.length, 1);
    assert.equal(lobbyRows[0].status, 'open');
    assert.equal(appliedUpgrade(state, catalog, r.street), null);
    let now = 1000;
    for (let i = 0; i < 3; i += 1) {
      const row = (state.jobs[r.jobId] ||= { phase: i, got: {}, mine: {}, startedAt: now });
      row.got = Object.fromEntries(phaseRequirements(state, catalog, r.jobId).map((q) => [q.id, q.need]));
      const out = settlePhase(state, catalog, r.jobId, now, () => 0.5);
      assert.equal(out.ok, true);
      if (i < 2) {
        assert.equal(jobStatus(state, catalog, r.jobId, now + 1000).status, 'delayed');
        now = out.readyAt + 1;
      } else {
        assert.equal(out.finalPhase, true);
        assert.equal(out.option.id, APT_RESTORE_OPTION);
      }
    }
    assert.equal(appliedUpgrade(state, catalog, r.street).id, APT_RESTORE_OPTION);
    // A save written and read back keeps it.
    const back = normalizeStreetJobState(JSON.parse(JSON.stringify(state)));
    assert.equal(appliedUpgrade(back, catalog, r.street).id, APT_RESTORE_OPTION);
    assert.equal(appliedUpgrade(back, catalog, TOWER_RESTORES.sabudana.street), null);
    // Finished, it offers nothing: no open row on the street or in the lobby, so no board and no "Project
    // available" (features/street-jobs-feature.js boardNeeded counts only rows not done or built).
    for (const tsid of [r.street, r.lobby]) {
      for (const row of streetJobs(back, catalog, tsid, now + 1)) if (row.jobId === r.jobId) assert.equal(row.status, 'done', tsid);
    }
    assert.deepEqual(streetJobs(back, catalog, r.lobby, now + 1).filter((row) => row.status !== 'done' && row.status !== 'built'), []);
  });

  it('finished online (the server\'s project_world), it offers nothing on the street or in the lobby either', () => {
    const r = TOWER_RESTORES.sabudana;
    const state = normalizeStreetJobState({ initialized: true });
    assert.equal(streetJobs(state, catalog, r.lobby, 1000)[0].status, 'open');
    applyWorld(state, catalog, { built: { [r.jobId]: { at: 5000, option: APT_RESTORE_OPTION } } });
    assert.equal(appliedUpgrade(state, catalog, r.street).id, APT_RESTORE_OPTION);
    assert.deepEqual(streetJobs(state, catalog, r.lobby, 6000).map((row) => row.status), ['done']);
    assert.ok(streetJobs(state, catalog, r.street, 6000).filter((row) => row.jobId === r.jobId).every((row) => row.status === 'done'));
  });

  it('go to the realtime server as shared street upgrades (tools/build-realtime-projects.mjs)', () => {
    const t = projectTable(freshCatalog());
    for (const r of Object.values(TOWER_RESTORES)) {
      const row = t.jobs[r.jobId];
      assert.equal(row.kind, 'upgrade');
      assert.deepEqual(row.offer, [r.street, r.lobby].sort());
      assert.deepEqual(row.options, [APT_RESTORE_OPTION]);
      assert.equal(row.divisor, TOWER_RESTORE_ONLINE_DIVISOR);
      assert.deepEqual(row.phases.map((p) => p.delay), [0, TOWER_RESTORE_ONLINE_DELAY_SECONDS, TOWER_RESTORE_ONLINE_DELAY_SECONDS]);
      assert.ok(!row.built, 'starts as the ruin');
      for (const p of row.phases) assert.ok(t.classes[`${p.c}/${TOWER_RESTORE_ONLINE_DIVISOR}`], p.c);
    }
    assert.equal(t.classes[`job_apt_tower_restore_1/${TOWER_RESTORE_ONLINE_DIVISOR}`].reqs.find((q) => q.id === 'rat2').need, 100);
  });
});

describe('the restored tower street', () => {
  for (const r of Object.values(TOWER_RESTORES)) {
    it(`${r.streetLabel}: the 2011 tower instead of the 2012-05-10 ruin, and back`, () => {
      const s = street(r.street);
      const before = mg(s).decos.map((d) => ({ ...d }));
      const doorBefore = { ...s.doors.find((d) => d.id === r.door.id) };
      assert.ok(before.some((d) => d.sprite === 'abandoned_apt_base_1'));
      assert.equal(applyTowerStreetLook(s, true), 'restored');
      const decos = mg(s).decos;
      assert.equal(decos.filter((d) => /^abandoned_apt_/.test(d.sprite)).length, 0, 'no rubble, boards or posters');
      assert.ok(decos.some((d) => d.sprite === 'sign_apartment_groddle'), 'the sign stands');
      const pieces = decos.filter((d) => String(d.id || '').startsWith('apttower_'));
      assert.deepEqual(pieces.map((d) => d.sprite), ['apartment_exterior', 'apartment_topper_1', 'apartment_topper_1']);
      // The arch round the door: the base 42 px right of the door, its foot 34 px under the door's.
      assert.equal(pieces[0].x - r.door.x, 42);
      assert.equal(pieces[0].y - r.door.y, 34);
      // Each floor one floor pitch (185 px) over the one below, in front of it.
      assert.equal(pieces[1].y - pieces[2].y, RESTORED_PIECES.topper.rise);
      assert.ok(pieces[2].z > pieces[1].z && pieces[1].z > pieces[0].z);
      // The street's other art is untouched.
      const others = (list) => list.filter((d) => !/^abandoned_apt_/.test(d.sprite) && !String(d.id || '').startsWith('apttower_'));
      assert.deepEqual(others(decos), others(before));
      const door = s.doors.find((d) => d.id === r.door.id);
      assert.equal(door.sprite, 'door_asset_apartment_exterior');
      assert.deepEqual({ ...door, sprite: 0, w: 0, h: 0 }, { ...doorBefore, sprite: 0, w: 0, h: 0 }, 'the door keeps its place and connect');
      // Again: the same (the cached street JSON is prepared at every entry).
      applyTowerStreetLook(s, true);
      assert.equal(mg(s).decos.length, decos.length);
      // And back to the ruin (an online street drawn before the world's word, then rebuilt).
      applyTowerStreetLook(s, false);
      assert.deepEqual(mg(s).decos.slice().sort((a, b) => a.z - b.z), before.slice().sort((a, b) => a.z - b.z));
      assert.deepEqual(s.doors.find((d) => d.id === r.door.id), doorBefore);
    });
  }

  it('the stack matches the 2011-07 render of Gregarious Grange (bands at -889, -712, -528, -347, -264, within 20 px)', () => {
    const [base, f1, f2] = restoredTowerPieces('gregarious');
    const top = base.y - base.h;
    // apartment_exterior's bands at 239.5 and 424.5 under its top and its lintel at 519; each floor's band 172 under its own top.
    const bands = [f2.y - f2.h + 172, f1.y - f1.h + 172, top + 239.5, top + 424.5, top + 519];
    [-889, -712, -528, -347, -264].forEach((y, i) => assert.ok(Math.abs(bands[i] - y) <= 20, `band ${i}: ${bands[i]} vs ${y}`));
  });

  it('draws Tiny Speck art the game ships (CC0, recovered from bldg_ext_apt.swf)', () => {
    for (const sprite of ['apartment_exterior', 'apartment_topper_1', 'door_asset_apartment_exterior', 'door_asset_apartment_hall_right', 'apartment_lobby', 'apartment_poster_discover_ix']) {
      assert.ok(manifest.has(sprite), sprite);
      assert.ok(existsSync(join(root, `public/assets/decos/groddle/${sprite}.webp`)), sprite);
    }
  });
});

describe('the restored lobby', () => {
  const RUIN = /brick|crack|crate|barrel|vase|draping|beam_wood|graffiti|poster_1|flyer|boulder|fern|flora|plank|fence|ladder|rug|shadow|light_pool|light_spot/;
  for (const r of Object.values(TOWER_RESTORES)) {
    it(`${r.label}: the villa's 2011 hall, its doors, lift and floor kept, and back`, () => {
      const s = street(r.lobby);
      const before = JSON.parse(JSON.stringify(s));
      assert.ok(sprites(s).some((x) => RUIN.test(x)), 'the ruin has its dressing');
      assert.equal(applyTowerLobbyLook(s, true), 'restored');
      assert.deepEqual(sprites(s).filter((x) => RUIN.test(x) && x !== 'apartment_poster_discover_ix'), [], 'no bricks, crates or vines');
      assert.ok(sprites(s).includes('apartment_lobby'));
      assert.ok(sprites(s).includes('apartment_poster_discover_ix'));
      assert.deepEqual(s.signposts, before.signposts, 'the lift');
      assert.deepEqual(s.doors.map((d) => d.connect), before.doors.map((d) => d.connect), 'the doors lead where they did');
      assert.equal(s.doors.find((d) => d.id === r.lobbyDoor).sprite, 'door_asset_apartment_hall_right');
      assert.deepEqual(s.barriers, before.barriers);
      // Only the tops of Gregarious Towers' props go (js/louise-pasture-villa.js LOUISE_VILLA_PROP_TOPS).
      assert.equal(before.platforms.length - s.platforms.length, r.propTops.length);
      assert.ok(s.platforms.some((p) => p.pc_perm === 1), 'the ceiling');
      applyTowerLobbyLook(s, true);
      assert.equal(s.layers.length, 2);
      applyTowerLobbyLook(s, false);
      assert.deepEqual(JSON.parse(JSON.stringify(s)), before);
    });
  }
});

describe('the Home window picture (js/apartment-tower-look.js)', () => {
  it('shows the restored tower once it is restored', () => {
    for (const id of Object.keys(TOWER_RESTORES)) {
      const ruin = towerLook(id).boxes.map((b) => b.file);
      const restored = towerLook(id, { restored: true }).boxes.map((b) => b.file);
      assert.ok(ruin.includes('abandoned_apt_base_1'));
      assert.deepEqual(restored, ['apartment_exterior', 'sign_apartment_groddle', 'apartment_topper_1', 'apartment_topper_1', 'door_asset_apartment_exterior']);
    }
    // A tower with no restoration keeps its one look.
    assert.deepEqual(towerLook('hauki', { restored: true }), towerLook('hauki'));
  });
});

describe('the feature (features/apartment-tower-restore-feature.js), switched on', () => {
  before(() => setTowerProjects(ALL));
  after(() => setTowerProjects([]));
  const engineFor = ({ upgrade = null, param = null, mode = 'solo' } = {}) => {
    const data = {};
    return {
      mode,
      param: (k) => (k === 'aptrestored' ? param : null),
      query: (hook) => (hook === 'streetUpgradeOn' ? upgrade : null),
      setData: (k, v) => { data[k] = v; },
      data,
    };
  };

  it('draws what the street-jobs feature says is built, on the street and in the lobby', () => {
    for (const [upgrade, want] of [[APT_RESTORE_OPTION, true], ['', false], [null, false]]) {
      const engine = engineFor({ upgrade });
      apartmentTowerRestoreFeature.init(engine);
      const s = street(TOWER_RESTORES.sabudana.street);
      apartmentTowerRestoreFeature.prepareStreet(s, engine);
      apartmentTowerRestoreFeature.onStreetEnter(s, engine);
      assert.equal(mg(s).decos.some((d) => d.sprite === 'apartment_exterior'), want, String(upgrade));
      assert.equal(engine.data.aptTower, `sabudana:${want ? 'restored' : 'ruin'}`);
      const lobby = street(TOWER_RESTORES.sabudana.lobby);
      apartmentTowerRestoreFeature.prepareStreet(lobby, engine);
      assert.equal(sprites(lobby).includes('apartment_poster_discover_ix'), want);
      assert.equal(apartmentTowerRestoreFeature.apartmentTowerRestored('sabudana'), want);
    }
    const other = street('GLI1BQA9PUH16A0');
    const n = mg(other).decos.length;
    apartmentTowerRestoreFeature.prepareStreet(other, engineFor({ upgrade: APT_RESTORE_OPTION }));
    assert.equal(mg(other).decos.length, n);
  });

  it('QA aptrestored shows a tower restored solo only, never online', () => {
    assert.deepEqual([...qaRestoredTowers('all')].sort(), ['gregarious', 'sabudana']);
    assert.deepEqual([...qaRestoredTowers('sabudana')], ['sabudana']);
    assert.equal(qaRestoredTowers(null), null);
    const solo = engineFor({ param: 'gregarious' });
    apartmentTowerRestoreFeature.init(solo);
    assert.equal(apartmentTowerRestoreFeature.apartmentTowerRestored('gregarious'), true);
    assert.equal(apartmentTowerRestoreFeature.apartmentTowerRestored('sabudana'), false);
    apartmentTowerRestoreFeature.init(engineFor({ param: 'all', mode: 'multiplayer' }));
    assert.equal(apartmentTowerRestoreFeature.apartmentTowerRestored('gregarious'), false);
  });

  it('is wired in: registered, the catalog merged on load, the street-jobs query and the Home window', () => {
    const src = (p) => readFileSync(join(root, p), 'utf8');
    assert.match(src('public/js/features/index.js'), /FEATURES\.push\(apartmentTowerRestoreFeature\)/);
    const jobs = src('public/js/features/street-jobs-feature.js');
    assert.match(jobs, /mergeTowerRestores\(catalog\);/);
    assert.match(jobs, /streetUpgradeOn\(tsid\) \{/);
    assert.match(src('public/game.js'), /towerThumb\(slot\.dataset\.picTower \|\| apartment\?\.tower, \{ w: 72, h: 52, restored: features\.query\('apartmentTowerRestored', slot\.dataset\.picTower \|\| apartment\?\.tower\) === true \}\)/);
    assert.match(src('public/js/features/home-street-mp-feature.js'), /restored: engine\.query\?\.\('apartmentTowerRestored', apt\.tower\) === true/);
    const inv = read('tools/inventions/inventions.json').entries.find((e) => e.id === 'apt-tower-restore');
    assert.equal(inv.ruling, 'Austin 2026-12-12: make restoring the tower a street project');
  });

  it('draws the restored tower on frame 1 without flashing ruin (late realtimeClient bind + boot memo + project_world merge)', () => {
    setTowerProjects([]);
    let client = null;
    const listeners = {};
    const makeClient = (aptTowers) => ({
      me: { aptTowers },
      on(ev, fn) { (listeners[ev] ||= []).push(fn); },
    });
    const data = {};
    const entered = [];
    const engine = {
      mode: 'multiplayer',
      streetTsid: TOWER_RESTORES.gregarious.street,
      player: { x: 1600, y: 800 },
      param: () => null,
      query: (hook) => (hook === 'realtimeClient' ? client : hook === 'streetUpgradeOn' ? APT_RESTORE_OPTION : null),
      setData: (k, v) => { data[k] = v; },
      enter: async (tsid) => { entered.push(tsid); return true; },
    };
    apartmentTowerRestoreFeature.init(engine);
    client = makeClient(['gregarious']);
    const s = street(TOWER_RESTORES.gregarious.street);
    apartmentTowerRestoreFeature.prepareStreet(s, engine);
    apartmentTowerRestoreFeature.onStreetEnter(s, engine);
    assert.equal(towerProjectOn('gregarious'), true, 'prepareStreet bound realtimeClient and read c.me.aptTowers');
    assert.equal(mg(s).decos.some((d) => d.sprite === 'apartment_exterior'), true, 'restored tower drawn on frame 1');
    assert.equal(mg(s).decos.some((d) => /^abandoned_apt_/.test(d.sprite)), false, 'no ruin decos on frame 1');
    assert.equal(data.aptTower, 'gregarious:restored');
    assert.equal(apartmentTowerRestoreFeature.apartmentTowerShownRestored(TOWER_RESTORES.gregarious.street), true);
    assert.equal(entered.length, 0, 'no flash rebuild needed');

    const mem = new Map();
    const fakeStorage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
    };
    writeRestoredMemo(fakeStorage, new Set(['gregarious', 'bogus']));
    assert.deepEqual([...readRestoredMemo(fakeStorage)], ['gregarious']);
    const prevLs = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: fakeStorage });
    try {
      setTowerProjects([]);
      const bootClient = { me: null, on(ev, fn) { (listeners[ev] ||= []).push(fn); } };
      const bootEngine = {
        mode: 'multiplayer',
        streetTsid: TOWER_RESTORES.gregarious.street,
        param: () => null,
        query: (hook) => (hook === 'realtimeClient' ? bootClient : null),
        setData: (k, v) => { data[k] = v; },
      };
      apartmentTowerRestoreFeature.init(bootEngine);
      const s2 = street(TOWER_RESTORES.gregarious.street);
      apartmentTowerRestoreFeature.prepareStreet(s2, bootEngine);
      assert.equal(mg(s2).decos.some((d) => d.sprite === 'apartment_exterior'), true, 'boot memo draws restored tower before hello/project_world');
      assert.equal(apartmentTowerRestoreFeature.apartmentTowerShownRestored(TOWER_RESTORES.gregarious.street), true);
    } finally {
      if (prevLs) Object.defineProperty(globalThis, 'localStorage', prevLs);
      else delete globalThis.localStorage;
      setTowerProjects(ALL);
    }

    const jobsSrc = readFileSync(join(root, 'public/js/features/street-jobs-feature.js'), 'utf8');
    assert.match(jobsSrc, /if \(Array\.isArray\(client\.me\?\.aptTowers\)\) setTowerProjects\(client\.me\.aptTowers\);[\s\S]*mergeTowerRestores\(catalog\)[\s\S]*applyWorld\(state, catalog, msg, offset\)/);
    assert.match(jobsSrc, /apartmentTowerShownRestored/);
    assert.ok(APT_RESTORED_MEMO_KEY);
  });
});

const skipPhp = skipWithoutSite || (!HAS_PHP && 'needs the php CLI');

describe('the console\'s Apartment towers card: an administrator starts each tower (site)', { skip: skipPhp }, () => {
  const php = (body, input = {}) => JSON.parse(String(execFileSync(PHP, ['-r', `
    require ${JSON.stringify(SITE_DIR)} . '/src/AdminAptTowers.php';
    use Groddle\\Minn\\AdminAptTowers;
    $in = json_decode(stream_get_contents(STDIN), true);
    ${body}`], { input: JSON.stringify(input) })));

  it('administrators only (a player cannot start a tower), registered, loaded on the console, each press logged', () => {
    const src = readFileSync(sitePath('src/AdminAptTowers.php'), 'utf8');
    // Minn refuses both routes to anyone without manage_options (the Policy), before the press runs; the realtime
    // server takes the call only signed by the site (apt_towers.go; its TestAptTowerAdminCall: unsigned, forged and
    // a player's socket are refused).
    assert.match(src, /#\[Route\(Method::Get, '\/groddle\/v1\/admin\/apt-towers', policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/);
    assert.match(src, /#\[Route\(Method::Post, '\/groddle\/v1\/admin\/apt-towers', policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/);
    assert.equal((src.match(/#\[Route\(/g) || []).length, 2, 'no other route');
    assert.match(src, /private const ADMIN = 'manage_options';/);
    assert.match(src, /\(new RealtimeCall\(\$this->minn\)\)->post\('apt_tower', \$call\)/);
    assert.match(src, /AdminConsole::recordAction\(\$this->minn->db, \$admin->id, 0, self::KIND,/);
    assert.match(readFileSync(sitePath('src/Extension.php'), 'utf8'), /new AdminAptTowers\(\$minn\)/);
    assert.match(readFileSync(sitePath('src/AdminConsolePage.php'), 'utf8'), /apt-towers\.js\?v=" \. self::APT_TOWERS_ASSET_KEY/);
  });

  it('sends the server only a start of a known tower', () => {
    const out = php(`echo json_encode(array_map(fn ($b) => AdminAptTowers::callOf($b), $in['b']));`, {
      b: [{ op: 'start', tower: 'gregarious' }, { op: 'start', tower: 'sabudana', extra: 1 }, { op: 'start', tower: 'hauki' }, { op: 'stop', tower: 'gregarious' }, { op: 'start' }, {}, 'start'],
    });
    assert.deepEqual(out, [{ op: 'start', tower: 'gregarious' }, { op: 'start', tower: 'sabudana' }, null, null, null, null, null]);
  });

  it('reads the server\'s answer, checked: every tower dormant, running or restored; the log fits its columns', () => {
    const out = php(`echo json_encode([AdminAptTowers::statusOf($in['a']), AdminAptTowers::statusOf(null), array_map(fn ($a) => AdminAptTowers::deliveryOf($a), $in['d']), AdminAptTowers::KIND]);`, {
      a: { status: 'ok', towers: [{ tower: 'sabudana', state: 'running', phase: 2, phases: 3, perc: 41.5, started: 5, ready: 0 }, { tower: 'hauki', state: 'running' }] },
      d: [{ status: 'ok' }, { status: 'started' }, { status: 'bad' }, null],
    });
    assert.equal(out[0].server, 'up');
    assert.deepEqual(out[0].towers.map((t) => [t.tower, t.name, t.state, t.phase]), [['gregarious', 'Gregarious Towers', 'dormant', 0], ['sabudana', 'Sabudana Drama Towers', 'running', 2]]);
    assert.equal(out[0].towers[1].perc, 41.5);
    assert.equal(out[1].server, 'down');
    assert.deepEqual(out[1].towers.map((t) => t.state), ['', '']);
    assert.deepEqual(out[2], ['live', 'started', 'down', 'down']);
    assert.ok(out[3].length <= 12);
    for (const d of out[2]) assert.ok(d.length <= 8, d);
  });

  it('the card\'s words and the Activity log line, plain, with no dashes', async () => {
    const card = await import(pathToFileURL(sitePath('console/apt-towers.js')).href);
    assert.equal(card.towerWords({ state: 'dormant' }), 'Dormant: players see the ruin and no project.');
    assert.equal(card.towerWords({ state: 'running', phase: 2, phases: 3, perc: 41.5 }), 'Running: phase 2 of 3, 41.5% of this phase in.');
    assert.match(card.towerWords({ state: 'restored' }), /^Restored/);
    assert.match(card.towerWords(null), /not answering/);
    assert.match(card.pressWords('Gregarious Towers', { delivery: 'live' }), /restoration is on/);
    assert.match(card.pressWords('Gregarious Towers', { delivery: 'down' }), /Nothing was started/);
    const con = await import(pathToFileURL(sitePath('console/console.js')).href);
    assert.equal(con.aptTowerLogWords({ op: 'start', tower: 'gregarious' }, 'live'), 'started restoring Gregarious Towers');
    assert.match(con.aptTowerLogWords({ op: 'start', tower: 'sabudana' }, 'started'), /already started/);
    for (const f of ['console/apt-towers.js', 'src/AdminAptTowers.php']) assert.doesNotMatch(readFileSync(sitePath(f), 'utf8'), /—|Glitch(?!mas| never)/, f);
  });
});
