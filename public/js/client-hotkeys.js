/**
 * G254: the client's keys (TSMainView.as startListeningtoKeys 639-661, the
 * hotkey sheet hotkeys.png) that the remake answers, and the client's hotkey
 * sheet itself.
 *
 * KeyBeacon.as _keyDownFire 278-303 sends a letter pressed with Shift as
 * SHIFT_PLUS_KEY_DOWN_ only (287-295), so a plain-key handler never hears its
 * Shift twin: M is the map and Shift+M the chat map, never both.
 *
 * The sheet (view/ui/Hotkeys.as; its art is TSEngineAssets/src/assets/graphics/
 * hotkeys.png): holding ? shows it and letting go of ? or Shift hides it
 * (TSMainView.as 656-657, shiftSlashKeyHandler 942-960), over a 40% black shade
 * (Hotkeys.as refresh 89-101: beginFill(0, .4)), fading in over 0.1 s
 * (ANI_TIME, 26). The client's sheet listed the client's keys. This one keeps
 * the sheet's title, sections, labels and footer and lists the keys the remake
 * answers, so it never names a key that does nothing here.
 */

import { COMMAND_HELP_GUIDE, commandHelp } from './slash-commands.js?v=f015a22c';
import { sitePageTip } from './site-pages.js?v=639cc988';

/**
 * Every client key the coverage row G254 named, with the remake's answer:
 * `action` is what clientKeyAction returns, or null with `why` when the remake
 * has no panel for it.
 */
export const CLIENT_KEY_TABLE = Object.freeze([
  { key: 'M', handler: 'mKeyHandler', action: 'map' },
  { key: 'Shift+L', handler: 'shiftLKeyHandler', action: 'looks' },
  { key: 'Shift+D', handler: 'shiftDKeyHandler', action: 'decorate' },
  { key: 'Shift+F', handler: 'shiftFKeyHandler', action: 'pack-search' },
  { key: '`', handler: 'shiftFKeyHandler', action: 'pack-search' },
  { key: 'Shift+K', handler: 'shiftKKeyHandler', action: 'keyring' },
  // G370: the client's Shift+M showed the chat column's map tab; here it shows or hides the street map.
  { key: 'Shift+M', handler: 'shiftMKeyHandler', action: 'street-map' },
  { key: 'Shift+/', handler: 'shiftSlashKeyHandler', action: 'hotkeys' },
  // ENCYC (2026-11-05): the client's I started Info mode, whose item cards linked to the Encyclopedia;
  // here I opens the Encyclopedia on that page (js/encyclopedia-links.js).
  { key: 'I', handler: 'iKeyHandler', action: 'encyclopedia' },
  { key: 'Z', handler: 'zKeyHandler', action: 'player-menu' },
  { key: ',', handler: 'commaKeyHandler', action: 'preferences' },
]);

/**
 * The remake's answer to a keydown, or null. Ctrl, Alt and Cmd combinations are
 * the browser's (Cmd+, Cmd+Z), never the game's.
 * @param {{ key: string, code?: string, shiftKey?: boolean, ctrlKey?: boolean, altKey?: boolean, metaKey?: boolean }} e
 * @returns {'map'|'player-menu'|'looks'|'keyring'|'decorate'|'hotkeys'|'pack-search'|'preferences'|'street-map'|'encyclopedia'|null}
 */
export function clientKeyAction(e) {
  if (!e || e.metaKey || e.ctrlKey || e.altKey) return null;
  if (isHotkeySheetKey(e)) return 'hotkeys';
  const k = String(e.key || '').toLowerCase();
  // shiftFKeyHandler 846-855 for both (655: "same as inventory search"): the pack's search.
  if (k === '`' || (e.code === 'Backquote' && !e.shiftKey)) return 'pack-search';
  // commaKeyHandler 806-814: Preferences (js/classic/classic-prefs.js opens it, in both skins).
  if (k === ',' && !e.shiftKey) return 'preferences';
  if (!e.shiftKey) {
    if (k === 'm') return 'map';
    if (k === 'z') return 'player-menu';
    if (k === 'i') return 'encyclopedia';
    return null;
  }
  if (k === 'l') return 'looks';
  // bKeyHandler 857-868: into the pack and out of it. Its key was B, which is Badges here (js/ui/pack-keys.js).
  if (k === 'b') return 'pack';
  if (k === 'm') return 'street-map';
  if (k === 'k') return 'keyring';
  if (k === 'd') return 'decorate';
  if (k === 'f') return 'pack-search';
  return null;
}

/**
 * G787 (Austin 2026-11-15): the number keys' emotes, as LocationInputHandler.as 134-185 had them:
 * NUMBER_1 / NUMPAD_1 surprised, 2 angry, 3 happy, 4 AFK on and off (toggleAFK); 5 is Say Hi
 * (hi-signs-feature). At a signpost with that arm the key takes the arm instead (game.js signpostArmKey
 * runs first). The emote names are the wire's (realtime-client.js EMOTES).
 * @returns {'surprise'|'angry'|'happy'|'afk'|null}
 */
export function emoteKeyAction(e) {
  if (!e || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return null;
  const digit = /^[1-4]$/.test(String(e.key || '')) ? String(e.key) : /^(?:Digit|Numpad)([1-4])$/.exec(String(e.code || ''))?.[1];
  return digit ? EMOTE_KEYS[digit] : null;
}

const EMOTE_KEYS = Object.freeze({ 1: 'surprise', 2: 'angry', 3: 'happy', 4: 'afk' });

/** A letter with no modifier, either case (caps lock), as KeyBeacon's plain KEY_DOWN_. */
export function isPlainKey(e, letter) {
  return Boolean(e) && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && String(e.key || '').toLowerCase() === letter;
}

export const HOTKEYS_TITLE = 'Hotkeys and Shortcuts';
export const HOTKEYS_FOOTER = "Open this list by holding the '?' Key.";

/**
 * The sheet's sections in the client's order (hotkeys.png: Menus, Interface,
 * Modes, Emotions, View). Each row is [label, alternatives, note?]; each
 * alternative is a key combination such as ['Shift', 'S'].
 * @param {{ keyring?: boolean, hub?: boolean, reports?: boolean, auctions?: boolean }} opts keyring: the multiplayer keyring is there;
 *   reports: Report a bug is there (multiplayer, features/bug-report-feature.js); auctions: Auctions is (multiplayer)
 */
export function hotkeySections({ keyring = false, hub = false, reports = false, auctions = false } = {}) {
  return [
    {
      title: 'Menus',
      rows: [
        ['Player Menu', [['Z']]],
        // HUB: in the modern skin X opens the Imagination hub, whose tiles answer their letters.
        ['Imagination Menu', [['X']], ...(hub ? ['(then S, Q, U, L, T, H or B; Shift+H opens the Home window)'] : [])],
        ['Quest Log', [['Q']]],
        // Phase 2: the modern top bar's Make button (N was free; C is Camera Mode only).
        ['Make', [['N']]],
        ['Skills', [['K'], ['Shift', 'S']]],
        ['Upgrades', [['U']]],
        ['Looks', [['L'], ['Shift', 'L']]],
        ['Badges', [['B']]],
        ['Feat', [['H']]],
        ['Buffs', [['Y']]],
        // Ticket 81: the remake's Projects panel (the client had no P).
        ['Projects', [['P']]],
        // I1266 (Austin 2026-12-30): ours, the client had no O.
        ...(auctions ? [['Auctions', [['O']]]] : []),
        // ENCYC: the client's I was Info mode; here it opens the Encyclopedia (js/encyclopedia-links.js).
        // #741: over the game in the Home Screen app's viewer, else a new tab (js/site-pages.js).
        ['Encyclopedia', [['I']], `(${sitePageTip('encyclopedia/')}, on what you are looking at)`],
      ],
    },
    {
      title: 'Interface',
      rows: [
        ['Show Map', [['M'], ['G']]],
        // MAPZOOM (ticket 76): the world zoom's keys zoom the Map while it is open (game.js; js/map-zoom.js).
        ['Map Zoom', [['='], ['-'], ['0']], '(While the Map is open: in, out, the whole region; the wheel or a pinch zooms and a drag moves it)'],
        ['Street Map', [['Shift', 'M']]],
        ['Teleport', [['Shift', 'T']]],
        ...(keyring ? [['Key Ring', [['Shift', 'K']]]] : []),
        ['Pack', [['Shift', 'B']], '(In and out; ← → along it, ↑ into a bag, ↓ out, Enter for a menu)'],
        ['Inventory Search', [['Shift', 'F'], ['`']]],
        // Ticket 62: F is the remake's own eat key (the client had none); it opens Eat what?.
        ['Eat', [['F']], '(Eat what? with the best food chosen)'],
        // KeyBeacon.as 31-32: / put the keyboard in the chat box. RightSideView.as 107-168 (#2014): Tab went to the chats and back.
        ['Chat', [['Tab'], ['/']], '(Tab: your chat, your other chat, the game; / starts a command)'],
        // Ours (I1392, inventions large-social): js/ui/social-big.js.
        ['Large Social', [['J']], '(online: the chat fills the screen and your street stays; J again goes back)'],
        // Ticket 62: Report a bug had no key in the client (GameHeaderUI.as 47-69 was a button); R is free here.
        ...(reports ? [['Report a Bug', [['R']]]] : []),
        // G791 (#216, #281): a picture of the game now, for the next report or reply (features/bug-report-feature.js).
        ...(reports ? [['Report Picture', [['Shift', 'R']], '(A picture of the game now, for your next report or reply)']] : []),
        ['Preferences', [[',']]],
        ['Verbs', [['Enter'], ['E']]],
        // RIGHTCLICK (Austin 2026-11-03): the right-click menu from the keys (js/ui/context-menu.js); on the world it is Enter.
        ['Right-click Menu', [['Shift', 'F10'], ['Menu']], '(What a right-click opens, for the focused thing; on the world, the nearest thing)'],
        // VENDORKEY (Austin 2026-11-02): a vendor in reach (game.js vendorKey).
        ['Vendor', [['V']], '(A vendor in reach)'],
        // Austin 2026-11-01: at a post, the number on an arm takes it (game.js signpostArmKey).
        // SIGNFOCUS (2026-11-02): Enter holds a post of several arms, as the client did (SignpostView.as 382-462).
        ['Signpost', [['Enter'], ['↑', '↓']], '(Enter holds a post of several arms; ↑↓ or W/S choose, Enter goes, Esc lets go)'],
        ['Signpost Arm', [['1-9']], '(At a signpost: arms numbered from the top; an arm comes before an emote)'],
      ],
    },
    {
      title: 'Modes',
      rows: [
        ['Cultivation Mode', [['Shift', 'C']], '(Only on home streets and yards)'],
        ['Decorate Mode', [['Shift', 'D']], '(Only inside your house or tower)'],
        // Ours (Austin 2026-12-12, simplified Nudgery plan): features/homes-feature.js arrangeKey.
        ['Undo / Redo', [['Ctrl', 'Z'], ['Ctrl', 'Shift', 'Z']], '(The last 20 moves in Decorate and Cultivate)'],
        ['Placement Grid', [['Shift', 'G']], '(Decorate and Cultivate, with Nudgery II; hold Alt to place freely)'],
        ['Nudge', [['←', '→', '↑', '↓']], '(The selected piece 1 px, with Shift a grid step; Nudgery II)'],
      ],
    },
    // G787: LocationInputHandler.as 134-185, the client's number keys.
    {
      title: 'Emotions',
      rows: [
        ['Surprised', [['1']]],
        ['Angry', [['2']]],
        ['Happy', [['3']]],
        ['AFK', [['4']], '(On and off)'],
        ['Say Hi!', [['5']]],
      ],
    },
    // ZOOM (js/world-zoom.js): the remake's world zoom, Wide to Original.
    { title: 'View', rows: [['Camera Mode', [['C']]], ['Zoom In', [['='], ['+']]], ['Zoom Out', [['-']]], ['Zoom to Original', [['0']]]] },
  ];
}

/**
 * CMDHELP (Austin 2026-11-03): the sheet's last section, the chat commands
 * (js/slash-commands.js COMMAND_HELP), drawn under Modes. The
 * client's sheet had none (hotkeys.png): the remake's own.
 */
export function chatCommandsSection() {
  return {
    title: 'Chat commands',
    note: 'Type these at the start of a chat message. / on its own shows this list in chat.',
    commands: commandHelp().map(([cmd, what]) => [cmd, what]),
    guide: { text: COMMAND_HELP_GUIDE.link, href: COMMAND_HELP_GUIDE.path },
  };
}

/** "Shift+S or K" style text for one row's keys. */
export function hotkeyText(alternatives) {
  return alternatives.map((combo) => combo.join('+')).join(' or ');
}

/** True for the keydown that opens the sheet (Shift+/ is "?" on most layouts). */
export function isHotkeySheetKey(e) {
  if (!e || e.metaKey || e.ctrlKey || e.altKey) return false;
  return e.key === '?' || (e.shiftKey && (e.code === 'Slash' || e.key === '/'));
}

/** True for the keyup that hides it: ? or / or Shift let go (shiftSlashKeyHandler 952-959). */
export function isHotkeySheetRelease(e) {
  return e?.key === '?' || e?.key === '/' || e?.key === 'Shift' || e?.code === 'Slash';
}

/**
 * The sheet's DOM, built once on first show.
 * @param {Document} doc
 * @param {{ keyring?: () => boolean, hub?: () => boolean, reports?: () => boolean, auctions?: () => boolean }} opts
 */
export function createHotkeysSheet(doc, { keyring = () => false, hub = () => false, reports = () => false, auctions = () => false } = {}) {
  let shade = null;
  const build = () => {
    shade = doc.createElement('div');
    shade.id = 'hotkeys-shade';
    shade.className = 'hotkeys-shade';
    shade.hidden = true;
    const card = doc.createElement('section');
    card.className = 'hotkeys-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-labelledby', 'hotkeys-title');
    shade.append(card);
    doc.body.append(shade);
  };
  /** The Chat commands section: its note, then "/home Go to your home street" rows. */
  const commandsBox = () => {
    const section = chatCommandsSection();
    const box = doc.createElement('div');
    box.className = 'hotkeys-section hotkeys-commands';
    const h = doc.createElement('h3');
    h.textContent = `${section.title}:`;
    const note = doc.createElement('small');
    note.textContent = section.note;
    const list = doc.createElement('ul');
    for (const [cmd, what] of section.commands) {
      const li = doc.createElement('li');
      const b = doc.createElement('b');
      b.textContent = cmd;
      li.append(b, doc.createTextNode(` ${what}`));
      list.append(li);
    }
    // The Encyclopedia's guide to them (tools/encyclopedia/commands.mjs), in a new tab.
    const more = doc.createElement('a');
    more.className = 'hotkeys-commands-guide';
    more.textContent = section.guide.text;
    more.href = section.guide.href;
    more.target = '_blank';
    more.rel = 'noopener';
    box.append(h, note, list, more);
    return box;
  };
  const render = () => {
    const card = shade.firstChild;
    card.replaceChildren();
    const badge = doc.createElement('span');
    badge.className = 'hotkeys-badge';
    badge.textContent = '?';
    const title = doc.createElement('h2');
    title.id = 'hotkeys-title';
    title.textContent = HOTKEYS_TITLE;
    const cols = doc.createElement('div');
    cols.className = 'hotkeys-cols';
    for (const section of hotkeySections({ keyring: keyring(), hub: hub(), reports: reports(), auctions: auctions() })) {
      const box = doc.createElement('div');
      box.className = 'hotkeys-section';
      const h = doc.createElement('h3');
      h.textContent = `${section.title}:`;
      const list = doc.createElement('ul');
      for (const [label, alternatives, note] of section.rows) {
        const li = doc.createElement('li');
        li.append(doc.createTextNode(`${label}: `));
        alternatives.forEach((combo, i) => {
          if (i) li.append(doc.createTextNode(' or '));
          const b = doc.createElement('b');
          b.textContent = combo.join('+');
          li.append(b);
        });
        if (note) {
          const small = doc.createElement('small');
          small.textContent = note;
          li.append(small);
        }
        list.append(li);
      }
      box.append(h, list);
      cols.append(box);
    }
    // Under Modes, in the room its column leaves (a row of its own ran the sheet past a 900 px window).
    const modes = [...cols.children].find((b) => b.firstChild?.textContent === 'Modes:');
    (modes || cols).append(commandsBox());
    const foot = doc.createElement('p');
    foot.className = 'hotkeys-foot';
    foot.textContent = HOTKEYS_FOOTER;
    card.append(badge, title, cols, foot);
  };
  /** W151: a card still taller than the window is drawn smaller, down to 60%: held open by a key, it can't be scrolled. */
  const fit = () => {
    const card = shade.firstChild;
    if (!card?.style || !card.offsetHeight) return;
    card.style.zoom = '';
    const top = card.getBoundingClientRect().top;
    const room = (doc.defaultView?.innerHeight || 0) - 8;
    const k = (room - top) / card.offsetHeight;
    if (room > 0 && k < 1) card.style.zoom = String(Math.max(0.6, Math.floor(k * 100) / 100));
  };
  return {
    show() {
      if (!shade) build();
      render();
      shade.hidden = false;
      fit();
    },
    hide() {
      if (shade) shade.hidden = true;
    },
    isOpen() {
      return Boolean(shade && !shade.hidden);
    },
  };
}
