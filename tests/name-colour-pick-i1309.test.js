/**
 * I1309 (Austin 2026-12-30): a player picks the colour of their own name in chat, one of the six the
 * chat already uses, from the menu on it; every player sees it, in the game and on the website's chat.
 *
 * - js/name-colours.js: the picks, the rows of the menu; js/features/name-colour-feature.js
 * - js/ui/social-drawer.js: your own name as a button with the menu
 * - the site: src/NameColour.php (what it takes, whose it changes), community/chat-app.js, chat-menus.js
 * - the realtime server: name_colour.go (its own name_colour_test.go)
 */
import { afterEach, before, after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NAME_COLOUR_NAMES, NAME_PALETTE, YOU_MODERN, nameColourOfRow, nameColourRows, namePick, onNamePicks, playerNameColour, playerNameSlot, setNamePick, setNamePicks } from '../public/js/name-colours.js?v=c625f294';
import { createNameColours } from '../public/js/features/name-colour-feature.js?v=fb581c93';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=fdfa4a70';
import { createNotifier } from '../public/js/notify.js?v=ad1a1b27';
import { memoryStore, page } from './social-fake-dom.js';
import { GAME_DIR, SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { dbSkip, engineDir, runFixture } from './php-db.js';

const read = (p) => readFileSync(join(GAME_DIR, p), 'utf8');
const site = (p) => readFileSync(join(SITE_DIR, p), 'utf8');
const other = (id) => (playerNameSlot(id) + 1) % 6;

describe('the picks (js/name-colours.js)', () => {
  afterEach(() => setNamePicks({}));

  it('a pick is the player\'s colour everywhere; without one it is the game\'s, as before', () => {
    const was = playerNameSlot(42, 'Ada');
    const c = other(42);
    setNamePicks({ 42: c, 43: 9, 44: 'red', 45: 1.5, 0: 2, x: 1 });
    assert.equal(playerNameSlot(42, 'Ada'), c);
    assert.equal(playerNameSlot('42'), c);
    assert.equal(playerNameColour(42, 'Ada'), NAME_PALETTE[c], 'their bubble too');
    for (const id of [43, 44, 45]) assert.equal(namePick(id), null, 'only the six');
    assert.equal(playerNameColour(42, 'Ada', { mine: true }), NAME_PALETTE[c], 'you see your pick too (#2240)');
    setNamePick(42, null);
    assert.equal(playerNameColour(42, 'Ada', { mine: true }), YOU_MODERN, 'without one your own is yours');
    assert.equal(playerNameSlot(42, 'Ada'), was);
  });

  it('says when one changed, once, and nothing for what is not a change', () => {
    let n = 0;
    const stop = onNamePicks(() => { n += 1; });
    setNamePick(7, 2);
    setNamePick(7, 2);
    setNamePick(7, 6);
    setNamePick(0, 1);
    assert.equal(n, 1);
    stop();
    setNamePick(7, 3);
    assert.equal(n, 1);
  });

  it('the menu has the six colours and no choice, the one you have marked; no colour says team', () => {
    const rows = nameColourRows(3);
    assert.equal(rows[0].tip, 'Your name in this colour, for you and everybody else.');
    assert.match(rows.at(-1).tip, /your own name in violet/);
    assert.match(nameColourRows(3, { classic: true }).at(-1).tip, /your own name in red/);
    assert.deepEqual(rows.map((r) => r.label), ['Green', 'Blue', 'Olive', 'Violet', 'Teal', 'Brown', 'No choice']);
    assert.deepEqual(rows.filter((r) => r.current).map((r) => r.label), ['Violet']);
    assert.deepEqual(nameColourRows(null).filter((r) => r.current).map((r) => r.label), ['No choice']);
    assert.deepEqual(rows.map((r) => nameColourOfRow(r.id)), [0, 1, 2, 3, 4, 5, null]);
    assert.equal(nameColourOfRow('colour-6'), undefined);
    assert.equal(NAME_COLOUR_NAMES.length, NAME_PALETTE.length);
    assert.doesNotMatch(JSON.stringify(rows), /team|staff|[—–]/i);
    const css = read('public/style.css');
    for (let i = 0; i < 6; i++) assert.match(css, new RegExp(`\\.ctx-menu \\.vm-row\\.name-pick-${i} \\.vm-label \\{ color: var\\(--c-chat-name-${i}\\)`));
  });
});

describe('the game (features/name-colour-feature.js, the drawer)', () => {
  const saved = {};
  before(() => {
    for (const k of ['document', 'addEventListener', 'CSS', 'requestAnimationFrame']) saved[k] = globalThis[k];
    globalThis.CSS = { escape: (s) => s };
    globalThis.requestAnimationFrame = (fn) => fn();
  });
  after(() => { for (const [k, v] of Object.entries(saved)) if (v === undefined) delete globalThis[k]; else globalThis[k] = v; });
  afterEach(() => setNamePicks({}));

  function rig(account) {
    const p = page();
    globalThis.document = p.doc;
    globalThis.addEventListener = () => {};
    const menus = [];
    let drawer = null;
    const notifier = createNotifier({ now: () => 1, clock: () => 1, onChange: () => drawer?.update() });
    drawer = mountSocialDrawer({
      root: p.game, dock: p.dock, notifier, mode: 'online', storage: memoryStore(), width: () => 390, canChat: () => true, streetName: () => 'Hechey Track', setData: () => {},
      contextMenu: () => ({ open: (o) => { menus.push(o); return true; }, isOpenFor: () => false, close() {} }),
    });
    drawer.open();
    drawer.select('local');
    const said = [];
    const handlers = {};
    const client = { me: { id: 3 }, state: 'connecting', on: (k, fn) => { handlers[k] = fn; } };
    const feature = createNameColours({ social: drawer, toast: (t) => said.push(t), setData: () => {} }, client, { account });
    const name = (i) => p.dock.querySelector('[data-social-log]').children.filter((c) => c.classList.contains('social-msg'))[i].children.find((n) => n.tagName === 'B');
    return { ...p, drawer, menus, said, handlers, feature, name };
  }

  it('your own name opens the menu; the pick goes to the site; a change by another player redraws their lines', async () => {
    const calls = [];
    const picked = other(11);
    const t = rig({ nameColours: async () => ({ picks: { 11: picked }, mine: null }), setNameColour: async (c) => { calls.push(c); return { c, live: true }; } });
    t.drawer.localLine('Kukui', 'morning', { playerId: 11 });
    t.drawer.localLine('Ada', 'hi', { mine: true, playerId: 3 });
    assert.equal(t.name(1).textContent, 'You');
    assert.equal(t.name(1).children.length, 0, 'plain words until the site gave the picks');
    await t.feature.load();
    assert.equal(t.name(0).getAttribute('data-name-colour'), String(picked));
    const you = t.name(1).children[0];
    assert.equal(you.tagName, 'BUTTON');
    assert.equal(you.textContent, 'You');
    assert.equal(you.getAttribute('aria-haspopup'), 'menu');
    you.click();
    assert.equal(t.menus[0].title, 'Your name in chat');
    assert.equal(t.menus[0].rows.length, 7);
    await t.menus[0].onPick('colour-4');
    await new Promise((r) => setTimeout(r));
    assert.deepEqual(calls, [4]);
    assert.equal(namePick(3), 4);
    assert.equal(t.name(1).getAttribute('data-name-colour'), '4', 'your own line wears it too (#2240)');
    t.handlers['msg:name_colour']({ t: 'name_colour', id: 3, c: null });
    assert.equal(t.name(1).getAttribute('data-name-colour'), null, 'and is yours again without one');
    assert.match(t.said[0], /teal/);
    t.handlers['msg:name_colour']({ t: 'name_colour', id: 11, c: null });
    assert.equal(t.name(0).getAttribute('data-name-colour'), String(playerNameSlot(11)));
  });

  it('an older site leaves everything as it was, and a refusal says why', async () => {
    const t = rig({ nameColours: async () => { throw Object.assign(new Error('no'), { status: 404 }); }, setNameColour: async () => { throw new Error('Wait a minute, then try again.'); } });
    t.drawer.localLine('Ada', 'hi', { mine: true, playerId: 3 });
    await t.feature.load();
    assert.equal(t.name(0).children.length, 0);
    assert.equal(await t.feature.change(2), false);
    assert.equal(namePick(3), null);
    assert.match(t.said[0], /Wait a minute/);
  });
});

describe('the site (src/NameColour.php)', { skip: dbSkip }, () => {
  let r;
  before(() => { r = runFixture('name-colour/name-colour.php', [engineDir, SITE_DIR]); });

  it('takes one of the six or none, for the caller only', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
    for (const [body, status] of Object.entries(r.bad)) assert.equal(status, 400, body);
    assert.equal(r['still none'][1].mine, null);
    assert.equal(r.pick[1].c, 3);
    assert.deepEqual(r['seen by bo'][1], { picks: { 7: 3, 8: 0 }, mine: 0, team: [], teamLabels: [] }, 'a player named in the body changes nothing');
    assert.deepEqual(r.after[1], { picks: { 8: 0 }, mine: null, team: [], teamLabels: [] });
  });

  it('signed in with a character only; never kept by a cache; a dozen changes a minute', () => {
    assert.deepEqual(r['signed out'].map((x) => x[0]), [401, 401]);
    assert.equal(r['no character'][0], 403);
    assert.match(r.before[2], /no-store/);
    assert.deepEqual(r['odd row'][1].mine, null, 'a row that is not one of the six is no pick');
    assert.equal(r.tries[429] >= 2, true);
  });
});

describe('the website\'s chat', { skip: skipWithoutSite }, () => {
  it('draws every name in the game\'s colour, from the game\'s own module, with its picks and its menu', () => {
    const app = site('community/chat-app.js');
    const menus = site('community/chat-menus.js');
    assert.match(site('src/Extension.php'), /'\/js\/name-colours\.js',/);
    assert.match(app, /import\('\/js\/name-colours\.js'\)/);
    assert.match(app, /call\('name-colours'\)/);
    assert.match(app, /case 'name_colour':/);
    assert.match(menus, /m\.nameColourRows\(m\.namePick\(api\.me\)\)/);
    const css = site('community/community.css');
    for (let i = 0; i < 6; i++) {
      assert.match(css, new RegExp(`\\.cchan-name\\[data-name-colour="${i}"\\]`));
      assert.equal(css.split(`--cx-name-${i}:`).length, 4, 'light, dark and dark for System');
    }
    assert.ok(css.includes(`--cx-name-0: #${NAME_PALETTE[0].toString(16)}`));
  });
});
