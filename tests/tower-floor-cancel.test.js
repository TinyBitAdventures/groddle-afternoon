// Cancel a started Tower floor, with a refund (ours, Austin 2026-12-05: "for convenience sake I'd
// like to let folks cancel"). Glitch had no way to give a started floor up (GSJS tower.js
// tower_start_expand has no undo; the floor was a Workbench job, quests/job_tower_floor_N.js).
// Starting takes nothing, so cancelling gives back what was put in: solo to the pack; online each
// giver's things through the site's ledger (groddle-afternoon-server home_projects.go towerCancel,
// project_refund), the owner told home_tower_cancelled. Work is not given back.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cancelExpansion, cancelSharedExpansion, contributeItems, createTowerState, endExpansion, expansionRefund, startExpansion, TOWER_EXPANDER, TOWER_JOBS } from '../public/js/home-tower.js?v=f32b6902';
import { cancelConfirmText, homeTowerFeature, towerApi } from '../public/js/features/home-tower-feature.js?v=5a1b52da';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

/** A floor 3 in progress: 5 wall segments and 12 Urth blocks given, and work units done (`work`). */
function building({ work = 0 } = {}) {
  const st = createTowerState({ built: true, floors: 2 });
  startExpansion(st);
  const inv = { wall_segment: 5, grade_aa_earth_block: 12 };
  contributeItems('job_tower_floor_3', st.expansion, 'wall_segment', 5, inv);
  contributeItems('job_tower_floor_3', st.expansion, 'grade_aa_earth_block', 12, inv);
  if (work) st.expansion.r1709 = work;
  return st;
}

describe('cancelling a Tower floor (js/home-tower.js)', () => {
  it('gives back every item put in, counts the work, and keeps the floors the Tower had', () => {
    const st = building({ work: 3 });
    assert.deepEqual(expansionRefund('job_tower_floor_3', st.expansion), { items: { wall_segment: 5, grade_aa_earth_block: 12 }, work: 3 });
    const res = cancelExpansion(st);
    assert.deepEqual(res, { ok: true, floor: 3, items: { wall_segment: 5, grade_aa_earth_block: 12 }, work: 3 });
    assert.equal(st.floors, 2);
    assert.equal(st.expanding, false);
    assert.deepEqual(st.expansion, {});
  });

  it('twice is once; nothing to cancel when not building, not built, or once the floor is built', () => {
    const st = building();
    assert.equal(cancelExpansion(st).ok, true);
    assert.deepEqual(cancelExpansion(st), { ok: false, error: 'not_building' }, 'double cancel');
    assert.deepEqual(cancelExpansion(createTowerState({})), { ok: false, error: 'not_built' });
    const done = createTowerState({ built: true, floors: 2 });
    startExpansion(done);
    for (const r of TOWER_JOBS.job_tower_floor_3.requirements) done.expansion[r.id] = r.num;
    assert.equal(endExpansion(done).ok, true);
    assert.deepEqual(cancelExpansion(done), { ok: false, error: 'not_building' }, 'cancel after completion');
    assert.equal(done.floors, 3, 'the built floor stays');
  });

  it('the server\'s cancel takes the floor away once, and only the floor it names', () => {
    const st = building();
    assert.equal(cancelSharedExpansion(st, 4).ok, false, 'another floor');
    assert.deepEqual(cancelSharedExpansion(st, 3), { ok: true, floors: 2 });
    assert.equal(cancelSharedExpansion(st, 3).ok, false, 'twice is once');
    assert.equal(st.expanding, false);
  });

  it('the confirm says what goes back, to whom, and that work does not', () => {
    const solo = cancelConfirmText({ floor: 3, items: { wall_segment: 5 }, work: 3, shared: false });
    assert.match(solo, /^Your Tower stays at 2 floors\. Everything you put in goes back to your pack: 5 (Wall Segments|wall segment)\. The work done \(3 units\) can't be given back\. You can start the floor again later\.$/);
    const shared = cancelConfirmText({ floor: 4, items: { beam: 4 }, work: 0, shared: true });
    assert.match(shared, /Everything put in goes back to whoever gave it: 4 (Beams|beam)\./);
    assert.doesNotMatch(shared, /work/);
    assert.match(cancelConfirmText({ floor: 3, items: {}, work: 1, shared: false }), /Nothing has been put in yet\. The work done \(1 unit\) can't be given back\./);
  });
});

describe('the owner\'s Cancel, solo (home-tower-feature)', () => {
  function rig() {
    const prompts = [];
    const engine = {
      mode: 'solo',
      inv: { wall_segment: 5, grade_aa_earth_block: 12 },
      pc: { energy: 500, level: 20 },
      param: () => null,
      setData() {},
      save() {
        this.saved = (this.saved || 0) + 1;
      },
      pushActivity(t) {
        (this.lines ||= []).push(t);
      },
      prompt(p) {
        prompts.push(p);
      },
      toast() {},
      updateHud() {},
      refreshPack() {},
      refreshHomeScene() {},
      query: () => null,
    };
    homeTowerFeature.restore({ built: true, floors: 2 }, engine);
    const st = towerApi.state();
    startExpansion(st);
    contributeItems('job_tower_floor_3', st.expansion, 'wall_segment', 5, engine.inv);
    contributeItems('job_tower_floor_3', st.expansion, 'grade_aa_earth_block', 12, engine.inv);
    st.expansion.r1709 = 2;
    return { engine, prompts, st };
  }

  it('the Workbench has cancel floor while a floor is going up; the confirm gives everything back to the pack', () => {
    const { engine, prompts, st } = rig();
    const verbs = homeTowerFeature.verbsFor({ classId: TOWER_EXPANDER }, engine);
    assert.deepEqual(verbs.map((v) => v.id), ['construct', 'cancel_floor']);
    assert.equal(engine.inv.wall_segment, 0);
    homeTowerFeature.runVerb({ classId: TOWER_EXPANDER }, 'cancel_floor', engine);
    assert.equal(prompts.length, 1);
    assert.equal(prompts[0].title, 'Cancel floor 3?');
    assert.match(prompts[0].text, /goes back to your pack: 5 (Wall Segments|wall segment), 12 /);
    assert.match(prompts[0].text, /The work done \(2 units\) can't be given back/);
    // Keep building: nothing happens.
    prompts[0].onChoice('cancel');
    assert.equal(st.expanding, true);
    homeTowerFeature.runVerb({ classId: TOWER_EXPANDER }, 'cancel_floor', engine);
    prompts[1].onChoice('ok');
    assert.equal(st.expanding, false);
    assert.equal(st.floors, 2);
    assert.equal(engine.inv.wall_segment, 5);
    assert.equal(engine.inv.grade_aa_earth_block, 12);
    assert.ok(engine.saved > 0, 'saved');
    assert.match(engine.lines.at(-1), /^You cancelled floor 3 of your Tower\. You got back 5 (Wall Segments|wall segment), 12 /);
    // A second confirm left open (another click) gives nothing twice.
    prompts[1].onChoice('ok');
    assert.equal(engine.inv.wall_segment, 5);
    assert.deepEqual(homeTowerFeature.verbsFor({ classId: TOWER_EXPANDER }, engine).map((v) => v.id), ['construct']);
  });

  it('online, a shared floor is cancelled by the server, never in the save', () => {
    const { engine, prompts, st } = rig();
    const asked = [];
    engine.mode = 'multiplayer';
    engine.query = (name) => {
      asked.push(name);
      return name === 'towerFloorShared' ? { wire: 't7-3', got: { r1706: 5, r1710: 4 } } : true;
    };
    homeTowerFeature.runVerb({ classId: TOWER_EXPANDER }, 'cancel_floor', engine);
    assert.match(prompts[0].text, /goes back to whoever gave it: 5 (Wall Segments|wall segment), 4 (Beams|beam)\./);
    prompts[0].onChoice('ok');
    assert.deepEqual(asked, ['towerFloorShared', 'towerFloorCancel']);
    assert.equal(st.expanding, true, 'the floor waits for home_tower_cancelled');
    assert.equal(engine.inv.wall_segment, 0, 'nothing back in the save: the refund comes through the ledger');
    assert.equal(towerApi.cancelShared(engine, 3), true);
    assert.equal(towerApi.cancelShared(engine, 3), false, 'once');
    assert.equal(st.expanding, false);
    assert.equal(engine.inv.wall_segment, 0);
  });
});

describe('the online wiring', () => {
  it('the floor\'s window has the owner\'s Cancel, and the server\'s answers are applied once and acked', () => {
    const m = read('public/js/features/home-street-mp-feature.js');
    assert.match(m, /action: mine \? \{ id: 'cancel-floor', label: 'Cancel this floor', run: \(eng\) => towerApi\.confirmCancel\(eng\) \} : undefined,/);
    assert.match(m, /if \(t\) client\.send\('project_home', \{ token: t\.token \}\);\s*client\.send\('project_home_drop', \{ job: info\.wire \}\);/);
    assert.match(m, /client\.on\('msg:home_tower_cancelled'/);
    assert.match(m, /if \(towerApi\.cancelShared\(engine, parsed\.floor\)\) projectApi\.unregister/);
    const j = read('public/js/features/street-jobs-feature.js');
    assert.match(j, /const act = external\.get\(jobId\)\?\.action;/);
    assert.match(j, /client\.on\('msg:project_refund', \(msg\) => applyRefund\(msg\)\);/);
    assert.match(j, /if \(mpLists\.applied\.includes\(id\)\) \{\s*if \(await persist\(engine\)\) client\.send\('project_ack', \{ id \}\);\s*return;\s*\}/, 'a refund the site applied on a load is not added twice');
    assert.match(j, /for \(const \[c, n\] of items\) addItem\(engine\.inv, c, n0\(n\)\);/);
    assert.match(j, /remember\(mpLists\.applied, id\);/);
  });

  it('the server cancels, refunds each giver through the ledger and remembers the cancel (home_projects.go)', { skip: skipWithoutServer }, () => {
    const go = readFileSync(serverPath('home_projects.go'), 'utf8');
    assert.match(go, /func \(m \*projects\) towerCancel\(/);
    assert.match(go, /"t": "project_refund"/);
    assert.match(go, /"t": "home_tower_cancelled"/);
    assert.match(go, /m\.st\.TowerCancels\[id\] = tell/);
    assert.match(go, /refundPre\s+= "job-r-x"/, 'a job-r- id: the site\'s ledger takes it as a reward that pays');
    const projects = readFileSync(serverPath('projects.go'), 'utf8');
    // hallrules: the count a give really put in (gaveN), so a hall's mail-back returns no more than was given.
    assert.match(projects, /r\.noteGave\(g\.Player, g\.goodsKey\(\), g\.gaveN\(\)\)/);
  });

  it('the register lists it as ours, with Austin\'s word', () => {
    const reg = JSON.parse(read('tools/inventions/inventions.json'));
    const row = (reg.entries || reg.inventions || reg.items || []).find((e) => e.id === 'tower-floor-cancel');
    assert.ok(row, 'tower-floor-cancel');
    assert.match(row.ruling, /for convenience sake I'd like to let folks cancel/);
  });
});
