/**
 * The modern skin's top bar (phase 2, Warm paper; the HUD mock is the spec): three
 * floating pills over the world instead of the old full-width bar.
 *
 * - Left: energy, mood and level as rings with the number inside (low and very low
 *   from js/vitals.js: amber under 20%, red with a slow pulse under 10%), a "Low
 *   energy" pill that opens the same "Something to eat" menu, then iMG, currants,
 *   favor with the street's Giant, and the day's quoins.
 * - Centre: the street nameplate (#street-nameplate in #game-root, restyled, not copied).
 * - Right: Quests (Q), Make (N), Map (M), Imagination (X), Mail with its unread
 *   badge, Sound (Effects and Music sliders, Mute, and the world Zoom) and the Menu,
 *   regrouped into Me, World, Social (multiplayer only) and Settings (with Zoom and Night tint).
 *
 * On a phone (html.touch-phone, Modern; Austin 2026-11-12) the right pill holds only Quests,
 * Report a problem and the Menu: the skill being learned, Make, Mail and Sound open from the
 * Menu's first rows (installPhoneRows), and the Menu button rings the study's progress.
 * Its groups read Now, Social, Me, World, Settings there (menuGroupOrder, #264).
 *
 * Tooltips with key caps replace the bar's native titles. Everything here is
 * scoped to <html data-ui="modern"> in style.css, and the game state stays in
 * game.js: it calls renderTopBar() from updateHud and installTopBar() once.
 * The pure helpers below are tested without a DOM (tests/topbar.test.js).
 */
import { LOCATION_NAME_EVENT } from '../location-name.js?v=6c24fd9d';
import { energyGaugeStep, moodGauge, vitalLevel, vitalTitle } from '../vitals.js?v=5f95ff2b';
import { rollNumber } from '../stat-roll.js?v=6efb69a0';
import { SOUND_GROUP_TEXT } from '../sound-groups.js?v=13805111';
import { AUDIO_DEFAULTS, loadAudioRestore, saveAudioRestore } from '../audio-pref.js?v=02e3771f';
import { OTHER_MUSIC_HINT, OTHER_MUSIC_LABEL } from '../other-music.js?v=5758c002';
import { BACKGROUND_SOUND_HINT, BACKGROUND_SOUND_LABEL } from '../background-sound.js?v=f795781f';
import { PHONE_ZOOM_HINT, ZOOM_FIXED_NOTE, ZOOM_KEYS_HINT, ZOOM_KEYS_LABEL, ZOOM_KEYS_SWITCH_HINT, clampZoom, phoneSideways, phoneZoomEnds, phoneZoomLabel, phoneZoomValueText, zoomKeysHint, zoomLabel, zoomValueText } from '../world-zoom.js?v=b7baaa5e';
import { BAG_PACKING_CHOICES, BAG_PACKING_LABEL } from '../bag-packing.js?v=96fcfb56';
import { NIGHT_TINT_HINT, NIGHT_TINT_LABEL } from '../night-tint.js?v=f9f7e5f2';
import { STREET_MAP_HINT, STREET_MAP_LABEL } from './street-minimap.js?v=ab5a217e';
import { focusBack } from './focus-return.js?v=da190597';
import { applyStatColors, paintStatIcons } from '../stat-icons.js?v=bda12122';
import { VENDOR_FINDER_TEXT } from '../vendor-finder.js?v=24b618e8';
import { QUOIN_PANEL_TEXT, drawQuoinPanel, quoinPanelView } from './quoin-panel.js?v=94f6b087';
import { createSettingsWindow } from './settings-window.js?v=0495988a';

/** The Menu's groups, in the mock's order; Social shows only when something is in it. */
export const MENU_GROUPS = Object.freeze([
  { id: 'me', label: 'Me' },
  { id: 'world', label: 'World' },
  { id: 'social', label: 'Social' },
  { id: 'settings', label: 'Settings' },
]);

/**
 * Where each Menu row goes and its key cap: the rows the play page holds and the ones
 * features add to #more-list (buddies, groups, auctions, trade, keys and snaps in
 * multiplayer; Multiplayer, Account and Sign out from account-backup-feature.js).
 * A row not listed lands in World. `rank` orders a group as the mock does.
 */
export const MENU_ROWS = Object.freeze({
  'player-card-btn': { group: 'me', rank: 0, key: 'Z' },
  'skills-btn': { group: 'me', rank: 1, key: 'K' },
  // Upgrades opens the imagination panel at its first view (U opens the upgrade cards); X is the
  // Imagination hub now (js/ui/imagination-hub.js), whose Upgrades tile is this row.
  'img-btn': { group: 'me', rank: 2, key: 'U' },
  'achieve-btn': { group: 'me', rank: 3, key: 'B' },
  'buffs-btn': { group: 'me', rank: 4, key: 'Y' },
  'avatar-btn': { group: 'me', rank: 5, key: 'L' },
  // #1710: only with the Quoin Focus card (features/quoin-focus-feature.js).
  'quoin-focus-btn': { group: 'me', rank: 6 },
  // A narrow window (fitTopActions): the bar's Quests, Make and Map, when they no longer fit on it.
  // `phone`: where the row goes on a phone instead (PHONE_MENU_GROUP, installPhoneRows).
  'menu-quest-btn': { group: 'world', rank: -3, key: 'Q' },
  'menu-make-btn': { group: 'world', rank: -2, key: 'N', phone: { group: 'now', rank: 1 } },
  'menu-map-btn': { group: 'world', rank: -1, key: 'M' },
  // A narrow window (style.css, under 760 px: every phone): the bar has no room for Mail and
  // Imagination, so the Menu carries them (installNarrowRows).
  'menu-imagination-btn': { group: 'me', rank: -1, key: 'X' },
  'menu-mail-btn': { group: 'world', rank: -4, phone: { group: 'now', rank: 2 } },
  // A phone only (installPhoneRows): the skill being learned (or how many are ready), and Sound.
  'menu-study-btn': { group: 'now', rank: 0, key: 'K' },
  'menu-sound-btn': { group: 'now', rank: 3 },
  // A phone only (js/ui/featured-project.js renderFeaturedMenuRow): the featured street project, in place of its pill.
  'menu-featured-btn': { group: 'now', rank: 4 },
  // G926 (#455): upright on a phone, Update ready waits here (features/update-ready-feature.js), first.
  'menu-update-btn': { group: 'now', rank: -1 },
  // I1281: a phone only (installBackRow): the way out of a home, a tower, a visit or a Group Hall, first.
  'menu-back-btn': { group: 'now', rank: -2 },
  'home-btn': { group: 'world', rank: 0 },
  // G792: "I'm stuck" runs /stuck (features/slash-commands-feature.js placeStuckRow), beside Home.
  'stuck-btn': { group: 'world', rank: 0.5 },
  'feat-btn': { group: 'world', rank: 1, key: 'H' },
  // Ticket 81: the Projects panel (features/street-jobs-feature.js).
  'projects-btn': { group: 'world', rank: 2, key: 'P' },
  // The Calendar window (features/calendar-feature.js), beside Projects and Feat.
  'calendar-btn': { group: 'world', rank: 2.2 },
  // #271: a phone only (features/camera-mode-feature.js): Camera Mode without the C key.
  'menu-camera-btn': { group: 'world', rank: 2.5 },
  'snaps-btn': { group: 'world', rank: 3 },
  // ENCYC (js/encyclopedia-links.js): the Encyclopedia's home page in its own tab; I opens it on what you look at.
  'encyclopedia-btn': { group: 'world', rank: 4, key: 'I' },
  // #745 (ours, Austin 2026-11-27): What's new opens its window (js/ui/whats-new-window.js), beside the
  // Encyclopedia with the game's other about-the-game rows.
  'whats-new-btn': { group: 'world', rank: 4.5 },
  // The Guide on the website (Austin 2026-12-25): how everything on the screen works, in its own tab.
  'guide-btn': { group: 'world', rank: 4.7 },
  // A link, not a button: the site's /contribute/ page (GitHub Sponsors) in its own tab, last in
  // World (after rows with no place of their own, such as Interface, at 99).
  'support-btn': { group: 'world', rank: 100 },
  // The Idea List on the website (Austin 2026-12-20), in its own tab, after Support the game.
  'idea-list-btn': { group: 'world', rank: 101 },
  'buddies-btn': { group: 'social', rank: 0 },
  'groups-btn': { group: 'social', rank: 1 },
  'auctions-btn': { group: 'social', rank: 2, key: 'O' },
  'trade-request-btn': { group: 'social', rank: 3 },
  'keys-btn': { group: 'social', rank: 4, mod: 'Shift', key: 'K' },
  'multiplayer-btn': { group: 'settings', rank: 0 },
  'account-btn': { group: 'settings', rank: 1 },
  // Alternate characters (2026-11-12): beside Sign out.
  'switch-character-btn': { group: 'settings', rank: 2 },
  // A player on #284 (iPhone): a phone only (installPhonePageRow): back to the phone page (reports,
  // mail, friends) without forgetting that this device opens the game.
  'phone-page-btn': { group: 'settings', rank: 2.5 },
  'signout-btn': { group: 'settings', rank: 3 },
  // MENU822: the Modern Menu's Settings row (js/ui/settings-window.js); Classic hides it (its `,` opens Preferences).
  'settings-btn': { group: 'settings', rank: -1, key: ',' },
});

/**
 * MENU822 (report #822, Austin 2026-11-29: "I like the redesign"): the Modern Menu's own layout. The
 * rows, their ids, handlers and key caps stay the ones above (Classic keeps MENU_GROUPS as it is); in
 * Modern installMenu moves them into these sections instead: the study row with its progress, icon
 * tiles for the frequent actions, You, Social and trade, and a footer with Settings and the account.
 * The old Settings group's controls live in the Settings window there (js/ui/settings-window.js).
 */
export const MODERN_MENU_SECTIONS = Object.freeze([
  { id: 'm-study', label: 'Study' },
  { id: 'm-tiles', label: 'Often' },
  { id: 'm-you', label: 'You', shown: true },
  { id: 'm-social', label: 'Social and trade', shown: true },
  { id: 'm-foot', label: 'Settings and account' },
]);

/**
 * Each row's Modern place: { section, rank }. `section: null` keeps the row in the old Settings group,
 * which Modern does not show (the Interface switch: a Modern | Classic choice in Settings now). The
 * tiles hold every frequent action in one order; a computer shows only those not on its bar.
 */
export const MODERN_MENU_ROWS = Object.freeze({
  'menu-back-btn': { section: 'm-study', rank: -2 },
  'menu-update-btn': { section: 'm-study', rank: -1 },
  'skills-btn': { section: 'm-study', rank: 0 },
  'menu-study-btn': { section: 'm-study', rank: 0.5 },
  'menu-featured-btn': { section: 'm-study', rank: 1 },
  'menu-quest-btn': { section: 'm-tiles', rank: 0 },
  'menu-make-btn': { section: 'm-tiles', rank: 1 },
  'menu-map-btn': { section: 'm-tiles', rank: 2 },
  'menu-mail-btn': { section: 'm-tiles', rank: 3 },
  'img-btn': { section: 'm-tiles', rank: 4 },
  'projects-btn': { section: 'm-tiles', rank: 5 },
  'feat-btn': { section: 'm-tiles', rank: 6 },
  'calendar-btn': { section: 'm-tiles', rank: 6.5 },
  'encyclopedia-btn': { section: 'm-tiles', rank: 7 },
  'stuck-btn': { section: 'm-tiles', rank: 8 },
  'menu-imagination-btn': { section: 'm-tiles', rank: 9 },
  'menu-sound-btn': { section: 'm-tiles', rank: 10 },
  'menu-camera-btn': { section: 'm-tiles', rank: 11 },
  'player-card-btn': { section: 'm-you', rank: 0 },
  'achieve-btn': { section: 'm-you', rank: 1 },
  'buffs-btn': { section: 'm-you', rank: 2 },
  'avatar-btn': { section: 'm-you', rank: 3 },
  'home-btn': { section: 'm-you', rank: 4 },
  'snaps-btn': { section: 'm-you', rank: 5 },
  'quoin-focus-btn': { section: 'm-you', rank: 6 },
  'buddies-btn': { section: 'm-social', rank: 0 },
  'groups-btn': { section: 'm-social', rank: 1 },
  'auctions-btn': { section: 'm-social', rank: 2 },
  'trade-request-btn': { section: 'm-social', rank: 3 },
  'keys-btn': { section: 'm-social', rank: 4 },
  'settings-btn': { section: 'm-foot', rank: 0 },
  'whats-new-btn': { section: 'm-foot', rank: 1 },
  'guide-btn': { section: 'm-foot', rank: 1.5 },
  'support-btn': { section: 'm-foot', rank: 2 },
  'idea-list-btn': { section: 'm-foot', rank: 2.5 },
  'phone-page-btn': { section: 'm-foot', rank: 3 },
  'switch-character-btn': { section: 'm-foot', rank: 4 },
  'signout-btn': { section: 'm-foot', rank: 5 },
  'multiplayer-btn': { section: 'm-foot', rank: 6 },
  'account-btn': { section: 'm-foot', rank: 7 },
  'interface-btn': { section: null, rank: 99 },
});

/** A row's Modern place (a row nobody listed goes last in You). */
export function modernMenuRowFor(id) {
  return MODERN_MENU_ROWS[id] || { section: 'm-you', rank: 99 };
}

/** The phone page row's words (installPhonePageRow). */
export const PHONE_PAGE_LABEL = 'Phone page: reports, mail, friends';

/**
 * PURE: where the phone page row goes (the page's base is the site root): play/phone/, with
 * ?from=solo from solo so its "Play the game" comes back to solo (js/phone/companion-data.js
 * fullGameHref). A phone shows that page first on every load anyway (play/index.html's gate, Austin 2026-11-13).
 */
export function phonePageHref(mode = 'solo') {
  return mode === 'multiplayer' ? 'play/phone/' : 'play/phone/?from=solo';
}

/** A Menu row's place: { group, rank, key?, mod? } (unknown rows go last in World); `phone` takes a row's phone place. */
export function menuRowFor(id, { phone = false } = {}) {
  const row = MENU_ROWS[id] || { group: 'world', rank: 99 };
  if (!row.phone) return row;
  const { phone: there, ...rest } = row;
  return phone ? { ...rest, ...there } : rest;
}

/** A phone's first Menu group (installMenu adds it there only): the study, Make, Mail and Sound. */
export const PHONE_MENU_GROUP = Object.freeze({ id: 'now', label: 'Now' });

/**
 * PURE: the Menu's groups in order. #264 (Austin 2026-11-26, G1325): a phone puts Social right after
 * Now (Now, Social, Me, World, Settings), upright and sideways, in either skin, since the two-column
 * Menu left it more than a scroll down; computers keep the mock's order.
 */
export function menuGroupOrder({ phone = false } = {}) {
  if (!phone) return MENU_GROUPS;
  const by = Object.fromEntries(MENU_GROUPS.map((g) => [g.id, g]));
  return [PHONE_MENU_GROUP, by.social, by.me, by.world, by.settings];
}

/** The phone bar: the phone gate's device (game.js adds html.touch-phone) in the Modern skin. */
export function phoneBar(doc) {
  const root = doc?.documentElement;
  return Boolean(root?.classList?.contains('touch-phone') && root.dataset?.ui === 'modern');
}

/**
 * PURE: the phone Menu's study row (Austin 2026-11-12): "learning <name> · 1:53" while a skill is
 * learned, "5 available" with skills ready, nothing else. `chip` is what the bar's study pill
 * holds (game.js paintStudyChip): { hidden, skill, name, short }.
 */
export function studyRowDetail({ hidden = true, skill = '', name = '', short = '' } = {}) {
  const left = String(short).trim();
  if (hidden || !left) return '';
  if (skill) return `learning ${name || 'a skill'} · ${left}`;
  return `${left} available`;
}

/** A ring's stroke-dasharray for a share of 0..1 (pathLength 100). */
export function ringDash(share) {
  const n = Number(share);
  const pct = Number.isFinite(n) ? Math.max(0, Math.min(1, n)) * 100 : 0;
  return `${Number(pct.toFixed(1))} 100`;
}

const whole = (n) => Math.round(Number(n) || 0);
const fmt = (n) => whole(n).toLocaleString('en-US');

/** #372: above this a phone's top bar shortens a count (17.2K). */
export const HUD_SHORT_OVER = 9999;

/**
 * PURE (#372, Austin 2026-11-15): a top bar count. On a phone (`short`) a count over 9,999 is
 * shortened to one decimal with no trailing .0, cut rather than rounded so it never shows more
 * than you have: 17,230 is 17.2K, 110,510 is 110.5K, 20,000 is 20K, 1,234,567 is 1.2M. A desktop
 * (or a small count) keeps the number as it was.
 * #595 (G1110): when the phone's bar still does not fit, `short` is a harder step (HUD_COUNT_STEP):
 * 2 shortens from 1,000 up (1,302 is 1.3K), 3 also drops the decimal once the number has two
 * digits (80,312 is 80K, 1,302 stays 1.3K), so a count is shortened before it is ever cut.
 */
export const HUD_COUNT_STEP = Object.freeze({ 'counts-k': 2, 'counts-whole': 3 });
export function hudCount(n, short = false) {
  const v = Math.floor(Number(n) || 0);
  const step = short === true ? 1 : Number(short) || 0;
  const over = step >= 2 ? 999 : HUD_SHORT_OVER;
  if (!step || Math.abs(v) <= over) return String(step ? v : n ?? 0);
  for (const [size, unit] of [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) {
    if (Math.abs(v) < size) continue;
    const tenths = Math.trunc((v * 10) / size);
    if (step >= 3 && Math.abs(tenths) >= 100) return `${Math.trunc(tenths / 10)}${unit}`;
    return `${tenths % 10 ? (tenths / 10).toFixed(1) : String(tenths / 10)}${unit}`;
  }
  return String(v);
}

/** The phone bar's count step now (its `data-overflow`, fitTopActions): 1, or 2 / 3 when it is tight. */
export function hudCountStep(doc) {
  const steps = (doc?.querySelector?.('header.top-bar')?.dataset?.overflow || '').split(' ');
  return Math.max(1, ...steps.map((s) => HUD_COUNT_STEP[s] || 0));
}

/**
 * A top bar count on the page: the whole number kept on the element (`data-n`) so the fit can
 * draw it again at another step, the text shortened on a phone (`short`) to the bar's step.
 * `whole` is what a count shows when it is not shortened (favor's 1,302).
 */
export function drawHudCount(doc, el, n, short, whole = String(n ?? 0)) {
  if (!el) return;
  const v = String(Math.floor(Number(n) || 0));
  if (el.dataset) {
    if (!short) delete el.dataset.n;
    else if (el.dataset.n !== v || el.dataset.whole !== whole) Object.assign(el.dataset, { n: v, whole });
  }
  const text = short ? hudCount(v, hudCountStep(doc)) : whole;
  const shown = short && text === v ? whole : text;
  if (el.textContent !== shown) el.textContent = shown;
  // I1084: iMG and currants count to the new amount over the true text (js/stat-roll.js).
  if (el.id === 'stat-img' || el.id === 'stat-currants') {
    rollNumber(el, v, { format: (x) => (short ? hudCount(String(x), hudCountStep(doc)) : fmt(x)), lit: el.closest?.('.meta-stat') });
  }
}

/**
 * What an energy or mood ring shows: the number inside, the state (js/vitals.js), the
 * tooltip and its second line, the accessible name (vitalTitle: the numbers, the
 * state in words and the click), and the colour step by fullness (#699: Glitch's energy
 * ramp, energyGaugeStep, and mood face, moodGauge; '' with no maximum).
 */
export function vitalRing(stat, now, max) {
  const level = vitalLevel(now, max);
  const text = `${whole(now)}/${whole(max)}`;
  const name = stat === 'mood' ? 'Mood' : 'Energy';
  let sub;
  if (stat === 'mood') sub = level === 'ok' ? 'Click for something to lift it' : `${level === 'critical' ? 'Very low' : 'Low'}: click for something to lift it`;
  else sub = level === 'ok' ? 'Click for something to eat' : `${level === 'critical' ? 'Very low' : 'Low'}: click to eat`;
  return {
    level,
    num: String(whole(now)),
    dash: ringDash(Number(max) > 0 ? Number(now) / Number(max) : 0),
    tip: `${name} ${text}`,
    sub,
    label: vitalTitle(stat, text, level),
    gauge: String((stat === 'mood' ? moodGauge(now, max) : energyGaugeStep(now, max)) ?? ''),
  };
}

/** The low-energy pill's words, or '' when energy is fine. */
export function lowEnergyText(level) {
  return level === 'critical' ? 'Very low energy' : level === 'low' ? 'Low energy' : '';
}

/** The level ring: the level inside, progress round it, the XP in words. */
export function levelRing(info) {
  const level = whole(info?.level) || 1;
  if (info?.atCap) {
    return { num: String(level), dash: ringDash(1), tip: `Level ${level}`, sub: 'The top level', label: `Level ${level}, the top level. Your player card (Z)` };
  }
  const xp = `${fmt(info?.earned)} / ${fmt(info?.needed)} XP`;
  return {
    num: String(level),
    dash: ringDash(info?.progress),
    tip: `Level ${level}`,
    sub: `${xp} to level ${level + 1}`,
    label: `Level ${level}, ${fmt(info?.earned)} of ${fmt(info?.needed)} XP to level ${level + 1}. Your player card (Z)`,
  };
}

/** I344: the favor panel's mark on a Giant whose emblem waits, and the display's own. */
export const EMBLEM_READY = 'Emblem ready';

/** The favor display's mark where no Giant's shrine stands: Tiny Speck's favor star (glitch-client graphics/slug_favor_pos.png). */
export const FAVOR_NEUTRAL_ICON = 'assets/classic/slug_favor_pos.webp';

/**
 * The favor display: the number and its tooltip, or null when it hides.
 * It shows whenever any Giant has favor (`favor.any`; report #170, G631), so the Favor with the
 * Giants panel can be opened from every street: the street's Giant and its favor, 0 included,
 * or with no Giant to read (no name: js/shrines.js favorDisplayGiant, a place with no shrine)
 * the favor star alone, with no number (`neutral`).
 * With no favor anywhere it hides (it would only say 0, and the panel would be all zeros).
 * I344: once the street's Giant has an emblem ready (`favor.ready`, js/shrines.js canClaimEmblem) the
 * display says so and stays lit until you have it, as Glitch's favor meter read "Emblem Earned" at the top
 * (FavorProgressUI.as 141-164); `favor.waiting` is the line for a pack with no room (emblemWaitingLine).
 */
export function favorChip(favor) {
  if (!favor) return null;
  // Never rounded up: 1,199.65 favor is not 1,200 yet.
  const points = favor.name ? whole(Math.floor(Number(favor.points) || 0)) : 0;
  const any = 'any' in favor ? Boolean(favor.any) : points > 0;
  if (!any && points <= 0) return null;
  if (!favor.name) {
    return {
      num: '',
      neutral: true,
      tip: 'Favor with the Giants',
      sub: 'No Giant has a shrine here',
      label: 'Favor with the Giants. No Giant has a shrine here',
    };
  }
  const target = whole(favor.target);
  if (favor.ready) {
    const sub = favor.waiting || `Walk past a Shrine to ${favor.name} and the emblem is yours`;
    return { num: EMBLEM_READY, neutral: false, ready: true, tip: `Favor with ${favor.name}: ${EMBLEM_READY}`, sub, label: `Favor with ${favor.name}: ${EMBLEM_READY}. ${sub}` };
  }
  return {
    num: fmt(points),
    neutral: false,
    tip: `Favor with ${favor.name}`,
    sub: target > 0 ? `${fmt(points)} of ${fmt(target)} for an emblem` : '',
    label: `Favor with ${favor.name}: ${fmt(points)}${target > 0 ? ` of ${fmt(target)}` : ''}`,
  };
}

/**
 * The mail button's tooltip second line and accessible name for an unread
 * count, and (HOMES2, multiplayer) the parcels waiting to be collected at a
 * mailbox.
 */
export function mailText(unread, parcels = 0) {
  const n = Math.max(0, whole(unread));
  const p = Math.max(0, whole(parcels));
  const box = p ? `${p === 1 ? 'A parcel waits' : `${p} parcels wait`} at any mailbox` : '';
  return {
    sub: [n ? `${n} unread` : p ? '' : 'No new mail', box].filter(Boolean).join(' · '),
    label: [n ? `Mail, ${n} unread` : 'Mail', box].filter(Boolean).join(', '),
  };
}

/** A volume level 0..100 from anything (default 100). */
export function volumeLevel(v, fallback = 100) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : fallback;
}

/**
 * PURE: clicking a channel's name (Effects, Music). A channel that plays goes to 0 and remembers
 * its level; a silent one goes back to the level it remembered (`usual`, the game's own mix, if none).
 * Returns { level, restore } (restore: what to remember next).
 */
export function soundChannelToggle(level, restore, usual = 100) {
  const now = volumeLevel(level, 0);
  if (now > 0) return { level: 0, restore: now };
  const back = volumeLevel(restore, usual) || usual;
  return { level: back, restore: back };
}

// --------------------------------------------------------------------- DOM

/** The mood ring's face for a level: content, flat, sad. */
const setAttr = (el, name, value) => {
  if (el && el.getAttribute(name) !== value) el.setAttribute(name, value);
};
const setText = (el, value) => {
  if (el && el.textContent !== value) el.textContent = value;
};

/** A ring's number, with its digit count so three digits ("100") take the smaller size (style.css). */
function drawNum(el, text) {
  if (!el) return;
  setText(el, text);
  const digits = String(Math.min(4, text.length));
  if (el.dataset.digits !== digits) el.dataset.digits = digits;
}

function drawVital(doc, stat, now, max) {
  const pill = doc.querySelector(`.top-bar .meta-pill.${stat}`);
  if (!pill) return 'ok';
  const r = vitalRing(stat, now, max);
  pill.dataset.vital = r.level;
  if (r.gauge) pill.dataset.gauge = r.gauge;
  else delete pill.dataset.gauge;
  setAttr(pill.querySelector('.ring-fill'), 'stroke-dasharray', r.dash);
  drawNum(pill.querySelector('.ring-num'), r.num);
  // I1084: energy counts to the new amount (Glitch's mood did not).
  if (stat === 'energy') rollNumber(pill.querySelector('.ring-num'), r.num);
  setAttr(pill, 'data-tip', r.tip);
  setAttr(pill, 'data-sub', r.sub);
  setAttr(pill, 'aria-label', r.label);
  if (stat === 'mood') {
    // The face follows the mood (js/stat-icons.js MOOD_FACES), as the client's gauge face did.
    const face = pill.querySelector('.ring-glyph[data-stat-icon]');
    if (face && face.dataset.statVariant !== r.level) {
      face.dataset.statVariant = r.level;
      paintStatIcons(face.parentElement);
    }
  }
  return r.level;
}

/**
 * Draws the left pill from game state (game.js updateHud):
 * { energy: [now, max], mood: [now, max], level: levelInfoForXp(), favor: { name, giant, points, target, icon } }.
 * iMG, currants and quoins are written by updateHud into their own ids as before.
 */
export function renderTopBar(doc, state = {}) {
  if (!doc?.querySelector) return;
  if (state.mood) drawVital(doc, 'mood', state.mood[0], state.mood[1]);
  const energy = state.energy ? drawVital(doc, 'energy', state.energy[0], state.energy[1]) : null;
  const stats = doc.getElementById('hud-stats');
  if (stats && energy) stats.dataset.energy = energy;
  const low = doc.getElementById('low-energy-btn');
  if (low && energy) {
    const words = lowEnergyText(energy);
    low.hidden = !words;
    setText(low.querySelector('span'), words);
    setAttr(low, 'aria-label', words ? `${words}: something to eat` : 'Something to eat');
  }
  if (state.level) {
    const ring = doc.getElementById('player-menu-btn');
    const r = levelRing(state.level);
    if (ring?.classList.contains('ring')) {
      setAttr(ring.querySelector('.ring-fill'), 'stroke-dasharray', r.dash);
      drawNum(ring.querySelector('.ring-num'), r.num);
      setAttr(ring, 'data-tip', r.tip);
      setAttr(ring, 'data-sub', r.sub);
      setAttr(ring, 'aria-label', r.label);
    }
  }
  const chip = doc.getElementById('favor-stat');
  if (chip && 'favor' in state) {
    const f = favorChip(state.favor);
    chip.hidden = !f;
    if (!f && chip.hasAttribute?.('data-ready')) chip.removeAttribute('data-ready');
    if (f) {
      // #372: shortened on a phone, as the iMG and currants beside it (over 9,999, or from 1,000
      // when the bar is tight: #595).
      const short = !f.neutral && doc.documentElement?.classList?.contains('touch-phone');
      drawHudCount(doc, doc.getElementById('stat-favor'), state.favor.points, short, f.ready && short ? fmt(state.favor.points) : f.num);
      setAttr(chip, 'data-tip', f.tip);
      setAttr(chip, 'data-sub', f.sub);
      setAttr(chip, 'aria-label', f.label);
      // No Giant on this street: the favor star alone, no number (G631).
      if (f.neutral) setAttr(chip, 'data-neutral', '');
      else if (chip.hasAttribute?.('data-neutral')) chip.removeAttribute('data-neutral');
      // I344: the gold light. A phone keeps the number (its caption has no room for the words).
      if (f.ready) setAttr(chip, 'data-ready', '');
      else if (chip.hasAttribute?.('data-ready')) chip.removeAttribute('data-ready');
      const img = chip.querySelector('img');
      const icon = f.neutral ? FAVOR_NEUTRAL_ICON : state.favor.icon;
      if (img && icon && img.getAttribute('src') !== icon) img.setAttribute('src', icon);
    }
  }
  // The open favor panel follows the game (a donation, an emblem claimed); it closes with its chip.
  favorPanel?.sync();
  // The open vendor finder follows you from street to street.
  currantsPanel?.sync();
  quoinPanel?.sync();
  if ('unread' in state) {
    const mail = doc.getElementById('mail-btn');
    const m = mailText(state.unread, state.parcels);
    setAttr(mail, 'data-sub', m.sub);
    setAttr(mail, 'aria-label', m.label);
  }
}

/**
 * PURE: a popover's left edge. Centred under its button at `center`, kept inside the bar
 * (`lo` to `hi`, the popover's left edge) and, with `clearL` / `clearR` given, clear of an open
 * side sheet and the Social drawer, so neither hides the other's rows (the lifted bar,
 * --z-hud-pop, is drawn over both). Where the free width is narrower than the popover it stays
 * clear of the sheet and laps over the drawer's edge.
 */
export function popoverLeft({ center, w, lo, hi, clearL = null, clearR = null }) {
  let min = lo;
  let max = hi;
  if (clearL != null) min = Math.max(min, clearL);
  if (clearR != null) max = Math.min(max, clearR - w);
  if (max < min) {
    min = Math.min(min, Math.max(lo, hi));
    max = min;
  }
  return Math.max(min, Math.min(max, center - w / 2));
}

/** Opens and closes one popover under its button: Esc, a click away or the button again closes it. */
function popover(doc, btn, pop, { onOpen, clear = false } = {}) {
  if (!btn || !pop) return { close() {}, isOpen: () => false };
  const isOpen = () => !pop.hidden;
  // A button the bar does not draw (Sound on a phone, opened from the Menu): under the Menu button.
  const anchor = () => (btn.getClientRects().length ? btn : doc.getElementById('more-btn') || btn);
  /** With `clear`: the free width between an open side sheet (--inset-l) and the Social drawer (--inset-r). */
  const free = () => {
    const root = clear ? doc.getElementById('game-root') : null;
    const box = root?.getBoundingClientRect?.();
    if (!box) return {};
    const css = doc.defaultView?.getComputedStyle?.(root);
    const px = (name) => Number.parseFloat(css?.getPropertyValue(name)) || 0;
    const l = px('--inset-l');
    const r = px('--inset-r');
    return { clearL: l > 0 ? box.left + l : null, clearR: r > 0 ? box.right - r : null };
  };
  const place = () => {
    const bar = pop.offsetParent?.getBoundingClientRect?.() || { left: 0, top: 0, right: doc.documentElement.clientWidth };
    const r = anchor().getBoundingClientRect();
    const w = pop.offsetWidth;
    const right = Math.min(bar.right, doc.documentElement.clientWidth);
    const left = popoverLeft({ center: r.left + r.width / 2, w, lo: bar.left + 4, hi: right - w - 4, ...free() });
    pop.style.left = `${Math.round(left - bar.left)}px`;
  };
  const close = (back = false) => {
    if (!isOpen()) return;
    pop.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    // Esc: back to the button after a keyboard open, to the world after a click (focus-return.js).
    if (back) focusBack(anchor(), { doc });
  };
  const open = () => {
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    place();
    onOpen?.();
    pop.querySelector('input, button')?.focus();
  };
  btn.addEventListener('click', () => (isOpen() ? close() : open()));
  doc.addEventListener('pointerdown', (e) => {
    if (isOpen() && !pop.contains(e.target) && !btn.contains(e.target)) close();
  });
  doc.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !isOpen()) return;
    e.stopPropagation();
    close(true);
  });
  return { close, isOpen, open, place };
}

/** The installed favor panel (installFavor), for renderTopBar: { sync() } or null. */
let favorPanel = null;

/** I789 (Austin 2026-12-28: "just change the color of the icon already there with some hover info"): what its Emblem did. */
export const favorEmblemText = (row) => (row.spent ? `Emblem used to unlock ${row.skill}` : `Its Emblem unlocks ${row.skill}. Not used yet`);

/** One row of the favor panel: the Giant, a meter, favor of what the next emblem needs, and the ready mark. */
export function favorRowText(row) {
  const count = `${fmt(row.points)} / ${fmt(row.target)}`;
  return {
    count,
    mark: row.ready ? EMBLEM_READY : '',
    label: `${row.name}: ${fmt(row.points)} of ${fmt(row.target)} favor${row.ready ? `. ${EMBLEM_READY}` : ''}${row.here ? '. The Giant of this street' : ''}${row.skill ? `. ${favorEmblemText(row)}` : ''}`,
    ...(row.skill ? { tip: favorEmblemText(row) } : {}),
  };
}

/**
 * Report #170: a click on the favor display (or Enter or Space when it has the keys) opens a
 * small panel of all eleven Giants: favor against what the next emblem needs, and a mark on
 * any Giant whose emblem is ready. The display itself keeps showing the street's Giant. Esc,
 * a click away or the display again closes it. `favor.rows()` gives js/shrines.js favorPanelRows.
 */
/**
 * MORE BELOW: a popover that scrolls with no scroll bar (a phone) fades at its foot while rows wait
 * below it (data-more-below, style.css), and stops fading at the end. Returns the check, for a redraw.
 */
function fadeWhileMoreBelow(doc, el) {
  const edge = () => {
    const more = !el.hidden && el.scrollHeight - el.scrollTop - el.clientHeight > 4;
    if ((el.dataset.moreBelow === '1') !== more) {
      if (more) el.dataset.moreBelow = '1';
      else delete el.dataset.moreBelow;
    }
  };
  el.addEventListener('scroll', edge, { passive: true });
  new MutationObserver(edge).observe(el, { attributes: true, attributeFilter: ['hidden'] });
  doc.defaultView?.addEventListener?.('resize', edge);
  return edge;
}

function installFavor(doc, favor) {
  const chip = doc.getElementById('favor-stat');
  const bar = chip?.closest('header.top-bar');
  if (!chip || !bar || !favor?.rows || doc.getElementById('favor-pop')) return null;
  const pop = doc.createElement('div');
  pop.id = 'favor-pop';
  pop.className = 'hud-pop favor-pop';
  pop.hidden = true;
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', 'Favor with the Giants');
  bar.append(pop);
  chip.setAttribute('role', 'button');
  chip.setAttribute('aria-haspopup', 'dialog');
  chip.setAttribute('aria-controls', 'favor-pop');
  chip.setAttribute('aria-expanded', 'false');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const draw = () => {
    const rows = favor.rows() || [];
    const key = rows.map((r) => `${r.id}:${r.points}/${r.target}${r.ready ? '!' : ''}${r.here ? '@' : ''}${r.spent ? '*' : ''}`).join(',');
    if (pop.dataset.key === key) return;
    pop.dataset.key = key;
    pop.dataset.ready = String(rows.filter((r) => r.ready).length);
    pop.innerHTML = `<h3 class="hud-pop-title">Favor with the Giants</h3><ul class="favor-list">${rows.map((r) => {
      const t = favorRowText(r);
      // Report #258: each Giant finds its closest Shrine (FavorProgressUI.as 129: the button's tip).
      const find = favor.find ? ` role="button" tabindex="0" title="${esc(`${t.tip ? `${t.tip}\n` : ''}Find the closest Shrine to ${r.name}`)}"` : t.tip ? ` title="${esc(t.tip)}"` : '';
      return `<li class="favor-row" data-giant="${esc(r.id)}"${r.ready ? ' data-ready' : ''}${r.here ? ' data-here' : ''}${r.spent ? ' data-spent' : ''}${find} aria-label="${esc(t.label)}">`
        + `<img src="${esc(r.icon)}" alt="" width="18" height="24" />`
        + `<span class="favor-name">${esc(r.name)}</span>`
        + `<span class="favor-meter" aria-hidden="true"><i style="width: ${Math.round(r.share * 100)}%"></i></span>`
        + (r.ready ? `<b class="favor-ready">${esc(t.mark)}</b>` : `<span class="favor-count">${esc(t.count)}</span>`)
        + '</li>';
    }).join('')}</ul>`;
  };
  // G1374: on a short screen (a phone held sideways) the panel stops above the pack row and scrolls
  // (style.css .favor-pop), its foot fading while Giants wait below.
  const edge = fadeWhileMoreBelow(doc, pop);
  // Clear of an open side sheet (Make, Quests, Skills and the rest) and the Social drawer.
  const p = popover(doc, chip, pop, { onOpen: () => { draw(); edge(); }, clear: true });
  const findFrom = (e) => {
    const li = e.target?.closest?.('.favor-row[data-giant]');
    if (!li || !favor.find) return;
    e.preventDefault();
    e.stopPropagation();
    p.close();
    favor.find(li.dataset.giant);
  };
  pop.addEventListener('click', findFrom);
  pop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') findFrom(e); });
  chip.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    // Not the game's Enter (verbs) or Space (jump).
    e.preventDefault();
    e.stopPropagation();
    chip.click();
  });
  return {
    sync() {
      if (!p.isOpen()) return;
      if (chip.hidden) p.close();
      else {
        draw();
        // A sheet opened or closed by its key while the panel is up: it steps clear again.
        p.place();
        edge();
      }
    },
  };
}

/** The installed vendor finder (installCurrants), for renderTopBar: { sync() } or null. */
let currantsPanel = null;

/**
 * G774 (report #351): a click on the currants (or Enter or Space) opens a small panel of the
 * vendors near you, one row for each kind by what it sells, with the nearest street that has one;
 * a row sets it as your destination, as a Giant's row in the favor panel finds its Shrine (#258).
 * Glitch's currants opened nothing (YouDisplayManager.as 131-132). Modern and Classic, a tap on a
 * phone. `finder`: { rows() } (features/vendor-finder-feature.js) and find(key).
 */
function installCurrants(doc, finder) {
  const chip = doc.querySelector?.('header.top-bar .meta-stat.currants');
  const bar = chip?.closest('header.top-bar');
  if (!chip || !bar || !finder?.rows || doc.getElementById('vendor-finder-pop')) return null;
  const pop = doc.createElement('div');
  pop.id = 'vendor-finder-pop';
  pop.className = 'hud-pop vendor-finder-pop';
  pop.hidden = true;
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', VENDOR_FINDER_TEXT.title);
  bar.append(pop);
  chip.id ||= 'currants-stat';
  chip.setAttribute('role', 'button');
  chip.setAttribute('aria-haspopup', 'dialog');
  chip.setAttribute('aria-controls', 'vendor-finder-pop');
  chip.setAttribute('aria-expanded', 'false');
  chip.dataset.sub = VENDOR_FINDER_TEXT.chipSub;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const draw = () => {
    const rows = finder.rows() || [];
    // I774: with the currants ledger on (a Lab opt-in, features/currants-ledger-feature.js) a row under the shops opens
    // it (Austin 2026-12-24: the vendors come first, as before).
    const ledger = finder.ledger?.words?.() || '';
    const key = `${rows.map((r) => `${r.key}:${r.where}`).join(',')}|${ledger}`;
    if (pop.dataset.key === key && pop.childElementCount) return;
    pop.dataset.key = key;
    pop.innerHTML = `<h3 class="hud-pop-title">${esc(VENDOR_FINDER_TEXT.title)}</h3><ul class="vf-list">${rows.map((r) => (
      `<li class="vf-row" data-store="${esc(r.key)}"${r.here ? ' data-here' : ''} role="button" tabindex="0" title="${esc(r.tip || '')}">`
      // G1074 (#564): the store's icon, an item it sells (js/store-icons.js), as a Giant's row shows its symbol.
      + (r.icon ? `<img src="${esc(r.icon)}" alt="" width="20" height="20" />` : '<span class="vf-noic" aria-hidden="true"></span>')
      + `<span class="vf-name">${esc(r.label)}</span><span class="vf-where">${esc(r.where || '')}</span></li>`
    )).join('')}</ul>${ledger ? `<div class="vf-more"><button type="button" class="vf-row" data-vf-ledger><img src="assets/sprites/icons/pile_of_currants.webp" alt="" width="20" height="20" /><span class="vf-name">${esc(ledger)}</span><span class="vf-where" aria-hidden="true">›</span></button></div>` : ''}`;
  };
  // The ledger's Find a vendor button sends 'find-vendor' here.
  chip.addEventListener('find-vendor', () => p.open());
  const p = popover(doc, chip, pop, { onOpen: () => { finder.ledger?.close?.(); draw(); }, clear: true });
  const findFrom = (e) => {
    if (e.target?.closest?.('[data-vf-ledger]')) {
      e.preventDefault();
      e.stopPropagation();
      p.close();
      finder.ledger?.open?.();
      return;
    }
    const li = e.target?.closest?.('.vf-row[data-store]');
    if (!li || !finder.find) return;
    e.preventDefault();
    e.stopPropagation();
    p.close();
    finder.find(li.dataset.store);
  };
  pop.addEventListener('click', findFrom);
  pop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') findFrom(e); });
  chip.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    // Not the game's Enter (verbs) or Space (jump).
    e.preventDefault();
    e.stopPropagation();
    chip.click();
  });
  return {
    sync() {
      if (!p.isOpen()) return;
      draw();
      p.place();
    },
  };
}

/** The installed quoin panel (installQuoins), for renderTopBar: { sync() } or null. */
let quoinPanel = null;

/**
 * I1316: a click on the quoin count (or Enter or Space) opens today's quoins under it (js/ui/quoin-panel.js). On a phone
 * the count beside the street's name does. Classic's bar has no quoin count (its calendar shows the day's).
 * `quoins`: { state(), hasFocus(), openFocus() }.
 */
function installQuoins(doc, quoins) {
  const chip = doc.getElementById('quoin-stat');
  const bar = chip?.closest('header.top-bar');
  if (!chip || !bar || !quoins?.state || doc.getElementById('quoin-pop')) return null;
  const pop = doc.createElement('div');
  pop.id = 'quoin-pop';
  pop.className = 'hud-pop quoin-pop';
  pop.hidden = true;
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', QUOIN_PANEL_TEXT.title);
  bar.append(pop);
  chip.setAttribute('role', 'button');
  chip.setAttribute('aria-haspopup', 'dialog');
  chip.setAttribute('aria-controls', 'quoin-pop');
  chip.setAttribute('aria-expanded', 'false');
  const draw = () => drawQuoinPanel(doc, pop, quoinPanelView(quoins.state()), { focus: quoins.hasFocus?.() === true });
  const edge = fadeWhileMoreBelow(doc, pop);
  const p = popover(doc, chip, pop, { onOpen: () => { draw(); edge(); }, clear: true });
  pop.addEventListener('click', (e) => {
    if (!e.target?.closest?.('[data-quoin-panel-focus]')) return;
    e.stopPropagation();
    p.close();
    quoins.openFocus?.();
  });
  chip.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    // Not the game's Enter (verbs) or Space (jump).
    e.preventDefault();
    e.stopPropagation();
    chip.click();
  });
  return {
    sync() {
      if (!p.isOpen()) return;
      if (!chip.getClientRects().length) {
        p.close(); // a narrower window or Classic took the count away
        return;
      }
      draw();
      p.place();
      edge();
    },
  };
}

/** The Menu: rows into their groups (features keep appending to #more-list), key caps, arrow keys. */
function installMenu(doc) {
  const list = doc.getElementById('more-list');
  if (!list) return;
  // A row is a button or a link (Support the game opens a page in its own tab).
  const ROW = 'button, a[href]';
  const groups = new Map();
  const phone = Boolean(doc.documentElement?.classList?.contains('touch-phone'));
  for (const g of menuGroupOrder({ phone })) {
    let box = list.querySelector(`[data-menu-group="${g.id}"]`);
    if (!box) {
      box = doc.createElement('div');
      box.className = 'menu-group';
      box.dataset.menuGroup = g.id;
      box.setAttribute('role', 'group');
      box.setAttribute('aria-label', g.label);
      box.innerHTML = `<div class="menu-group-label" aria-hidden="true">${g.label}</div>`;
    }
    // The page holds Me, World, Social and Settings already: each one moves into its place (#264).
    list.append(box);
    groups.set(g.id, box);
  }
  // MENU822: the Modern sections, made once; empty (and hidden) while Classic shows the groups above.
  const sections = new Map();
  for (const s of MODERN_MENU_SECTIONS) {
    const box = doc.createElement('div');
    box.className = 'menu-group menu-section';
    box.dataset.menuGroup = s.id;
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', s.label);
    if (s.shown) box.innerHTML = `<div class="menu-group-label" aria-hidden="true">${s.label}</div>`;
    box.hidden = true;
    list.append(box);
    sections.set(s.id, box);
  }
  const modernSkin = () => doc.documentElement?.dataset?.ui === 'modern';
  const sync = () => {
    const onPhone = phoneBar(doc);
    const modern = modernSkin();
    // The skin's boxes first, in its order; the other skin's (empty) after them.
    const order = modern ? [...sections.values(), ...groups.values()] : [...groups.values(), ...sections.values()];
    const boxes = [...list.children].filter((c) => order.includes(c));
    if (boxes.some((b, i) => b !== order[i])) for (const b of order) list.append(b);
    for (const btn of list.querySelectorAll(ROW)) {
      const row = menuRowFor(btn.id, { phone: onPhone });
      const there = modern ? modernMenuRowFor(btn.id) : null;
      const rank = there?.section ? there.rank : row.rank;
      if (btn.dataset.menuRank !== String(rank)) btn.dataset.menuRank = String(rank);
      if (row.key && btn.dataset.key !== row.key) btn.dataset.key = row.key;
      if (row.mod && btn.dataset.keyMod !== row.mod) btn.dataset.keyMod = row.mod;
      const box = (there?.section && sections.get(there.section)) || groups.get(row.group) || groups.get('world');
      if (btn.parentElement !== box) box.append(btn);
    }
    // The currants line (a narrow window) heads Me, or You in Modern.
    const cur = doc.getElementById('menu-currants');
    const curBox = modern ? sections.get('m-you') : groups.get('me');
    if (cur && curBox && cur.parentElement !== curBox) {
      const label = curBox.querySelector(':scope > .menu-group-label');
      if (label) label.after(cur);
      else curBox.prepend(cur);
    }
    // The Settings row is Modern's: Classic's Menu stays the 2012 one (its `,` opens Preferences).
    const gear = doc.getElementById('settings-btn');
    if (gear && gear.hidden === modern) gear.hidden = !modern;
    if (modern) {
      const solo = sections.get('m-social').querySelectorAll(':scope > :is(button, a[href])').length === 0;
      if ((list.dataset.menuSolo === '1') !== solo) {
        if (solo) list.dataset.menuSolo = '1';
        else delete list.dataset.menuSolo;
      }
    }
    for (const box of [...groups.values(), ...sections.values()]) {
      const rows = [...box.querySelectorAll(':scope > :is(button, a[href])')];
      const sorted = [...rows].sort((x, y) => Number(x.dataset.menuRank) - Number(y.dataset.menuRank));
      if (sorted.some((btn, i) => btn !== rows[i])) for (const btn of sorted) box.append(btn);
      // A group can hold a control that is not a button (Settings' Zoom slider).
      const empty = rows.length === 0 && !box.querySelector(':scope > [data-menu-control]');
      if (box.hidden !== empty) box.hidden = empty;
    }
  };
  sync();
  new MutationObserver(sync).observe(list, { childList: true, subtree: true });
  // A phone switching skins moves Make and Mail between Now and World; any skin switch swaps the
  // Classic groups and the Modern sections (MENU822).
  new MutationObserver(sync).observe(doc.documentElement, { attributes: true, attributeFilter: ['data-ui'] });
  list.addEventListener('keydown', (e) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const rows = [...list.querySelectorAll(ROW + ', input[type="range"], input[type="radio"], input[type="checkbox"]')].filter((b) => b.getClientRects().length && !b.disabled);
    if (!rows.length) return;
    e.preventDefault();
    e.stopPropagation();
    const i = rows.indexOf(doc.activeElement);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
    rows[next].focus();
  });
  // MORE BELOW (Austin's iPhone, 2026-11-13: "Under settings I just see zoom and Night tint"): a short
  // screen scrolls the Menu (style.css, under 760 px tall) with no scroll bar on a phone, so its foot
  // fades while rows wait below (data-more-below), and stops fading at the end.
  fadeWhileMoreBelow(doc, list);
  // Opened from the keyboard: the first row takes focus.
  const btn = doc.getElementById('more-btn');
  btn?.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown') return;
    e.preventDefault();
    if (list.hidden) btn.click();
    list.querySelector(ROW)?.focus();
  });
}

/**
 * Report #1560: a hover tooltip waits for the pointer to really move. A pointerover only arms its
 * control; the tooltip is scheduled by the next pointermove over that control that lands somewhere
 * new. A full-window cover (the room and street change, #screen-transition) lifting from under a
 * pointer at rest sends the browser's pointerover with no move, and the tooltip the player had
 * dismissed with Escape came back by itself. Hiding (Escape, a press, leaving) disarms.
 * PURE apart from the controls it holds.
 */
export function createHoverGate() {
  let armed = null;
  let lastX = NaN;
  let lastY = NaN;
  return {
    /** Every pointermove anywhere: true when the pointer is somewhere it was not. */
    moved(x, y) {
      const moved = x !== lastX || y !== lastY;
      lastX = x;
      lastY = y;
      return moved;
    },
    arm(el) { armed = el || null; },
    disarm() { armed = null; },
    armed: () => armed,
    /** A move over `el`: the control to schedule now (and disarmed), or null. */
    take(el, moved) {
      if (!moved || !el || el !== armed) return null;
      armed = null;
      return el;
    },
  };
}

/** One tooltip for the bar: data-tip, data-sub and data-key (a "Shift K" key shows two caps); data-tip-icon puts a picture first (the study pill's skill). */
function installTooltips(doc, scopes) {
  const tip = doc.createElement('div');
  tip.id = 'hud-tip';
  tip.className = 'hud-tip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  doc.body.append(tip);
  let timer = 0;
  let current = null;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const gate = createHoverGate();
  const hide = () => {
    clearTimeout(timer);
    current = null;
    gate.disarm();
    tip.hidden = true;
    tip.classList.remove('is-on');
  };
  const show = (el) => {
    const text = el.dataset.tip;
    if (!text || el.getAttribute('aria-expanded') === 'true' || !el.getClientRects().length) return;
    // data-tip-only="modern": the control draws its own hover in the other skin (Classic's mood share, energy line, study card).
    if (el.dataset.tipOnly && el.dataset.tipOnly !== doc.documentElement.dataset.ui) return;
    const keys = (el.dataset.key || '').split(' ').filter(Boolean);
    const icon = el.dataset.tipIcon ? `<img class="hud-tip-icon" src="${esc(el.dataset.tipIcon)}" alt="" width="40" height="40">` : '';
    tip.innerHTML = `${icon}<span>${esc(text)}${el.dataset.sub ? ` <span class="hud-tip-sub">· ${esc(el.dataset.sub)}</span>` : ''}</span>${keys.map((k) => `<span class="kcap">${esc(k)}</span>`).join('')}`;
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    const vw = doc.documentElement.clientWidth;
    const x = Math.max(6, Math.min(vw - tip.offsetWidth - 6, r.left + r.width / 2 - tip.offsetWidth / 2));
    tip.style.left = `${Math.round(x)}px`;
    // Below the control, or above it where the window ends (report #208: never past the viewport).
    const vh = doc.documentElement.clientHeight;
    const below = r.bottom + 8;
    const y = below + tip.offsetHeight > vh - 6 ? Math.max(6, r.top - 8 - tip.offsetHeight) : below;
    tip.style.top = `${Math.round(y)}px`;
    tip.classList.add('is-on');
    current = el;
  };
  const schedule = (el, ms = 280) => {
    clearTimeout(timer);
    if (current && current !== el) hide();
    timer = setTimeout(() => show(el), ms);
  };
  // The mobile QA (2026-11-12): on a touch screen a tap's hover and focus left a tooltip standing
  // through later taps. A screen with no hover (a phone, a tablet) shows none.
  const noHover = () => Boolean(globalThis.matchMedia?.('(hover: none)').matches);
  const live = scopes.filter(Boolean);
  // #1560: the tooltip a pointerover armed shows on a real move over it (createHoverGate).
  doc.addEventListener('pointermove', (e) => {
    const moved = gate.moved(e.clientX, e.clientY);
    if (e.pointerType === 'touch' || !gate.armed()) return;
    const el = gate.take(e.target.closest?.('[data-tip]'), moved);
    if (el && el !== current && live.some((scope) => scope.contains(el))) schedule(el);
  }, true);
  for (const scope of live) {
    scope.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'touch' || noHover()) return;
      const el = e.target.closest?.('[data-tip]');
      if (el && scope.contains(el) && el !== current && !el.closest('.hud-pop, .more-list, .player-menu, .vitals-menu')) gate.arm(el);
    });
    scope.addEventListener('pointerout', (e) => {
      const el = e.target.closest?.('[data-tip]');
      if (el && !el.contains(e.relatedTarget)) hide();
    });
    scope.addEventListener('focusin', (e) => {
      if (noHover()) return;
      const el = e.target.closest?.('[data-tip]');
      if (el && e.target.matches?.(':focus-visible') && !el.closest('.hud-pop, .more-list, .player-menu, .vitals-menu')) schedule(el, 120);
    });
    scope.addEventListener('focusout', hide);
    scope.addEventListener('pointerdown', hide);
    scope.addEventListener('click', hide);
  }
  doc.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hide();
  }, true);
  // #1560: a room or street change (the full-window cover showing) takes any tooltip down.
  const cover = doc.getElementById('screen-transition');
  if (cover && globalThis.MutationObserver) {
    new MutationObserver(() => { if (!cover.hidden) hide(); }).observe(cover, { attributes: true, attributeFilter: ['hidden', 'class'] });
  }
  return { hide };
}

/**
 * The bar's own titles become its tooltips: a title written on a pill's control (the game
 * sets some, features others) moves to data-tip, so the native tooltip never doubles it.
 */
function adoptTitles(root) {
  const adopt = (el) => {
    if (!el.hasAttribute?.('title') || el.closest('.more-list, .hud-pop, .player-menu, .vitals-menu')) return;
    const t = el.getAttribute('title');
    el.removeAttribute('title');
    // A control the bar already names keeps its tooltip; a title on any other becomes one.
    if (t && !el.dataset.tip) el.dataset.tip = t;
  };
  for (const el of root.querySelectorAll('[title]')) adopt(el);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'attributes') adopt(m.target);
      else for (const n of m.addedNodes) if (n.nodeType === 1) { adopt(n); for (const c of n.querySelectorAll?.('[title]') || []) adopt(c); }
    }
  }).observe(root, { attributes: true, attributeFilter: ['title'], subtree: true, childList: true });
}

/**
 * The nameplate's street and region: game.js writes "Street · Hub" as one text (writeStreetName,
 * or textContent in a few places); the street is drawn heavier and the region can give way on a
 * narrow window. The text stays the same, so everything that reads it still does.
 */
function shapeStreetNameNow(el) {
  if (!el || el.firstElementChild) return;
  const doc = el.ownerDocument;
  const text = el.textContent || '';
  const at = text.indexOf(' · ');
  const street = doc.createElement('b');
  street.className = 'street-name-street';
  street.textContent = at < 0 ? text : text.slice(0, at);
  el.replaceChildren(street);
  if (at >= 0) {
    const hub = doc.createElement('span');
    hub.className = 'street-name-hub';
    hub.textContent = text.slice(at);
    el.append(hub);
  }
}

/**
 * #977: writes the nameplate's text only when it changes, shaped as it is written, so nothing that
 * measures the top bar (the Favor panel's place()) sees an unshaped caption between a write and the
 * observer below. Returns whether the text changed.
 */
export function writeStreetName(el, text) {
  if (!el) return false;
  const next = String(text ?? '');
  if (el.textContent === next && (el.firstElementChild || !next)) return false;
  el.textContent = next;
  shapeStreetNameNow(el);
  return true;
}

function shapeStreetName(doc) {
  const el = doc.getElementById('street-name');
  if (!el) return;
  const shape = () => shapeStreetNameNow(el);
  shape();
  new MutationObserver(shape).observe(el, { childList: true, characterData: true, subtree: true });
}

/** The words the street name's link says (ticket 60): its tooltip and its accessible name. */
export const LOCATION_LINK = Object.freeze({ tip: 'Open the Map', key: 'M' });

/** PURE: the street name's accessible name, "Hechey Track · Groddle Forest. Open the Map". */
export function locationLinkLabel(text, tip = LOCATION_LINK.tip) {
  const where = String(text || '').replace(/\s+/g, ' ').trim().replace(/^…$/, '');
  return where ? `${where}. ${tip}` : tip;
}

/**
 * Ticket 60: the street name (and its region, the same line) opens the Map, as the client's
 * Current location did (CurrentLocationUI.as 129-141: onClick toggled the hub map); the clock beside
 * it keeps its own click (the hi sign board in multiplayer, DateTimeUI.as 71-74). It goes through
 * the Map button, so it opens and closes the Map wherever M does, and not where the Map is hidden
 * (Gentle Island's nx-hide-map; canOpenMap 119-127 refused while the hub map was off). A pointer,
 * a hover line and a tooltip show it can be clicked; Tab reaches it and Enter or Space opens it.
 * In Classic the whole "Current location" block (its map icon and label) is the link, as in 2012.
 */
function installLocationLink(doc) {
  const plate = doc.getElementById('street-nameplate');
  const name = doc.getElementById('street-name');
  if (!plate || !name || plate.dataset.locationLink === 'on') return;
  plate.dataset.locationLink = 'on';
  name.setAttribute('role', 'button');
  name.setAttribute('tabindex', '0');
  name.setAttribute('aria-keyshortcuts', LOCATION_LINK.key);
  name.dataset.tip = LOCATION_LINK.tip;
  name.dataset.key = LOCATION_LINK.key;
  name.dataset.locationLink = '';
  const label = () => {
    const next = locationLinkLabel(name.textContent, name.dataset.tip);
    if (name.getAttribute('aria-label') !== next) name.setAttribute('aria-label', next);
  };
  label();
  new MutationObserver(label).observe(name, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['data-tip'] });
  const classic = () => doc.documentElement?.dataset?.ui === 'classic';
  const open = (from) => {
    if (typeof CustomEvent === 'function' && doc.dispatchEvent?.(new CustomEvent(LOCATION_NAME_EVENT, { cancelable: true, detail: { name, from } })) === false) return true;
    const btn = doc.getElementById('map-btn');
    if (!btn || btn.disabled || doc.body?.classList.contains('nx-hide-map')) return false;
    // A Map button the bar does not show (a quest place's chrome) is not one to press. W151: a phone, or a bar with no
    // room for it (data-overflow), keeps the Map in the Menu instead, and the name still opens it.
    const inMenu = doc.documentElement?.classList?.contains('touch-phone') || Boolean(doc.querySelector('.top-bar[data-overflow~="map"]'));
    if (!btn.getClientRects().length && !classic() && !inMenu) return false;
    btn.click();
    return true;
  };
  plate.addEventListener('click', (e) => {
    if (plate.classList.contains('is-quest')) return;
    if (e.target?.closest?.('#dametime-clock, .season-chip, .quest-plate')) return;
    if (!classic() && !e.target?.closest?.('#street-name')) return;
    open(e);
  });
  name.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    e.stopPropagation();
    open(e);
  });
}

/**
 * The nameplate sits centred on the window as in the mock, unless a pill is in the way: then it
 * moves into the room between the pills, and past that it gives way (ellipsis). It lives in
 * #game-root (the notices, the Qurazy banner and speech bubbles measure it there).
 */
export function nameplateLeft({ rootLeft = 0, rootW, plateW, left, right, gap = 8, naturalW = plateW }) {
  const min = left - rootLeft + gap;
  const max = right - rootLeft - gap - plateW;
  const ideal = (rootW - plateW) / 2;
  const room = right - left - 2 * gap;
  // A phone held sideways (Austin's iPhone in Chrome, 2026-11-12, about 812 px): the room between the
  // pills was 96 px and the plate read "H... · 2:19". Squeezed under PLATE_UNDER_ROOM it drops under
  // the pills instead, centred, as a narrow window's does (style.css .street-nameplate.is-under).
  const under = room < PLATE_UNDER_ROOM && Number(naturalW) > room;
  return { x: Math.round(Math.max(min, Math.min(ideal, max))), room: Math.max(0, Math.floor(room)), under };
}

/** Less room than this between the pills, and a plate that does not fit it, drops under them (px). */
export const PLATE_UNDER_ROOM = 200;

function trackPillWidths(doc) {
  const leftPill = doc.getElementById('hud-stats');
  const rightPill = doc.querySelector('.top-bar .top-actions');
  const plate = doc.getElementById('street-nameplate');
  const root = doc.getElementById('game-root');
  if (!leftPill || !rightPill || !plate || !root || typeof ResizeObserver !== 'function') return;
  let busy = false;
  const sync = () => {
    if (busy) return;
    busy = true;
    const rr = root.getBoundingClientRect();
    const l = leftPill.getBoundingClientRect();
    const r = rightPill.getBoundingClientRect();
    plate.style.maxWidth = '';
    // Its own width, not the width the room left it last time.
    plate.style.setProperty('--plate-room', `${Math.round(rr.width)}px`);
    const naturalW = plate.offsetWidth;
    const spot = nameplateLeft({ rootLeft: rr.left, rootW: rr.width, plateW: naturalW, left: l.right, right: r.left, naturalW });
    plate.style.setProperty('--plate-room', `${spot.room}px`);
    plate.style.setProperty('--plate-x', `${spot.x}px`);
    plate.classList.add('is-placed');
    if (plate.classList.contains('is-under') !== spot.under) plate.classList.toggle('is-under', spot.under);
    busy = false;
  };
  const ro = new ResizeObserver(() => requestAnimationFrame(sync));
  for (const el of [leftPill, rightPill, plate, root]) ro.observe(el);
  sync();
}

/**
 * A narrow window (390 px, Modern): the actions pill ran off the right edge, the Make hammer and
 * the study pill's "16 available" cut off. What does not fit gives way in this order: the study
 * pill shows only its number or time (`chip`), then Map, Make and Quests move from the bar into
 * the Menu's World group (Map also opens from the street name and the street map). Report a
 * problem, Sound and the Menu itself always stay on the bar.
 */
export const TOP_OVERFLOW_STEPS = Object.freeze(['chip', 'map', 'make', 'quest']);
const OVERFLOW_BUTTONS = Object.freeze({ quest: 'quest-btn', make: 'make-btn', map: 'map-btn' });
const OVERFLOW_ROWS = Object.freeze({ quest: ['menu-quest-btn', 'Quests'], make: ['menu-make-btn', 'Make'], map: ['menu-map-btn', 'Map'] });

/**
 * PURE: the fewest steps of TOP_OVERFLOW_STEPS, taken in order, for which `fits(steps)` is
 * true (all of them when nothing fits).
 */
export function pickTopOverflow(fits, steps = TOP_OVERFLOW_STEPS) {
  for (let n = 0; n <= steps.length; n += 1) {
    const taken = steps.slice(0, n);
    if (fits(taken)) return taken;
  }
  return [...steps];
}

/**
 * PURE (#540): a phone's steps. The study, Map and Make are always in the Menu there (style.css
 * PHONEBAR); `counts` joins them when the bar's buttons, squeezed to 28 px, still do not fit beside
 * the counts, and the counts are cut instead, so the Menu never stands off its pill.
 * #595 (G1110): before a count is cut ("70…") it is shortened harder, one step at a time
 * (PHONE_COUNT_STEPS, hudCount): `counts-k` from 1,000 up (1.3K), then `counts-whole` (80K).
 */
export const PHONE_OVERFLOW_STEPS = Object.freeze(['chip', 'map', 'make']);
export const PHONE_COUNT_STEPS = Object.freeze(['counts-k', 'counts-whole', 'counts']);
export function pickPhoneOverflow(fits) {
  const base = [...PHONE_OVERFLOW_STEPS];
  for (let n = 0; n < PHONE_COUNT_STEPS.length; n += 1) {
    const steps = [...base, ...PHONE_COUNT_STEPS.slice(0, n)];
    if (fits(steps)) return steps;
  }
  return [...base, ...PHONE_COUNT_STEPS];
}

/** Draws the bar's shortened counts again at its step now (drawHudCount kept each whole number). */
function redrawHudCounts(doc) {
  for (const id of ['stat-img', 'stat-currants', 'stat-favor']) {
    const el = doc.getElementById(id);
    if (el?.dataset?.n) drawHudCount(doc, el, el.dataset.n, true, el.dataset.whole);
  }
}

/** Whether the actions pill fits: no content past its box, its box inside the window. */
function actionsFit(doc, pill) {
  const win = doc.defaultView;
  const right = (win?.innerWidth || doc.documentElement.clientWidth) - 4;
  return pill.scrollWidth <= pill.clientWidth + 1 && pill.getBoundingClientRect().right <= right;
}

function fitTopActions(doc) {
  const bar = doc.querySelector('header.top-bar');
  const pill = doc.querySelector('.top-bar .top-actions');
  const world = doc.querySelector('#more-list [data-menu-group="world"]');
  if (!bar || !pill) return;
  for (const [step, [id, label]] of Object.entries(OVERFLOW_ROWS)) {
    if (doc.getElementById(id) || !world) continue;
    const row = doc.createElement('button');
    row.type = 'button';
    row.id = id;
    row.className = 'chrome-btn menu-overflow-row';
    row.textContent = label;
    row.hidden = true;
    row.addEventListener('click', () => {
      doc.getElementById('more-btn')?.click();
      doc.getElementById(OVERFLOW_BUTTONS[step])?.click();
    });
    world.append(row);
  }
  const apply = (steps) => {
    const value = steps.join(' ');
    if ((bar.dataset.overflow || '') !== value) {
      if (value) bar.dataset.overflow = value;
      else delete bar.dataset.overflow;
      // #595: a phone's counts shorten with the bar's step.
      redrawHudCounts(doc);
    }
    const tabletQuest = doc.documentElement.classList.contains('touch-tablet') && !doc.body?.classList.contains('nx-hide-actions');
    for (const [step, [id]] of Object.entries(OVERFLOW_ROWS)) {
      const row = doc.getElementById(id);
      const show = steps.includes(step) || (tabletQuest && step === 'quest');
      if (row && row.hidden !== !show) row.hidden = !show;
    }
  };
  // Classic lays its own bar out (classic.css): nothing moves there.
  if (doc.documentElement.dataset.ui !== 'modern') return apply([]);
  const fits = (steps) => {
    apply(steps);
    return actionsFit(doc, pill);
  };
  // A phone: Quests stays on the bar; the study, Map and Make are always in the Menu (style.css).
  // PHONE LAYOUT (G1194, direction C; js/ui/phone-layout.js): the pill holds four fixed icons, so
  // Quests is always a row of the Menu there.
  if (phoneBar(doc)) {
    const steps = pickPhoneOverflow(fits);
    return apply(doc.documentElement.classList.contains('phone-layout') && !steps.includes('quest') ? ['quest', ...steps] : steps);
  }
  apply(pickTopOverflow(fits));
}

/**
 * Mail, Imagination and the currants on a narrow window (the mobile QA, 2026-11-12: under 760 px
 * style.css takes Mail and Imagination off the bar, under 560 the currants too, and nothing else
 * reached Mail). The Menu carries a row for each bar button that is not drawn (Mail with its
 * unread count, the bar's Menu button with a dot while mail waits), and under 560 px a currants
 * line at the top of Me. Each row clicks the bar's own button, so the game's handlers stay one.
 */
export const NARROW_ROWS = Object.freeze({ 'mail-btn': ['menu-mail-btn', 'Mail'], 'imagination-btn': ['menu-imagination-btn', 'Imagination'] });

function installNarrowRows(doc) {
  const bar = doc.querySelector('header.top-bar');
  const list = doc.getElementById('more-list');
  if (!bar || !list) return;
  const rows = {};
  for (const [barId, [id, label]] of Object.entries(NARROW_ROWS)) {
    let row = doc.getElementById(id);
    if (!row) {
      row = doc.createElement('button');
      row.type = 'button';
      row.id = id;
      row.className = 'chrome-btn menu-narrow-row';
      row.innerHTML = `<span>${label}</span>`;
      row.hidden = true;
      row.addEventListener('click', () => {
        doc.getElementById('more-btn')?.click();
        doc.getElementById(barId)?.click();
      });
      list.append(row);
    }
    rows[barId] = row;
  }
  const me = list.querySelector('[data-menu-group="me"]');
  let cur = doc.getElementById('menu-currants');
  if (me && !cur) {
    cur = doc.createElement('div');
    cur.id = 'menu-currants';
    cur.className = 'menu-currants';
    cur.dataset.menuControl = 'currants';
    cur.setAttribute('role', 'status');
    cur.innerHTML = '<span>Currants</span><strong></strong>';
    // The bar's own currants picture: the stat icon (modern), else its image (its keyed URL).
    const modern = doc.documentElement?.dataset?.ui !== 'classic';
    const pic = (modern && doc.querySelector('.top-bar .hud-cur.currants .stat-icon')?.cloneNode(true))
      || doc.querySelector('.top-bar .hud-cur.currants img')?.cloneNode(true);
    if (pic) {
      pic.alt = '';
      cur.prepend(pic);
    }
    me.querySelector('.menu-group-label')?.after(cur);
  }
  const badge = doc.getElementById('mail-unread-badge');
  const sync = () => {
    for (const [barId, row] of Object.entries(rows)) {
      const onBar = Boolean(doc.getElementById(barId)?.getClientRects().length);
      if (row.hidden !== onBar) row.hidden = onBar;
    }
    const mailRow = rows['mail-btn'];
    const unread = badge && !badge.hidden ? String(badge.textContent || '').trim() : '';
    let count = mailRow.querySelector('.menu-row-count');
    if (unread && !count) {
      count = doc.createElement('span');
      count.className = 'menu-row-count';
      mailRow.append(count);
    }
    if (count) {
      if (unread) count.textContent = unread;
      else count.remove();
    }
    if (mailRow.hidden || !unread) delete bar.dataset.mailWaits;
    else bar.dataset.mailWaits = unread;
    const amount = doc.getElementById('stat-currants')?.textContent || '';
    const strong = cur?.querySelector('strong');
    if (strong && strong.textContent !== amount) strong.textContent = amount;
  };
  sync();
  doc.defaultView?.addEventListener('resize', sync);
  // Opening the Menu measures again (a sheet or a zoom can change what the bar draws).
  doc.getElementById('more-btn')?.addEventListener('click', sync, true);
  const watch = [badge, doc.getElementById('stat-currants')].filter(Boolean);
  if (watch.length && typeof MutationObserver === 'function') {
    const mo = new MutationObserver(sync);
    // The badge hides by attribute; the currants' attributes change while they count (I1084).
    for (const el of watch) mo.observe(el, { attributes: el === badge, childList: true, characterData: true, subtree: true });
  }
}

/**
 * PHONEBAR (Austin 2026-11-12, his iPhone): the right pill holds Quests, Report a problem and the
 * Menu (style.css), so the Menu's first rows carry the rest: "Skills · learning <name> · 1:53"
 * (or "Skills · 5 available", or Skills) opening Skills, then Make and Mail (their narrow rows,
 * moved to Now by menuRowFor) and Sound, which opens the Sound popover under the Menu button.
 * A thin ring round the Menu button shows the study's progress (game.js data-progress on the
 * study pill). Rows click the bar's own buttons, so the game's handlers stay one.
 */
/**
 * #1406: keep any pending group-invitation note attached to #more-btn's aria-label when
 * installPhoneRows syncs the study progress label.
 */
export function moreButtonAriaLabel(baseTip, more) {
  let invitesNote = more?.dataset?.invitesLabel || '';
  if (!invitesNote && more) {
    const badge = more.querySelector?.('[data-groups-invites-count]');
    const n = badge && !badge.hidden ? Number(badge.textContent) : 0;
    if (n > 0) invitesNote = `${n} group ${n === 1 ? 'invitation' : 'invitations'} waiting`;
  }
  return invitesNote ? `${baseTip}, ${invitesNote}` : baseTip;
}

function installPhoneRows(doc) {
  const list = doc.getElementById('more-list');
  const now = list?.querySelector('[data-menu-group="now"]');
  const more = doc.getElementById('more-btn');
  if (!now || !more) return;
  const chip = doc.getElementById('study-chip');
  const sound = doc.getElementById('sound-btn');
  const row = (id, html, click) => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.id = id;
    b.className = 'chrome-btn menu-phone-row';
    b.innerHTML = html;
    b.addEventListener('click', () => {
      more.click();
      click();
    });
    now.append(b);
    return b;
  };
  const study = row('menu-study-btn', '<span class="menu-study-name">Skills</span><span class="menu-study-detail"></span><span class="menu-study-meter" aria-hidden="true"></span>', () => doc.getElementById('skills-btn')?.click());
  const soundRow = row('menu-sound-btn', '<span>Sound</span><span class="menu-row-note" hidden>Off</span>', () => sound?.click());
  const ring = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ring.setAttribute('class', 'menu-study-ring');
  ring.setAttribute('viewBox', '0 0 36 36');
  ring.setAttribute('aria-hidden', 'true');
  ring.innerHTML = '<circle class="msr-track" cx="18" cy="18" r="16.5" /><circle class="msr-fill" cx="18" cy="18" r="16.5" pathLength="100" stroke-dasharray="0 100" />';
  more.append(ring);
  const sync = () => {
    const on = phoneBar(doc);
    const learning = Boolean(on && chip && !chip.hidden && chip.dataset.skill);
    const detail = on && chip ? studyRowDetail({
      hidden: chip.hidden,
      skill: chip.dataset.skill || '',
      name: chip.dataset.tip || '',
      short: chip.querySelector('.study-chip-short')?.textContent || '',
    }) : '';
    setText(study.querySelector('.menu-study-detail'), detail);
    study.classList.toggle('is-studying', learning);
    const label = detail ? `Skills, ${detail}` : 'Skills';
    if (study.getAttribute('aria-label') !== label) study.setAttribute('aria-label', label);
    const muted = sound?.dataset.muted === 'true';
    const note = soundRow.querySelector('.menu-row-note');
    if (note.hidden === muted) note.hidden = !muted;
    // Off a phone (Classic, a skin switch) the rows go: the bar draws the pill and Sound there.
    if (study.hidden === on) study.hidden = !on;
    if (soundRow.hidden === on) soundRow.hidden = !on;
    const share = learning ? Number(chip.dataset.progress) : NaN;
    const showRing = learning && Number.isFinite(share);
    // MENU822: the Modern study row's progress bar (style.css).
    if (showRing) study.style.setProperty('--study-progress', String(share));
    else study.style.removeProperty('--study-progress');
    if (showRing) ring.querySelector('.msr-fill').setAttribute('stroke-dasharray', ringDash(share));
    if (showRing) more.dataset.studyRing = '';
    else delete more.dataset.studyRing;
    const baseTip = learning ? `Menu. Learning ${chip.dataset.tip || 'a skill'}, ${chip.querySelector('.study-chip-short')?.textContent || ''} left` : 'Menu';
    if (more.dataset) more.dataset.menuBaseLabel = baseTip;
    const tip = moreButtonAriaLabel(baseTip, more);
    if (more.getAttribute('aria-label') !== tip) more.setAttribute('aria-label', tip);
  };
  sync();
  if (typeof MutationObserver === 'function') {
    const mo = new MutationObserver(sync);
    if (chip) mo.observe(chip, { attributes: true, childList: true, characterData: true, subtree: true });
    if (sound) mo.observe(sound, { attributes: true, attributeFilter: ['data-muted'] });
    mo.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-ui'] });
  }
}

/**
 * A player on #284 (iPhone): a phone that chose the full game always opened it from Play, with no
 * way back to the phone page's reports, mail and friends. On a phone (html.touch-phone, either skin)
 * the Menu has a row that opens that page. Since 2026-11-13 (Austin) a phone opens that page first on
 * every load, and its "Play the game" opens the game for that load only (js/phone/companion.js mountPlay).
 */
function installPhonePageRow(doc) {
  const list = doc.getElementById('more-list');
  if (!list || !doc.documentElement?.classList?.contains('touch-phone') || doc.getElementById('phone-page-btn')) return;
  const a = doc.createElement('a');
  a.id = 'phone-page-btn';
  a.className = 'chrome-btn';
  a.href = phonePageHref(doc.documentElement.dataset?.mode === 'multiplayer' ? 'multiplayer' : 'solo');
  a.textContent = PHONE_PAGE_LABEL;
  list.append(a);
}

/** The Back to Ur row's words (the home signpost's own top arm). */
export const BACK_ROW_LABEL = 'Back to Ur';

/**
 * PURE: what the Back to Ur row shows for a way out ({ tsid, label, hubName, back?, go }), or null where
 * there is none (out in Ur the Menu stays as it was). `back` is the tutorial's own words for its island.
 */
export function backRowFor(way) {
  if (!way?.tsid && !way?.label) return null;
  const hub = way.hubName && way.hubName !== way.label ? `, ${way.hubName}` : '';
  return { name: way.back || BACK_ROW_LABEL, detail: way.label ? `${way.label}${hub}` : '' };
}

/**
 * I1281 (Austin 2026-12-30): a phone has no X then B, so its Menu starts with the way out of a home, a tower,
 * a visit or a Group Hall you teleported to: "Back to Ur" and the street it leads to. The same trip as the
 * Imagination menu's Back to world, with its checks (game.js homeWayOut). `wayOut()` answers null in the world.
 */
function installBackRow(doc, wayOut) {
  const list = doc.getElementById('more-list');
  const more = doc.getElementById('more-btn');
  if (!list || !more || typeof wayOut !== 'function' || doc.getElementById('menu-back-btn')) return;
  const b = doc.createElement('button');
  b.type = 'button';
  b.id = 'menu-back-btn';
  b.className = 'chrome-btn menu-back-row';
  b.innerHTML = '<span class="menu-back-name"></span><span class="menu-back-detail"></span>';
  b.hidden = true;
  b.addEventListener('click', () => {
    more.click();
    wayOut()?.go?.();
  });
  list.append(b);
  const sync = () => {
    const row = phoneBar(doc) ? backRowFor(wayOut()) : null;
    if (b.hidden === Boolean(row)) b.hidden = !row;
    if (!row) return;
    setText(b.querySelector('.menu-back-name'), row.name);
    setText(b.querySelector('.menu-back-detail'), row.detail);
  };
  // Read as the Menu opens: where you are, and where it leads, change between openings.
  more.addEventListener('click', sync, true);
}

function installTopOverflow(doc) {
  const bar = doc.querySelector('header.top-bar');
  const pill = doc.querySelector('.top-bar .top-actions');
  if (!bar || !pill) return;
  let queued = false;
  let lastChip = '';
  const fit = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      fitTopActions(doc);
    });
  };
  fit();
  doc.defaultView?.addEventListener('resize', fit);
  if (typeof ResizeObserver === 'function') new ResizeObserver(fit).observe(bar);
  // The study pill's words change as a skill counts down; a new length can need a new fit.
  const chip = doc.getElementById('study-chip');
  if (chip && typeof MutationObserver === 'function') {
    new MutationObserver(() => {
      const text = `${chip.hidden}:${chip.textContent.length}`;
      if (text !== lastChip) { lastChip = text; fit(); }
    }).observe(chip, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden'] });
  }
  new MutationObserver(fit).observe(doc.documentElement, { attributes: true, attributeFilter: ['data-ui', 'class'] });
  // #540: a longer count (10.1K) or the phone's quest button coming and going changes what the bar holds.
  const stats = doc.getElementById('hud-stats');
  if (stats && typeof ResizeObserver === 'function') new ResizeObserver(fit).observe(stats);
  const pins = doc.getElementById('quest-pins-btn');
  if (pins && typeof MutationObserver === 'function') new MutationObserver(fit).observe(pins, { attributes: true, attributeFilter: ['hidden'] });
}

/** World, Buttons and Music sliders and Mute (the game's #mute-btn, moved into the Sound popover). */
function installSound(doc, audio) {
  const btn = doc.getElementById('sound-btn');
  const pop = doc.getElementById('sound-pop');
  if (!btn || !pop) return;
  // I784: the page's Effects row is the world's sounds; the buttons and fanfares get a row of their own under it (js/sound-groups.js).
  const worldRow = doc.getElementById('sfx-volume')?.parentElement;
  const worldName = worldRow?.querySelector?.('[data-sound-toggle="effects"]');
  if (worldName) worldName.textContent = SOUND_GROUP_TEXT.effects.short;
  if (worldRow && !doc.getElementById('interface-volume')) {
    const row = worldRow.cloneNode(true);
    const name = row.querySelector('[data-sound-toggle]');
    name.dataset.soundToggle = 'interface';
    name.textContent = SOUND_GROUP_TEXT.interface.short;
    row.title = SOUND_GROUP_TEXT.interface.hint;
    row.querySelector('input').id = 'interface-volume';
    row.querySelector('output').setAttribute('for', 'interface-volume');
    worldRow.title = SOUND_GROUP_TEXT.effects.hint;
    worldRow.after(row);
  }
  const musicRow = doc.getElementById('music-volume')?.parentElement;
  if (musicRow) musicRow.title = SOUND_GROUP_TEXT.music.hint;
  const rows = [['effects', doc.getElementById('sfx-volume')], ['interface', doc.getElementById('interface-volume')], ['music', doc.getElementById('music-volume')]];
  // G918 (#447): "Let other apps' music keep playing" sits under Music; while it is on, Music is off.
  const other = audio?.otherMusic ? otherMusicToggle(doc, audio.otherMusic, { id: 'sound-other-music' }) : null;
  if (other && !doc.getElementById('sound-other-music')) {
    const mute = pop.querySelector('#mute-btn');
    if (mute) mute.before(other.row);
    else pop.append(other.row);
  }
  // #693: "Keep playing sound in the background" (js/background-sound.js), above Mute.
  const background = audio?.background ? backgroundSoundToggle(doc, audio.background, { id: 'sound-background' }) : null;
  if (background && !doc.getElementById('sound-background')) {
    const mute = pop.querySelector('#mute-btn');
    if (mute) mute.before(background.row);
    else pop.append(background.row);
  }
  const draw = () => {
    const v = audio?.levels?.() || {};
    const othersOn = Boolean(audio?.otherMusic?.get?.());
    for (const [kind, input] of rows) {
      if (!input) continue;
      if (kind === 'music') {
        input.disabled = othersOn;
        const name = pop.querySelector('[data-sound-toggle="music"]');
        if (name) name.disabled = othersOn;
        input.parentElement.toggleAttribute('data-other-music', othersOn);
      }
      const level = volumeLevel(v[kind]);
      if (doc.activeElement !== input) input.value = String(level);
      setText(input.parentElement.querySelector('output'), String(level));
      input.setAttribute('aria-valuetext', `${level}%`);
    }
  };
  // The level each channel goes back to when its name is clicked again (js/audio-pref.js, kept across reloads).
  const restore = loadAudioRestore();
  const keep = () => saveAudioRestore(restore);
  const names = () => {
    const v = audio?.levels?.() || {};
    for (const [kind] of rows) {
      const name = pop.querySelector(`[data-sound-toggle="${kind}"]`);
      if (!name) continue;
      const off = volumeLevel(v[kind]) === 0;
      const word = name.textContent.toLowerCase();
      name.setAttribute('aria-pressed', String(off));
      name.title = off ? `Turn ${word} back on` : `Turn ${word} off`;
    }
  };
  for (const [kind, input] of rows) {
    input?.addEventListener('input', () => {
      audio?.setLevel?.(kind, volumeLevel(input.value));
      draw();
      names();
    });
    pop.querySelector(`[data-sound-toggle="${kind}"]`)?.addEventListener('click', (e) => {
      e.preventDefault();
      const next = soundChannelToggle(audio?.levels?.()?.[kind], restore[kind], AUDIO_DEFAULTS[kind]);
      restore[kind] = next.restore;
      keep();
      audio?.setLevel?.(kind, next.level);
      draw();
      names();
    });
  }
  other?.input.addEventListener('change', draw);
  // It only sets things: a click on Mute, a channel, a slider or the switch gives the world the keys (focus-return.js).
  pop.dataset.clickReleases = '';
  // G1374: opened from the Menu on a phone held sideways it scrolls above the pack row (style.css .sound-pop).
  const edge = fadeWhileMoreBelow(doc, pop);
  popover(doc, btn, pop, { onOpen: () => { draw(); names(); other?.draw(); background?.draw(); edge(); } });
  names();
  draw();
}

/**
 * G918 (#447, iPhone): the "Let other apps' music keep playing" switch (js/other-music.js).
 * `setting` is { get(), set(bool) }. Returns the row, the input and a draw().
 */
export function otherMusicToggle(doc, setting, { id, className = 'hud-toggle sound-other-music' }) {
  const made = soundSwitch(doc, setting, { id, className, label: OTHER_MUSIC_LABEL, hint: OTHER_MUSIC_HINT });
  made.row.dataset.otherMusicControl = 'sound';
  return made;
}

/**
 * #693: the "Keep playing sound in the background" switch (js/background-sound.js).
 * `setting` is { get(), set(bool) }. Returns the row, the input and a draw().
 */
export function backgroundSoundToggle(doc, setting, { id, className = 'hud-toggle sound-background' }) {
  const made = soundSwitch(doc, setting, { id, className, label: BACKGROUND_SOUND_LABEL, hint: BACKGROUND_SOUND_HINT });
  made.row.dataset.backgroundSoundControl = 'sound';
  return made;
}

/** One switch row in the Sound popover: a checkbox with its words and hint. */
function soundSwitch(doc, setting, { id, className, label, hint: hintText }) {
  const row = doc.createElement('label');
  row.className = className;
  row.htmlFor = id;
  const input = doc.createElement('input');
  Object.assign(input, { id, type: 'checkbox' });
  input.setAttribute('role', 'switch');
  input.setAttribute('aria-describedby', `${id}-hint`);
  const words = doc.createElement('span');
  words.textContent = label;
  const hint = doc.createElement('small');
  hint.id = `${id}-hint`;
  hint.textContent = hintText;
  row.append(input, words, hint);
  const draw = () => {
    const on = Boolean(setting?.get?.());
    input.checked = on;
    input.setAttribute('aria-checked', on ? 'true' : 'false');
  };
  input.addEventListener('change', () => {
    setting?.set?.(input.checked);
    draw();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      input.click();
    }
    if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
  });
  draw();
  return { row, input, draw };
}

/**
 * ZOOM: one Zoom slider (Wide 0 to Original 100, js/world-zoom.js) with its live label
 * and the keys under it (ZOOM_KEYS_HINT). On a street that looks the same at every zoom
 * (`zoom.fixed()`, #149) the slider is disabled and the line under it says so (ZOOM_FIXED_NOTE).
 * `where` names it for QA (data-zoom-control). Returns the row and a draw().
 * PHONE ZOOM: a phone's zoom (`zoom.phone`, js/world-zoom.js phoneZoom) goes from the whole street to
 * the closest, and the line under it says to pinch (a phone has no keys).
 */
export function zoomSlider(doc, zoom, { id, where, className = 'hud-slider hud-zoom', keys = null }) {
  const phone = Boolean(zoom?.phone);
  // ZOOM KEYS SWITCH: with the keys off (Settings) the line says so instead of naming them.
  const keysHint = () => (keys ? zoomKeysHint(Boolean(keys.get?.())) : ZOOM_KEYS_HINT);
  let hint = phone ? PHONE_ZOOM_HINT : keysHint();
  const row = doc.createElement('div');
  row.className = className;
  row.dataset.zoomControl = where;
  const label = doc.createElement('label');
  label.htmlFor = id;
  label.textContent = 'Zoom';
  const input = doc.createElement('input');
  Object.assign(input, { id, type: 'range', min: '0', max: '100', step: '1' });
  input.setAttribute('aria-describedby', `${id}-ends ${id}-keys`);
  const out = doc.createElement('output');
  out.htmlFor = id;
  const ends = doc.createElement('span');
  ends.id = `${id}-ends`;
  ends.className = 'hud-zoom-ends';
  // A phone's ends follow the way it is held (land1's note: sideways level 0 is not the whole street).
  const win = doc.defaultView || null;
  const sideways = () => phone && phoneSideways(win?.innerWidth, win?.innerHeight);
  const [near, far] = phone ? phoneZoomEnds({ landscape: sideways() }) : ['Wide', 'Original'];
  ends.innerHTML = `<span>${near}</span><span>${far}</span>`;
  // The keys that do the same from anywhere in the game (world-zoom.js zoomKeyAction).
  const keyLine = doc.createElement('p');
  keyLine.id = `${id}-keys`;
  keyLine.className = 'hud-zoom-keys';
  keyLine.textContent = hint;
  row.append(label, input, out, ends, keyLine);
  const draw = () => {
    // FARTHER THAN WIDE (js/world-zoom.js): the slider's far end, where this street shows more than Wide.
    const least = phone ? 0 : zoom?.min?.() ?? 0;
    input.min = String(Math.round(least * 100));
    if (!phone && ends.firstElementChild) setText(ends.firstElementChild, zoomLabel(least));
    const z = clampZoom(zoom?.get?.(), least);
    const fixed = Boolean(zoom?.fixed?.());
    if (doc.activeElement !== input) input.value = String(Math.round(z * 100));
    const landscape = sideways();
    if (phone && ends.firstElementChild) setText(ends.firstElementChild, phoneZoomEnds({ landscape })[0]);
    setText(out, phone ? phoneZoomLabel(z, { landscape }) : zoomLabel(z));
    input.setAttribute('aria-valuetext', phone ? phoneZoomValueText(z, { landscape }) : zoomValueText(z));
    input.disabled = fixed;
    if (fixed) row.dataset.zoomFixed = '';
    else delete row.dataset.zoomFixed;
    if (!phone) hint = keysHint();
    setText(keyLine, fixed ? ZOOM_FIXED_NOTE : hint);
  };
  input.addEventListener('input', () => {
    zoom?.set?.(clampZoom(Number(input.value) / 100, Number(input.min) / 100));
    draw();
  });
  // Arrow keys and Home/End move the slider, never the avatar or a menu row.
  input.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) e.stopPropagation();
  });
  zoom?.onChange?.(draw);
  zoom?.onFixedChange?.(draw);
  keys?.onChange?.(draw);
  if (phone) win?.addEventListener?.('resize', draw);
  draw();
  return { row, input, draw };
}

/** ZOOM: the slider in the Sound popover and in the Menu's Settings group. */
function installZoom(doc, zoom, keys = null) {
  if (!zoom) return;
  const pop = doc.getElementById('sound-pop');
  if (pop && !doc.getElementById('sound-zoom')) {
    const { row } = zoomSlider(doc, zoom, { id: 'sound-zoom', where: 'sound', keys });
    pop.append(row);
    const btn = doc.getElementById('sound-btn');
    if (btn) {
      btn.dataset.tip = 'Sound and zoom';
      btn.dataset.sub = 'World, buttons, music, mute and how close the world is';
    }
  }
  const settings = doc.querySelector('#more-list [data-menu-group="settings"]');
  if (settings && !doc.getElementById('menu-zoom')) {
    const { row } = zoomSlider(doc, zoom, { id: 'menu-zoom', where: 'menu', className: 'hud-slider hud-zoom menu-zoom', keys });
    row.dataset.menuControl = 'zoom';
    settings.querySelector('.menu-group-label')?.after(row);
    settings.hidden = false;
  }
}

/**
 * NIGHT TINT (js/night-tint.js): one switch, "Night tint", on while the world darkens with
 * the game clock. `where` names it for QA (data-night-tint-control). Returns the row, the
 * input and a draw().
 */
export function nightTintToggle(doc, setting, { id, where, className = 'hud-toggle' }) {
  const row = doc.createElement('label');
  row.className = className;
  row.htmlFor = id;
  row.dataset.nightTintControl = where;
  const input = doc.createElement('input');
  Object.assign(input, { id, type: 'checkbox' });
  input.setAttribute('role', 'switch');
  input.setAttribute('aria-describedby', `${id}-hint`);
  const words = doc.createElement('span');
  words.textContent = NIGHT_TINT_LABEL;
  const hint = doc.createElement('small');
  hint.id = `${id}-hint`;
  hint.textContent = NIGHT_TINT_HINT;
  row.append(input, words, hint);
  const draw = () => {
    const on = Boolean(setting?.get?.());
    input.checked = on;
    input.setAttribute('aria-checked', on ? 'true' : 'false');
  };
  input.addEventListener('change', () => {
    setting?.set?.(input.checked);
    draw();
  });
  // Enter or Space on the switch is its own (never a verb or a jump).
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      input.click();
    }
    if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
  });
  setting?.onChange?.(draw);
  draw();
  return { row, input, draw };
}

/** NIGHT TINT: the switch in the Menu's Settings group, under Zoom. */
function installNightTint(doc, setting) {
  if (!setting) return;
  const settings = doc.querySelector('#more-list [data-menu-group="settings"]');
  if (!settings || doc.getElementById('menu-night-tint')) return;
  const { row } = nightTintToggle(doc, setting, { id: 'menu-night-tint', where: 'menu', className: 'hud-toggle menu-night-tint' });
  row.dataset.menuControl = 'night-tint';
  const zoom = settings.querySelector('[data-menu-control="zoom"]');
  if (zoom) zoom.after(row);
  else settings.querySelector('.menu-group-label')?.after(row);
  settings.hidden = false;
}

/**
 * MINIMAP (G370, js/ui/street-minimap.js): the "Street map" switch in the Menu's Settings group,
 * under Night tint. `setting` is { get, set, onChange }.
 */
function installStreetMap(doc, setting) {
  if (!setting) return;
  const settings = doc.querySelector('#more-list [data-menu-group="settings"]');
  if (!settings || doc.getElementById('menu-street-map')) return;
  const id = 'menu-street-map';
  const row = doc.createElement('label');
  row.className = 'hud-toggle menu-street-map';
  row.htmlFor = id;
  row.dataset.menuControl = 'street-map';
  row.dataset.streetMapControl = 'menu';
  const input = doc.createElement('input');
  Object.assign(input, { id, type: 'checkbox' });
  input.setAttribute('role', 'switch');
  input.setAttribute('aria-describedby', `${id}-hint`);
  const words = doc.createElement('span');
  words.textContent = STREET_MAP_LABEL;
  const hint = doc.createElement('small');
  hint.id = `${id}-hint`;
  hint.textContent = STREET_MAP_HINT;
  row.append(input, words, hint);
  const draw = () => {
    const on = Boolean(setting.get?.());
    input.checked = on;
    input.setAttribute('aria-checked', on ? 'true' : 'false');
  };
  input.addEventListener('change', () => {
    setting.set?.(input.checked);
    draw();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      input.click();
    }
    if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
  });
  setting.onChange?.(draw);
  draw();
  const after = settings.querySelector('[data-menu-control="night-tint"]') || settings.querySelector('[data-menu-control="zoom"]');
  if (after) after.after(row);
  else settings.querySelector('.menu-group-label')?.after(row);
  settings.hidden = false;
}

/** A Settings switch row in the Menu (the Night tint and Street map look): label, input, hint. */
function menuSwitch(doc, { id, cls, label, hint, setting, data }) {
  const row = doc.createElement('label');
  row.className = `hud-toggle ${cls}`;
  row.htmlFor = id;
  Object.assign(row.dataset, data);
  const input = doc.createElement('input');
  Object.assign(input, { id, type: 'checkbox' });
  input.setAttribute('role', 'switch');
  input.setAttribute('aria-describedby', `${id}-hint`);
  const words = doc.createElement('span');
  words.textContent = label;
  const small = doc.createElement('small');
  small.id = `${id}-hint`;
  small.textContent = hint;
  row.append(input, words, small);
  const draw = () => {
    const on = Boolean(setting.get?.());
    input.checked = on;
    input.setAttribute('aria-checked', on ? 'true' : 'false');
  };
  input.addEventListener('change', () => {
    setting.set?.(input.checked);
    draw();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      input.click();
    }
    if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
  });
  setting.onChange?.(draw);
  draw();
  return row;
}

/**
 * ZOOM KEYS SWITCH (Austin 2026-11-29, js/world-zoom.js zoomKeys): "Zoom keys" in the Menu's Settings
 * group, right under Zoom. A phone has no keys, so it has no switch.
 */
function installZoomKeys(doc, setting, zoom) {
  if (!setting || zoom?.phone) return;
  const settings = doc.querySelector('#more-list [data-menu-group="settings"]');
  if (!settings || doc.getElementById('menu-zoom-keys-switch')) return;
  const row = menuSwitch(doc, { id: 'menu-zoom-keys-switch', cls: 'menu-zoom-keys', label: ZOOM_KEYS_LABEL, hint: ZOOM_KEYS_SWITCH_HINT, setting, data: { menuControl: 'zoom-keys', zoomKeysControl: 'menu' } });
  const zoomRow = settings.querySelector('[data-menu-control="zoom"]');
  if (zoomRow) zoomRow.after(row);
  else settings.querySelector('.menu-group-label')?.after(row);
  settings.hidden = false;
}

/**
 * BAG PACKING (Austin 2026-11-29, js/bag-packing.js): "Bag packing" in the Menu's Settings group,
 * Fixed slots or Pack tightly, after Street map. `setting` is { get, set, onChange }.
 */
function installBagPacking(doc, setting) {
  if (!setting) return;
  const settings = doc.querySelector('#more-list [data-menu-group="settings"]');
  if (!settings || doc.getElementById('menu-bag-packing')) return;
  const box = doc.createElement('fieldset');
  box.id = 'menu-bag-packing';
  box.className = 'menu-bag-packing';
  box.dataset.menuControl = 'bag-packing';
  box.dataset.bagPackingControl = 'menu';
  const legend = doc.createElement('legend');
  legend.textContent = BAG_PACKING_LABEL;
  box.append(legend);
  const inputs = [];
  for (const c of BAG_PACKING_CHOICES) {
    const id = `menu-bag-packing-${c.value}`;
    const row = doc.createElement('label');
    row.className = 'hud-toggle menu-bag-packing-choice';
    row.htmlFor = id;
    const input = doc.createElement('input');
    Object.assign(input, { id, type: 'radio', name: 'menu-bag-packing', value: c.value });
    input.setAttribute('aria-describedby', `${id}-hint`);
    const words = doc.createElement('span');
    words.textContent = c.label;
    const small = doc.createElement('small');
    small.id = `${id}-hint`;
    small.textContent = c.hint;
    row.append(input, words, small);
    input.addEventListener('change', () => { if (input.checked) setting.set?.(c.value); });
    // Left and Right pick between the two choices (the radios' own), never walk the avatar; Up and Down
    // go on to the Menu's own row keys, and Space picks the one focused.
    input.addEventListener('keydown', (e) => {
      if (['Enter', ' ', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.stopPropagation();
    });
    inputs.push(input);
    box.append(row);
  }
  const draw = () => {
    const v = setting.get?.();
    for (const input of inputs) input.checked = input.value === v;
  };
  setting.onChange?.(draw);
  draw();
  const after = settings.querySelector('[data-menu-control="street-map"]') || settings.querySelector('[data-menu-control="night-tint"]') || settings.querySelector('[data-menu-control="zoom"]');
  if (after) after.after(box);
  else settings.querySelector('.menu-group-label')?.after(box);
  settings.hidden = false;
}

/**
 * Wires the bar once (game.js main): tooltips, the Menu's groups, the Sound popover, the
 * low-energy pill, the nameplate's shape and the pills' widths. `opts`:
 *   audio: { levels(): { effects, music }, setLevel(kind, 0..100) }
 *   zoom: { get(), set(0..1), onChange(fn) } (js/world-zoom.js)
 *   nightTint: { get(), set(bool), onChange(fn) } (js/night-tint.js)
 *   streetMap: { get(), set(bool), onChange(fn) } (js/ui/street-minimap.js)
 *   zoomKeys: { get(), set(bool), onChange(fn) } the Zoom keys switch (js/world-zoom.js)
 *   bagPacking: { get(), set('fixed'|'tight'), onChange(fn) } (js/bag-packing.js)
 *   favor: { rows() } the favor panel's eleven Giants (js/shrines.js favorPanelRows)
 *   currants: { rows(), find(key), ledger() } the vendor finder (G774, features/vendor-finder-feature.js); ledger opens the currants ledger while it is on (I774)
 *   quoins: { state(), hasFocus(), openFocus() } today's quoins (I1316, js/ui/quoin-panel.js)
 *   onImagination(), onMail(), onPlayerCard(): what those controls open.
 */
export function installTopBar(doc, opts = {}) {
  const bar = doc?.querySelector?.('header.top-bar');
  if (!bar || bar.dataset.topbar === 'on') return null;
  bar.dataset.topbar = 'on';
  // #562: the stats' icons and colours come from js/stat-icons.js, as the speech bubble's slugs do.
  applyStatColors(doc);
  paintStatIcons(doc);
  // A focused control's Enter or Space is its own (never the game's verbs or a jump).
  bar.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('button, [role="button"], input')) e.stopPropagation();
  });
  installMenu(doc);
  installSound(doc, opts.audio);
  installZoom(doc, opts.zoom, opts.zoom?.phone ? null : opts.zoomKeys);
  installNightTint(doc, opts.nightTint);
  installStreetMap(doc, opts.streetMap);
  installZoomKeys(doc, opts.zoomKeys, opts.zoom);
  installBagPacking(doc, opts.bagPacking);
  favorPanel = installFavor(doc, opts.favor);
  currantsPanel = installCurrants(doc, opts.currants);
  quoinPanel = installQuoins(doc, opts.quoins);
  const tips = installTooltips(doc, [bar, doc.getElementById('street-nameplate')]);
  adoptTitles(bar);
  shapeStreetName(doc);
  installLocationLink(doc);
  trackPillWidths(doc);
  installTopOverflow(doc);
  installNarrowRows(doc);
  installPhoneRows(doc);
  installPhonePageRow(doc);
  installBackRow(doc, opts.wayOut);
  doc.getElementById('low-energy-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    doc.querySelector('.top-bar .meta-pill.energy')?.click();
  });
  doc.getElementById('imagination-btn')?.addEventListener('click', () => opts.onImagination?.());
  doc.getElementById('mail-btn')?.addEventListener('click', () => opts.onMail?.());
  doc.getElementById('player-card-btn')?.addEventListener('click', () => opts.onPlayerCard?.());
  const settings = installSettingsRow(doc, opts);
  installMenuFace(doc, opts.avatarPortrait);
  return { hideTip: tips.hide, settings };
}

/**
 * MENU822: the Modern Menu's Settings row (the footer's first, `,`) and the window it opens
 * (js/ui/settings-window.js), on the same settings objects as the Menu's old Settings group.
 */
function installSettingsRow(doc, opts) {
  const list = doc.getElementById('more-list');
  const phone = Boolean(doc.documentElement?.classList?.contains('touch-phone'));
  const keys = opts.zoom?.phone ? null : opts.zoomKeys;
  const settings = createSettingsWindow(doc, {
    zoomRow: opts.zoom ? () => zoomSlider(doc, opts.zoom, { id: 'settings-zoom', where: 'settings', className: 'hud-slider hud-zoom settings-zoom', keys }) : null,
    nightTint: opts.nightTint,
    streetMap: opts.streetMap,
    zoomKeys: opts.zoomKeys,
    bagPacking: opts.bagPacking,
    audio: opts.audio,
    phone,
    labels: { zoomKeys: ZOOM_KEYS_LABEL },
  });
  if (list && !doc.getElementById('settings-btn')) {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.id = 'settings-btn';
    btn.className = 'chrome-btn';
    btn.textContent = 'Settings';
    btn.hidden = doc.documentElement?.dataset?.ui !== 'modern';
    btn.addEventListener('click', () => settings.open());
    list.append(btn);
  }
  return settings;
}

/**
 * MENU822 (the report: "Player card: profile pic (face) of my actual character"): the Player card row's
 * icon is your own avatar's head, from the still the home card and Classic's face draw (game.js
 * ownerPortraitUrl), redrawn when the Look builder closes and as the Menu opens.
 */
function installMenuFace(doc, portrait) {
  const row = doc.getElementById('player-card-btn');
  if (!row || typeof portrait !== 'function') return;
  let face = '';
  const sync = async () => {
    let url = '';
    try { url = (await portrait()) || ''; } catch { url = ''; }
    if (url === face) return;
    face = url;
    if (url) {
      row.style.setProperty('--menu-face', `url("${url}")`);
      row.dataset.menuFace = 'avatar';
    } else {
      row.style.removeProperty('--menu-face');
      delete row.dataset.menuFace;
    }
  };
  sync();
  doc.getElementById('more-btn')?.addEventListener('click', sync);
  const look = doc.getElementById('avatar-panel');
  if (look && typeof MutationObserver === 'function') new MutationObserver(() => { if (look.hidden) sync(); }).observe(look, { attributes: true, attributeFilter: ['hidden'] });
}
