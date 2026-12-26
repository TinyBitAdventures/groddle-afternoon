/**
 * #830: spare artifact pieces can go to the Archaeological Museum (Austin 2026-11-30, decision page,
 * card pieces830). Glitch gave pieces no way out: base_cost 0, verbs pick up / give / drop only, tags
 * artifactpiece / no_rube / no_donate (glitch-GameServerJS items/artifact_chicken_brick_piece1.js 16,
 * 29-104), so vendors and shrines refuse them and a street drop comes back after 7 days.
 *
 * The rule tested here: "Donate to Archaeological Museum" takes only spare pieces and gives nothing
 * back. Until the player has made that artifact (or holds it), one of each piece stays, so the
 * auto-assembly (players/inc_artifacts.js artifactPieceAdded, one of each piece) can still happen;
 * once the artifact is made or owned, every piece of its set is spare.
 *
 * Online the pieces are in the site's ledger: the donation is a plain loss in the next save write,
 * and LedgerMath::reconcile lets losses stand, the same path as eating, a cracked rock or a freed
 * Cubimal. The last block runs that on a made-up fixture save through the php CLI.
 * Run: node --test tests/artifact-donate-830.test.js
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { MUSEUM_COPY, spareArtifactPieces } from '../public/js/artifacts.js?v=d42f7c62';
import { artifactsFeature } from '../public/js/features/artifacts-feature.js?v=e5e9a1d5';
import { createToolConditionState } from '../public/js/tools.js?v=0bf4588a';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const P1 = 'artifact_chicken_brick_piece1';
const P2 = 'artifact_chicken_brick_piece2';
const BRICK = 'artifact_chicken_brick';
const BRICK_PIECES = ['artifact_chicken_brick_piece1', 'artifact_chicken_brick_piece2', 'artifact_chicken_brick_piece3', 'artifact_chicken_brick_piece4', 'artifact_chicken_brick_piece5'];

function makeEngine(inv = {}) {
  const log = { activity: [], counters: [], events: [] };
  const engine = {
    inv,
    pc: { currants: 50, imagination: 100, xp: 300 },
    toolState: createToolConditionState(),
    player: null,
    pushActivity: (m) => log.activity.push(m),
    toast: () => {},
    achievement: (c, n) => log.counters.push([c, n]),
    emitGameEvent: (c) => log.events.push(c),
    playSound: () => {},
    refreshPack: () => {},
    save: () => {},
    setData: () => {},
    param: () => null,
  };
  return { engine, log };
}

const donateVerb = (engine, cls, stackCount) => artifactsFeature.packVerbs(cls, engine, stackCount ? { stackCount } : {})
  .find((v) => /Donate/.test(v.label));

describe('#830: which pieces are spare', () => {
  it('keeps one of each piece until the artifact is made', () => {
    assert.equal(spareArtifactPieces({ [P1]: 3 }, P1), 2);
    assert.equal(spareArtifactPieces({ [P1]: 1 }, P1), 0);
    assert.equal(spareArtifactPieces({}, P1), 0);
  });

  it('every piece of a set is spare once that artifact is made or held', () => {
    assert.equal(spareArtifactPieces({ [P1]: 3 }, P1, { [BRICK]: 1 }), 3);
    assert.equal(spareArtifactPieces({ [P1]: 1, [BRICK]: 1 }, P1), 1);
    // Another artifact made counts for nothing here.
    assert.equal(spareArtifactPieces({ [P1]: 1 }, P1, { artifact_wooden_apple: 1 }), 0);
  });

  it('only artifact pieces: beads, rocks and artifacts have none', () => {
    for (const id of ['artifact_necklace_onyx_piece', 'petrified_rock_small', BRICK, 'cherry']) {
      assert.equal(spareArtifactPieces({ [id]: 9 }, id, { [BRICK]: 1 }), 0, id);
    }
  });
});

describe('#830: the pack verb', () => {
  beforeEach(() => artifactsFeature._reset());

  it('a piece with spares asks how many through the count chooser, up to the spares', () => {
    const { engine } = makeEngine({ [P1]: 4 });
    const v = donateVerb(engine, P1, 4);
    assert.ok(v, 'the verb is on the piece');
    assert.equal(v.label, 'Donate to Archaeological Museum');
    assert.equal(v.enabled, true);
    assert.equal(v.count.max, 3, 'one stays for the Chicken Brick');
    assert.equal(v.count.idPrefix, 'donate');
    assert.equal(v.count.verb, 'Donate');
  });

  it('one spare acts at once; none is greyed with the reason', () => {
    const { engine } = makeEngine({ [P1]: 2 });
    const one = donateVerb(engine, P1, 2);
    assert.equal(one.id, 'donate:1');
    assert.equal(one.count, undefined);
    const last = donateVerb(makeEngine({ [P1]: 1 }).engine, P1, 1);
    assert.equal(last.enabled, false);
    assert.match(last.reason, /Chicken-Shaped Brick/);
  });

  it('is not on beads or rocks, and is enabled on finished whole artifacts (#1460)', () => {
    const { engine } = makeEngine({ artifact_necklace_onyx_piece: 5, petrified_rock_small: 1, [BRICK]: 1 });
    for (const id of ['artifact_necklace_onyx_piece', 'petrified_rock_small']) assert.equal(donateVerb(engine, id), undefined, id);
    const whole = donateVerb(engine, BRICK);
    assert.equal(whole?.id, 'donate:1');
    assert.equal(whole?.enabled, true);
  });

  it('donating removes only spares and gives nothing back', () => {
    const { engine, log } = makeEngine({ [P1]: 3, [P2]: 1 });
    assert.equal(artifactsFeature.runPackVerb(P1, 'donate:5', engine), true);
    assert.equal(engine.inv[P1], 1, 'asked for 5, two were spare');
    assert.equal(engine.inv[P2], 1);
    assert.deepEqual(engine.pc, { currants: 50, imagination: 100, xp: 300 }, 'no currants, iMG or XP');
    assert.deepEqual(log.counters, [], 'no badge counter');
    assert.equal(log.activity.length, 1);
    assert.match(log.activity[0], /2 pieces of the Chicken-Shaped Brick/);
    assert.equal(artifactsFeature.runPackVerb(P1, 'donate:1', engine), true);
    assert.equal(engine.inv[P1], 1, 'the last one stays');
    assert.equal(log.activity.length, 2);
    assert.equal(log.activity[1], MUSEUM_COPY.keep('Chicken-Shaped Brick'));
  });

  it('after the artifact is made, the last pieces can go too (one piece reads singular)', () => {
    const { engine, log } = makeEngine({ [P1]: 1 });
    artifactsFeature.restore({ made: { [BRICK]: 1 } });
    assert.equal(donateVerb(engine, P1, 1).enabled, true);
    artifactsFeature.runPackVerb(P1, 'donate:1', engine);
    assert.equal(engine.inv[P1] || 0, 0);
    assert.equal(log.activity.length, 1);
    assert.match(log.activity[0], /piece of the Chicken-Shaped Brick/);
  });

  it('the set still assembles after spares are donated', () => {
    const inv = Object.fromEntries(BRICK_PIECES.slice(0, -1).map((p) => [p, 3]));
    const { engine } = makeEngine(inv);
    let now = 10_000;
    const tick = (ms) => { now += ms; artifactsFeature.onTick(ms, now, engine); };
    const realNow = Date.now;
    Date.now = () => now;
    try {
      tick(300);
      for (const p of BRICK_PIECES.slice(0, -1)) artifactsFeature.runPackVerb(p, 'donate:9', engine);
      assert.deepEqual(BRICK_PIECES.slice(0, -1).map((p) => engine.inv[p]), [1, 1, 1, 1]);
      engine.inv[BRICK_PIECES[4]] = 1;
      tick(300);
      tick(1200);
      assert.equal(engine.inv[BRICK], 1, 'the Chicken Brick was made');
    } finally {
      Date.now = realNow;
    }
  });
});

const skipLedger = skipWithoutSite || !HAS_PHP;

describe('#830 online: the site ledger lets a donation stand as a loss', { skip: skipLedger }, () => {
  function check(ledger, save) {
    const code = `
      foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
      use Groddle\\Minn\\{Economy, LedgerMath};
      $a = json_decode(stream_get_contents(STDIN), true);
      echo json_encode(LedgerMath::check($a[0], ['base' => ['base' => 1], 'level' => ['level' => 1], 'mark' => ['base' => 1, 'base905' => 1]], [], $a[1], 0.0, 50000.0, Economy::shared(), null, fn (): int => 0, 1763319600));`;
    return JSON.parse(String(execFileSync(PHP, ['-r', code], { input: JSON.stringify([ledger, save]) })));
  }
  const save = (inv) => ({ playerState: JSON.stringify({ version: 7, inventory: inv, player: { currants: 0, xp: 300, level: 1 }, systems: { quests: { active: {}, completed: [] }, achievements: { unlocked: [] }, features: {} } }) });

  it('pieces gone from the save leave the ledger, nothing is clamped or put back', () => {
    const r = check({ items: { [P1]: 4 }, currants: 0 }, save({ [P1]: 1 }));
    const clamped = r.reconciled.clamped;
    assert.equal(clamped.currants, 0);
    assert.equal(Object.keys(clamped.items || {}).length, 0);
    assert.equal(r.after.items[P1], 1);
  });
});
