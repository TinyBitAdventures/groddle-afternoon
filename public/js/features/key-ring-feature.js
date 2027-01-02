/**
 * The Key Ring window (I740, Austin 2026-12-23, ours; a Testers' Lab opt-in, js/key-ring.js): door
 * keys, house keys, papers and tickets in one place, opened with Shift+K, the ring at the end of the
 * pack row, a locked door or Menu > House Keys. While it is on it takes the keyring window's place
 * (features/neighbours-mp-feature.js, whose keys and door settings the House keys tab works).
 *
 *  - query('keyRingOn', engine): on for this player now (null while it is off).
 *  - query('keyRingOpen', tab, engine): opens it; null while it is off, so the old keyring opens.
 *  - query('keyRingToggle', engine): Shift+K; null while it is off.
 *  - query('keyRingFlag', on, engine): the Lab's switch.
 *  - query('keyRingTarget', cls, engine): the ring's button for a pick-up to fly to, or null.
 *
 * I1287: a key or ticket on the ring has the pack's own Give (gifts-feature's window, multiplayer) and
 * Drop, one at a time, straight from the ring, so a full pack doesn't stand in the way. Drop asks first
 * (somebody else can pick it up), and a ticket keeps both behind More.
 */
import { itemIcon } from '../inventory.js?v=f2b875a0';
import { hiresIconUrl } from '../icon-hires.js?v=06107dec';
import { itemName } from '../item-names.js?v=02574403';
import {
  KEY_RING_FEATURE_ID, KEY_RING_TEXT as T, badgeRow, cleanKeyRingSave, doorKeyRows, friendKeyLook, heldLine, keyDoorRows,
  keyRingChoice, keyRingEnabled, paperRows, setKeyRingChoice, ticketRows,
} from '../key-ring.js?v=9c97994b';
import { placeDoorControl } from '../neighbours-mp.js?v=ac7c9f16';
import { byHome, holdsHome, homeKind, homeName, keyPlace, namedHome, receivedName, yourHome } from '../home-keys.js?v=2881eaf5';
import { HOME_NAMES_TEXT } from '../home-names.js?v=71835cad';
import { PENCIL_SVG } from './home-names-feature.js?v=f3d83a79';
import { PARADISE_TICKET_EAT, isParadiseTicket } from '../paradise-flight.js?v=9914c8c6';
import { markOff } from '../ui/why-off.js?v=98613a13';
import { ticketPlayers, ticketPlayersLabel, ticketPlayersLine } from '../races.js?v=9f77d5be';

/** How often the button and an open window look at the pack again. */
const LOOK_MS = 400;
/** I1287: the pack's Give (features/gifts-feature.js), and how long a drop waits for the server's answer. */
const GIVE_VERB = 'gift_give_to';
const DROP_WAIT_MS = 8000;
const KEY_ART = 'assets/sprites/key-ring/';
/** The picture on a friend's key, by the kind of home it opens: a treehouse's and a model home's are drawn as a house's. */
const KEY_LOOK = Object.freeze({ house: 'house', apartment: 'apartment', treehouse: 'house', model: 'house' });
const TABS = ['door', 'house', 'papers', 'tickets'];

const RING_SVG = '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><circle cx="16" cy="12" r="9" fill="none" stroke="var(--c-sand-60)" stroke-width="3"/><path d="M9 18 5 28M16 21v9M23 18l4 10" fill="none" stroke="var(--c-gold-79)" stroke-width="3.4" stroke-linecap="round"/></svg>';
const PIN_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 15C5 11 3 8.6 3 6a5 5 0 0 1 10 0c0 2.6-2 5-5 9Z" fill="currentColor"/><circle cx="8" cy="6" r="1.9" fill="var(--surface-raised)"/></svg>';

const STYLE = `
.kring-btn { position: relative; flex: none; width: 40px; height: 40px; display: grid; place-items: center; padding: 0; border: 0; border-radius: var(--radius-lg); background: transparent; cursor: pointer; }
.kring-btn:hover { background: var(--surface-parchment); }
.kring-btn:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
/* The magnifier's and the cloud's size, beside it (Austin 2026-12-28). */
.kring-btn svg { width: 20px; height: 20px; }
[data-ui="classic"] .kring-btn { margin-right: var(--sp-3); }
.kring-shade { position: fixed; inset: 0; z-index: var(--z-screen); display: grid; grid-template-rows: minmax(0, 1fr); place-items: center; padding: calc(var(--sp-8) + var(--safe-t, 0px)) calc(var(--sp-8) + var(--safe-r, 0px)) calc(var(--sp-8) + var(--safe-b, 0px)) calc(var(--sp-8) + var(--safe-l, 0px)); background: color-mix(in srgb, var(--c-sage-23) 45%, transparent); }
.kring-shade[hidden] { display: none; }
.kring { box-sizing: border-box; width: min(940px, 100%); height: min(640px, 100%); max-height: 100%; min-height: 0; overflow: hidden; display: flex; flex-direction: column; gap: 14px; padding: 16px 20px 14px; border: 1px solid var(--border); border-radius: var(--radius-2xl); background: var(--surface-card); color: var(--text); box-shadow: var(--shadow-3); font: var(--fs-md)/1.45 var(--font-ui); }
.kring button { font: inherit; color: inherit; cursor: pointer; }
.kring button:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
.kring h3, .kring h4, .kring p, .kring ul { margin: 0; padding: 0; }
.kring ul { list-style: none; }
.kring-head { display: flex; align-items: center; gap: 10px; }
.kring-head svg { flex: none; width: 32px; height: 32px; }
.kring-head h2 { margin: 0; font: var(--fw-heavy) var(--fs-2xl)/1.2 var(--font-ui); color: var(--text); }
.kring-head kbd { padding: 1px 7px; border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--surface-parchment); font: 700 var(--fs-sm)/1.4 var(--font-ui); }
.kring-head .kring-lab { padding: 2px 9px; border-radius: var(--radius-pill); background: var(--accent-soft); color: var(--text); font-size: var(--fs-sm); font-weight: 700; }
.kring .kring-x { margin: -6px 0 -6px auto; width: 44px; height: 44px; border: 0; border-radius: var(--radius-lg); background: transparent; font-size: var(--fs-4xl); line-height: 1; }
.kring .kring-x:hover { background: var(--surface-hover); }
.kring-tabs { flex: none; display: flex; gap: 4px; padding: 4px; border-radius: var(--radius-xl); background: var(--surface-sunken); }
.kring-tabs button { flex: 1 1 0; min-height: 44px; padding: 0 6px; border: 0; border-radius: var(--radius-lg); background: transparent; font-weight: 800; }
.kring-tabs button[aria-selected="true"] { background: var(--surface-raised); box-shadow: var(--shadow-1); }
.kring-body { flex: 1; min-height: 0; overflow-x: hidden; overflow-y: auto; -webkit-overflow-scrolling: touch; touch-action: pan-y; overscroll-behavior: contain; margin: 0 -8px; padding: 2px 8px; }
.kring-muted { color: var(--text-muted); }
.kring .kring-pill { min-height: 36px; padding: 0 14px; border: 1px solid var(--border-strong); border-radius: var(--radius-pill); background: var(--surface-raised); font-weight: 800; }
.kring .kring-pill:hover { background: var(--surface-hover); }
.kring .kring-pill.is-main { border-color: var(--accent); background: var(--accent); color: var(--text-inverse); }
.kring .kring-pill:is(:disabled, [aria-disabled="true"]) { opacity: .55; cursor: default; }
.kring-doors { display: grid; grid-template-columns: minmax(0, 1fr) 246px; grid-template-rows: minmax(0, 1fr); gap: 18px; height: 100%; min-height: 437px; }
/* W533 (Austin 2027-01-01): a wooden key cabinet, a slot for each key; one you have none of is its dark outline. */
.kring-rail { --kring-wood: var(--c-gold-56); --kring-slot: var(--c-brown-36); box-sizing: border-box; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); grid-auto-rows: minmax(206px, 1fr); gap: 7px; padding: 9px; border-radius: var(--radius-2xl); background: repeating-linear-gradient(92deg, var(--kring-wood) 0 86px, color-mix(in srgb, var(--kring-wood) 88%, var(--c-brown-27)) 86px 88px, color-mix(in srgb, var(--kring-wood) 94%, var(--c-white)) 88px 170px, color-mix(in srgb, var(--kring-wood) 84%, var(--c-brown-27)) 170px 172px); box-shadow: inset 0 0 0 3px var(--c-brown-43), inset 0 3px 10px color-mix(in srgb, var(--c-sand-16) 35%, transparent); }
.kring-peg { position: relative; display: grid; }
.kring-peg::before { content: ''; position: absolute; left: -4px; right: -4px; top: 4px; height: 7px; z-index: var(--z-raised); border-radius: 4px; background: var(--c-gold-64); border-bottom: 2px solid var(--c-brown-47); pointer-events: none; }
.kring-rail .kring-peg::before { display: none; }
.kring .kring-key { position: relative; min-width: 0; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; justify-content: space-between; gap: 8px; padding: 18px 3px 6px; border: 0; border-radius: var(--radius-lg); background: var(--kring-slot); box-shadow: inset 0 3px 7px color-mix(in srgb, var(--c-sand-16) 50%, transparent), 0 1px 0 var(--c-gold-69b); }
.kring .kring-key:hover { background: var(--c-brown-40); }
.kring .kring-key[aria-pressed="true"] { background: radial-gradient(circle at 50% 40%, var(--c-gold-93b), var(--c-gold-77) 85%); box-shadow: 0 0 0 3px var(--c-gold-92), 0 0 16px color-mix(in srgb, var(--c-gold-90) 55%, transparent); }
.kring-loop { position: absolute; top: 5px; left: 50%; z-index: calc(var(--z-raised) + 1); box-sizing: border-box; width: 16px; height: 16px; margin-left: -8px; border: 2px solid var(--c-sand-60); border-radius: var(--radius-round); }
.kring-art { position: relative; width: 48px; height: 88px; }
.kring-art img { position: absolute; left: 50%; top: 50%; width: 88px; height: auto; transform: translate(-50%, -50%) rotate(90deg); }
.kring-art.is-up img { width: auto; height: 100%; transform: translate(-50%, -50%); }
.kring-rail .kring-loop { top: 7px; width: 9px; height: 9px; margin-left: -4.5px; border: 0; background: var(--c-gold-87); box-shadow: 0 1px 2px color-mix(in srgb, var(--c-sand-16) 50%, transparent); }
.kring-rail .kring-art { width: 62px; height: 122px; }
.kring-rail .kring-art img { width: 118px; }
.kring-key.is-none .kring-art img { filter: brightness(0); opacity: .36; }
.kring-key.is-none[aria-pressed="true"] .kring-art img { filter: none; opacity: .6; }
.kring-key > span:not([class]) { box-sizing: border-box; width: 100%; min-height: 36px; display: grid; place-content: center; border-radius: var(--radius-sm); background: var(--c-cream-91); color: var(--c-brown-32); font-size: var(--fs-sm); line-height: 14px; font-weight: 700; letter-spacing: -.2px; }
.kring-key > span:not([class]) > em { font-style: normal; white-space: nowrap; }
.kring-key.is-none:not([aria-pressed="true"]) > span:not([class]) { background: var(--c-gold-73b); color: var(--c-brown-27); }
.kring-key > b { position: absolute; right: 5px; top: 7px; box-sizing: border-box; min-width: 24px; height: 24px; padding: 0 5px; border-radius: var(--radius-pill); background: var(--c-gold-87); color: var(--c-brown-28); font-weight: 900; line-height: 24px; }
.kring-info { box-sizing: border-box; display: flex; flex-direction: column; gap: 10px; padding: 14px; border-radius: var(--radius-xl); background: var(--c-cream-94); overflow-y: auto; overscroll-behavior: contain; }
.kring-info > * { flex: none; }
/* A key of many doors scrolls in its own panel; what you can do with it stays in view. */
.kring-info > .kring-acts:not(:empty) { position: sticky; bottom: -14px; margin: auto -14px -14px; padding: 8px 14px 14px; background: inherit; }
.kring-well { position: relative; flex: none; height: 84px; margin: -4px -4px 0; border-radius: var(--radius-lg); overflow: hidden; background: radial-gradient(circle at 50% 45%, var(--c-gold-93b), var(--c-gold-77)); }
.kring-well img { position: absolute; left: 50%; top: 50%; width: 128px; transform: translate(-50%, -50%) rotate(-8deg); }
.kring-info h3 { font-size: var(--fs-lg); line-height: 1.3; }
.kring-held { align-self: flex-start; margin-top: -5px; padding: 1px 10px; border-radius: var(--radius-pill); background: var(--c-cream-98b); font-size: var(--fs-sm); font-weight: 800; }
.kring-info h4 { margin-bottom: 4px; font-size: var(--fs-md); }
.kring-info li { display: flex; }
.kring-info li > span { padding: 4px 0 4px 24px; }
.kring .kring-door { flex: 1; min-width: 0; display: grid; grid-template-columns: 16px minmax(0, 1fr); gap: 0 8px; align-items: center; padding: 5px 9px; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--surface-raised); text-align: left; line-height: 1.35; }
.kring .kring-door:hover { background: var(--surface-hover); }
.kring-info li + li { margin-top: 5px; }
.kring-door svg { width: 16px; height: 16px; color: var(--accent); }
.kring-door b { font-weight: 700; text-decoration: underline; text-decoration-color: color-mix(in srgb, var(--accent) 45%, transparent); text-underline-offset: 2px; }
.kring-door small { grid-column: 2; font-size: var(--fs-sm); color: var(--text-muted); }
.kring-acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: auto; }
/* I1287: Drop one stands on a line of its own, apart from Take one out, and asks on that spot. */
.kring-acts > .kring-drop { flex: 1 1 100%; display: flex; flex-wrap: wrap; gap: 8px; }
.kring-drop p { flex: 1 1 100%; font-weight: 700; }
.kring-homes { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 20px; }
.kring-homes > section { min-width: 0; display: flex; flex-direction: column; gap: 10px; }
.kring-homes h3 { font-size: var(--fs-md); font-weight: 800; }
.kring-place { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--radius-xl); background: var(--surface-raised); }
.kring-place > div:first-child { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.kring-place-name { flex: 1 1 150px; min-width: 0; display: flex; align-items: center; gap: 8px; }
.kring-place-name strong { min-width: 0; overflow-wrap: anywhere; }
.kring-place strong small { display: block; font-size: var(--fs-sm); font-weight: 400; color: var(--text-muted); }
.kring-seg { display: flex; gap: 2px; padding: 2px; border-radius: var(--radius-pill); background: var(--surface-sunken); }
.kring-seg button { min-height: 32px; padding: 0 12px; border: 0; border-radius: var(--radius-pill); background: transparent; font-weight: 800; }
.kring-seg button[aria-pressed="true"] { background: var(--accent); color: var(--text-inverse); }
.kring-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.kring-chip { display: inline-flex; align-items: center; min-height: 32px; padding-left: 12px; border-radius: var(--radius-pill); background: var(--accent-soft); font-weight: 700; }
.kring .kring-chip button { width: 32px; height: 32px; border: 0; border-radius: var(--radius-round); background: transparent; font-size: var(--fs-xl); line-height: 1; }
.kring-friends { position: relative; display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 12px 4px; }
.kring-friend { position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; padding-top: 18px; text-align: center; }
.kring-friend strong { max-width: 100%; overflow-wrap: anywhere; line-height: 1.25; }
.kring-friend small { font-size: var(--fs-sm); color: var(--text-muted); }
.kring-papers { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 14px; }
.kring-paper { box-sizing: border-box; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 14px; border: 1px solid var(--border); border-radius: var(--radius-xl); background: var(--surface-raised); }
.kring-paper img { align-self: center; height: 128px; max-width: 100%; object-fit: contain; }
.kring-paper.is-none { border: 2px dashed var(--border-strong); background: transparent; }
.kring-paper.is-none img { opacity: .3; filter: grayscale(1); }
.kring-paper h3 { font-size: var(--fs-md); }
.kring-state { padding: 3px 10px; border-radius: var(--radius-pill); background: var(--surface-sunken); font-weight: 800; }
.kring-paper.is-done .kring-state { background: var(--surface-moss); color: var(--text-moss); }
.kring-tickets { display: flex; flex-direction: column; gap: 10px; }
.kring-ticket { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; padding: 10px 16px; border: 1px solid var(--border); border-radius: var(--radius-xl); background: var(--surface-raised); }
[data-badge] { margin-bottom: 14px; }
.kring-ticket img { width: 64px; height: 64px; object-fit: contain; }
.kring-ticket > div:not([class]) { flex: 1 1 200px; min-width: 0; }
.kring-ticket h3 { font-size: var(--fs-md); }
.kring-players { display: inline-block; margin-left: 8px; padding: 1px 10px; border-radius: var(--radius-pill); background: var(--surface-parchment); font-size: var(--fs-xs); font-style: normal; font-weight: 800; white-space: nowrap; }
.kring-players.is-more { background: var(--c-gold-89); color: var(--c-brown-28); }
.kring-ticket > strong { font-size: var(--fs-lg); white-space: nowrap; }
.kring-ticket .kring-acts { margin: 0; }
/* I1287: a ticket's Give one and Drop one, on a line under its row. */
.kring-ticket .kring-more { flex: 1 1 100%; justify-content: flex-end; }
.kring-more > .kring-drop { flex: 0 1 auto; align-items: center; justify-content: flex-end; }
.kring-more .kring-drop p { flex: 0 1 auto; text-align: right; }
@media (max-width: 640px) { .kring-more .kring-drop p { flex: 1 1 100%; } }
.kring-foot { flex: none; display: flex; align-items: center; gap: 8px 10px; padding-top: 10px; border-top: 1px solid var(--border); }
.kring .kring-switch { position: relative; flex: none; width: 44px; height: 26px; padding: 0; border: 0; border-radius: var(--radius-pill); background: var(--c-sand-54); }
.kring-switch::after { content: ''; position: absolute; left: 3px; top: 3px; width: 20px; height: 20px; border-radius: var(--radius-round); background: var(--c-white); transition: transform 140ms ease-out; }
.kring .kring-switch[aria-checked="true"] { background: var(--accent); }
.kring-switch[aria-checked="true"]::after { transform: translateX(18px); }
.kring-foot [role="status"] { margin-left: auto; font-weight: 800; color: var(--text-moss); }
.kring-foot [role="status"][data-tone="bad"] { color: var(--text-danger); }
@media (prefers-reduced-motion: reduce) { .kring-switch::after { transition: none; } }
@media (max-width: 700px) {
  .kring-shade { padding: calc(var(--sp-8) + var(--safe-t, 0px)) 0 0; place-items: end stretch; }
  .kring { width: 100%; height: 100%; max-height: 100%; min-height: 0; overflow: hidden; gap: 10px; padding: 12px 12px calc(12px + var(--safe-b, 0px)); border-width: 1px 0 0; border-radius: var(--radius-2xl) var(--radius-2xl) 0 0; }
  .kring-head kbd { display: none; }
  .kring-doors, .kring-homes { grid-template-columns: minmax(0, 1fr); }
  .kring-doors { height: auto; min-height: 0; grid-template-rows: none; }
  .kring-info { overflow: visible; }
  .kring-key > span:not([class]), .kring-well { display: none; }
  .kring-rail { grid-auto-rows: auto; gap: 5px; padding: 6px; }
  .kring .kring-key { padding: 16px 0 6px; }
  .kring-rail .kring-art { width: 44px; height: 84px; }
  .kring-rail .kring-art img { width: 82px; }
  .kring-key > b { right: 2px; top: 2px; min-width: 20px; height: 20px; line-height: 20px; }
  .kring .kring-pill, .kring-seg button, .kring .kring-door { min-height: 44px; }
  .kring .kring-chip button { width: 44px; height: 44px; }
  .kring-papers { grid-template-columns: minmax(0, 1fr); }
  .kring-paper { display: grid; grid-template-columns: 84px minmax(0, 1fr); gap: 4px 14px; align-items: center; }
  .kring-paper img { grid-row: 1 / span 3; height: 76px; }
  .kring-paper > :not(img) { justify-self: start; }
}
`;

let engineRef = null;
let needInitialSweep = false;
let shade = null;
let panel = null;
let stripEl = null;
let bodyEl = null;
let autoBtn = null;
let statusEl = null;
let tabsKey = '';
let button = null;
let tab = 'door';
let picked = '';
let giving = '';
/** I1287: the class whose Drop one asks now, the ticket whose More is open, and a drop the server has not answered ({ cls, had, until }). */
let asking = '';
let more = '';
let sent = null;
let note = '';
let tone = 'good';
let drawn = '';
let nextLook = 0;
let before = null;

const isOpen = () => Boolean(shade && !shade.hidden);

function el(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'html') node.innerHTML = v;
    else if (typeof v === 'function') node.addEventListener(k, v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  node.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return node;
}

/** A control the window finds again after a redraw, so the keyboard stays where it was (data-kr). */
const act = (id, label, run, attrs = {}) => el('button', { type: 'button', class: 'kring-pill', 'data-kr': id, click: run, ...attrs }, label);

const art = (cls) => hiresIconUrl(itemIcon(cls)) || itemIcon(cls);
const ringOf = (engine) => engine.query?.('packRing', engine) || {};
const desk = (engine) => (engine.mode === 'multiplayer' ? engine.query?.('houseKeysDesk', engine) || null : null);
const one = (cls) => { const n = itemName(cls, 1); return `${/^[aeiou]/i.test(n) ? 'an' : 'a'} ${n}`; };

function say(text, how = 'good') {
  note = text || '';
  tone = how;
}

/* —— The ring on the pack row —— */

/** No count on it (Austin 2026-12-24: "That info isn't very useful"). */
function syncButton(on) {
  if (!on) {
    button?.remove();
    button = null;
    return;
  }
  const row = document.getElementById('pack-row');
  if (!row) return;
  if (!button) {
    button = el('button', { type: 'button', class: 'kring-btn', id: 'key-ring-btn', 'aria-haspopup': 'dialog', 'aria-keyshortcuts': 'Shift+K', 'data-pack-tip': T.buttonTip, 'aria-label': T.button, html: RING_SVG, click: () => toggle(engineRef) });
  }
  // Beside the slots, before the magnifier and the save cloud (Austin 2026-12-28): it holds things, they are the row's tools.
  const search = document.getElementById('pack-search');
  if (button.parentElement === row) return;
  if (search?.parentElement === row) row.insertBefore(button, search);
  else row.append(button);
}

/* —— The tabs —— */

function move(engine, what, cls, n = 1) {
  const res = what === 'out' ? engine.query('packRingTake', cls, n, engine) : engine.query('packRingPut', cls, null, engine);
  if (res?.ok) say(what === 'out' ? T.tookOut(one(cls)) : T.hungUp(itemName(cls, res.moved > 1 ? 2 : 1)));
  else say(res?.reason === 'not_empty' ? T.badgeFull : res?.reason && res.reason !== 'missing' ? res.reason : T.noneHere, 'bad');
  engine.playSound?.(res?.ok ? 'CLICK_SUCCESS' : 'CLICK_FAILURE', { volume: 0.45 });
  render(engine);
}

/** Shared read-only snapshot for one signature/render pass so layoutPack and packVerbsFor run O(1)/once per class (#2223). */
function makePass(engine) {
  const layout = engine.query?.('packRingLayout', engine) || null;
  const ring = layout ? layout.ring : ringOf(engine);
  const verbsCache = new Map();
  const noRoomCache = new Map();
  const dropCache = new Map();
  const usesCache = new Map();
  const verbsFor = (cls) => {
    if (!verbsCache.has(cls)) verbsCache.set(cls, engine.packVerbsFor?.(cls) || []);
    return verbsCache.get(cls);
  };
  const noRoom = (cls) => {
    if (!noRoomCache.has(cls)) {
      noRoomCache.set(cls, layout
        ? (engine.query?.('packRingNoRoom', cls, engine, layout) || '')
        : (engine.query?.('packRingNoRoom', cls, engine) || ''));
    }
    return noRoomCache.get(cls);
  };
  const dropBlocked = (cls) => {
    if (!dropCache.has(cls)) dropCache.set(cls, engine.packDropBlocked?.(cls) || '');
    return dropCache.get(cls);
  };
  const give = (row) => (row.n > 0 ? verbsFor(row.cls).find((v) => v.id === GIVE_VERB) || null : null);
  const uses = (cls) => {
    if (!usesCache.has(cls)) usesCache.set(cls, ticketUses(engine, cls, verbsFor));
    return usesCache.get(cls);
  };
  return { layout, ring, verbsFor, noRoom, dropBlocked, give, uses, d: desk(engine) };
}

function moveButtons(engine, row, ctx = null) {
  const noRoom = ctx ? ctx.noRoom(row.cls) : engine.query?.('packRingNoRoom', row.cls, engine) || '';
  return [
    row.n > 0 && markOff(act(`out:${row.cls}`, T.takeOut, () => move(engine, 'out', row.cls)), noRoom),
    row.pack > 0 && act(`on:${row.cls}`, T.putOn, () => move(engine, 'on', row.cls)),
  ];
}

/** I1287: the pack's own Give for one on the ring (features/gifts-feature.js: multiplayer only), off with its reason when nobody is here. */
const giveVerb = (engine, row, ctx = null) => (ctx ? ctx.give(row) : row.n > 0 ? (engine.packVerbsFor?.(row.cls) || []).find((v) => v.id === GIVE_VERB) || null : null);
function giveButton(engine, row, ctx = null) {
  const v = giveVerb(engine, row, ctx);
  if (!v) return null;
  const b = act(`give1:${row.cls}`, T.giveOne, () => { close(engine); engine.runPackVerb(row.cls, v.id, v.featureId); }, { title: v.tooltip || null });
  return v.enabled === false ? markOff(b, v.reason || '') : b;
}

/** I1287: Drop one, which asks first; Keep it stands where Drop one was (`end`: at the end of its line), so a double click drops nothing. */
function dropButton(engine, row, { end = false } = {}, ctx = null) {
  if (!(row.n > 0)) return null;
  if (asking !== row.cls) {
    const b = act(`drop:${row.cls}`, T.dropOne, () => { asking = row.cls; say(''); render(engine); focusOn('drop-no'); });
    const blocked = sent?.cls === row.cls ? T.dropping : ctx ? ctx.dropBlocked(row.cls) : engine.packDropBlocked?.(row.cls) || '';
    return el('div', { class: 'kring-drop' }, markOff(b, blocked));
  }
  const back = () => { asking = ''; render(engine); focusOn(`drop:${row.cls}`); };
  const pair = [act('drop-no', T.dropNo, back), act('drop-yes', T.dropYes, () => { dropOne(engine, row.cls); back(); })];
  return el('div', { class: 'kring-drop', role: 'group', 'aria-label': T.dropOne }, el('p', {}, T.dropAsk(one(row.cls), sharedGround(engine))), ...(end ? pair.reverse() : pair));
}

/** Somebody else can pick up what is dropped here: a street with others in it, not your own rooms (js/features/drops-mp-feature.js). */
const sharedGround = (engine) => engine.mode === 'multiplayer' && !ownRooms(engine) && !engine.query?.('privateDropNote', engine);

const ownRooms = (engine) => { const h = engine.homeContext?.(); return Boolean(h?.inHome && h.owned); };

/** The pack's own Drop, one of them (it comes off the ring first: pack-slots.js ringShare). Online it leaves once the server has it. */
function dropOne(engine, cls) {
  const had = Number(engine.inv?.[cls]) || 0;
  if (!engine.dropFromRock?.(cls, 1)) return;
  sent = { cls, had, until: Date.now() + DROP_WAIT_MS };
  dropLanded(engine);
}
function dropLanded(engine) {
  if (!sent) return;
  if ((Number(engine.inv?.[sent.cls]) || 0) < sent.had) say(T.dropped(one(sent.cls)));
  else if (Date.now() < sent.until) return;
  sent = null;
}

function focusOn(id) {
  const node = [...(panel?.querySelectorAll('[data-kr]') || [])].find((n) => (n.dataset?.kr ?? n.getAttribute?.('data-kr')) === id);
  node?.focus({ preventScroll: true });
  (node?.closest?.('.kring-drop') || node)?.scrollIntoView?.({ block: 'nearest' });
}

function doorTab(engine, ctx) {
  const rows = doorKeyRows(engine.inv, ctx.ring);
  if (!rows.some((r) => r.cls === picked)) picked = (rows.find((r) => r.n > 0) || rows.find((r) => r.pack > 0) || rows[0]).cls;
  const rail = el('div', { class: 'kring-rail', role: 'group', 'aria-label': T.tabs.door });
  for (const r of rows) {
    rail.append(el('div', { class: 'kring-peg' }, el('button', {
      type: 'button', class: `kring-key${r.n > 0 ? '' : ' is-none'}`, 'data-kr': `key:${r.cls}`, 'aria-pressed': String(r.cls === picked), 'aria-label': `${r.name}, ${r.n > 0 ? r.n : 'none'} on your ring`,
      click: () => { picked = r.cls; asking = ''; say(''); render(engine); },
    }, el('i', { class: 'kring-loop', 'aria-hidden': 'true' }), el('i', { class: 'kring-art', 'aria-hidden': 'true' }, el('img', { src: art(r.cls), alt: '', draggable: 'false' })), el('span', {}, el('em', {}, r.short.replace(/ \S+$/, '')), ` ${r.short.split(' ').pop()}`), r.n > 0 && el('b', {}, String(r.n)))));
  }
  const cur = rows.find((r) => r.cls === picked);
  const doors = keyDoorRows(cur.cls).map((d) => el('li', {}, d.hidden
    ? el('span', { class: 'kring-muted' }, T.hiddenDoor)
    : el('button', { type: 'button', class: 'kring-door', 'data-kr': `door:${d.street}`, 'aria-label': T.showOnMap(d.into, d.at), click: () => { close(engine); engine.openMap?.(d.hubId, { find: d.street }); } },
      el('i', { html: PIN_SVG, style: 'display:contents' }), el('b', {}, d.into), el('small', {}, d.at))));
  return el('div', { class: 'kring-doors' }, rail, el('section', { class: 'kring-info', 'aria-label': cur.name },
    el('div', { class: 'kring-well', 'aria-hidden': 'true' }, el('img', { src: art(cur.cls), alt: '', draggable: 'false' })),
    el('h3', {}, cur.name), el('span', { class: 'kring-held' }, `${cur.n > 0 ? cur.n : 'None'} on your ring`), el('p', { class: 'kring-muted' }, cur.desc),
    el('div', {}, el('h4', {}, T.opens), el('ul', {}, doors)),
    (cur.n < 1 || cur.pack > 0) && el('p', { class: 'kring-muted' }, heldLine(cur, T.none.replace(/^You have none\. /, ''))),
    el('div', { class: 'kring-acts' }, moveButtons(engine, cur, ctx), giveButton(engine, cur, ctx), dropButton(engine, cur, {}, ctx))));
}

/** I893: the pencil beside a home of yours, for a name only you see (features/home-names-feature.js). */
function pencil(engine, d, place) {
  const home = namedHome(d.keys, place);
  if (!home) return null;
  const own = engine.query?.('homeNameOf', home, engine);
  const address = homeName(d.keys, place).label;
  const words = own ? HOME_NAMES_TEXT.rename(own) : HOME_NAMES_TEXT.edit(address);
  return el('button', { type: 'button', class: 'home-pencil', 'data-kr': `name:${place}`, 'aria-label': words, title: words, html: PENCIL_SVG, click: () => engine.query?.('homeNameEdit', home, { address, done: () => refresh(engine) }, engine) });
}

function placeCard(engine, d, place) {
  const control = placeDoorControl(place, d.access);
  if (!control) return null;
  // #1797: the home's address, as the Your places window names it (js/home-keys.js); I893: under your own name for it.
  const name = homeName(d.keys, place, engine.query?.('homeNames', engine));
  const now = control.options.find((o) => o.on);
  const seg = el('div', { class: 'kring-seg', role: 'group', 'aria-label': control.label }, control.options.map((o) => el('button', {
    type: 'button', 'data-kr': `access:${place}:${o.value}`, 'aria-pressed': String(o.on), title: o.tip,
    click: async () => { if (o.on) return; await d.setAccess(place, o.value); refresh(engine); },
  }, o.label)));
  const card = el('div', { class: 'kring-place', 'data-place': place, role: 'group', 'aria-label': name.label, 'aria-busy': d.busy ? 'true' : null }, el('div', {}, el('div', { class: 'kring-place-name' }, el('strong', {}, name.label, name.sub && el('small', {}, name.sub)), pencil(engine, d, place)), seg),
    el('p', { class: 'kring-muted' }, now?.tip || ''));
  // I772: each home has keys of its own. (A site from before that lists only the house and the apartment.)
  if (!holdsHome(d.keys, place)) return card;
  if (giving === place) {
    const friends = d.candidates(place);
    card.append(el('p', {}, friends.length ? T.chooseFriend(yourHome(d.keys, place)) : T.noFriendsLeft), el('div', { class: 'kring-chips' },
      friends.map((f) => act(`to:${f.id}`, f.name, async () => { giving = ''; if (await d.give(f, place)) say(T.gave(f.name)); refresh(engine); })),
      act('give-back', T.back, () => { giving = ''; render(engine); })));
    return card;
  }
  card.append(el('div', { class: 'kring-chips' },
    d.given(place).map((k) => el('span', { class: 'kring-chip' }, k.name, el('button', { type: 'button', 'data-kr': `revoke:${place}:${k.id}`, 'aria-label': T.takeBack(k.name), title: T.takeBack(k.name), click: () => d.takeBack(k) }, '×'))),
    act(`give:${place}`, T.giveKey, () => { giving = place; say(''); render(engine); })));
  return card;
}

function houseTab(engine, ctx) {
  const d = ctx.d;
  if (!d?.keys || !d.access) return el('p', { class: 'kring-muted' }, T.loading);
  const cards = Object.keys(d.access.places).filter((p) => d.access.places[p]).sort(byHome).map((p) => placeCard(engine, d, p)).filter(Boolean);
  const friends = d.keys.received.map((k) => {
    const kind = homeKind(k.place);
    const opens = receivedName(k);
    const visit = act(`visit:${k.id}`, T.visit, () => { close(engine); d.visit(k); });
    if (d.visiting === k.id) markOff(visit, d.alreadyHere);
    return el('div', { class: 'kring-friend kring-peg', 'data-friend-key': `${k.id}:${keyPlace(k.place)}` }, el('i', { class: 'kring-loop', 'aria-hidden': 'true' }),
      el('i', { class: 'kring-art is-up', 'aria-hidden': 'true' }, el('img', { src: `${KEY_ART}${KEY_LOOK[kind]}-${friendKeyLook(k.id)}.webp`, alt: '', draggable: 'false' })),
      el('strong', {}, k.name), el('small', {}, opens.label), opens.sub && el('small', {}, opens.sub), kind === 'house' && visit);
  });
  return el('div', { class: 'kring-homes' },
    el('section', {}, el('h3', {}, T.yourPlaces), cards.length ? cards : el('p', { class: 'kring-muted' }, T.noPlaces)),
    el('section', {}, el('h3', {}, T.fromFriends), friends.length ? el('div', { class: 'kring-friends' }, friends) : null, el('p', { class: 'kring-muted' }, friends.length ? T.friendKeys : T.noFriendKeys)));
}

function papersTab(engine, ctx) {
  const rows = paperRows(engine.unlockedAchievements || [], engine.inv);
  return el('div', {}, el('div', { class: 'kring-papers' }, rows.map((r) => el('article', { class: `kring-paper ${r.done ? 'is-done' : 'is-none'}`, 'data-paper': r.id },
    el('img', { src: r.id === 'steward' ? `assets/badges/${r.art}.webp` : art(r.art), alt: '', draggable: 'false' }),
    el('h3', {}, r.name), el('span', { class: 'kring-state' }, r.state), el('p', { class: 'kring-muted' }, r.desc)))), badgeCard(engine, ctx), el('p', { class: 'kring-muted' }, T.papersNote));
}

/** #1771: a greeter's badge, hung up or in the pack, with its own buttons (js/greeters.js badgeVerbs). */
function badgeCard(engine, ctx) {
  const row = badgeRow(engine.inv, ctx.ring);
  if (!row) return null;
  return el('article', { class: 'kring-ticket', 'data-badge': row.n > 0 ? 'ring' : 'pack' },
    el('img', { src: art(row.cls), alt: '', draggable: 'false' }),
    el('div', {}, el('h3', {}, T.badge), el('p', { class: 'kring-muted' }, row.n > 0 ? T.badgeOn : T.badgePack)),
    el('div', { class: 'kring-acts' }, badgeUses(engine, row.cls, ctx.verbsFor).map((v) => {
      const b = act(`badge:${v.id}`, v.label, () => { engine.runPackVerb(row.cls, v.id, v.featureId); render(engine); }, { title: v.tooltip || null });
      return v.enabled === false ? markOff(b, v.reason || v.tooltip || '') : b;
    }), row.n > 0 ? act(`out:${row.cls}`, T.badgeOut, () => move(engine, 'out', row.cls)) : moveButtons(engine, row, ctx)));
}
const badgeUses = (engine, cls, verbsFor = null) => (verbsFor ? verbsFor(cls) : engine.packVerbsFor?.(cls) || []).filter((v) => String(v.id).startsWith('greeter_badge_'));

/**
 * What a ticket does from here: its own verb (Activate, Buy wine; #1846: a card's Reshuffle, Resurrect) or the pack's Use; the rest stay on its pack card.
 * A Ticket to Paradise (I771) has both its verbs (paradise_ticket.js activate, eat), Activate off with its reason.
 */
const TICKET_VERBS = new Set(['activate', 'buy_wine', 'img_reshuffle', 'img_resurrect']);
function ticketUses(engine, cls, verbsFor = null) {
  const out = (verbsFor ? verbsFor(cls) : engine.packVerbsFor?.(cls) || []).filter((v) => TICKET_VERBS.has(v.id))
    .map((v) => ({ id: v.id, label: v.label, off: v.enabled === false ? v.reason || v.tooltip || T.noneHere : '', tip: v.tooltip, run: () => engine.runPackVerb(cls, v.id, v.featureId) }));
  const use = engine.packUseInfo?.(cls);
  if (use?.paradise) out.unshift({ id: 'use', label: use.verb, off: use.usable ? '' : use.reason || T.noneHere, tip: use.message, run: () => engine.usePackItem(cls) });
  if (isParadiseTicket(cls)) {
    // Eat on every one of them, Beam Me Down too, whose Activate is a feature's own (#1847).
    if (engine.eatPackTicket) out.push({ id: 'eat', label: T.eatOne, off: '', tip: PARADISE_TICKET_EAT.tooltip, plain: true, run: () => engine.eatPackTicket(cls) });
    return out;
  }
  if (!out.length && use?.verb && (use.usable || use.showDisabled)) {
    out.push({ id: 'use', label: use.verb, off: use.usable ? '' : use.reason || T.noneHere, tip: use.message, run: () => engine.usePackItem(cls) });
  }
  return out;
}

/** I1255: how many players a race ticket's game needs, beside its name (multiplayer; alone, stand-ins fill the places). */
function playersChip(engine, cls) {
  const n = engine.mode === 'multiplayer' ? ticketPlayers(cls) : 0;
  return n ? el('em', { class: `kring-players${n > 2 ? ' is-more' : ''}`, title: ticketPlayersLine(cls) }, ticketPlayersLabel(cls)) : null;
}

function ticketTab(engine, ctx) {
  const rows = ticketRows(engine.inv, ctx.ring, (c) => itemName(c, 1));
  if (!rows.length) return el('p', { class: 'kring-muted' }, T.noTickets);
  return el('div', { class: 'kring-tickets' }, rows.map((r) => el('article', { class: 'kring-ticket', 'data-ticket': r.cls },
    el('img', { src: art(r.cls), alt: '', draggable: 'false' }),
    el('div', {}, el('h3', {}, r.name, playersChip(engine, r.cls)), el('p', { class: 'kring-muted' }, [T.ticketNote[r.cls] || firstSentence(engine.itemDesc?.(r.cls)), r.n > 0 && r.pack > 0 ? T.inPack(r.pack) : r.pack > 0 ? T.onlyPack(r.pack) : ''].filter(Boolean).join(' '))),
    el('strong', { 'aria-label': `${r.n + r.pack}` }, `× ${r.n + r.pack}`),
    el('div', { class: 'kring-acts' }, ctx.uses(r.cls).map((u) => {
      const b = act(`use:${r.cls}:${u.id}`, u.label, () => { close(engine); u.run(); }, { title: u.tip || null, class: `kring-pill${u.plain ? '' : ' is-main'}` });
      return u.off ? markOff(b, u.off) : b;
    }), moveButtons(engine, r, ctx), r.n > 0 && act(`more:${r.cls}`, T.more, () => { more = more === r.cls ? '' : r.cls; asking = ''; render(engine); }, { 'aria-expanded': String(more === r.cls), 'aria-label': T.moreFor(r.name) })),
    more === r.cls && r.n > 0 && el('div', { class: 'kring-acts kring-more' }, asking === r.cls ? null : giveButton(engine, r, ctx), dropButton(engine, r, { end: true }, ctx)))));
}

function firstSentence(text) {
  const t = String(text || '').trim();
  const m = /^.*?[.!?](?=\s|$)/s.exec(t);
  return m ? m[0] : t;
}

/* —— The window —— */

function signature(engine, ctx = makePass(engine)) {
  const { ring, noRoom, dropBlocked, give, uses, verbsFor, d } = ctx;
  const doors = doorKeyRows(engine.inv, ring);
  const tickets = ticketRows(engine.inv, ring);
  let own;
  if (tab === 'door') {
    const cur = doors.find((r) => r.cls === picked);
    own = cur && cur.n > 0 ? [[noRoom(cur.cls), give(cur)?.enabled ?? null, dropBlocked(cur.cls)]] : [];
  } else if (tab === 'tickets') {
    own = tickets.filter((r) => r.n > 0).map((r) => (
      more === r.cls
        ? [r.cls, noRoom(r.cls), give(r)?.enabled ?? null, dropBlocked(r.cls)]
        : [r.cls, noRoom(r.cls)]
    ));
  } else {
    own = [];
  }
  const badge = tab === 'papers' ? badgeRow(engine.inv, ring) : null;
  return JSON.stringify([
    tab, Boolean(d), picked, giving, asking, more, sent, own, note, tone, keyRingChoice(),
    ring,
    doors.map((r) => r.n + r.pack),
    tickets,
    badge ? [badge, badgeUses(engine, badge.cls, verbsFor).map((v) => [v.id, v.enabled])] : 0,
    tab === 'papers' ? paperRows(engine.unlockedAchievements, engine.inv) : 0,
    tab === 'tickets' ? tickets.map((r) => uses(r.cls).map((u) => u.id + u.off)) : 0,
    tab === 'house' && d ? [d.keys, d.access, d.busy, d.visiting, engine.query?.('homeNames', engine)] : 0,
  ]);
}

function render(engine, ctx = null) {
  if (!isOpen()) return;
  engineRef = engine;
  const pass = ctx || makePass(engine);
  const tabs = TABS.filter((t) => t !== 'house' || pass.d);
  if (!tabs.includes(tab)) tab = 'door';
  const activeKr = document.activeElement?.closest?.('.kring') ? (document.activeElement.dataset?.kr ?? document.activeElement.getAttribute?.('data-kr')) : null;
  const top = bodyEl.scrollTop || 0;
  const same = panel.dataset.tab === tab;
  const nextTabsKey = tabs.join(',');
  if (tabsKey !== nextTabsKey) {
    tabsKey = nextTabsKey;
    stripEl.replaceChildren(...tabs.map((t) => el('button', {
      type: 'button', role: 'tab', id: `key-ring-tab-${t}`, 'data-kr': `tab:${t}`, 'aria-selected': String(t === tab), 'aria-controls': 'key-ring-body', tabindex: t === tab ? '0' : '-1',
      click: () => show(engineRef, t),
      keydown: (e) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        show(engineRef, tabs[(tabs.indexOf(t) + step + tabs.length) % tabs.length]);
        stripEl.querySelector('[role="tab"][aria-selected="true"]')?.focus();
      },
    }, T.tabs[t])));
  } else {
    for (const btn of stripEl.children) {
      const selected = (btn.dataset?.kr ?? btn.getAttribute?.('data-kr')) === `tab:${tab}`;
      btn.setAttribute('aria-selected', String(selected));
      btn.setAttribute('tabindex', selected ? '0' : '-1');
    }
  }
  const content = { door: doorTab, house: houseTab, papers: papersTab, tickets: ticketTab }[tab](engine, pass);
  const { auto } = keyRingChoice();
  panel.dataset.tab = tab;
  bodyEl.setAttribute('aria-labelledby', `key-ring-tab-${tab}`);
  bodyEl.replaceChildren(content);
  bodyEl.scrollTop = same ? top : 0;
  autoBtn.setAttribute('aria-checked', String(auto));
  statusEl.setAttribute('data-tone', tone);
  statusEl.textContent = note;
  drawn = signature(engine, pass);
  if (activeKr && !(document.activeElement?.closest?.('.kring') && (document.activeElement.dataset?.kr ?? document.activeElement.getAttribute?.('data-kr')) === activeKr)) {
    [...panel.querySelectorAll('[data-kr]')].find((n) => (n.dataset?.kr ?? n.getAttribute?.('data-kr')) === activeKr)?.focus({ preventScroll: true });
  }
}

function show(engine, next) {
  tab = next;
  giving = '';
  asking = '';
  more = '';
  say('');
  render(engine);
}

function open(engine, which) {
  engineRef = engine;
  if (!shade || !shade.isConnected) build(engine);
  if (TABS.includes(which)) tab = which;
  giving = '';
  asking = '';
  more = '';
  say('');
  if (!isOpen()) before = document.activeElement;
  shade.hidden = false;
  engine.setData?.('keyRing', 'open');
  render(engine);
  const d = desk(engine);
  const onDeskReady = () => {
    if (!isOpen()) return;
    const ctx = makePass(engine);
    if (signature(engine, ctx) !== drawn) render(engine, ctx);
  };
  if (d) Promise.all([d.loadKeys(), d.loadAccess()]).then(onDeskReady, onDeskReady);
  panel.querySelector('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
}

function close(engine) {
  if (!isOpen()) return;
  shade.hidden = true;
  engine.setData?.('keyRing', 'closed');
  if (before?.isConnected && before !== document.body) before.focus?.({ preventScroll: true });
  before = null;
}

function toggle(engine) {
  if (isOpen()) close(engine);
  else open(engine);
}

function build(engine) {
  engineRef = engine;
  stripEl = el('div', { class: 'kring-tabs', role: 'tablist', 'aria-label': T.title });
  bodyEl = el('div', { class: 'kring-body', role: 'tabpanel', id: 'key-ring-body' });
  autoBtn = el('button', {
    type: 'button', class: 'kring-switch', role: 'switch', 'data-kr': 'auto', 'aria-checked': 'true', 'aria-labelledby': 'key-ring-auto',
    click: () => {
      const { auto } = keyRingChoice();
      setKeyRingChoice({ auto: !auto });
      engineRef?.query?.('packRingChanged', engineRef);
      refresh(engineRef);
    },
  });
  statusEl = el('strong', { role: 'status', 'data-tone': tone }, note);
  panel = el('div', { class: 'kring', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'key-ring-title' },
    el('header', { class: 'kring-head' }, el('i', { html: RING_SVG, style: 'display:contents' }), el('h2', { id: 'key-ring-title' }, T.title), el('kbd', { 'aria-hidden': 'true' }, 'Shift K'),
      el('button', { type: 'button', class: 'kring-x', 'data-kr': 'close', 'aria-label': T.close, click: () => close(engineRef) }, '×')),
    stripEl,
    bodyEl,
    el('div', { class: 'kring-foot' }, autoBtn, el('span', { id: 'key-ring-auto' }, T.auto), statusEl));
  tabsKey = '';
  shade = el('div', { class: 'kring-shade', id: 'key-ring', hidden: true }, panel);
  shade.addEventListener('pointerdown', (e) => { if (e.target === shade) close(engineRef); });
  shade.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape' || (e.shiftKey && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      close(engineRef);
    }
  });
  document.body.append(shade);
}

/** The button, and the open window when what it shows changed. */
function refresh(engine) {
  const on = keyRingEnabled(engine) && Boolean(engine.started);
  if (on && needInitialSweep) {
    needInitialSweep = false;
    engine.query?.('packRingAll', engine);
  }
  syncButton(on);
  dropLanded(engine);
  if (!on) close(engine);
  else if (isOpen()) {
    const ctx = makePass(engine);
    if (signature(engine, ctx) !== drawn) render(engine, ctx);
  }
}

export const keyRingFeature = {
  id: KEY_RING_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    if (typeof document === 'undefined' || document.getElementById('key-ring-css')) return;
    document.head?.append(el('style', { id: 'key-ring-css', html: STYLE }));
  },

  onTick(_dt, _now, engine) {
    if (typeof document === 'undefined') return;
    const now = Date.now();
    if (now < nextLook) return;
    nextLook = now + LOOK_MS;
    refresh(engine);
  },

  keyRingOn(engine) {
    return keyRingEnabled(engine) ? true : null;
  },

  keyRingOpen(which, engine) {
    if (!keyRingEnabled(engine)) return null;
    open(engine, which);
    return true;
  },

  keyRingToggle(engine) {
    if (!keyRingEnabled(engine)) return null;
    toggle(engine);
    return true;
  },

  keyRingFlag(on, engine) {
    setKeyRingChoice({ on });
    engine.query(keyRingEnabled(engine) ? 'packRingAll' : 'packRingChanged', engine);
    engine.save?.();
    refresh(engine);
    return keyRingChoice().on;
  },

  keyRingTarget(cls, engine) {
    return button && keyRingEnabled(engine) && ringOf(engine)[cls] > 0 ? button : null;
  },

  save() {
    return { v: 2, ...keyRingChoice() };
  },

  restore(saved) {
    needInitialSweep = Boolean(saved && Number(saved.v) === 1 && saved.on !== true);
    setKeyRingChoice(cleanKeyRingSave(saved));
  },
};
