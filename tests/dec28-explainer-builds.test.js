/**
 * Regression suite for Dec 28 explainer-approved builds:
 * - #1977: Hold Down to land on wall-shrooms without bouncing
 * - Ghost Snaps visibility boost helper in game.js
 * - Mailboxes in Map Search (finder.js + finder.json)
 * - /afk slash command (slash-commands.js + slash-commands-feature.js)
 * - Game of Crowns live minimap gold dot (crowns-feature.js + street-minimap.js)
 * - Multiplayer Races clickable `Accept?` link in Local Chat (chat-game-links.js + races-feature.js)
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { inWallShroomContact } from '../public/js/location-events.js?v=51d98b1c';
import { FINDER_KIND_ORDER, searchFinder } from '../public/js/finder.js?v=bc799bdf';
import { COMMAND_HELP, REMAKE_COMMANDS, slashPlan } from '../public/js/slash-commands.js?v=7aa8f0ad';
import { gameLinkSegments, raceAcceptChatLink } from '../public/js/chat-game-links.js?v=f6935cd8';
import { GAME_LINK_TIPS } from '../public/js/chat-links.js?v=b227b1a5';
import { dotLook } from '../public/js/ui/street-minimap.js?v=98065056';

const ROOT = join(import.meta.dirname, '..');

describe('#1977: hold Down to land on wall-shrooms without bouncing', () => {
  const box = { id: 'shroom_1', x: 500, y: 300, w: 60, h: 40, kind: 'wall_shroom' };

  it('suppresses wall-shroom bounce contact while holdingDown is true', () => {
    assert.equal(inWallShroomContact(box, 500, 300, 0, { holdingDown: false }), true);
    assert.equal(inWallShroomContact(box, 500, 300, 0, { holdingDown: true }), false);
    assert.equal(inWallShroomContact(box, 500, 300, 120, { holdingDown: false }), true);
    assert.equal(inWallShroomContact(box, 500, 300, 120, { holdingDown: true }), false);
  });

  it('wires engine.holdingDown in game.js and location-events-feature.js', () => {
    const game = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
    const feat = readFileSync(join(ROOT, 'public/js/features/location-events-feature.js'), 'utf8');
    assert.match(game, /get holdingDown\(\)/);
    assert.match(feat, /engine\.holdingDown/);
  });
});

describe('Ghost Snaps visibility helper', () => {
  it('wraps snapshotView capture in withSnapPhantomVisibility and clears phantomMemoryOverlay on street unload', () => {
    const game = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
    assert.match(game, /function withSnapPhantomVisibility\(fn\)/);
    assert.match(game, /withSnapPhantomVisibility\(\(\) => withoutHighlights\(\(\) => stageCanvas/);
    assert.match(game, /phantomMemoryOverlay = null;/);
  });
});

describe('Mailboxes in Map Search', () => {
  it('includes Mailboxes in FINDER_KIND_ORDER and built finder.json', () => {
    assert.ok(FINDER_KIND_ORDER.includes('Mailboxes'));
    const data = JSON.parse(readFileSync(join(ROOT, 'public/assets/content/finder.json'), 'utf8'));
    const { hits } = searchFinder(data, 'mailbox');
    assert.ok(hits.some((h) => h.id === 'npc_mailbox' && h.thing?.kind === 'Mailboxes' && (h.thing?.streets?.length || 0) > 100), 'expected npc_mailbox across 100+ streets');
  });
});

describe('/afk slash command', () => {
  it('plans /afk as an AFK toggle and documents it in COMMAND_HELP', () => {
    assert.ok('/afk' in REMAKE_COMMANDS);
    assert.ok(COMMAND_HELP.some((row) => row[0] === '/afk'));
    const plan = slashPlan('/afk');
    assert.equal(plan?.afk, true);
    const feat = readFileSync(join(ROOT, 'public/js/features/slash-commands-feature.js'), 'utf8');
    assert.match(feat, /plan\.afk[\s\S]*?toggleAfk/);
  });
});

describe('Game of Crowns live minimap gold crown-holder dot', () => {
  it('renders custom colorGroup on kind=item markers in street-minimap.js; crowns-feature colours the wearer (I1062, arena-minimap-i1062.test.js)', () => {
    const look = dotLook({ kind: 'item', colorGroup: '#ffd616' });
    assert.equal(look.fill, '#ffd616', 'expected gold dot fill');
    const crowns = readFileSync(join(ROOT, 'public/js/features/crowns-feature.js'), 'utf8');
    assert.ok(/minimapArena\(engine\)/.test(crowns) && /CROWN_DOT = '#ffd616'/.test(crowns));
  });
});

describe('Multiplayer Races clickable Accept? link in Local Chat', () => {
  it('builds and parses race_accept links and wires acceptRaceChallenge in races-feature.js', () => {
    const link = raceAcceptChatLink(42);
    const segs = gameLinkSegments(`Ada is looking for a challenger. ${link}`);
    const parsed = segs.find((s) => s.link?.kind === 'race_accept');
    assert.deepEqual(parsed, { text: 'Accept?', link: { kind: 'race_accept', id: '42' } });
    assert.ok(GAME_LINK_TIPS.race_accept);
    const races = readFileSync(join(ROOT, 'public/js/features/races-feature.js'), 'utf8');
    assert.match(races, /raceAcceptChatLink\(from\)/);
    assert.match(races, /acceptRaceChallenge\(fromId, engine\)/);
  });
});
