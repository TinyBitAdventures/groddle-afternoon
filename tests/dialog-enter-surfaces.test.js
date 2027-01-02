/**
 * DIALOGENTER sweep (Austin 2026-12-11: a Bubble Tree's talk took no Enter, R8). Every modal the game shows a
 * player is listed here, in one place, and a new one fails this test until it is added:
 * - CONVERSATIONS: cards that ask the player something (a talk, an offer, a prompt, a lesson page, a trade).
 *   Each must answer Enter: through the one rule (js/ui/enter-primary.js: `data-enter-primary` /
 *   `ENTER_PRIMARY` on its default choice, the other choices `data-enter-choice`), or, named here, its own key
 *   handler that predates it (the screens, the VOG overlay, a card that focuses its choice). `enter` and
 *   `escape` are the source evidence, checked in `file`.
 * - WINDOWS: panels, pickers, forms and start screens that are not conversations, each with its reason.
 * The modal roots are found by scanning public/js/**, game.js and play/index.html for aria-modal="true".
 * Run: node --test tests/dialog-enter-surfaces.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const read = (p) => readFileSync(join(pub, p), 'utf8');

/** Conversation-like modals: each answers Enter (and Escape where it has a way out). */
export const CONVERSATIONS = [
  { id: 'quest-card', file: 'game.js', what: 'the quest card: talks (trees, rocks, spirits, vendors), offers, prompts, modal engine.prompt, shrine confirms', enter: /const enter = questCardEnter\(\{[\s\S]{0,300}next\.toggleAttribute\(ENTER_PRIMARY, enter\.primary === 'next'\);[\s\S]{0,4000}modal\.hidden = false;\n[^\n]*\n\s*resetEnterHighlight\(modal\);/, escape: /if \(isQuestDialogueOpen\(\)\) \{\s*closeQuestDialogue\(\{ dismiss: true \}\);/ },
  { id: 'quest-card markup', file: 'play/index.html', root: 'quest-dialogue', enter: /id="quest-dialogue-next"/, escape: /id="quest-dialogue-cancel"/ },
  { id: 'qi-dialogue', file: 'js/features/quest-instances-feature.js', what: 'a quest instance\'s conversation and choice pages (Magic Rock, rooms, Keycutter Tonic)', enter: /const primaryAt = Math\.max\(0, opts\.findIndex\(\(o\) => o\.current\)\);[\s\S]{0,700}b\.setAttribute\(i === primaryAt \? ENTER_PRIMARY : ENTER_CHOICE, ''\);/, escape: /event\.key === 'Escape' && dialog\.escape/ },
  { id: 'rook-museum-exhibit', file: 'play/index.html', root: 'rook-museum-exhibit', what: 'the Museum of the Rook\'s lesson pages', enter: /id="rook-museum-exhibit-next" class="btn-glitch-primary" data-enter-primary>/, escape: /id="rook-museum-exhibit-close"/ },
  { id: 'rook-museum-exhibit arm', file: 'game.js', enter: /if \(panel\?\.hidden\) armEnterCard\(panel\);/, escape: /if \(isRookMuseumExhibitOpen\(\)\) \{\s*closeRookMuseumExhibit\(\);/ },
  { id: 'rube-trade', file: 'js/features/rube-feature.js', what: 'the Rube\'s trade (npc_rube.js 246-251)', enter: /setAttribute\(i === 0 \? ENTER_PRIMARY : ENTER_CHOICE, ''\)/, escape: /event\.key !== 'Escape'[\s\S]{0,200}out\.click\(\)/ },
  { id: 'party-modal', file: 'js/features/party-spaces-feature.js', what: 'a party pack\'s instructions, the party ATM, an invite', enter: /x\.setAttribute\(x === first \? ENTER_PRIMARY : ENTER_CHOICE, ''\)/, escape: /event\.key !== 'Escape' \|\| !modal\?\.cancel/ },
  { id: 'item-info', file: 'js/ui/item-info-window.js', what: 'Get Info (a new item\'s card)', enter: /data-item-info-ok data-enter-primary/, escape: /Escape/ },
  { id: 'giant-meets', file: 'js/features/shrine-hint-feature.js', what: 'a Giant introduces itself (I1663): one button, which has the focus, and the award screens\' keys (screen-fx.js screenInput)', enter: /button\.focus\?\.\(\{ preventScroll: true \}\);[\s\S]{0,300}screenInput\(el, \{ button \}\)/, escape: /screenInput\(el, \{ button \}\)/ },
  { id: 'whats-new', file: 'js/ui/whats-new-window.js', what: 'What\'s new', enter: /'data-enter-primary': ''/, escape: /Escape/ },
  { id: 'tower-elevator', file: 'js/features/home-tower-feature.js', what: 'the Tower elevator\'s floors (#1544, its own keys: arrows move, Enter rides the lit floor, the last floor lit first, Escape closes; LocationSelectorDialog.as 550-592)', enter: /if \(k === 'Enter' \|\| k === ' ' \|\| k === 'Spacebar'\) \{[\s\S]{0,80}if \(at >= 0\) return \{ go: true \};/, escape: /e\.key === 'Escape' && panel && !panel\.hidden/ },
  { id: 'subway-dialog', file: 'js/features/subway-feature.js', what: 'the subway\'s cards (its own keys: arrows cycle, Enter chooses, Escape closes; Dialog.as)', enter: /k === 'Enter' && count > 0 \? \{ move: 0 \}/, escape: /Escape/ },
  { id: 'rook-attack offer', file: 'js/features/rook-attack-feature.js', what: 'the rook attack\'s offer panel (its own keys)', enter: /e\.key === 'Enter' \|\| e\.key === ' '/, escape: /'Escape'/ },
  { id: 'game-splash', file: 'js/game-splash.js', what: 'a game_splash_screen (its own keys)', enter: /e\.key !== 'Enter' && e\.key !== 'Escape'/, escape: /'Escape'/ },
  { id: 'play-here', file: 'js/play-here-prompt.js', what: '"Play here?" when the game is open in another tab (its one button has the keys)', enter: /e\.key === 'Enter' \|\| e\.key === ' '/, escape: /./ },
  { id: 'img-reveal', file: 'js/img-reveal.js', what: 'the iMG reveal card (its button takes the focus)', enter: /btn\.focus\(\{ preventScroll: true \}\)/, escape: /./ },
  { id: 'enter-chooser', file: 'js/enter-chooser.js', what: 'the Enter chooser (its own keys: Enter, Space, E choose)', enter: /CHOOSE_KEYS = new Set\(\['Enter'/, escape: /'Escape'/ },
  { id: 'gnome card', file: 'js/features/garden-gnome-feature.js', what: 'the garden gnome\'s teach card (its first choice or field takes the focus)', enter: /\(wrap\.querySelector\('input'\) \|\| wrap\.querySelector\('button\.verb-choice'\)\)\?\.focus\?\.\(\)/, escape: /ev\.key === 'Escape'/ },
  { id: 'butler', file: 'js/features/butler-feature.js', what: 'the butler\'s card (its own Enter)', enter: /e\.key === 'Enter'/, escape: /'Escape'/ },
];

/** Not conversations: windows, panels, pickers with their own keys, name forms (Enter submits), start screens. */
export const WINDOWS = {
  'js/avatar-builder-ui.js': 'the avatar builder and its leave check: a full screen of its own',
  'js/classic/classic-hub.js': 'Classic\'s Imagination hub (a window)',
  'js/classic/classic-prefs.js': 'Classic Preferences (a window)',
  'js/features/account-backup-feature.js': 'the account panel (a window)',
  'js/features/animal-husbandry-feature.js': 'naming an animal: a form, Enter submits the name',
  'js/features/craftybot-feature.js': 'the Crafty Bot panel and its label (windows)',
  'js/features/crowns-feature.js': 'Game of Crowns\' ready screen: Click to Start, as Glitch\'s',
  'js/features/cubimal-race-feature.js': 'naming a cubimal: a form, Enter submits the name',
  'js/features/heli-kitties-feature.js': 'naming a kitty: a form, Enter submits the name',
  'js/features/hog-haul-mp-feature.js': 'the Hog Haul ready screen: Click to Start, as Glitch\'s',
  'js/features/home-street-mp-feature.js': 'the home street panel (a window)',
  'js/features/home-tower-feature.js': 'the Tower Project and Customize panels (windows); its elevator floors are in CONVERSATIONS (tower-elevator)',
  'js/features/host-event-feature.js': 'the Host an Event planner, style picker, and guest controls (windows)',
  'js/features/imagination-feature.js': 'the Imagination window',
  'js/features/key-ring-feature.js': 'the Key Ring (a window): its open tab takes the focus',
  'js/features/mayhem-feature.js': 'Mayhem\'s ready screen: Click to Start, as Glitch\'s',
  'js/features/neighbours-mp-feature.js': 'House Keys and the butler keys panels (windows)',
  'js/features/player-verbs-mp-feature.js': 'a player\'s verb menu (the verb menu\'s own keys)',
  'js/features/potions-feature.js': 'naming a sauce: a form, Enter submits',
  'js/features/races-feature.js': 'a race\'s ready screen and store: Click to Start, as Glitch\'s',
  'js/features/snap-frame-feature.js': 'the snap frame window',
  'js/features/snaps-feature.js': 'Snaps and the snap viewer (windows)',
  'js/features/street-jobs-feature.js': 'the street project window',
  'js/features/street-minimap-feature.js': 'the minimap sheet',
  'js/features/tester-lab-feature.js': 'the Tester Lab workbench, keepsakes, and clearance panels (windows)',
  'js/note-view.js': 'a note: a form (Enter is a new line)',
  'js/quest-rooms/firefly-whistle.js': 'the whistle code: a form, Enter submits',
  'js/ui/chat-snap-viewer.js': 'a Snap from a chat line, over the game (a picture viewer, as the album\'s)',
  'js/ui/encyclopedia-sheet.js': 'the site page viewer',
  'js/ui/find-sellers-window.js': 'Find sellers (a window)',
  'js/ui/imagination-hub.js': 'the Imagination hub (a window)',
  'js/ui/name-prompt.js': 'a name: a form, Enter submits',
  'js/ui/picture-lightbox.js': 'a picture viewer',
  'js/ui/quoin-focus-window.js': 'Quoin Focus (a window): its close button takes the focus',
  'js/ui/reports-sheet.js': 'Report a bug (a window)',
  'js/ui/settings-window.js': 'Settings (a window)',
  'js/ui/social-window.js': 'the Social window',
  'js/ui/style-shot-window.js': 'street and yard style preview lightbox (a window)',
  // play/index.html roots
  'hog-haul-ready': 'the Hog Haul ready screen: Click to Start, as Glitch\'s',
  'feed-picker': 'Feed: a picker with its own keys (arrows, Enter, Escape)',
  'emotional-bear-picker': 'the Emotional Bear picker: its first target takes the focus',
  'home-panel': 'the home panel (a window)',
  'mail-panel': 'the mailbox (a window)',
  'js/ui/finder-window.js': 'the Finder: a search field, Enter shows the lit place; its trip card has its button focused',
};

const OPENS_MODAL = /(?<![[\w])aria-modal['"]?\s*[:=,]\s*['"]?true|setAttribute\('aria-modal', (?:'true'|modal \?)/;

function jsFiles(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...jsFiles(p));
    else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}

describe('DIALOGENTER: every modal answers Enter or is named as not a conversation', () => {
  const listed = new Set([...CONVERSATIONS.map((c) => c.root || c.file), ...Object.keys(WINDOWS)]);

  it('every file that opens a modal (aria-modal true) is listed', () => {
    const files = [...jsFiles(join(pub, 'js')), join(pub, 'game.js')].map((f) => relative(pub, f)).filter((f) => OPENS_MODAL.test(read(f)));
    assert.ok(files.length > 30, `found ${files.length}`);
    const unlisted = files.filter((f) => f !== 'game.js' && !listed.has(f));
    assert.deepEqual(unlisted, [], 'a new modal: add it to CONVERSATIONS (with its Enter) or WINDOWS (with why) in this file');
  });

  it('every modal in play/index.html is listed by id', () => {
    const html = read('play/index.html');
    const ids = [...html.matchAll(/<[^>]*\bid="([^"]+)"[^>]*aria-modal="true"/g)].map((m) => m[1]);
    assert.ok(ids.includes('quest-dialogue'));
    assert.deepEqual(ids.filter((id) => !listed.has(id)), [], 'add it to CONVERSATIONS or WINDOWS');
  });

  for (const c of CONVERSATIONS) {
    it(`${c.id}: answers Enter${c.escape ? ' and Escape' : ''}`, () => {
      const src = read(c.file);
      assert.match(src, c.enter, `${c.file}: no Enter`);
      if (c.escape) assert.match(src, c.escape, `${c.file}: no Escape`);
    });
  }

  it('the one rule: a choice list is marked from its first choice, each page starts on its default, the ring is drawn in both skins', () => {
    const helper = read('js/ui/enter-primary.js');
    assert.match(helper, /export function highlightedChoice\(/);
    assert.match(helper, /export function enterMoveTarget\(/);
    assert.match(helper, /if \(act === 'pressed'\) highlightedChoice\(topEnterCard\(doc\), doc\)\?\.click\(\);/);
    assert.match(read('style.css'), /@media \(hover: hover\) and \(pointer: fine\) \{\n\s+\[data-enter-highlight\]:not\(:focus-visible\) \{ outline: 2px solid var\(--focus\)/);
    assert.match(read('css/classic.css'), /:root\[data-ui="classic"\] \[data-enter-highlight\]:not\(:focus-visible\) \{ outline: 2px solid var\(--c-classic-focus\)/);
    // A held Enter never reaches a card twice: js/key-repeat.js drops Enter's repeats before any handler.
    assert.ok(!/'Enter'/.test(read('js/key-repeat.js').match(/REPEAT_KEYS = new Set\(\[([\s\S]*?)\]\)/)[1]));
  });

  it('a talk (anything told from the conversations record) passes talk: true, so its Close is not the default', () => {
    for (const f of ['js/features/conversations-feature.js', 'js/features/street-spirits-feature.js']) {
      const src = read(f);
      const calls = src.split('engine.scriptedDialogue({').slice(1).map((c) => c.slice(0, 600));
      assert.ok(calls.length >= 1, f);
      for (const call of calls) if (/cancelable: true/.test(call)) assert.match(call, /talk: true/, `${f}: a talk without talk: true`);
    }
  });
});
