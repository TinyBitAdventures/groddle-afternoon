/**
 * SEATSELECT (Austin 2026-11-02): "Short filter menus: yes let's swap all normal selects with the
 * new autocomplete UI." No native <select> menu is left in the game: every select in the play
 * pages (/play/ and /play/online/) and in the level builder is fronted by the game's combobox
 * (js/combobox.js), which keeps the select as the value behind it. js/combobox.js watchSelects
 * fronts each select as it is added, so a new one is covered without a line of its own; this test
 * proves both pages install it, lists where the selects are, and holds the allow-list.
 *
 * The online letter's To (a free-text name with your buddies offered) is a combobox with
 * suggestions (createSuggestBox) in place of its <datalist>, still taking any typed name.
 *
 * Run: node --test tests/game-selects.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const read = (p) => readFileSync(join(root, p), 'utf8');

/**
 * Pages outside the game that keep their selects, and why. Each is a website page, not the game's
 * UI: its selects are already themed by the site's own combobox (encyclopedia/items/combobox.js, warm paper),
 * and without JavaScript the plain select is what a reader gets.
 */
export const NATIVE_SELECT_ALLOW = Object.freeze({
  'public/encyclopedia/items/index.html': 'The item catalog page (a website page): Category and Sold by are themed by items/combobox.js.',
  'public/encyclopedia/items/combobox.js': 'The catalog pages\' own combobox (it names <select> in its comments).',
  'public/encyclopedia/achievements/index.html': 'An encyclopedia page (website): its group picker is themed by items/combobox.js (encyclopedia.js).',
  'public/encyclopedia/animals/index.html': 'An encyclopedia page (website): themed by items/combobox.js.',
  'public/encyclopedia/furniture/index.html': 'An encyclopedia page (website): its Piece and Status pickers are themed by items/combobox.js (encyclopedia.js).',
  'public/encyclopedia/people/index.html': 'An encyclopedia page (website): themed by items/combobox.js.',
  'public/encyclopedia/places/index.html': 'An encyclopedia page (website): themed by items/combobox.js.',
  'public/encyclopedia/quests/index.html': 'An encyclopedia page (website): themed by items/combobox.js.',
  'public/encyclopedia/skills/index.html': 'An encyclopedia page (website): themed by items/combobox.js.',
  'public/encyclopedia/sounds/index.html': 'An encyclopedia page (website): its group picker is themed by items/combobox.js.',
  'public/encyclopedia/buffs/index.html': 'An encyclopedia page (website): themed by items/combobox.js.',
  'public/encyclopedia/feats/index.html': 'An encyclopedia page (website): themed by items/combobox.js.',
  'public/encyclopedia/holidays/index.html': 'An encyclopedia page (website): its Origin picker is themed by items/combobox.js (encyclopedia.js).',
  'public/encyclopedia/imagination/index.html': 'An encyclopedia page (website): themed by items/combobox.js.',
  'public/encyclopedia/recipes/index.html': 'An encyclopedia page (website): themed by items/combobox.js.',
  'public/encyclopedia/stores/index.html': 'An encyclopedia page (website): themed by items/combobox.js.',
  'public/encyclopedia/streets/index.html': 'An encyclopedia page (website): its region picker is themed by items/combobox.js.',
  'public/encyclopedia/wardrobe/index.html': 'An encyclopedia page (website, encyclopedia-wardrobe): its Slot picker is themed by items/combobox.js (encyclopedia.js).',
  'public/encyclopedia/recipes/all/index.html': 'Every recipe, A to Z (website, encyplan): its filters are native selects styled by encyclopedia/planner.css .rz-filters.',
  'public/encyclopedia/recipes/planner/index.html': 'What do I need? (website, encyplan): its Make list is a native select styled by encyclopedia/planner.css .pl-form.',
  'public/encyclopedia/foods/index.html': 'Foods by energy (website, I607): its Tier, Kind and Tool filters are native selects styled by encyclopedia/foods.css.',
  'public/encyclopedia/how/tower-costs/index.html': 'Tower costs calculator (website, I559): its From and To floor pickers are native selects styled by encyclopedia/costs.css.',
  'public/clothing-maker/index.html': 'The Clothing Sandbox (its own page): its pattern group list has the sandbox\'s look (.sb-input).',
  'public/clothing-maker/reskin-panel.js': 'The Clothing Sandbox\'s Reskin panel: its lists have the sandbox\'s look (.sb-input).',
});

/** Where the game makes a select, by file (the count of places in each). */
const GAME_SELECTS = {
  'public/play/index.html': 3, // the achievements' Category and Sort, the Map's region
  'public/play/online/index.html': 3,
  'public/game.js': 3, // the letter's To (solo) and its Attach (solo, online)
  'public/js/skills-panel.js': 1, // the skills' category
  'public/js/features/auctions-feature.js': 2, // Browse by type, Sort
  'public/js/features/street-jobs-feature.js': 1, // the hall's group
  'public/js/features/group-hall-social-feature.js': 1, // the Hall Room's wallpaper, floor and ceiling (hallsocial1203)
  'public/js/features/hall-extras-feature.js': 1, // the hall hopper's Batches go to (hallident: split or the group cabinet)
  'public/js/ui/projects-sheet.js': 1, // the Projects sheet's Roads to a region (G801)
  'public/js/features/home-street-mp-feature.js': 1, // the signpost pole's Pole, Sign and Size (one maker)
  'public/js/features/homes-feature.js': 1, // the Storage Display Box's Display
  'public/js/features/imagination-feature.js': 2, // Your upgrades' Kind and Sort (#1172)
  'public/js/sound-test.js': 2, // Category, What plays
  'public/js/features/sky-orb-feature.js': 1, // the sun and moon preview's QA panel (?skyorbpanel=1, solo): one maker for Style and Size
  'public/js/features/climb-lab-feature.js': 3, // the climb lab panel (?climblab=, solo): Tier, Look, and Go to
  'public/js/features/calendar-feature.js': 2, // the Ur calendar's reminder month and day pickers
  'public/js/features/hall-goals-feature.js': 1, // the Group Hall board motion's duration picker
  'public/js/features/clothing-sets-feature.js': 1, // the clothing sets' Dress picker
  'public/js/note-view.js': 1, // the safety/report dialog's Reason category picker
  'public/js/chat-extras.js': 1, // a chat poll's How long (I1345)
  'public/js/ui/whats-new-window.js': 1, // What's new's Versions tab: the part of the game to show changes for
};
/** The level builder's selects (its own page, /console/builder/, js/builder/editor.js). */
const BUILDER_SELECTS = {
  'public/js/builder/editor.js': 7, // the seventh: a street's shrine (community maps' real systems)
  'public/js/builder/editor-effects.js': 2,
  'public/js/builder/editor-picker.js': 5,
  'public/js/builder/editor-zone.js': 6,
  // The map maker's Upload art panel (community maps phase A+): the layer a player's own piece is meant for.
  'public/js/builder/editor-player-art.js': 1,
  // The map maker's animals and gadgets panels: one maker each, in the editor root the combobox watches.
  'public/js/builder/editor-creatures.js': 1,
  'public/js/builder/editor-gadgets.js': 1,
  // A map's own things and its quests: one maker each, in the same editor root.
  'public/js/builder/editor-own.js': 1,
  'public/js/builder/editor-quests.js': 1,
};

const SELECT = /<select\b|createElement\(\s*['"]select['"]|\bel\(\s*(?:doc,\s*)?['"]select['"]/g;
const SKIP_DIR = new Set(['vendor', 'assets', 'restoration', 'codebase', 'changelog', 'node_modules']);
const GENERATED = /(?:^|\/)(?:data-versions|module-keys)\.js$|-data\.js$|\.min\.js$/;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (!SKIP_DIR.has(name)) walk(p, out);
    } else if (/\.(?:html|m?js)$/.test(name) && !GENERATED.test(p)) out.push(p);
  }
  return out;
}

function selectSites() {
  const sites = {};
  for (const file of walk(pub)) {
    const text = readFileSync(file, 'utf8');
    const n = (text.match(SELECT) || []).length;
    if (n) sites[relative(root, file)] = n;
  }
  return sites;
}

describe('no native select menu is left in the game (SEATSELECT, Austin 2026-11-02)', () => {
  const sites = selectSites();

  it('every select in public/ is a known game or builder site, or on the documented allow-list', () => {
    const known = { ...GAME_SELECTS, ...BUILDER_SELECTS };
    const stray = Object.keys(sites).filter((f) => !(f in known) && !(f in NATIVE_SELECT_ALLOW) && f !== 'public/js/combobox.js');
    assert.deepEqual(stray, [], 'a new select: it is fronted by watchSelects; add it here with what it is');
    for (const [file, n] of Object.entries(known)) assert.equal(sites[file] || 0, n, file);
    for (const file of Object.keys(NATIVE_SELECT_ALLOW)) {
      assert.ok(!file.startsWith('public/play/') && !file.startsWith('public/js/') && file !== 'public/game.js', `${file}: the game's own UI may not keep a native select`);
    }
  });

  it('the play pages front every select, now and as panels add them (js/combobox.js watchSelects)', () => {
    const game = read('public/game.js');
    assert.match(game, /import \{[^}]*\bwatchSelects\b[^}]*\} from '\.\/js\/combobox\.js\?v=[0-9a-f]{8}'/);
    assert.match(game, /watchSelects\(document\.body\)/);
    // Both play pages load game.js, so their static selects (achievements, the Map) are fronted too.
    assert.match(read('public/play/index.html'), /<script type="module" src="game\.js\?v=[0-9a-f]{8}"><\/script>/);
    assert.match(read('public/play/online/index.html'), /id="online-boot" src="js\/online-boot\.js\?v=[0-9a-f]{8}" data-game="game\.js\?v=[0-9a-f]{8}"/);
  });

  it('the level builder fronts its selects with the same combobox, in the builder\'s own look', () => {
    const editor = read('public/js/builder/editor.js');
    assert.match(editor, /from '\.\.\/combobox\.js\?v=[0-9a-f]{8}'/);
    assert.match(editor, /watchSelects\(root, \{ className: 'combo-builder' \}\)/);
    const css = read('public/css/builder.css');
    for (const want of ['.combo-builder', '.combo-list', '.combo-option.is-active', '.combo-native']) assert.ok(css.includes(want), want);
  });

  it('a fronted select keeps the page\'s say: hidden, disabled, options, a value set by code, its label', () => {
    const src = read('public/js/combobox.js');
    assert.match(src, /attributeFilter: \['hidden', 'disabled', 'aria-label', 'title'\], childList: true, subtree: true/);
    assert.match(src, /for \(const prop of \['value', 'selectedIndex'\]\)/);
    assert.match(src, /wrap\.hidden = select\.hidden;\s+input\.disabled = select\.disabled;/);
    assert.match(src, /for \(const label of select\.labels \|\| \[\]\) label\.htmlFor = input\.id;/);
    assert.match(src, /select\.focus = \(o\) => input\.focus\(o\);/);
    // Out of sight but still in the form: never `hidden`, which the page itself uses to show and hide a select.
    assert.match(src, /select\.style\.setProperty\('display', 'none', 'important'\)/);
    assert.doesNotMatch(src, /select\.hidden = true/);
    // A list of its own (multiple, or size > 1) is not a menu: left alone.
    assert.match(src, /!select\.multiple && !\(select\.size > 1\)/);
  });

  it('the online letter\'s To takes any name and offers your buddies, with no <datalist> left', () => {
    const game = read('public/game.js');
    assert.doesNotMatch(game, /<datalist|list="mail-buddy-names"/);
    assert.match(game, /createSuggestBox\(form\.querySelector\('input\[name="recipient"\]'\), \{ suggestions: buddies/);
    const src = read('public/js/combobox.js');
    // Nothing is picked until you move to a row, so Enter on a typed name sends the form.
    assert.match(src, /const currentIndex = free \? -1/);
    assert.match(src, /if \(isOpen && shown\[active\]\) \{\s+e\.preventDefault\(\);\s+choose\(shown\[active\]\);\s+\} else close\(\{ restore: false \}\);/);
  });

  it('each place keeps the look its select had, in Modern and Classic', () => {
    const style = read('public/style.css');
    const classic = read('public/css/classic.css');
    for (const want of ['.skill-tree-toolbar > .combo', '.badge-category-select > .combo', '.combo-native']) assert.ok(style.includes(want), want);
    assert.ok(classic.includes(':is(#skills-panel, #achieve-panel, #make-panel, #map-panel) :is(input[type="search"], input[type="text"], select, .combo-input)'));
    assert.match(read('public/js/features/auctions-feature.js'), /\.auc-tools :is\(select, \.combo-input\)/);
    assert.match(read('public/js/features/street-jobs-feature.js'), /\.sj-hall :is\(select,\s*\.combo-input\)/);
    assert.match(read('public/js/sound-test.js'), /\.sound-test \.combo/);
  });
});
