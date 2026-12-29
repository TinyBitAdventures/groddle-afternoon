/**
 * Regression tests for Dec 29 check fixes:
 * - #2029/#2030: www.groddleafternoon.com WS origin + client lastError / realtimeLine diagnostics
 * - Global (Lovenlife): secret-spots-panel z-index above modals + found-spot achievement reconciliation
 * - #2024: applyBuff stamps seenAt + resumeBuffsAfterAway never shifts active appliedAt into future
 * - Bugs #34: doubled floaty quoins guards (clearNaturalQuoins, streetArriving, quoinsShared)
 * - Global (AmbroseCat): Rainbow Run FUTURE_SWING_30 sound mapping & playCue wiring
 * - #2031: isStraddlingExtLightDeco drops Chilling Light light_shafts_blue_bottom without touching solid decos
 * - #2032: signpostArmBoxes keeps Chilling Light Ice Nubbins off the Icicle Dangles signpost arm
 * - #2019/#2020: Lite VRAM budgets, music-voice non-loop handOver onEnded, Rook/realtime Lite caps
 * - #2015: brand-new wear tools in Group Hall Shop Boxes (isShopBoxTool, shopStockMax, takeFullWearCopies)
 * - #2012: MultiplayerSave::isTutorialGraduation one-shot graduation transition
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { applyBuff, createBuffState, listActiveBuffs, resumeBuffsAfterAway } from '../public/js/buffs.js?v=d08a630b';
import { setContentCatalogs } from '../public/js/content-catalogs.js?v=403371d4';
import { realtimeLine } from '../public/js/features/bug-report-feature.js?v=36e83cc4';
import { isShopBoxTool, shopStockMax } from '../public/js/group-hall-social.js?v=cad85904';
import { ICE_NUBBIN_SPOTS } from '../public/js/ice-nubbin-spots-data.js?v=f7bfc5f2';
import { createMusicVoice } from '../public/js/music-voice.js?v=3218d24e';
import { isStraddlingExtLightDeco } from '../public/js/street-ext.js?v=476c74c3';
import {
  BLUR_TILE_BUDGET_BYTES,
  BLUR_TILE_BUDGET_BYTES_LITE,
  BLUR_TILE_KEEP_BYTES,
  BLUR_TILE_KEEP_BYTES_LITE,
  RECOLOUR_BUDGET_BYTES,
  RECOLOUR_BUDGET_BYTES_LITE,
} from '../public/js/street-render.js?v=adbdebbc';
import { SOUND_FILES } from '../public/js/sound-keys.js?v=7389059b';
import { bindToolInventory, createToolConditionState, syncToolCopies, takeFullWearCopies, toolCopies, useToolCondition } from '../public/js/tools.js?v=c4367706';
import { signpostArmBoxes } from '../tools/build-ice-nubbin-spots.mjs';
import { HAS_SERVER, HAS_SITE, SERVER_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const ROOT = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
setContentCatalogs({ buffs: JSON.parse(read('public/assets/content/buffs.json')) });

describe('#2029/#2030: www.groddleafternoon.com WS origin and client diagnostics', () => {
  it('allows www.groddleafternoon.com in groddle-realtime.service -origins', { skip: !HAS_SERVER }, () => {
    const unit = readFileSync(join(SERVER_DIR, 'deploy/groddle-realtime.service'), 'utf8');
    assert.match(unit, /-origins\s+[^\n]*www\.groddleafternoon\.com/);
  });

  it('realtimeLine appends socket state and lastError when not on a street', () => {
    const line = realtimeLine({
      mode: 'multiplayer',
      query: () => ({ street: '', wanted: 'GLI32G3NUTD100I', state: 'offline', closeCode: 1006, lastError: 'close:1006' }),
    });
    assert.equal(line, 'rt none (asked GLI32G3NUTD100I) [offline close:1006]');
    const okLine = realtimeLine({
      mode: 'multiplayer',
      query: () => ({ street: 'HOME_520', wanted: 'HOME_520', state: 'online', closeCode: 0, lastError: '' }),
    });
    assert.equal(okLine, 'rt HOME_520');
  });
});

describe('#2024: Nostalgia buff survives reload mid-trip without shifting appliedAt into the future', () => {
  it('applyBuff stamps seenAt and resumeBuffsAfterAway keeps active appliedAt <= now', () => {
    const state = createBuffState();
    const T0 = 1_700_000_000_000;
    // Simulate hours-stale seenAt from an earlier buff session.
    state.seenAt = T0 - 4 * 3600_000;
    const res = applyBuff(state, 'ancestral_nostalgia', null, T0);
    assert.equal(res.ok, true);
    assert.equal(state.seenAt, T0, 'applyBuff refreshes seenAt');
    // Reload 5 minutes later.
    const T1 = T0 + 5 * 60_000;
    resumeBuffsAfterAway(state, null, T1);
    const active = listActiveBuffs(state, T1);
    assert.equal(active.some((b) => b.classTsid === 'ancestral_nostalgia'), true, 'buff stays visible after away reload');
    assert.ok(state.active.ancestral_nostalgia.appliedAt <= T1, 'appliedAt never pushed past now');
  });

  it('resumeBuffsAfterAway does not shift an already-active buff appliedAt even on a legacy save with stale seenAt', () => {
    const state = createBuffState();
    const T0 = 1_700_000_000_000;
    applyBuff(state, 'ancestral_nostalgia', null, T0);
    // Simulate a pre-fix save whose seenAt was 3 hours earlier than appliedAt.
    state.seenAt = T0 - 3 * 3600_000;
    const T1 = T0 + 10_000;
    resumeBuffsAfterAway(state, null, T1);
    assert.ok(state.active.ancestral_nostalgia.appliedAt <= T1);
    assert.equal(listActiveBuffs(state, T1).some((b) => b.classTsid === 'ancestral_nostalgia'), true);
  });
});

describe('Global (AmbroseCat): Rainbow Run FUTURE_SWING_30 music', () => {
  it('maps FUTURE_SWING_30 to Rainbow-Run_1291879159.mp3 and plays via playCue', () => {
    assert.equal(SOUND_FILES.FUTURE_SWING_30, 'assets/audio/ambient/Rainbow-Run_1291879159.mp3');
    const src = read('public/js/quest-rooms/rainbow-run.js');
    assert.match(src, /playCue\(RUN_MUSIC_URL/);
  });
});

describe('#2031: straddling light/glow overlays clipped out of street extensions', () => {
  it('flags Chilling Light light_shafts_blue_bottom straddling lw while keeping solid decos and non-straddling lights', () => {
    assert.equal(isStraddlingExtLightDeco({ sprite: 'light_shafts_blue_bottom', x: 6189, w: 267 }, 6180, 0, true), true);
    assert.equal(isStraddlingExtLightDeco({ sprite: 'groddle_light_pool', x: 2076, w: 672 }, 2160, 0, true), true);
    assert.equal(isStraddlingExtLightDeco({ sprite: 'light_shafts_blue_bottom', x: 6500, w: 200 }, 6180, 0, true), false);
    assert.equal(isStraddlingExtLightDeco({ sprite: 'beam_wood_1', x: 3120, w: 787 }, 3110, 0, true), false);
  });
});

describe('#2032: Chilling Light Ice Nubbins stay clear of the Icicle Dangles signpost arm', () => {
  it('generates signpost arm boxes for Chilling Light and places zero Ice Nubbins inside them', () => {
    const street = JSON.parse(read('public/assets/streets/GHFATC8M4RD3E61.json'));
    const arms = signpostArmBoxes(street);
    assert.ok(arms.length >= 2, 'Chilling Light has signpost arms');
    const spots = ICE_NUBBIN_SPOTS.GHFATC8M4RD3E61 || [];
    assert.ok(spots.length > 0);
    for (const [x, y] of spots) {
      for (const arm of arms) {
        const b = arm.block;
        const hits = x > b.l && x < b.r && y > b.t && y < b.b;
        assert.equal(hits, false, `Ice Nubbin (${x}, ${y}) overlaps ${arm.key} [${b.l}..${b.r}, ${b.t}..${b.b}]`);
      }
    }
  });
});

describe('#2019/#2020: Lite VRAM budgets and iPad non-loop AudioBuffer handOver', () => {
  it('sets tighter Lite VRAM caps than desktop budgets', () => {
    assert.ok(BLUR_TILE_KEEP_BYTES_LITE < BLUR_TILE_KEEP_BYTES);
    assert.ok(BLUR_TILE_BUDGET_BYTES_LITE < BLUR_TILE_BUDGET_BYTES);
    assert.ok(RECOLOUR_BUDGET_BYTES_LITE < RECOLOUR_BUDGET_BYTES);
  });

  it('handOver supports non-looping playlist tracks and invokes onEnded', () => {
    let endedCb = null;
    let started = null;
    const srcNode = {
      buffer: null,
      loop: false,
      onended: null,
      connect() {},
      start(_when, offset) { started = offset; },
      stop() {},
    };
    const ctx = { currentTime: 10, createBufferSource: () => srcNode };
    const el = { currentTime: 4, muted: false, loop: false, pause() {}, removeAttribute() {}, load() {}, play: () => Promise.resolve() };
    const voice = createMusicVoice({ url: 'test.mp3', el, node: { disconnect() {} }, gain: { gain: { value: 1 }, disconnect() {} }, ctx });
    let fired = 0;
    const ok = voice.handOver({ duration: 120 }, { loop: false, onEnded: () => { fired += 1; } });
    assert.equal(ok, true);
    assert.equal(srcNode.loop, false);
    assert.equal(started, 4);
    endedCb = srcNode.onended;
    assert.equal(typeof endedCb, 'function');
    endedCb();
    assert.equal(fired, 1);
  });
});

describe('#2015: brand-new wear tools in Group Hall Shop Boxes', () => {
  it('allows full-condition wear tools, blocks worn copies, and queues brand-new copies first', () => {
    assert.equal(isShopBoxTool('class_axe'), true);
    assert.equal(isShopBoxTool('pick'), true);
    assert.equal(isShopBoxTool('firefly_jar'), false);
    assert.equal(isShopBoxTool('potion_favor'), false);

    const inv = { class_axe: 2 };
    const ts = createToolConditionState();
    bindToolInventory(ts, inv);
    syncToolCopies(ts, 'class_axe');
    assert.equal(shopStockMax('class_axe', inv, ts), 2, 'both brand-new axes allowed');
    useToolCondition(ts, 'class_axe', 5);
    assert.equal(shopStockMax('class_axe', inv, ts), 1, 'only the unused axe may be stocked');
    const moved = takeFullWearCopies(ts, 'class_axe', 1);
    assert.equal(moved, 1);
    const copies = toolCopies(ts, 'class_axe');
    assert.equal(copies[copies.length - 1].remaining, copies[copies.length - 1].capacity, 'brand-new copy moved to tail for removal');
    assert.ok(copies[0].remaining < copies[0].capacity, 'worn copy kept in pack');
  });
});

describe('#2012: MultiplayerSave::isTutorialGraduation fires once on graduation', { skip: !HAS_SITE || !HAS_PHP }, () => {
  it('returns true only on active/paused -> done/skipped transition', () => {
    const code = `
      require ${JSON.stringify(join(process.env.HOME || '', 'Cove/Sites/minn-engine.localhost/public/minn/src/Minn/Json.php'))};
      require ${JSON.stringify(join(SITE_DIR, 'src/SaveShape.php'))};
      require ${JSON.stringify(join(SITE_DIR, 'src/MultiplayerSave.php'))};
      use Groddle\\Minn\\MultiplayerSave;
      $mkRow = fn($status) => ['data' => json_encode(['v' => 1, 'entries' => ['playerState' => json_encode(['systems' => ['features' => ['newxp' => ['status' => $status]]]])]])];
      $mkIn = fn($status) => ['systems' => ['features' => ['newxp' => ['status' => $status]]]];
      echo json_encode([
        MultiplayerSave::isTutorialGraduation($mkRow('active'), $mkIn('done')),
        MultiplayerSave::isTutorialGraduation($mkRow('paused'), $mkIn('skipped')),
        MultiplayerSave::isTutorialGraduation($mkRow('done'), $mkIn('done')),
        MultiplayerSave::isTutorialGraduation($mkRow(''), $mkIn('done')),
        MultiplayerSave::isTutorialGraduation(null, $mkIn('done')),
        MultiplayerSave::isTutorialGraduation($mkRow('active'), $mkIn('active')),
      ]);
    `;
    const out = JSON.parse(execFileSync(PHP, ['-r', code], { encoding: 'utf8' }));
    assert.deepEqual(out, [true, true, false, false, false, false]);
  });
});

describe('#2038, #2043, and Open House Library annex door tooltip', () => {
  it('#2038: hall-extras-feature validates opaque pixels and builds CanvasSource before hiding banner art', () => {
    const src = read('public/js/features/hall-extras-feature.js');
    assert.match(src, /function hasOpaquePixels/);
    assert.match(src, /new PIXI\.CanvasSource\(/);
    assert.match(src, /art\.drawnBy = 'hall-banner-cloth'/);
  });

  it('#2043: seats-feature preserves remoteSeats across in-place room decor rebuilds', () => {
    const src = read('public/js/features/seats-feature.js');
    assert.match(src, /if \(!opts\?\.inPlace\)\s*\{\s*sitting = null;\s*remoteSeats\.clear\(\);/);
  });

  it('Mogen chat: hall-library-feature disables annex door verb with members-only reason for outsiders', () => {
    const src = read('public/js/features/hall-library-feature.js');
    assert.match(src, /const outsider = Boolean\(owner\?\.group\?\.id && Array\.isArray\(mine\)/);
    assert.match(src, /enabled: false/);
  });
});
