/**
 * The birthday party (ours, Austin 2026-12-07; rules, words and the room in js/birthday-party.js).
 *
 * - The room: Tiny Speck's staff room shell (the Interrogation room's street, hub 67) dressed for a
 *   party, its own street BDAY_TSID. This feature prints the dedication on the banner
 *   (prepareStreet: the plank sign's words), draws the darkness with its pools of light, the
 *   message card under the banner, the gifts on the table and, in a solo preview, a few guests
 *   dancing, and keeps the way back.
 * - Held like a Party Space (engine.instanceHold 'birthday'): no map routes out, only the door at
 *   the left or the HUD's Leave party, which ask first (you can't come back in). The clock is one
 *   for everyone (online, the server's), with warnings at 5 minutes and 1 minute; at the end
 *   everyone goes back where they came from.
 * - The gifts table: each guest takes each gift once. Solo the item goes into the pack here;
 *   online it is the server's grant through the site's ledger (js/birthday-party-mp.js), never
 *   this page's word.
 *
 * QA (solo): /play/?autostart=1&fresh=1&questoffer=off&qa=birthday&bdayname=Flask
 *   &bdaymsg=<text>, &bdayexpire=<seconds>, &bdayautoplay=gift|leave.
 * Canvas data: bday ('1' inside), bdayName, bdayLeft (ms), bdayTaken (classes, comma list),
 * bdayGuests, bdayLast, bdayWarned.
 */

import { addItem, ensureItem, ITEM_CATALOG, itemIcon } from '../inventory.js?v=a765eb41';
import { autoplayLog } from '../autoplay-log.js?v=55bb4823';
import { textureFromUrl } from '../textures.js?v=ea404052';
import { standOnFeet, anchorBottomCentre } from '../sprite-feet.js?v=f24eba07';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=6b49f88c';
import { formatPartyClock } from '../party-spaces.js?v=71f3d8f0';
import {
  BDAY_ARRIVE_SCREEN,
  BDAY_BANNER,
  BDAY_BOUNDS,
  BDAY_DOOR,
  BDAY_LIGHTS,
  BDAY_PREVIEW_GUESTS,
  BDAY_TABLE,
  BDAY_TABLE_MID,
  BDAY_TEXT,
  BDAY_TSID,
  eventAlive,
  eventRemainingMs,
  eventWarningDue,
  giftSpots,
  isBirthdayTsid,
  mayEnter,
  mayTake,
  normalizeEvent,
  startEvent,
  warningText,
} from '../birthday-party.js?v=9a04a557';

export const BDAY_FEATURE_ID = 'birthday-party';
const HOLD = 'birthday';
const GIFT_CLASS = 'bday_gift';
const DOOR_CLASS = 'bday_door';
const GUEST_CLASS = 'bday_guest';
const DARK_SCALE = 4;
const DARK = 'rgba(5, 3, 8, 0.93)';
/** The fresh start (the street index default), when no way back was kept. */
const FALLBACK = Object.freeze({ tsid: 'GLI2V0UN7RD1T2J', x: null, y: null });

let ev = null; // normalizeEvent shape
let views = [];
let gifts = []; // { c, target, sprite, icon, tick }
let guests = []; // { target, sprite, name, baseY, t }
let door = null;
let hud = null;
let last = '';
let qaStarted = false;
let autoplay = null;
let lastData = 0;
let leaving = false;

const isMp = (engine) => engine?.mode === 'multiplayer';
const here = (engine) => isBirthdayTsid(engine?.streetTsid);
const labelOf = (c) => ITEM_CATALOG[c]?.label || String(c).replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
const screen = (x, y) => ({ x: x - BDAY_BOUNDS.l, y: y - BDAY_BOUNDS.t });

function note(engine, text) {
  last = text;
  engine.setData?.('bdayLast', text);
}

function publish(engine, force = false) {
  const now = Date.now();
  if (!force && now - lastData < 250) return;
  lastData = now;
  engine.setData?.('bday', here(engine) ? '1' : '');
  engine.setData?.('bdayName', ev?.name || '');
  engine.setData?.('bdayLeft', ev ? String(eventRemainingMs(ev, now)) : '');
  engine.setData?.('bdayTaken', ev ? Object.keys(ev.taken || {}).sort().join(',') : '');
  engine.setData?.('bdayGuests', String(guests.length));
  engine.setData?.('bdayWarned', ev ? (ev.warned || []).join(',') : '');
  engine.setData?.('bdayLast', last);
}

/* ------------------------------------------------------------------ */
/* Chrome                                                             */
/* ------------------------------------------------------------------ */

const STYLE = `
.bday-hud { position: absolute; z-index: calc(var(--z-notice) + 4); top: 52px; left: 50%; transform: translateX(-50%);
  display: flex; align-items: center; gap: var(--sp-4); padding: var(--sp-2) var(--sp-3) var(--sp-2) var(--sp-4); border-radius: var(--radius-pill);
  color: var(--c-brown-28); background: color-mix(in srgb, var(--c-cream-97) 95%, transparent);
  box-shadow: 0 4px 16px color-mix(in srgb, var(--c-black) 35%, transparent), inset 0 0 0 2px var(--c-gold-85);
  font-weight: 800; font-size: var(--fs-base); white-space: nowrap; max-width: calc(100% - 32px); }
.bday-hud[hidden] { display: none; }
.bday-hud img { width: 30px; height: auto; }
.bday-hud b { overflow: hidden; text-overflow: ellipsis; }
.bday-hud [data-bday-clock] { font-variant-numeric: tabular-nums; padding: 1px var(--sp-4); border-radius: var(--radius-pill); background: var(--c-brown-28); color: var(--c-gold-92); }
.bday-hud [data-bday-clock].is-late { background: var(--c-red-52b); color: var(--text-inverse); }
.bday-hud button { border: 0; border-radius: var(--radius-pill); padding: var(--sp-2) var(--sp-5); font: inherit; font-size: var(--fs-sm); cursor: pointer;
  color: var(--text-inverse); background: var(--c-violet-54); }
@media (max-width: 520px) { .bday-hud { top: 48px; font-size: var(--fs-sm); } .bday-hud img { width: 24px; } }
`;

function buildHud(engine) {
  if (hud?.bar?.isConnected || typeof document === 'undefined') return;
  if (!document.getElementById('bday-feature-style')) {
    const style = document.createElement('style');
    style.id = 'bday-feature-style';
    style.textContent = STYLE;
    document.head.appendChild(style);
  }
  const host = document.getElementById('hog-haul-hud')?.parentElement || document.body;
  const bar = document.createElement('section');
  bar.id = 'bday-hud';
  bar.className = 'bday-hud';
  bar.hidden = true;
  bar.setAttribute('aria-live', 'polite');
  const img = document.createElement('img');
  img.alt = '';
  img.src = itemIcon('glitchmas_present');
  const name = document.createElement('b');
  name.dataset.bdayName = '';
  const clock = document.createElement('span');
  clock.dataset.bdayClock = '';
  clock.title = 'Time left at the party';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.dataset.bdayLeave = '';
  btn.textContent = BDAY_TEXT.leave;
  btn.title = BDAY_TEXT.leaveTip;
  btn.addEventListener('click', () => askLeave(engine));
  bar.append(img, name, clock, btn);
  host.appendChild(bar);
  hud = { bar, name, clock };
}

function renderHud(engine) {
  if (!hud) return;
  const show = Boolean(ev && here(engine) && eventAlive(ev));
  hud.bar.hidden = !show;
  if (!show) return;
  const left = eventRemainingMs(ev);
  // textContent: the name is a player's, shown as plain text.
  hud.name.textContent = BDAY_TEXT.partyOf(ev.name);
  hud.clock.textContent = `${formatPartyClock(left)} left`;
  hud.clock.classList.toggle('is-late', left <= 5 * 60 * 1000);
}

/* ------------------------------------------------------------------ */
/* The room                                                           */
/* ------------------------------------------------------------------ */

/** Black all round, with soft pools of light (BDAY_LIGHTS) cut out of it. */
function drawDarkness(engine) {
  const { PIXI } = engine;
  if (typeof document === 'undefined' || !engine.fxLayer) return;
  const B = BDAY_BOUNDS;
  const w = Math.ceil((B.r - B.l) / DARK_SCALE);
  const h = Math.ceil((B.b - B.t) / DARK_SCALE);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = DARK;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-out';
  for (const L of BDAY_LIGHTS) {
    const c = screen(L.x, L.y);
    ctx.save();
    ctx.translate(c.x / DARK_SCALE, c.y / DARK_SCALE);
    ctx.scale(1, L.ry / L.rx);
    const r = L.rx / DARK_SCALE;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    const peak = 1 - (L.a || 0);
    g.addColorStop(0, `rgba(0,0,0,${peak})`);
    g.addColorStop(0.45, `rgba(0,0,0,${peak * 0.85})`);
    g.addColorStop(0.8, `rgba(0,0,0,${peak * 0.3})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }
  // A warm tint where the light falls.
  ctx.globalCompositeOperation = 'source-over';
  for (const L of BDAY_LIGHTS.slice(0, 3)) {
    const c = screen(L.x, L.y);
    ctx.save();
    ctx.translate(c.x / DARK_SCALE, c.y / DARK_SCALE);
    ctx.scale(1, L.ry / L.rx);
    const r = L.rx / DARK_SCALE;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, 'rgba(255, 196, 120, 0.10)');
    g.addColorStop(1, 'rgba(255, 196, 120, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }
  const spr = new PIXI.Sprite(PIXI.Texture.from(canvas));
  spr.scale.set(DARK_SCALE);
  spr.eventMode = 'none';
  spr.label = 'bday-darkness';
  spr._ownTexture = true;
  engine.fxLayer.addChildAt(spr, 0);
  views.push(spr);
  const edge = new PIXI.Graphics()
    .rect(-4000, -4000, 8000 + (B.r - B.l), 4000).fill({ color: 0x050308, alpha: 0.96 })
    .rect(-4000, B.b - B.t, 8000 + (B.r - B.l), 4000).fill({ color: 0x050308, alpha: 0.96 })
    .rect(-4000, 0, 4000, B.b - B.t).fill({ color: 0x050308, alpha: 0.96 })
    .rect(B.r - B.l, 0, 4000, B.b - B.t).fill({ color: 0x050308, alpha: 0.96 });
  edge.eventMode = 'none';
  edge.label = 'bday-darkness-edge';
  engine.fxLayer.addChildAt(edge, 1);
  views.push(edge);
}

/** The message under the banner (plain text, a player's words). */
function drawMessage(engine) {
  if (!ev?.message) return;
  const { PIXI } = engine;
  const at = screen(BDAY_BANNER.x, BDAY_BANNER.y + 8);
  const text = new PIXI.Text({
    text: ev.message,
    style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 15, fontWeight: '700', fontStyle: 'italic', fill: 0xf3e2b8, align: 'center', wordWrap: true, wordWrapWidth: 520, stroke: { color: 0x1a0f12, width: 3 } },
  });
  text.resolution = 2;
  text.anchor.set(0.5, 0);
  text.x = at.x;
  text.y = at.y;
  text.zIndex = 5;
  text.eventMode = 'none';
  text.label = 'bday-message';
  engine.entityLayer.addChild(text);
  views.push(text);
}

function spawnDoor(engine) {
  const { PIXI } = engine;
  const D = BDAY_DOOR;
  const at = screen(D.x, D.y);
  const spr = new PIXI.Container();
  spr.x = at.x;
  spr.y = at.y;
  spr._worldHitW = D.w;
  spr._worldHitH = D.h;
  spr.hitArea = new PIXI.Rectangle(-D.w / 2, -D.h, D.w, D.h);
  spr.eventMode = 'static';
  spr.cursor = 'pointer';
  engine.entityLayer.addChild(spr);
  views.push(spr);
  door = engine.register({ classId: DOOR_CLASS, featureId: BDAY_FEATURE_ID, label: BDAY_TEXT.door, subtitle: BDAY_TEXT.doorSub, sprite: spr });
}

function spawnGifts(engine) {
  const { PIXI } = engine;
  const list = ev?.gifts || [];
  const spots = giftSpots(list.length);
  list.forEach((g, i) => {
    const at = screen(spots[i].x, spots[i].y);
    ensureItem(g.c);
    const sprite = new PIXI.Container();
    // A gift you can still take sits in a soft warm glow; a taken one loses it and dims.
    const glow = new PIXI.Graphics().ellipse(0, -16, 34, 26).fill({ color: 0xffd98a, alpha: 0.28 }).ellipse(0, -16, 22, 17).fill({ color: 0xffe9b8, alpha: 0.22 });
    glow.eventMode = 'none';
    const icon = new PIXI.Sprite(textureFromUrl(itemIcon(g.c)));
    standOnFeet(icon);
    icon.scale.set(0.72);
    // Item icons differ in size: none taller than 40 px.
    icon.onRender = () => {
      const h = icon.texture?.orig?.height || icon.texture?.height || 0;
      if (h > 1 && !icon._fitted) {
        icon._fitted = true;
        icon.scale.set(Math.min(0.8, 40 / h));
      }
    };
    sprite.addChild(glow, icon);
    sprite.x = at.x;
    sprite.y = at.y;
    sprite.zIndex = 25;
    sprite.eventMode = 'static';
    sprite.cursor = 'pointer';
    sprite.hitArea = new PIXI.Rectangle(-26, -48, 52, 50);
    engine.entityLayer.addChild(sprite);
    views.push(sprite);
    const target = engine.register({
      classId: GIFT_CLASS,
      featureId: BDAY_FEATURE_ID,
      label: g.n > 1 ? `${g.n} x ${labelOf(g.c)}` : labelOf(g.c),
      subtitle: BDAY_TEXT.giftSub,
      sprite,
      state: { classTsid: g.c },
    });
    gifts.push({ c: g.c, n: g.n, target, sprite, icon, glow, t: i * 0.7 });
  });
  refreshGifts();
}

function refreshGifts() {
  for (const g of gifts) {
    const mine = Boolean(ev?.taken?.[g.c]);
    g.glow.visible = !mine;
    g.icon.alpha = mine ? 0.4 : 1;
    g.target.subtitle = mine ? BDAY_TEXT.takenVerb : BDAY_TEXT.giftSub;
  }
}

function tickGifts(dtMs) {
  for (const g of gifts) {
    if (!g.glow.visible) continue;
    g.t += dtMs / 1000;
    g.glow.alpha = 0.75 + Math.sin(g.t * 2.2) * 0.25;
  }
}

function spawnGuest(engine, name, x, index, honoree = false) {
  const { PIXI } = engine;
  const npc = engine.npcGlitch?.(name, { salt: index + 7, speed: 0.8 + (index % 3) * 0.1 }) || null;
  if (!npc) return;
  const sprite = npc.sprite;
  sprite.crowdScale = npc.scale;
  sprite.scale.set(sprite.crowdScale);
  const at = screen(x, BDAY_TABLE.y);
  sprite.x = at.x;
  sprite.y = at.y + 2;
  sprite.zIndex = 30 + index;
  sprite.eventMode = 'static';
  sprite.cursor = 'pointer';
  npc.setMode(honoree ? 'idle' : 'dance');
  engine.entityLayer.addChild(sprite);
  views.push(sprite);
  const label = new PIXI.Text({ text: honoree ? `${name} (birthday!)` : name, style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 11, fontWeight: '700', fill: honoree ? 0xffe27a : 0xe8dcc8, stroke: { color: 0x1a0f12, width: 3 } } });
  anchorBottomCentre(label, 'text');
  label.zIndex = 60;
  engine.entityLayer.addChild(label);
  views.push(label);
  const target = engine.register({ classId: GUEST_CLASS, featureId: BDAY_FEATURE_ID, label: name, subtitle: honoree ? BDAY_TEXT.honoreeSub : BDAY_TEXT.guestSub, sprite });
  guests.push({ target, sprite, label, baseY: sprite.y, t: index * 1.3, honoree, line: index });
}

const GUEST_LINES = Object.freeze(['Happy birthday!', 'Best party in Ur!', 'Who brought the pie?', 'Hip hip!', 'Many happy returns!', 'Cake o\'clock!']);

function tickGuests(engine, dtMs) {
  for (const g of guests) {
    if (g.sprite.destroyed) continue;
    g.t += dtMs / 1000;
    if (!g.honoree) {
      const hop = Math.max(0, Math.sin(g.t * 4.2)) * (Math.floor(g.t / 2.4) % 3 === 0 ? 12 : 4);
      g.sprite.y = g.baseY - hop;
      const flip = Math.floor(g.t / 0.9) % 2 === 0 ? 1 : -1;
      g.sprite.scale.set((g.sprite.crowdScale || 0.54) * flip, g.sprite.crowdScale || 0.54);
    }
    // Names under the feet, on the rug: over the heads they would cover the gifts on the table.
    g.label.x = g.sprite.x;
    g.label.y = g.baseY + 20;
  }
}

/**
 * The stand-in guests (BDAY_PREVIEW_GUESTS and the honoree) are for the solo QA preview only
 * (&qa=birthday): never online, never in an event the server runs, where the room shows only
 * the real players who are in it.
 */
export function previewGuestsAllowed(engine, event = ev) {
  return !isMp(engine) && Boolean(event) && !event.mp && engine?.param?.('qa') === 'birthday';
}

function spawnPreviewGuests(engine) {
  if (!previewGuestsAllowed(engine)) return;
  const xs = [-150, 10, 230, 390];
  BDAY_PREVIEW_GUESTS.forEach((name, i) => spawnGuest(engine, name, xs[i], i));
  spawnGuest(engine, ev.name, BDAY_TABLE_MID + 20, BDAY_PREVIEW_GUESTS.length, true);
}

function clearViews(engine) {
  for (const t of [door, ...gifts.map((g) => g.target), ...guests.map((g) => g.target)]) if (t) engine?.unregister?.(t);
  door = null;
  gifts = [];
  guests = [];
  for (const v of views) {
    if (v.destroyed) continue;
    v.parent?.removeChild(v);
    v.destroy(v._ownTexture ? { texture: true, textureSource: true } : undefined);
  }
  views = [];
}

/* ------------------------------------------------------------------ */
/* Coming and going                                                    */
/* ------------------------------------------------------------------ */

function keepWayBack(engine) {
  if (here(engine) || !engine.street) return;
  ev.returnTo = { tsid: engine.streetTsid, label: engine.street?.label || '', x: Math.round(engine.player?.x || 0), y: Math.round(engine.player?.y || 0) };
}

/** Into the room (a capture or the QA route): the way back is where you stand now. */
export async function enterBirthday(engine) {
  if (!ev) return false;
  const ok = mayEnter(ev);
  if (!ok.ok) {
    if (ok.text) engine.toast?.(ok.text, 3600);
    return false;
  }
  keepWayBack(engine);
  ev.inside = true;
  engine.instanceHold = HOLD;
  engine.save?.();
  note(engine, 'entering');
  // Online, guests arrive spread along the rug, not stacked on one spot.
  const spread = isMp(engine) ? Math.round(Math.random() * 480) : 0;
  const entered = await engine.enter(BDAY_TSID, { spawnX: BDAY_ARRIVE_SCREEN.x + spread, spawnY: BDAY_ARRIVE_SCREEN.y, bypassFeatureGates: true, teleport: true });
  // R46: a trip that failed said so; nobody is held for a room they never reached.
  if (entered === false) {
    ev.inside = false;
    engine.instanceHold = null;
    engine.save?.();
    note(engine, 'enter-failed');
    return false;
  }
  return true;
}

async function goBack(engine, why) {
  const back = ev?.returnTo || FALLBACK;
  if (ev) ev.inside = false;
  engine.instanceHold = null;
  engine.save?.();
  note(engine, `${why}:${back.tsid}`);
  if (!here(engine)) return;
  const spot = Number.isFinite(back.x) && Number.isFinite(back.y) && back.x !== null ? { spawnX: back.x, spawnY: back.y } : {};
  // R46: if the way back fails (it said so), Hechey Track, the room's fallback; the door still works if that fails too.
  let arrived = await engine.enter(back.tsid, { ...spot, bypassFeatureGates: true, teleport: true });
  if (arrived === false && back.tsid !== FALLBACK.tsid) arrived = await engine.enter(FALLBACK.tsid, { bypassFeatureGates: true, teleport: true });
  if (arrived === false) note(engine, `back-failed:${back.tsid}`);
}

function askLeave(engine) {
  if (!ev || !here(engine)) return;
  engine.prompt?.({
    modal: true,
    kicker: BDAY_TEXT.partyOf(ev.name),
    text: BDAY_TEXT.leaveConfirm,
    choices: [{ label: BDAY_TEXT.leaveYes, value: true }, { label: BDAY_TEXT.leaveNo, value: false }],
    onChoice: (v) => { if (v === true) leaveBirthday(engine); },
  });
}

/** Out (the door or Leave party): back where you came from, and you can't come back in. */
export async function leaveBirthday(engine) {
  if (!ev || leaving) return false;
  leaving = true;
  try {
    ev.left = true;
    online?.left?.(engine);
    engine.pushActivity?.(BDAY_TEXT.left);
    engine.toast?.(BDAY_TEXT.left, 3600);
    await goBack(engine, 'left');
    return true;
  } finally {
    leaving = false;
  }
}

function endEvent(engine) {
  if (!ev) return;
  const inside = here(engine);
  engine.toast?.(BDAY_TEXT.ended, 4200);
  engine.pushActivity?.(BDAY_TEXT.ended);
  const kept = ev;
  if (inside) goBack(engine, 'ended').finally(() => { if (ev === kept) ev = null; engine.save?.(); });
  else ev = null;
  engine.save?.();
  publish(engine, true);
}

function tickClock(engine, now) {
  if (!ev) return;
  if (!eventAlive(ev, now)) {
    // Online the end is the server's (birthday-party-mp); the page's clock only follows it.
    if (!ev.mp) endEvent(engine);
    return;
  }
  if (ev.mp) return;
  const due = eventWarningDue(ev, now);
  if (due) {
    ev.warned = [...new Set([...(ev.warned || []), ...[300, 60].filter((s) => s >= due)])];
    if (here(engine)) {
      engine.toast?.(warningText(due), 4200);
      engine.pushActivity?.(warningText(due));
    }
    note(engine, `warned:${due}`);
    engine.save?.();
  }
}

function takeGift(engine, c) {
  if (!ev) return;
  const ok = mayTake(ev, c);
  const g = gifts.find((x) => x.c === c);
  if (!ok.ok) {
    if (ok.text && g) engine.say?.(g.target, ok.text, 2600);
    return;
  }
  if (ev.mp) {
    // Online: the server grants it through the site's ledger (birthday-party-mp.js); the pack
    // changes when its answer comes.
    if (!online?.take?.(engine, c)) engine.toast?.(BDAY_TEXT.offline, 2600);
    return;
  }
  ev.taken[c] = true;
  addItem(engine.inv, c, ok.row.n);
  giftGot(engine, c, ok.row.n);
}

/** A gift landed (solo now, or online when the server's grant came back). */
function giftGot(engine, c, n) {
  const g = gifts.find((x) => x.c === c);
  engine.playSound?.('ITEM_PICKUP', { volume: 0.5 });
  if (g) engine.floatText?.(g.sprite.x, g.sprite.y - 50, `+${n} ${labelOf(c)}`, 0xfff1a8);
  engine.pushActivity?.(BDAY_TEXT.gotGift(labelOf(c)));
  refreshGifts();
  engine.refreshPack?.();
  engine.save?.();
  note(engine, `gift:${c}`);
  publish(engine, true);
}

/* ------------------------------------------------------------------ */
/* Multiplayer seam (js/birthday-party-mp.js fills it)                 */
/* ------------------------------------------------------------------ */

/** { take(engine, c) -> bool, left(engine) } set by the multiplayer side; null in solo. */
let online = null;
export function setBirthdayOnline(api) {
  online = api;
}
/** The multiplayer side's view of the event: start, change or end it here. */
export function applyBirthdayEvent(engine, next) {
  ev = next ? normalizeEvent(next) : null;
  publish(engine, true);
  return ev;
}
export const birthdayEvent = () => ev;
export { giftGot as birthdayGiftGot, refreshGifts as refreshBirthdayGifts };

/* ------------------------------------------------------------------ */
/* Online (groddle-afternoon-server birthday.go)                       */
/* ------------------------------------------------------------------ */

let mp = null; // { client, unsub, capture }

/** May this page go in now: started, on a street, not in the tutorial, a scene or another instance. */
function canTravel(engine) {
  if (!engine.started || !engine.street || leaving) return false;
  if (engine.query?.('tutorialActive') === true) return false;
  if (engine.inScene?.()) return false;
  if (engine.instanceHold && engine.instanceHold !== HOLD) return false;
  return true;
}

/** bday_event: the event as the server has it for this player (or none). */
function applyServerEvent(engine, msg) {
  const view = msg?.event;
  if (!view || typeof view !== 'object') {
    if (mp) mp.capture = false;
    if (ev) {
      endEvent(engine);
    }
    return;
  }
  const same = ev?.mp?.id === view.id;
  const next = normalizeEvent({
    name: view.name,
    message: view.message,
    gifts: view.gifts,
    // The server's clock: its length (minutes) and what is left.
    startedAt: Date.now() + Math.max(0, Number(view.left_ms) || 0) - (Number(view.minutes) || 10) * 60_000,
    expiresAt: Date.now() + Math.max(0, Number(view.left_ms) || 0),
    warned: view.warned,
    taken: Object.fromEntries((Array.isArray(msg.taken) ? msg.taken : []).map((c) => [String(c), true])),
    left: msg.left === true,
    inside: same ? ev.inside : false,
    returnTo: same ? ev.returnTo : null,
    mp: { id: view.id, street: view.street },
  });
  if (!next) return;
  const before = ev?.taken || {};
  ev = next;
  if (msg.why === 'warning' && msg.text && here(engine)) {
    engine.toast?.(String(msg.text), 4200);
    engine.pushActivity?.(String(msg.text));
    note(engine, `warned:${ev.warned.join(',')}`);
  }
  if (msg.why === 'gift') {
    for (const c of Object.keys(ev.taken)) if (!before[c]) giftGot(engine, c, ev.gifts.find((g) => g.c === c)?.n || 1);
  }
  refreshGifts();
  // Out for good: off the street if still on it.
  if (ev.left && here(engine)) goBack(engine, 'left');
  if (mp) mp.capture = msg.capture === true && !ev.left;
  publish(engine, true);
  engine.save?.();
}

function ensureMp(engine) {
  if (mp || !isMp(engine)) return mp;
  const client = engine.query?.('realtimeClient');
  if (!client?.on) return null;
  mp = { client, unsub: [], capture: false };
  const on = (kind, fn) => mp.unsub.push(client.on(kind, fn));
  on('msg:bday_event', (msg) => applyServerEvent(engine, msg));
  on('msg:bday_gift_refused', (msg) => {
    const g = gifts.find((x) => x.c === msg.c);
    const text = String(msg.text || '');
    if (text && g) engine.say?.(g.target, text, 2600);
    else if (text) engine.toast?.(text, 2600);
    note(engine, `refused:${msg.why}`);
  });
  on('error', ({ code, message }) => {
    if (code !== 'bday_left') return;
    if (ev) ev.left = true;
    engine.toast?.(String(message || BDAY_TEXT.noReentry), 3600);
    if (here(engine)) goBack(engine, 'refused');
  });
  // Each hello (a connect or a reconnect): a page that kept an event asks how it stands, so one
  // that ended while it was away sends the player back.
  const sync = () => { if (ev?.mp) client.send?.('bday_sync', {}); };
  on('hello', sync);
  if (client.me) sync();
  setBirthdayOnline({
    take: (_engine, c) => client.send?.('bday_gift', { c }) !== false,
    left: () => client.send?.('bday_leave', {}),
  });
  return mp;
}

/** A capture waits until this page can travel (the tutorial never; a race or a room when it ends). */
function stepCapture(engine) {
  if (!mp?.capture || !ev || ev.left || !eventAlive(ev)) return;
  if (here(engine)) {
    mp.capture = false;
    return;
  }
  if (!canTravel(engine)) return;
  mp.capture = false;
  enterBirthday(engine);
}

/* ------------------------------------------------------------------ */
/* QA                                                                 */
/* ------------------------------------------------------------------ */

function startQa(engine) {
  if (qaStarted || isMp(engine) || engine.param?.('qa') !== 'birthday' || !engine.started) return;
  qaStarted = true;
  const seconds = Number(engine.param('bdayexpire')) || undefined;
  const made = startEvent({ name: engine.param('bdayname') || 'Flask', message: engine.param('bdaymsg') ?? 'From all of us in Ur: have the loveliest day.', seconds });
  if (!made.ok) {
    note(engine, 'qa-bad-name');
    return;
  }
  ev = made.event;
  const mode = engine.param('bdayautoplay') || '';
  autoplay = mode === 'gift' || mode === 'leave' ? { mode, at: 0, log: autoplayLog(autoplaySteps(mode, ev)) } : null;
  if (mode && !autoplay) engine.setData?.('bdayAutoplay', `none:${mode}`);
  enterBirthday(engine);
}

/**
 * The QA autoplay's steps (js/autoplay-log.js): each gift on the list taken once, then a second
 * try at the first one refused; leave adds the way out and the door refusing the way back in.
 */
export function autoplaySteps(mode, event) {
  const steps = [...(event?.gifts || []).map((g) => `gift:${g.c}`), 'again'];
  return mode === 'leave' ? [...steps, 'leave', 'noreentry'] : steps;
}

function finishAutoplay(engine, word) {
  if (!autoplay) return;
  engine.setData?.('bdayAutoplay', autoplay.log.finish(word));
  autoplay = null;
}

function stepAutoplay(engine, now) {
  if (!autoplay || autoplay.busy || !ev) return;
  if (!here(engine)) return;
  if (!autoplay.at) {
    autoplay.at = now + 1500;
    return;
  }
  if (now < autoplay.at) return;
  const { log } = autoplay;
  const next = gifts.find((g) => !ev.taken[g.c]);
  if (next) {
    engine.player.x = next.sprite.x;
    takeGift(engine, next.c);
    // The state check: the table marks it taken (solo: at once).
    if (!log.step(`gift:${next.c}`, ev.taken[next.c] === true)) return finishAutoplay(engine, `stuck:gift:${next.c}`);
    autoplay.at = now + 500;
    return;
  }
  if (!autoplay.retried && gifts[0]) {
    autoplay.retried = true;
    const count = engine.inv ? JSON.stringify(engine.inv) : '';
    takeGift(engine, gifts[0].c);
    // Refused: the table still says taken and the pack did not change.
    log.step('again', mayTake(ev, gifts[0].c).why === 'taken' && (engine.inv ? JSON.stringify(engine.inv) : '') === count);
    autoplay.at = now + 800;
    return;
  }
  if (autoplay.mode === 'gift') return finishAutoplay(engine, 'gifts');
  autoplay.busy = true;
  leaveBirthday(engine).then(() => {
    log.step('leave', Boolean(ev?.left) && !here(engine));
    setTimeout(() => enterBirthday(engine).then((ok) => {
      note(engine, ok ? 'reentered' : 'refused');
      log.step('noreentry', !ok && !here(engine));
      finishAutoplay(engine, 'left');
    }), 1500);
  });
}

/* ------------------------------------------------------------------ */
/* Feature                                                            */
/* ------------------------------------------------------------------ */

export const birthdayPartyFeature = {
  id: BDAY_FEATURE_ID,

  save() {
    return ev ? { event: ev } : {};
  },

  restore(slice) {
    ev = normalizeEvent(slice?.event);
  },

  /** A reload in the room: stay while the event lives and you haven't left, else go back. */
  reloadLocation(saved) {
    if (!isBirthdayTsid(saved?.tsid)) return null;
    if (ev && eventAlive(ev) && ev.inside && !ev.left) return null;
    const back = ev?.returnTo || FALLBACK;
    return { tsid: back.tsid, x: back.x, y: back.y };
  },

  ecologyOverride(street) {
    if (!isBirthdayTsid(street?.tsid)) return null;
    return { label: 'Birthday Party', sourceTsid: 'LIFLFPPBUUT11SP', counts: {}, interior: true, interiorWhy: 'a closed room indoors (the staff room)', quoins: 0, spawners: 0, apples: 0, musicblocks: 0, companions: false, reconstructed: true };
  },

  prepareStreet(street) {
    if (!isBirthdayTsid(street?.tsid)) return;
    street.hubName = '';
    const banner = street.layers?.find((l) => l.name === 'middleground')?.decos?.find((d) => d.id === BDAY_BANNER.id);
    // The name is plain text (cleanName dropped markup characters); the size is ours.
    if (banner) banner.signText = ev ? `<font size="30">${BDAY_TEXT.title(ev.name)}</font>` : '';
  },

  onStreetEnter(street, engine) {
    buildHud(engine);
    if (isBirthdayTsid(street?.tsid)) {
      if (!ev || !eventAlive(ev) || ev.left) {
        // No party for you here: back where you were.
        engine.instanceHold = null;
        setTimeout(() => goBack(engine, 'not-invited'), 300);
        return;
      }
      ev.inside = true;
      engine.instanceHold = HOLD;
      drawDarkness(engine);
      drawMessage(engine);
      spawnDoor(engine);
      spawnGifts(engine);
      spawnPreviewGuests(engine);
      engine.playSound?.('LONELINESS_FIREWORKS', { volume: 0.4 });
      engine.pushActivity?.(BDAY_TEXT.arrived(ev.name));
      engine.toast?.(BDAY_TEXT.arrived(ev.name), 3600);
      note(engine, 'inside');
    } else {
      if (engine.instanceHold === HOLD) engine.instanceHold = null;
      if (ev) ev.inside = false;
    }
    publish(engine, true);
  },

  onStreetClear(engine) {
    clearViews(engine);
  },

  travelGate(tsid, engine, meta = {}) {
    if (tsid === engine.streetTsid) return null;
    if (isBirthdayTsid(tsid)) {
      if (meta.bypassFeatureGates) return null;
      const ok = ev ? mayEnter(ev) : { ok: false };
      return ok.ok ? null : { ok: false, msg: ok.text || 'That party is private.' };
    }
    if (here(engine) && ev && eventAlive(ev) && ev.inside && !leaving) {
      return { ok: false, msg: 'The party has no map routes. Take the door or use Leave party.' };
    }
    return null;
  },

  onTick(dtMs, now, engine) {
    if (isMp(engine) && engine.started) {
      ensureMp(engine);
      stepCapture(engine);
    }
    startQa(engine);
    tickClock(engine, now);
    if (here(engine)) {
      tickGuests(engine, dtMs);
      tickGifts(dtMs);
    }
    stepAutoplay(engine, now);
    renderHud(engine);
    publish(engine);
  },

  verbsFor(target, engine) {
    switch (target?.classId) {
      case GIFT_CLASS: {
        const c = target.state?.classTsid;
        const ok = ev ? mayTake(ev, c) : { ok: false };
        if (ok.why === 'taken') return [{ id: 'take', label: BDAY_TEXT.takenVerb, enabled: false, reason: ok.text, tooltip: ok.text, durationMs: 0 }];
        return [{ id: 'take', label: BDAY_TEXT.take, primary: true, enabled: ok.ok, reason: ok.ok ? '' : ok.text || 'The party is over.', tooltip: BDAY_TEXT.takeTip, durationMs: 0 }];
      }
      case DOOR_CLASS:
        return [{ id: 'leave', label: BDAY_TEXT.leave, sort: 50, enabled: true, tooltip: BDAY_TEXT.leaveTip, durationMs: 0 }];
      case GUEST_CLASS:
        return [{ id: 'talk_to', label: 'Talk to', enabled: true, tooltip: 'Say hello' }];
      default:
        return null;
    }
  },

  runVerb(target, verbId, engine) {
    switch (target?.classId) {
      case GIFT_CLASS:
        if (verbId === 'take') takeGift(engine, target.state?.classTsid);
        return true;
      case DOOR_CLASS:
        if (verbId === 'leave') askLeave(engine);
        return true;
      case GUEST_CLASS: {
        const g = guests.find((x) => x.target === target);
        if (g) {
          g.line += 1;
          engine.say?.(target, g.honoree ? 'Thank you all for coming!' : GUEST_LINES[g.line % GUEST_LINES.length], 3000);
        }
        return true;
      }
      default:
        return false;
    }
  },

  /** G888: the door is the way out (features/dead-ends-feature.js). */
  deadEndRun(engine) {
    return here(engine) ? 'birthday' : null;
  },

  noStartingQuests(engine) {
    return here(engine) ? true : null;
  },

  /** realtime-feature sharedStreet: online, the event's instance (PARTY_<id>). */
  realtimeStreet(engine) {
    return here(engine) && ev?.mp?.street ? ev.mp.street : null;
  },

  labelFor(tsid) {
    if (isBirthdayTsid(tsid) || (ev?.mp?.street && tsid === ev.mp.street)) return { street: ev ? BDAY_TEXT.partyOf(ev.name) : 'Birthday Party', hub: '', hubId: '67' };
    return null;
  },

  /** QA / tests. */
  _state() {
    return { ev, gifts: gifts.length, guests: guests.length, last, capture: Boolean(mp?.capture) };
  },
};
