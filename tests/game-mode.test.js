/**
 * Multiplayer phase 1: the mode flag (js/game-mode.js), the start card's
 * Solo / Multiplayer choice (newxp-feature.js showStartCard) and the
 * /play/online/ entry page that strips demo and QA params in multiplayer
 * (phase 2: generated from play/index.html with a sign-in gate over the shell).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

import {
  GAME_MODE,
  GAME_MODES,
  MULTIPLAYER,
  MULTIPLAYER_ENTRY_PATH,
  SOLO,
  isSolo,
  multiplayerEntryUrl,
  resolveGameMode,
} from '../public/js/game-mode.js?v=3c344dd8';

const pub = join(import.meta.dirname, '..', 'public');
const read = (rel) => readFileSync(join(pub, rel), 'utf8');

describe('mode flag', () => {
  it('is solo unless an entry page declares multiplayer', () => {
    assert.deepEqual(GAME_MODES, ['solo', 'multiplayer']);
    assert.equal(GAME_MODE, SOLO, 'node, like /play/, declares nothing');
    assert.equal(resolveGameMode({}), SOLO);
    assert.equal(resolveGameMode(undefined), SOLO);
    assert.equal(resolveGameMode({ GRODDLE_MODE: 'multiplayer' }), MULTIPLAYER);
    for (const odd of ['Multiplayer', 'online', '1', true, { toString: () => 'multiplayer' }]) {
      assert.equal(resolveGameMode({ GRODDLE_MODE: odd }), SOLO, String(odd));
    }
    assert.equal(resolveGameMode({ GRODDLE_MODE: 'multiplayer', groddlePractice: true }), SOLO, 'practice copies are solo');
    const hostile = Object.defineProperty({}, 'GRODDLE_MODE', { get() { throw new Error('no'); } });
    assert.equal(resolveGameMode(hostile), SOLO);
    assert.equal(isSolo(SOLO), true);
    assert.equal(isSolo(MULTIPLAYER), false);
  });

  it('no query param can switch a page to multiplayer', () => {
    const src = read('js/game-mode.js').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
    assert.doesNotMatch(src, /location\.search|URLSearchParams\(location/);
  });

  it('is engine.mode and the canvas data-mode in game.js', () => {
    const game = read('game.js');
    assert.match(game, /import \{ GAME_MODE(?:, isSolo)? \} from '\.\/js\/game-mode\.js\?v=[0-9a-f]{8}';/);
    assert.match(game, /const engine = \{\n\s*PIXI,[\s\S]{0,160}\n\s*mode: GAME_MODE,/);
    assert.match(game, /app\.canvas\.dataset\.mode = GAME_MODE;/);
  });

  it('picks the save store', () => {
    // Multiplayer gets the Minn store; solo the browser store (frozen by a backup restore).
    assert.match(read('js/save-store.js'), /export const saveStore = GAME_MODE === MULTIPLAYER\n\s*\? createSaveStore\(GAME_MODE\)\n\s*: \(\(\) => \{\n\s*const browser = createBrowserSaveStore\(\);/);
  });
});

describe('the Play page chooses: sign in, or Play solo (Austin 2026-10-26)', () => {
  it('a new solo game goes straight to the tutorial choice; /play/ asks nothing more', () => {
    const f = read('js/features/newxp-feature.js');
    assert.doesNotMatch(f, /mountModeChoice|offersModeChoice|game-mode\.js/);
    // Existing saves (hadSave) and autostart/newxp routes never get a card, as before; nor a level
    // builder play-test or a player's map (?draft=, ?mapdraft=), where the tutorial would leave the map.
    assert.match(f, /if \(wantsStartCard\(\{ started: engine\.started, hadSave, param: \(k\) => engine\.param\(k\) \}\)\) showStartCard\(engine\);/);
    assert.match(f, /if \(started \|\| hadSave\) return false;\n  return !param\('autostart'\) && !param\('newxp'\) && !param\('draft'\) && !param\('mapdraft'\);/);
    const card = f.slice(f.indexOf('function showStartCard'), f.indexOf('/* Feature  '));
    assert.match(card, /\n  tutorialChoice\(\);\n\}/);
    assert.match(card, /Start with the tutorial<\/button>[\s\S]*Skip to Ur<\/button>/);
  });

  it('the Menu still links a solo game to the Play page', () => {
    assert.equal(MULTIPLAYER_ENTRY_PATH, 'play/online/');
    // play/index.html has <base href="../">, so document.baseURI is the site root.
    assert.equal(multiplayerEntryUrl('https://groddle.localhost/'), 'https://groddle.localhost/play/online/');
    assert.equal(multiplayerEntryUrl('http://127.0.0.1:8790/sub/'), 'http://127.0.0.1:8790/sub/play/online/');
  });

  it('the sign-in offers Play solo; a signed-in player picks Play as <name> or Play solo, once a tab', () => {
    const boot = read('js/online-boot.js');
    assert.match(boot, /title: 'Or play solo',\n\s+body: 'Your own scrap of Ur, saved in this browser\. No account needed\.',\n\s+button: 'Play solo',/);
    assert.match(boot, /if \(state === 'signed-out'\) \{\n\s+const solo = el\('section', \{ class: 'online-solo'/);
    // Once a tab, per character (alternate characters, 2026-11-12): another tab's switch shows the card again.
    assert.match(boot, /if \(!continuedHere\(session\.player\?\.id\)\) \{\n\s+[\s\S]{0,260}?const characters = await account\.characters\(\{ looks: true \}\)\.catch\(\(\) => null\);[\s\S]{0,1400}?chooseOnScene\(gate, opts, loading\)\)\) showGate\(gate, 'choose', opts\)/);
    assert.match(boot, /play: \(name\) => `Play as \$\{name\}`/);
    assert.match(boot, /c\.name \? CHARACTER_COPY\.play\(c\.name\) : 'Play'/);
    assert.match(boot, /const onSignedIn = \(r\) => \{\n\s*const asks = signInAsks\(r\?\.how\);\n\s*markContinued\(!asks\);\n\s*if \(verifyLinkFrom\(location\.hash\)\) history\.replaceState\(history\.state, '', location\.pathname\);\n\s*boot\(\{ justSignedIn: asks \}\);\n\s*\};/);
  });

  it('uses plain copy with no em-dashes', () => {
    // Player-facing words only: comments copied from play/index.html are not shown.
    assert.doesNotMatch(read('play/online/index.html').replace(/<!--[\s\S]*?-->/g, ''), /—/);
    assert.doesNotMatch(read('js/online-boot.js').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ''), /—/);
  });
});

describe('/play/online/ entry page', () => {
  const html = read('play/online/index.html');
  const markup = html.replace(/<!--[\s\S]*?-->/g, '');
  const script = html.match(/<script id="mode-entry">([\s\S]*?)<\/script>/)[1];

  function run({ mode = 'multiplayer', search = '', hash = '', replaceThrows = false } = {}) {
    const calls = [];
    const location = { pathname: '/play/online/', search, hash, replace(url) { calls.push(['replace', url]); } };
    const history = {
      state: null,
      replaceState(state, title, url) {
        calls.push(['replaceState', url]);
        if (replaceThrows) throw new Error('SecurityError');
        const u = new URL(url, 'https://groddle.localhost');
        location.pathname = u.pathname;
        location.search = u.search;
        location.hash = u.hash;
      },
    };
    const window = { location, history };
    const document = { documentElement: { getAttribute: (n) => (n === 'data-mode' ? mode : null) } };
    vm.runInNewContext(script, { window, document });
    return { window, location, calls };
  }

  it('declares multiplayer and strips every demo/QA param before game.js', () => {
    const { window, location, calls } = run({ search: '?autostart=1&questdemo=phantom&resetgame=1&practice=1', hash: '#top' });
    assert.equal(window.GRODDLE_MODE, 'multiplayer');
    assert.equal(resolveGameMode(window), MULTIPLAYER);
    assert.deepEqual(calls, [['replaceState', '/play/online/#top']]);
    assert.equal(location.search, '');
    assert.equal([...new URLSearchParams(location.search).keys()].length, 0, 'engine.param sees nothing');
  });

  it('does nothing to a clean URL', () => {
    const { calls } = run({ search: '' });
    assert.deepEqual(calls, []);
  });

  it('stays behind the mode flag: a solo page keeps its query', () => {
    const { window, calls } = run({ mode: 'solo', search: '?questdemo=phantom' });
    assert.equal(window.GRODDLE_MODE, 'solo');
    assert.deepEqual(calls, []);
    assert.equal(run({ mode: null, search: '?x=1' }).window.GRODDLE_MODE, 'solo');
  });

  it('reloads without the query when replaceState is refused', () => {
    const { calls } = run({ search: '?autostart=1', replaceThrows: true });
    assert.deepEqual(calls, [['replaceState', '/play/online/'], ['replace', '/play/online/']]);
  });

  it('runs first, before any other script, and never loads practice-mode', () => {
    const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
    assert.equal(scripts[0], '<script id="mode-entry">');
    assert.ok(html.indexOf('<script id="mode-entry">') < html.indexOf('<link'), 'ahead of every stylesheet and asset');
    assert.doesNotMatch(markup, /practice-mode\.js/);
    assert.match(html, /<html lang="en" data-ui="modern" data-mode="multiplayer">/);
    assert.match(html, /<base href="\.\.\/\.\.\/" \/>/);
  });

  it('phase 2: a sign-in gate over the game shell; game.js loads only through online-boot', () => {
    assert.match(html, /<body class="is-booting online-gated online-scene">\n\s*<!--[^\n]*-->\n\s*<noscript>[^\n]*<\/noscript>\n\s*<main id="online-gate" class="online-gate" data-online="checking">/);
    assert.match(html, /body\.online-gated #wrap > :not\(#boot-loader\) \{ display: none; \}/);
    assert.doesNotMatch(markup, /<script type="module" src="game\.js/, 'no direct game.js module');
    const boot = html.match(/<script type="module" id="online-boot" src="(js\/online-boot\.js\?v=[^"]+)" data-game="(game\.js\?[^"]+)"><\/script>/);
    assert.ok(boot, 'online-boot names game.js');
    assert.equal(boot[2], read('play/index.html').match(/<script type="module" src="(game\.js\?[^"]+)"><\/script>/)[1], 'the same game.js the solo page loads');
    assert.match(markup, /<a href="play\/">Play solo<\/a>/, 'noscript still links back to solo');
  });

  it('is generated from play/index.html and is current', () => {
    execFileSync('node', [join(import.meta.dirname, '..', 'tools/play-online/build.mjs'), '--check'], { stdio: 'pipe' });
  });
});
