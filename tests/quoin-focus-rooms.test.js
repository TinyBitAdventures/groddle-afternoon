/**
 * #2161 (after #2119): Quoin Focus in every place that makes its own quoins. The quest rooms take their own (js/quest-rooms),
 * and each left a refused quoin only for the day's limit, so a grey one was hidden and counted for nothing. Now the shared
 * touch (quest-rooms/kit.js touchesQuoin) is no touch while Quoin Focus ignores the kind. A new room or feature that makes
 * quoins without asking, and is not listed here with its reason, fails this file.
 * Run: node --test tests/quoin-focus-rooms.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fakeClock, fakeRoomCtx } from './room-autoplay-harness.js';
import { Display } from './fake-scene.js';
import { EVERY_QUOIN_ROOMS } from '../public/js/quoin-focus.js?v=bbaa46fd';
import { quoinFocusFeature } from '../public/js/features/quoin-focus-feature.js?v=cd968143';
import { room as light } from '../public/js/quest-rooms/light-perspective.js?v=da176634';
import { room as tile } from '../public/js/quest-rooms/tile-puzzle.js?v=962eb862';
import { room as mental } from '../public/js/quest-rooms/mental-block.js?v=8a46ac86';
import { room as color } from '../public/js/quest-rooms/color-unblocking.js?v=b3f12d8b';
import { room as radiant } from '../public/js/quest-rooms/radiant-glare.js?v=32d862cc';
import { room as tree } from '../public/js/quest-rooms/top-of-tree.js?v=197deb67';

const js = join(import.meta.dirname, '../public/js');
const read = (rel) => readFileSync(join(js, rel), 'utf8');
/** The code without its comments. */
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
const roomFiles = readdirSync(join(js, 'quest-rooms')).filter((f) => f.endsWith('.js'));
const features = read('features/quest-instances-feature.js');
/** room id by file, from the runtime's own list. */
const roomIds = Object.fromEntries([...features.matchAll(/^ {2}(\w+): \(\) => import\('\.\.\/quest-rooms\/([\w-]+\.js)/gm)].map((m) => [m[2], m[1]]));

/** Places outside the quest rooms that make or take quoins of their own: whether each asks, or why every kind is taken. */
const ASKS = ['../game.js', 'features/puzzles-feature.js', 'features/purple-journey-feature.js', 'features/quest-instances-feature.js'];
const TAKES_ALL = {
  'features/races-feature.js': 'a race: every quoin is collected',
  'features/puzzle-scenes-feature.js': 'Beam Me Down is a Paradise ticket: every quoin is collected',
  'paradise-flight.js': 'Paradise: every quoin is collected',
  'features/newxp-feature.js': 'the tutorial and the islands: each quoin is a step of the story, before any card can be bought',
  'features/climb-lab-feature.js': 'a tally for the climb in the test lab; nothing is paid',
};
const RULES_ONLY = ['quoins.js', 'puzzle-triggers.js', 'quest-rooms/kit.js', 'ui/quoin-focus-window.js', 'ui/quoin-panel.js'];

describe('#2161 every place with quoins of its own asks Quoin Focus, or says why not', () => {
  it('quest rooms: their quoins come from ctx.quoinSprite and are touched through kit.js touchesQuoin only', () => {
    const making = [];
    for (const file of roomFiles) {
      if (file === 'kit.js') continue;
      const src = code(read(`quest-rooms/${file}`));
      assert.ok(!/QUOIN_SHEET|quoinTouches\(|from '\.\.\/quoins\.js[^']*'/.test(src.replace(/import \{[^}]*\} from '\.\.\/quoins\.js[^']*';/g, (m) => (/collectQuoin|quoinTouches|QUOIN_SHEET/.test(m) ? m : ''))), `${file}: no quoin drawn or touched past the room context`);
      const takes = src.split('ctx.collectQuoin(').length - 1;
      const touches = (src.match(/touchesQuoin\((?:ctx|c)\b/g) || []).length;
      if (!takes && !/spawnQuoins\(ctx/.test(src)) continue;
      making.push(file);
      assert.ok(!takes || touches >= 1, `${file}: takes quoins without touchesQuoin, so Quoin Focus is never asked`);
      assert.ok(touches >= takes, `${file}: ${takes} takes, ${touches} touches`);
    }
    for (const f of ['light-perspective.js', 'tile-puzzle.js', 'mental-block.js', 'color-unblocking.js', 'picto-pattern.js', 'radiant-glare.js', 'puzzle-kit.js', 'clubhouse.js', 'gwendolyn.js', 'esquibeth.js', 'le-miserable.js', 'an-autumn-day.js', 'top-of-tree.js', 'rainbow-run.js']) assert.ok(making.includes(f), f);
  });

  it('everything else that draws, touches or pays quoins is on one of the two lists', () => {
    const seen = [];
    const walk = (dir) => {
      for (const e of readdirSync(join(js, dir), { withFileTypes: true })) {
        const rel = dir ? `${dir}/${e.name}` : e.name;
        if (e.isDirectory()) { if (rel !== 'quest-rooms') walk(rel); } else if (e.name.endsWith('.js')) seen.push(rel);
      }
    };
    walk('');
    for (const rel of [...seen, '../game.js']) {
      const src = code(read(rel));
      if (!/\bQUOIN_SHEET\b|\bquoinTouches\(|\bcollectQuoin\(|\bquoinsInReach\(/.test(src) || RULES_ONLY.includes(rel)) continue;
      assert.ok(ASKS.includes(rel) !== rel in TAKES_ALL, `${rel} makes quoins: ask 'quoinIgnored' before a touch and 'quoinTint' for the grey, or list it here with its reason`);
      if (ASKS.includes(rel)) for (const hook of ['quoinIgnored', 'quoinTint']) assert.ok(src.includes(`'${hook}'`), `${rel} asks ${hook}`);
    }
  });

  it('the exempt rooms are real ones, and Rainbow Run is the only one', () => {
    assert.deepEqual(Object.keys(EVERY_QUOIN_ROOMS), ['rainbow_run']);
    for (const id of Object.keys(EVERY_QUOIN_ROOMS)) assert.ok(Object.values(roomIds).includes(id), id);
    const engine = { pc: { imaginationUpgrades: ['quoin_focus'] }, streetTsid: 'QI_X', questInstanceHere: () => true, transientInstance: () => true, setData() {}, save() {} };
    quoinFocusFeature.restore({ ignored: ['mood'] });
    const asks = (answer, over = {}) => quoinFocusFeature.quoinIgnored({ typeId: 'mood' }, { ...engine, ...over, query: (h) => (h === 'questRoomQuoins' ? answer : null) });
    // A room drawn as a scene holds no instance: game.js questInstanceHere is false there and transientInstance true.
    assert.equal(asks('kinds', { questInstanceHere: () => false }), true, 'a room of its own leaves it');
    assert.equal(asks(null), true, 'so does a quest on a street');
    assert.equal(asks('all'), null, 'Rainbow Run collects it');
    assert.equal(asks(null, { questInstanceHere: () => false }), null, 'Paradise collects it');
    quoinFocusFeature.restore(null);
  });

  it('the runtime gives every room the same answer', () => {
    assert.match(features, /ignoresQuoin: \(type\) => engine\.query\?\.\('quoinIgnored', \{ typeId: type \}, engine\) === true/);
    assert.match(features, /if \(c\.ignoresQuoin\(type\)\) \{\s*return \{ ok: false, ignored: true/);
    assert.match(features, /questRoomQuoins\(\) \{\s*if \(!run \|\| heldNow\(\)\) return null;\s*return Object\.hasOwn\(EVERY_QUOIN_ROOMS, run\.roomId\) \? 'all' : 'kinds';/);
  });
});

describe('#2161 walked through, an ignored quoin stays and the others go', () => {
  for (const [name, room, stage] of [
    ['Walk Toward the Light', light, null], ['B.T.C Room #3', tile, null], ['Mental Block', mental, 'main'], ['Mental Block 2', mental, 'mb2'],
    ['Color Unblocking', color, null], ['Radiant Glare', radiant, null], ['The High Jumper', tree, null],
  ]) {
    it(name, () => {
      const clock = fakeClock().install();
      try {
        const ctx = fakeRoomCtx(room, { clock, stage });
        ctx.engine.buildStreetScene = () => new Display();
        ctx.engine.entityLayer = new Display();
        ctx.engine.updateHud = () => {};
        ctx.converse = async () => null;
        ctx.count = () => 0;
        const paid = [];
        let ignored = '';
        ctx.ignoresQuoin = (type) => type === ignored;
        ctx.collectQuoin = (type) => { paid.push(type); return { ok: true, amount: 1 }; };
        room.build(ctx, stage);
        room.enter(ctx);
        const quoins = ctx.data.quoins;
        assert.ok(quoins.length > 1);
        const kinds = [...new Set(quoins.map((q) => q.type || 'xp'))];
        ignored = kinds[0];
        const pass = () => { for (const q of quoins) { ctx.place(q.x, q.y + 50); clock.advance(16); room.tick(ctx, 16, Date.now()); } };
        pass();
        assert.ok(quoins.some((q) => (q.type || 'xp') === ignored));
        for (const q of quoins) assert.equal(Boolean(q.taken), (q.type || 'xp') !== ignored, `${q.type} at ${q.x}, ${q.y}`);
        assert.ok(quoins.filter((q) => !q.taken).every((q) => !q.spr || q.spr.visible !== false), 'still drawn');
        assert.ok(!paid.includes(ignored));
        // Collected again: the same quoins are there to take.
        ignored = '';
        pass();
        assert.ok(quoins.every((q) => q.taken));
      } finally {
        clock.restore();
      }
    });
  }
});
