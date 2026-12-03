/**
 * #926: during a Rook attack, a primed shrine's donate window goes by too fast.
 * Glitch (items/include/shrines.js showDonateOverlay 795-817): click_to_donate on the primed shrine is clickable
 * (mouse.is_clickable, click_verb 'donate_to', "Click to donate to this shrine."); one click runs donate_to, whose
 * requires_target_item_count opens the item and count chooser (npc_shrine_*.js verbs.donate_to 304-414). The arrow goes
 * to everyone but the primer (apiSendAnnouncementX(annc, this.priming_pc)), and a stack dragged onto the shrine is an
 * offering too (donate_to is_drop_target). The remake drew click_to_donate as art only (rook-attack-feature.js
 * updatePrimeFx), closed the offering chooser the moment a prime ended (mpSyncPrimed), and refused drags during an
 * attack (world-drop.js: the shrine's verb is Strike the Rook then, not donate_to).
 * Run: node --test tests/click-to-donate-926.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { OVERLAY_USES } from '../public/js/overlays.js?v=c0d540c7';
import { overAt, runDrop } from '../public/js/features/world-drop-feature.js?v=26bd32f3';

const ROOT = join(import.meta.dirname, '..');
const GSJS = join(ROOT, '..', 'glitch-GameServerJS');
const src = readFileSync(join(ROOT, 'public/js/features/rook-attack-feature.js'), 'utf8');
const fn = (name) => {
  const at = src.indexOf(`function ${name}(`);
  assert.ok(at >= 0, `${name} is in rook-attack-feature.js`);
  return src.slice(at, src.indexOf('\n}\n', at));
};

describe('#926 the primed shrine\'s Click to donate', () => {
  it('Glitch: click_to_donate is a click that runs donate_to, shown to everyone but the primer', { skip: !existsSync(GSJS) && 'glitch-GameServerJS not checked out' }, () => {
    const sh = readFileSync(join(GSJS, 'items/include/shrines.js'), 'utf8');
    const body = sh.slice(sh.indexOf('function showDonateOverlay'), sh.indexOf('function hideDonateOverlay'));
    assert.match(body, /is_clickable: true/);
    assert.match(body, /click_verb: 'donate_to'/);
    assert.match(body, /txt: "Click to donate to this shrine\.",\s+txt_delta_y: -30/);
    assert.match(body, /apiSendAnnouncementX\(annc, this\.priming_pc\)/);
  });

  it('the arrow carries Glitch\'s hover words', () => {
    assert.equal(OVERLAY_USES.click_to_donate.txt, 'Click to donate to this shrine.');
    assert.equal(OVERLAY_USES.click_to_donate.txtDy, -30);
  });

  it('the arrow is a click target that opens the offering chooser in one click', () => {
    // As click_to_prime: a hit area on the shrine's top, pressed before game.js's canvas click.
    assert.match(src, /hit\.label = `rook:\$\{key\}`/);
    assert.match(fn('updateDonatePrompt'), /shrinePrompt\(engine, shrine, 'click_to_donate', \(\) => donateClicked\(engine, shrine\)\)/);
    assert.match(fn('donateClicked'), /engine\.requestVerb\(shrine, verb, \{ run: \(\) => openOfferPanel\(engine, shrine\) \}\)/);
    assert.match(src, /updateDonatePrompt\(engine\);/, 'drawn every frame');
    assert.doesNotMatch(fn('updatePrimeFx'), /'click_to_donate'/, 'no longer art only');
  });

  it('everyone but the player who primed it sees the arrow', () => {
    assert.match(fn('donatePromptWanted'), /if \(mp && primed\.by != null && primed\.by === mpMyId\(\)\) return null;/);
  });

  it('the chooser stays open when a prime ends while the Rook can still be struck', () => {
    const sync = fn('mpSyncPrimed');
    assert.doesNotMatch(sync, /closeOfferPanel\(\);/, 'priming ending does not close the chooser mid-choice');
    const keep = fn('updateOfferPanel');
    assert.match(keep, /if \(!a \|\| !canStrike\(a\)/, 'it closes once the Rook can no longer be struck');
    assert.match(keep, /dataset\.waiting/, 'its gives wait for a new prime');
  });
});

describe('#926 dragging an offering onto the shrine during an attack', () => {
  const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }) };
  const shrine = { classId: 'npc_shrine_mab', label: 'Shrine to Mab', state: { giantId: 'mab' } };
  const fakeEngine = (verbs, takes) => {
    const calls = [];
    const engine = {
      PIXI: { Point: class { constructor(x, y) { this.x = x; this.y = y; } } },
      camera: { w: 960 },
      entityLayer: { toLocal: (p) => ({ x: p.x + 1000, y: p.y }) },
      interactableAt: (x, y) => (Math.abs(x - 1480) < 40 && Math.abs(y - 300) < 40 ? shrine : null),
      targetVerbs: () => verbs,
      inv: { cherry: 30, emblem_mab: 1 },
      data: {},
      setData(k, v) { this.data[k] = v; },
      // The rook feature's answers (rook-attack-feature.js rookOfferTakes, rookStrikeWith).
      query: (hook, target, cls) => {
        if (hook === 'rookOfferTakes') return takes(cls);
        if (hook === 'rookStrikeWith') { calls.push(['strikeWith', cls]); return true; }
        return null;
      },
      playSound: (k) => calls.push(['sound', k]),
      toast: (m) => calls.push(['toast', m]),
      closeVerbMenu: () => calls.push(['close']),
      requestVerb: (t, v, opts) => { calls.push(['request', v.id, Boolean(opts?.run)]); opts?.run?.(); return true; },
      openShrineDonate: (t, c) => calls.push(['donate', c]),
    };
    return { engine, calls };
  };

  it('a stack dropped on a primed shrine opens Strike the Rook\'s chooser on that stack', () => {
    const { engine, calls } = fakeEngine([{ id: 'rook_prime', enabled: false }, { id: 'rook_strike', enabled: true }], (cls) => cls === 'cherry' || cls === 'emblem_mab');
    const o = overAt(engine, canvas, 480, 300, 'cherry');
    assert.ok(o, 'the shrine is a drop target during the attack');
    assert.equal(o.ok, true);
    assert.equal(o.drop.verb.id, 'rook_strike');
    runDrop(engine, o, 'cherry');
    assert.deepEqual(calls.filter((c) => c[0] === 'request' || c[0] === 'strikeWith' || c[0] === 'donate'), [['request', 'rook_strike', true], ['strikeWith', 'cherry']]);
    // A primed shrine takes its own Giant's emblem (npc_shrine_*.js donate_to drop_ok_code).
    assert.equal(overAt(engine, canvas, 480, 300, 'emblem_mab')?.ok, true);
  });

  it('before the shrine is primed the drop answers with Strike\'s reason', () => {
    const reason = 'This shrine must be primed in order to attack the Rook.';
    const { engine, calls } = fakeEngine([{ id: 'rook_prime', enabled: true }, { id: 'rook_strike', enabled: false, reason }], () => true);
    const o = overAt(engine, canvas, 480, 300, 'cherry');
    assert.equal(o.ok, false);
    assert.equal(o.tip, reason);
    assert.equal(runDrop(engine, o, 'cherry'), false);
    assert.deepEqual(calls.filter((c) => c[0] === 'toast'), [['toast', reason]]);
  });

  it('with no attack the shrine\'s ordinary donate still takes the drop', () => {
    const { engine, calls } = fakeEngine([{ id: 'donate_to', enabled: true }], () => null);
    runDrop(engine, overAt(engine, canvas, 480, 300, 'cherry'), 'cherry');
    assert.deepEqual(calls.filter((c) => c[0] === 'donate'), [['donate', 'cherry']]);
    assert.equal(overAt(engine, canvas, 480, 300, 'emblem_mab'), null, 'an emblem is no ordinary donation');
  });
});
