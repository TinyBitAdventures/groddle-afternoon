/**
 * Regression checks for the Jan 2 morning /groddle-check fix batch:
 *  - #2346: "A Holiday Thing" (glitchmas2010) syncs into Quest Log active/completed + backfill on restore.
 *  - #2349: Snow home cave mouth/end close pocket + right loft roof blocks triple-jump escape from below.
 *  - #2351: Group Hall streets/rooms are blocked as POLs for Rube, Smuggling, and Rook attacks.
 *  - #2352: Gingerbread House low roof lines allow landing on the front frosting eave.
 *  - #2359: Classic UI Find dropdown sets pointer-events: auto so item clicks don't pass through.
 *  - #2368: Switching clothing via Your Looks / Presets / Random / old Outfits clears Made-for-you on that slot.
 *  - #2372: fadeGain reads live param.value before cancelScheduledValues; crab bleed aligns to listen window.
 *  - #2384: Leaving foxes stay fully opaque (no ghost alpha clamp).
 *  - #2390: Sitting AFK uses closed-eye doze_chair / doze_sofa / doze_ground poses.
 *  - #2391: Tower flat roofs set item_perm: -1 and pass streetRoofLines into settleHomeStreetSave.
 *  - #2395: Guestbook date stamps include full locale date/time hover title.
 *  - #2396: Non-sky local layers drop parked spare decos above y <= 5 (e.g. Appam Almost heights_topper_2).
 *  - #2397: Game of Crowns durable crown_reward carries seconds + deduplicated badge credit; clearer label.
 *  - #2406: cameraTopSlack ignores ladder-top signposts (Groddle Ladder skyCrack top edge).
 *  - Unreported chat fixes: Glondor decorate-gated swap + toast; Da Zappa buddies retry + first im_sync;
 *    Elyn follow endWalk + leader drop toast; Dr Flavius greeter_ask_gone reason; Friendly door entering lock
 *    + TexturePool flush; Rascalmom crowd 1x threshold (+1 self, 8+) + iPad keyboard scroll settle.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANIMS, seatedPoseFor } from '../public/js/avatar-anims.js?v=67a1e88f';
import { LOT_HOUSE_LOW_ROOFS } from '../public/js/lot-houses.js?v=8c5e4115';
import { fadeGain } from '../public/js/audio-buses.js?v=16d53112';
import { normalizeCrownsReward } from '../public/js/crowns-mp.js?v=5d33a83b';
import { ACHIEVEMENT_CONDITION_WORDS } from '../public/js/achievement-words.js?v=94ce7d22';
import { refusedText, FOLLOW_TEXT } from '../public/js/follow-mp.js?v=f6eb2ef3';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('Jan 2 morning bug fixes', () => {
  it('#2359: Finder dropdown explicitly enables pointer-events: auto for Classic UI', () => {
    const src = read('public/js/features/finder-feature.js');
    assert.match(src, /\.rf-dropdown\s*\{[^}]*pointer-events:\s*auto;/s);
  });

  it('#2368: Your Looks, Saved Outfits, Presets, and Random clear Made-for-you on replaced slots', () => {
    assert.match(read('public/js/features/your-looks-feature.js'), /madeForYouPicked/);
    assert.match(read('public/js/features/clothing-sets-feature.js'), /madeForYouPicked/);
    assert.match(read('public/game.js'), /madeForYouPicked/);
  });

  it('#2390: Sitting AFK uses closed-eye doze_chair, doze_sofa, and doze_ground poses', () => {
    assert.deepEqual(ANIMS.doze_chair, [9003]);
    assert.deepEqual(ANIMS.doze_sofa, [9006]);
    assert.deepEqual(ANIMS.doze_ground, [9013]);
    assert.equal(seatedPoseFor('sit_chair', { afk: true }), 'doze_chair');
    assert.equal(seatedPoseFor('sit_sofa', { afk: true }), 'doze_sofa');
    assert.equal(seatedPoseFor('sit_ground', { afk: true }), 'doze_ground');
  });

  it('#2351: Group Hall streets and rooms are blocked for Rube, Smuggling, and Rook attacks', () => {
    for (const f of [
      'public/js/features/rube-feature.js',
      'public/js/features/smuggling-feature.js',
      'public/js/features/rook-attack-feature.js',
    ]) {
      assert.match(read(f), /hallStreetJob|GHALLROOM/);
    }
  });

  it('#2384: Leaving foxes do not clamp alpha to a ghost transparency', () => {
    const src = read('public/js/features/foxes-feature.js');
    assert.doesNotMatch(src, /Math\.max\(0\.35,/);
  });

  it('#2391: Tower flat roofs accept dropped items and pass roof lines into save settle', () => {
    assert.match(read('public/js/home-tower.js'), /item_perm:\s*-1/);
    assert.match(read('public/js/features/home-tower-feature.js'), /streetRoofLines/);
    assert.match(read('public/js/features/homes-feature.js'), /streetRoofLines/);
  });

  it('#2352: Gingerbread House includes low roof eave geometry', () => {
    assert.ok(Array.isArray(LOT_HOUSE_LOW_ROOFS.k03_gingerbreadhouse_01));
    assert.ok(LOT_HOUSE_LOW_ROOFS.k03_gingerbreadhouse_01.length >= 3);
  });

  it('#2372: fadeGain reads param.value before cancelScheduledValues on fallback browsers', () => {
    const calls = [];
    const param = {
      _val: 0.38,
      get value() { return this._val; },
      set value(v) { this._val = v; },
      cancelScheduledValues(t) {
        calls.push(['cancel', t]);
        this._val = 0; // Simulates Firefox reverting to intrinsic 0 after cancel.
      },
      setValueAtTime(v, t) { calls.push(['set', v, t]); },
      linearRampToValueAtTime(v, t) { calls.push(['ramp', v, t]); },
    };
    fadeGain(param, 0, 0.2, { currentTime: 10 });
    assert.deepEqual(calls, [
      ['cancel', 10],
      ['set', 0.38, 10],
      ['ramp', 0, 10.2],
    ]);
  });

  it('#2346: Holiday quest syncs glitchmas2010 into questState active/completed and backfills on restore', () => {
    const src = read('public/js/features/seasons-feature.js');
    assert.match(src, /function syncHolidayQuestLog\(engine\)/);
    assert.match(src, /collectors_edition_2010_glitchmas_yeti/);
  });

  it('#2397: normalizeCrownsReward preserves seconds and achievement label clarifies Game of Crowns Wins', () => {
    const r = normalizeCrownsReward({
      id: 'crowns-00000000000000a1-1-42',
      match: '00000000000000a1',
      round: 1,
      xp: 200,
      currants: 50,
      seconds: 61,
    });
    assert.equal(r?.seconds, 61);
    assert.equal(ACHIEVEMENT_CONDITION_WORDS['it_game:won'], 'Game of Crowns Wins');
  });

  it('#2395, #2396, #2406: Guestbook timestamp tooltip, Appam Almost top-parked cull, Groddle Ladder slack guard', () => {
    assert.match(read('public/js/ui/guestbook-window.js'), /dt\.toLocaleString\(\)/);
    assert.match(read('public/js/street-render.js'), /decoWhollyAboveTop\(deco,\s*5\)/);
    assert.match(read('public/game.js'), /!isLadderTopSignpost\(currentStreet,\s*v\.signpost\)/);
  });

  it('Unreported chat fixes: Glondor swap, Da Zappa buddies retry, Elyn follow, Dr Flavius greeter, Friendly doors, Rascalmom crowd+iPad', () => {
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /if \(moved && mode === 'decorate'\)/);
    assert.match(homes, /engine\.toast\?\.\(swapMsg,\s*3200\)/);
    const buddies = read('public/js/features/buddies-feature.js');
    assert.match(buddies, /function retryLater\(\)/);
    assert.match(buddies, /visibilitychange/);
    const follow = read('public/js/features/follow-mp-feature.js');
    assert.match(follow, /engine\.endWalk\?\.\('follow'\)/);
    assert.equal(refusedText('expired', ''), FOLLOW_TEXT.expired);
    const greeters = read('public/js/features/greeters-feature.js');
    assert.match(greeters, /if \(by && newbie\) line\(`\$\{by\} got \$\{newbie\}!`,\s*3200\)/);
    const doors = read('public/js/features/doors-feature.js');
    assert.match(doors, /if \(!door \|\| pending \|\| entering\) return false;/);
    const rt = read('public/js/features/realtime-feature.js');
    assert.match(rt, /const CROWD_1X_THRESHOLD = 8;/);
    assert.match(rt, /\(client\.players\?\.length \|\| remotes\.size\) \+ 1 >= CROWD_1X_THRESHOLD/);
    const tc = read('public/js/touch-controls.js');
    assert.match(tc, /win\.setTimeout\(reset,\s*360\)/);
  });
});
