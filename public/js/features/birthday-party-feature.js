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
 *   online it is the server's grant through the site's ledger (the multiplayer half below), never
 *   this page's word.
 * - The cake (lane bdayfun): Tiny Speck's whole chocolate cake in the middle of the table, cut from
 *   the right in BDAY_CAKE.stages stages as slices go. Everyone has one slice, once (a Pumpkin Pie in
 *   the pack): solo here, online the server's grant. In the solo preview the stand-in guests have
 *   theirs too, one by one, so the cake is seen going.
 * - The House Radio (lane bdayfun): drawn and run by features/vine-radio-feature.js in its 'party'
 *   mode from this feature's partyRadio answer; any guest switches it (partyRadioSet), the birthday
 *   Glitch and administrators lock it (partyRadioLock). Online the server keeps it for the room.
 * - Snaps (lane bdayfun): Camera Mode works here (cameraHoldAllowed), and a Snap is named for the
 *   party (snapPlaceHere: the site names it from the event it runs).
 *
 * QA (solo): /play/?autostart=1&fresh=1&questoffer=off&qa=birthday&bdayname=Flask
 *   &bdaymsg=<text>, &bdayexpire=<seconds>, &bdayautoplay=gift|leave|cake, &bdaycake=<slices gone>,
 *   &bdayradio=<pick>, &bdaylocked=1, &bdayhonoree=1.
 * Canvas data: bday ('1' inside), bdayName, bdayLeft (ms), bdayTaken (classes, comma list),
 * bdayGuests, bdayLast, bdayWarned; bdayCake ('<left>/<slices>:<stage>', '+mine' after your slice),
 * bdayRadio ('on|off:<pick>', '+locked').
 */

import { itemName } from '../item-names.js?v=02574403';
import { addItem, countItem, ensureItem, ITEM_CATALOG, itemIcon } from '../inventory.js?v=f2b875a0';
import { autoplayLog } from '../autoplay-log.js?v=55bb4823';
import { textureFromUrl } from '../textures.js?v=0978f164';
import { standOnFeet, anchorBottomCentre } from '../sprite-feet.js?v=1bf536ce';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { formatPartyClock } from '../party-spaces.js?v=0973232f';
import { getAmbientMusicConfig } from '../ambient-music.js?v=7b78d503';
import { radioPlaylist } from '../vine-radio.js?v=73986513';
import {
  BDAY_ARRIVE_SCREEN,
  BDAY_BANNER,
  BDAY_BOUNDS,
  BDAY_CAKE,
  BDAY_CAKE_ART,
  BDAY_CAKE_SPOT,
  BDAY_RADIO_SPOT,
  BDAY_SLICE_ART,
  BDAY_DOOR,
  BDAY_LIGHTS,
  BDAY_PREVIEW_GUESTS,
  BDAY_TABLE,
  BDAY_TABLE_MID,
  BDAY_TEXT,
  BDAY_TSID,
  cakeStage,
  eventAlive,
  eventRemainingMs,
  eventWarningDue,
  giftSpots,
  isBirthdayTsid,
  isHonoree,
  mayEnter,
  mayTake,
  mayTakeSlice,
  mayTune,
  normalizeEvent,
  normalizeRadio,
  partyPick,
  radioSeekSec,
  startEvent,
  warningText,
} from '../birthday-party.js?v=2505079e';

export const BDAY_FEATURE_ID = 'birthday-party';
const HOLD = 'birthday';
const GIFT_CLASS = 'bday_gift';
const DOOR_CLASS = 'bday_door';
const GUEST_CLASS = 'bday_guest';
const CAKE_CLASS = 'bday_cake';
/** Solo preview: a stand-in guest has their slice this often. */
const PREVIEW_SLICE_MS = 4500;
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
let cake = null; // { sprite, art, mask, target, stage }
let slices = []; // a slice on its way: { sprite, born, x0, y0 }
/** The radio's word as it came (this page's clock), for the point to start from; my last change. */
let radioRecvAt = 0;
let radioTunedAt = 0;
let previewSliceAt = 0;

const isMp = (engine) => engine?.mode === 'multiplayer';
const here = (engine) => isBirthdayTsid(engine?.streetTsid);
const labelOf = (c) => itemName(c);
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
  const c = ev?.cake;
  engine.setData?.('bdayCake', c ? `${c.left}/${c.slices}:${cakeStage(c.left, c.slices)}${c.mine ? '+mine' : ''}` : '');
  const r = ev?.radio;
  engine.setData?.('bdayRadio', r ? `${r.on ? 'on' : 'off'}:${r.pick}${r.locked ? '+locked' : ''}` : '');
}

/* ------------------------------------------------------------------ */
/* Chrome                                                             */
/* ------------------------------------------------------------------ */

const STYLE = `
.bday-hud { position: absolute; z-index: var(--z-hud); top: 52px; left: 50%; transform: translateX(-50%);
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


/* ------------------------------------------------------------------ */
/* The cake                                                           */
/* ------------------------------------------------------------------ */

/**
 * The whole cake on the table, cut from the right as slices go: a mask over its art shows the
 * stage's share of its width (the cut face is the art's own layers). Gone at stage 0.
 */
function spawnCake(engine) {
  const { PIXI } = engine;
  const A = BDAY_CAKE_ART;
  const at = screen(BDAY_CAKE_SPOT.x, BDAY_CAKE_SPOT.y);
  const box = new PIXI.Container();
  box.x = at.x;
  box.y = at.y;
  box.zIndex = 22;
  const art = new PIXI.Sprite(textureFromUrl(A.url));
  // The cake stands on its measured feet (js/sprite-feet.js), as every other piece of art does.
  standOnFeet(art, A.url);
  art.width = A.w;
  art.height = A.h;
  const mask = new PIXI.Graphics();
  box.addChild(art, mask);
  art.mask = mask;
  box.eventMode = 'static';
  box.cursor = 'pointer';
  box.hitArea = new PIXI.Rectangle(-A.w / 2, -A.h - 6, A.w, A.h + 8);
  box._worldHitW = A.w;
  box._worldHitH = A.h;
  engine.entityLayer.addChild(box);
  views.push(box);
  const target = engine.register({ classId: CAKE_CLASS, featureId: BDAY_FEATURE_ID, label: BDAY_TEXT.cake, subtitle: '', sprite: box, chooserIcon: BDAY_SLICE_ART.url });
  cake = { box, art, mask, target, stage: -1 };
  refreshCake();
}

function refreshCake() {
  if (!cake || cake.box.destroyed) return;
  const c = ev?.cake || { slices: BDAY_CAKE.min, left: BDAY_CAKE.min, mine: false };
  const stage = cakeStage(c.left, c.slices);
  const A = BDAY_CAKE_ART;
  if (stage !== cake.stage) {
    cake.stage = stage;
    const w = Math.round((A.w * stage) / BDAY_CAKE.stages);
    cake.mask.clear();
    if (w > 0) cake.mask.rect(-A.w / 2, -A.h - 2, w, A.h + 4).fill({ color: 0xffffff });
    cake.art.visible = w > 0;
    cake.box.hitArea = new cake.box.hitArea.constructor(-A.w / 2, -A.h - 6, Math.max(40, w), A.h + 8);
  }
  cake.target.subtitle = c.mine ? BDAY_TEXT.cakeHadSub : BDAY_TEXT.cakeSub(c.left, c.slices);
}

/** A slice lifts off the cake's cut edge and floats to whoever had it (the street set's plated slice). */
function launchSlice(engine, toX, toY) {
  if (!cake || cake.box.destroyed) return;
  const { PIXI } = engine;
  const c = ev?.cake;
  const A = BDAY_CAKE_ART;
  const edge = cake.box.x - A.w / 2 + Math.round((A.w * cakeStage((c?.left || 0) + 1, c?.slices || BDAY_CAKE.min)) / BDAY_CAKE.stages);
  const spr = new PIXI.Sprite(textureFromUrl(BDAY_SLICE_ART.url));
  standOnFeet(spr, BDAY_SLICE_ART.url);
  spr.width = BDAY_SLICE_ART.w;
  spr.height = BDAY_SLICE_ART.h;
  spr.zIndex = 70;
  spr.eventMode = 'none';
  engine.entityLayer.addChild(spr);
  views.push(spr);
  slices.push({ sprite: spr, born: Date.now(), x0: edge - 10, y0: cake.box.y, x1: toX, y1: toY - 70 });
}

function tickSlices() {
  const t = Date.now();
  slices = slices.filter((s) => {
    if (s.sprite.destroyed) return false;
    const k = Math.min(1, (t - s.born) / 1400);
    const e = 1 - (1 - k) * (1 - k);
    s.sprite.x = s.x0 + (s.x1 - s.x0) * e;
    s.sprite.y = s.y0 + (s.y1 - s.y0) * e - Math.sin(k * Math.PI) * 60;
    s.sprite.alpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
    if (k < 1) return true;
    s.sprite.visible = false;
    return false;
  });
}

function takeSlice(engine) {
  if (!ev) return;
  const ok = mayTakeSlice(ev);
  if (!ok.ok) {
    if (ok.text && cake) engine.say?.(cake.target, ok.text, 2600);
    return;
  }
  if (ev.mp) {
    // Online: the server cuts it and the site's ledger gives it (the pack changes when that comes).
    if (!online?.slice?.(engine)) engine.toast?.(BDAY_TEXT.offline, 2600);
    return;
  }
  ev.cake = { ...ev.cake, left: Math.max(0, ev.cake.left - 1), mine: true };
  addItem(engine.inv, BDAY_CAKE.c, 1);
  sliceGot(engine);
}

/** Your slice landed (solo now, or online when the server's grant came back). */
function sliceGot(engine) {
  launchSlice(engine, engine.player?.x ?? 0, engine.player?.y ?? 0);
  engine.playSound?.('ITEM_PICKUP', { volume: 0.5 });
  if (cake) engine.floatText?.(cake.box.x, cake.box.y - 80, `+1 ${labelOf(BDAY_CAKE.c)}`, 0xfff1a8);
  engine.pushActivity?.(BDAY_TEXT.gotSlice(ev?.name || ''));
  refreshCake();
  engine.refreshPack?.();
  engine.save?.();
  note(engine, 'slice');
  publish(engine, true);
}

/** Solo preview: the stand-in guests have their slices one by one, so the cake is seen going. */
function tickPreviewSlices(engine, now) {
  if (!previewGuestsAllowed(engine) || !ev?.cake || !guests.length) return;
  if (!previewSliceAt) previewSliceAt = now + PREVIEW_SLICE_MS;
  if (now < previewSliceAt) return;
  previewSliceAt = now + PREVIEW_SLICE_MS;
  const hungry = guests.filter((g) => !g.sliced && !g.sprite.destroyed);
  if (!hungry.length || ev.cake.left <= (ev.cake.mine ? 0 : 1)) return;
  const g = hungry[0];
  g.sliced = true;
  ev.cake = { ...ev.cake, left: ev.cake.left - 1 };
  launchSlice(engine, g.sprite.x, g.baseY);
  engine.say?.(g.target, g.honoree ? 'My cake! Thank you!' : 'Mmm, cake!', 2200);
  refreshCake();
  publish(engine, true);
}

/* ------------------------------------------------------------------ */
/* The House Radio (drawn and run by features/vine-radio-feature.js)   */
/* ------------------------------------------------------------------ */

/** Am I one who keeps the radio: the birthday Glitch, or (online) an administrator. */
function radioKeeper(engine) {
  if (!ev) return false;
  if (ev.mp) return ev.mayLock === true;
  return engine.param?.('bdayhonoree') === '1' || isHonoree(ev, engine.pc?.name || engine.player?.name || '');
}

function radioLabelOf(pick) {
  return radioPlaylist(pick, { config: getAmbientMusicConfig() })?.label || 'music';
}

/** Change the radio: { on, pick? }. Solo here; online the server's word (it answers the room). */
function setPartyRadio(engine, next) {
  if (!ev || !here(engine)) return false;
  const keeper = radioKeeper(engine);
  const ok = mayTune(ev.radio, { keeper, lastAt: radioTunedAt });
  if (!ok.ok) {
    engine.toast?.(ok.text, 2600);
    note(engine, `radio-refused:${ok.why}`);
    return false;
  }
  const pick = next?.pick ? partyPick(next.pick) : '';
  if (next?.on && !pick && !ev.radio.pick) return false;
  radioTunedAt = Date.now();
  if (ev.mp) {
    if (!online?.radio?.(engine, next?.on ? { on: true, ...(pick ? { pick } : {}) } : { on: false })) {
      engine.toast?.(BDAY_TEXT.offline, 2600);
      return false;
    }
    note(engine, `radio-asked:${next?.on ? pick || 'on' : 'off'}`);
    return true;
  }
  const at = Date.now();
  applyRadio(engine, { ...ev.radio, on: Boolean(next?.on), pick: pick || ev.radio.pick, by: 'You', at, now: at, locked_by: ev.radio.lockedBy });
  return true;
}

function lockPartyRadio(engine, locked) {
  if (!ev || !here(engine) || !radioKeeper(engine)) return false;
  if (ev.mp) return Boolean(online?.radioLock?.(engine, Boolean(locked)));
  const at = Date.now();
  applyRadio(engine, { ...ev.radio, locked: Boolean(locked), locked_by: locked ? 'You' : '', at: ev.radio.at, now: at });
  return true;
}

const sameRadio = (a, b) => a.on === b.on && a.pick === b.pick && a.at === b.at && a.locked === b.locked && a.lockedBy === b.lockedBy;

/** The radio's state as it came (the server's for the room, or this page's solo): play it now. */
function applyRadio(engine, seed, { quiet = false } = {}) {
  if (!ev) return;
  const before = ev.radio;
  ev.radio = normalizeRadio(seed);
  radioRecvAt = Date.now();
  const r = ev.radio;
  if (!quiet && here(engine)) {
    const who = r.by || 'Someone';
    if (r.locked !== before.locked) engine.pushActivity?.(r.locked ? BDAY_TEXT.radioLocked(r.lockedBy || who) : BDAY_TEXT.radioUnlocked(who));
    else if (r.on && (r.pick !== before.pick || !before.on || r.at !== before.at)) engine.pushActivity?.(BDAY_TEXT.radioPlaying(who, radioLabelOf(r.pick)));
    else if (!r.on && before.on) engine.pushActivity?.(BDAY_TEXT.radioStopped(who));
  }
  engine.query?.('vineRadioSync', engine);
  note(engine, `radio:${r.on ? 'on' : 'off'}:${r.pick}${r.locked ? ':locked' : ''}`);
  publish(engine, true);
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
  for (const t of [door, cake?.target, ...gifts.map((g) => g.target), ...guests.map((g) => g.target)]) if (t) engine?.unregister?.(t);
  door = null;
  cake = null;
  slices = [];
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

/** { take(engine, c), slice(engine), radio(engine, next), radioLock(engine, locked) -> bool, left(engine) } set by the multiplayer side; null in solo. */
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
    cake: { ...(view.cake || {}), mine: msg.slice === true },
    radio: view.radio,
    mayLock: msg.may_lock === true,
    left: msg.left === true,
    inside: same ? ev.inside : false,
    returnTo: same ? ev.returnTo : null,
    mp: { id: view.id, street: view.street },
  });
  if (!next) return;
  const before = ev?.taken || {};
  const hadSlice = Boolean(ev?.cake?.mine);
  const leftBefore = ev?.cake ? ev.cake.left : null;
  const radioBefore = ev?.radio || null;
  const radioNow = next.radio;
  ev = next;
  // The radio keeps the clock of the word that last changed it (radioRecvAt); a view that changes it
  // plays it from the server's point.
  ev.radio = radioBefore || normalizeRadio();
  if (!radioBefore || !sameRadio(radioBefore, radioNow)) applyRadio(engine, view.radio || {}, { quiet: !radioBefore });
  if (msg.why === 'warning' && msg.text && here(engine)) {
    engine.toast?.(String(msg.text), 4200);
    engine.pushActivity?.(String(msg.text));
    note(engine, `warned:${ev.warned.join(',')}`);
  }
  if (msg.why === 'gift') {
    for (const c of Object.keys(ev.taken)) if (!before[c]) giftGot(engine, c, ev.gifts.find((g) => g.c === c)?.n || 1);
  }
  if (ev.cake.mine && !hadSlice && same) sliceGot(engine);
  else if (msg.why === 'cake' && here(engine) && cake && leftBefore !== null && ev.cake.left < leftBefore) {
    // Someone else's slice: it lifts off the cake and goes down among the guests.
    launchSlice(engine, cake.box.x + 220 * (Math.random() - 0.5), cake.box.y + 150);
  }
  refreshGifts();
  refreshCake();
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
  on('msg:bday_cake_refused', (msg) => {
    const text = String(msg.text || '');
    if (text && cake) engine.say?.(cake.target, text, 2600);
    else if (text) engine.toast?.(text, 2600);
    note(engine, `cake-refused:${msg.why}`);
  });
  on('msg:bday_radio', (msg) => {
    if (!ev?.mp || !msg?.radio) return;
    applyRadio(engine, msg.radio);
  });
  on('msg:bday_radio_refused', (msg) => {
    const text = String(msg.text || '');
    if (text) engine.toast?.(text, 2600);
    // A refused change does not count against the wait.
    if (msg.why !== 'slow') radioTunedAt = 0;
    note(engine, `radio-refused:${msg.why}`);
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
    slice: () => client.send?.('bday_cake', {}) !== false,
    radio: (_engine, next) => client.send?.('bday_radio', next) !== false,
    radioLock: (_engine, locked) => client.send?.('bday_radio_lock', { locked }) !== false,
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
  const gone = Math.max(0, Math.min(ev.cake.slices, Math.floor(Number(engine.param('bdaycake')) || 0)));
  if (gone) ev.cake = { ...ev.cake, left: ev.cake.slices - gone };
  const pick = partyPick(engine.param('bdayradio'));
  if (pick) ev.radio = normalizeRadio({ on: true, pick, by: 'Amp', at: Date.now(), now: Date.now() });
  if (engine.param('bdaylocked') === '1') ev.radio = { ...ev.radio, locked: true, lockedBy: ev.name };
  radioRecvAt = Date.now();
  const mode = engine.param('bdayautoplay') || '';
  autoplay = mode === 'gift' || mode === 'leave' || mode === 'cake' ? { mode, at: 0, log: autoplayLog(autoplaySteps(mode, ev)) } : null;
  if (mode && !autoplay) engine.setData?.('bdayAutoplay', `none:${mode}`);
  enterBirthday(engine);
}

/**
 * The QA autoplay's steps (js/autoplay-log.js): each gift on the list taken once, then a second
 * try at the first one refused; leave adds the way out and the door refusing the way back in.
 */
export function autoplaySteps(mode, event) {
  // cake: your slice, a second refused, then the radio on, changed too soon (refused), and stopped.
  if (mode === 'cake') return ['slice', 'slice-again', 'radio-on', 'radio-slow', 'radio-off'];
  const steps = [...(event?.gifts || []).map((g) => `gift:${g.c}`), 'again'];
  return mode === 'leave' ? [...steps, 'leave', 'noreentry'] : steps;
}

/** The cake autoplay: a slice, the refused second, and the radio's wait between changes. */
function stepCakeAutoplay(engine, now) {
  const { log } = autoplay;
  const step = autoplay.step || 0;
  autoplay.at = now + 900;
  if (step === 0) {
    if (cake) engine.player.x = cake.box.x;
    const left = ev.cake.left;
    takeSlice(engine);
    autoplay.step = 1;
    if (!log.step('slice', ev.cake.mine === true && ev.cake.left === left - 1 && countOf(engine, BDAY_CAKE.c) >= 1)) return finishAutoplay(engine, 'stuck:slice');
  } else if (step === 1) {
    const left = ev.cake.left;
    const count = countOf(engine, BDAY_CAKE.c);
    takeSlice(engine);
    autoplay.step = 2;
    log.step('slice-again', mayTakeSlice(ev).why === 'taken' && ev.cake.left === left && countOf(engine, BDAY_CAKE.c) === count);
  } else if (step === 2) {
    radioTunedAt = 0;
    setPartyRadio(engine, { on: true, pick: `track:${firstTrack()}` });
    autoplay.step = 3;
    log.step('radio-on', ev.radio.on === true && Boolean(ev.radio.pick));
  } else if (step === 3) {
    const pick = ev.radio.pick;
    const okay = setPartyRadio(engine, { on: false });
    autoplay.step = 4;
    log.step('radio-slow', okay === false && ev.radio.on === true && ev.radio.pick === pick);
  } else {
    radioTunedAt = 0;
    setPartyRadio(engine, { on: false });
    log.step('radio-off', ev.radio.on === false);
    finishAutoplay(engine, 'cake');
  }
}

const countOf = (engine, c) => (engine.inv ? countItem(engine.inv, c) : 0);
/** The first downloads-page track's id (vine-radio.js radioThemeTracks: the file's name without .mp3). */
const firstTrack = () => String(getAmbientMusicConfig()?.downloads?.[0]?.file || 'X.mp3').replace(/\.mp3$/i, '');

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
  if (autoplay.mode === 'cake') return stepCakeAutoplay(engine, now);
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
    const saved = normalizeEvent(slice?.event);
    // Online the save can load after the server's word on connect: the server's event stands (its
    // gifts, cake, radio and clock), and only this page's own notes come from the save.
    if (ev?.mp && saved?.mp?.id === ev.mp.id) {
      ev = { ...ev, inside: ev.inside || saved.inside, returnTo: ev.returnTo || saved.returnTo, warned: [...new Set([...(ev.warned || []), ...(saved.warned || [])])] };
      return;
    }
    if (ev?.mp) return;
    ev = saved;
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
      spawnCake(engine);
      spawnPreviewGuests(engine);
      previewSliceAt = 0;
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

  /**
   * Lane homehold (2026-12-12): a scene took the street's place (Teleport home, the house, a hall
   * room): out of the room, as on any other street, though no onStreetEnter runs there. Its hold
   * came home before, and home read as an instance (a gloomy place for the home's animals).
   */
  onSceneEnter(engine) {
    if (engine.instanceHold === HOLD) engine.instanceHold = null;
    if (ev) ev.inside = false;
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
      tickPreviewSlices(engine, now);
      tickSlices();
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
      case CAKE_CLASS: {
        const ok = ev ? mayTakeSlice(ev) : { ok: false };
        if (ok.why === 'taken') return [{ id: 'slice', label: BDAY_TEXT.cakeHadSub, enabled: false, reason: ok.text, tooltip: ok.text, durationMs: 0 }];
        return [{ id: 'slice', label: BDAY_TEXT.slice, primary: true, enabled: ok.ok, reason: ok.ok ? '' : ok.text || 'The party is over.', tooltip: BDAY_TEXT.sliceTip, durationMs: 0 }];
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
      case CAKE_CLASS:
        if (verbId === 'slice') takeSlice(engine);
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

  /**
   * features/vine-radio-feature.js: the House Radio standing in the party room ({ mode: 'party', state,
   * x, y, radio, keeper, may, seek }), else null.
   */
  partyRadio(engine, street) {
    const tsid = street?.tsid ?? engine?.streetTsid;
    if (!isBirthdayTsid(tsid) || !ev || !eventAlive(ev) || ev.left) return null;
    const r = ev.radio;
    const keeper = radioKeeper(engine);
    return {
      mode: 'party',
      state: { on: r.on, pick: r.pick, blocks: [] },
      x: BDAY_RADIO_SPOT.x - BDAY_BOUNDS.l,
      y: BDAY_RADIO_SPOT.y - BDAY_BOUNDS.t,
      scale: BDAY_RADIO_SPOT.scale,
      radio: r,
      keeper,
      may: !r.locked || keeper,
      seek: radioSeekSec(r, radioRecvAt),
      name: ev.name,
    };
  },

  /** vine-radio-feature, party mode: { on, pick? } from a guest's menu or Choose music. */
  partyRadioSet(next, engine) {
    return setPartyRadio(engine, next) ? true : null;
  },

  /** vine-radio-feature, party mode: the birthday Glitch's (or an administrator's) lock. */
  partyRadioLock(locked, engine) {
    return lockPartyRadio(engine, locked) ? true : null;
  },

  /** camera-mode-feature: the party's hold does not keep Camera Mode out (Austin 2026-12-07: snaps at the party). */
  cameraHoldAllowed(engine) {
    return here(engine) && engine?.instanceHold === HOLD && ev && eventAlive(ev) ? true : null;
  },

  /**
   * snaps-feature: a Snap taken here is named for the party ({ place: 'birthday', label }): the site
   * names it from the event it runs (Snaps::place), the label is this page's for a solo download.
   */
  snapPlaceHere(engine) {
    return here(engine) && ev ? { place: 'birthday', label: BDAY_TEXT.partyOf(ev.name) } : null;
  },

  labelFor(tsid) {
    if (isBirthdayTsid(tsid) || (ev?.mp?.street && tsid === ev.mp.street)) return { street: ev ? BDAY_TEXT.partyOf(ev.name) : 'Birthday Party', hub: '', hubId: '67' };
    return null;
  },

  /** QA / tests. */
  _state() {
    return { ev, gifts: gifts.length, guests: guests.length, last, capture: Boolean(mp?.capture), cakeStage: cake ? cake.stage : null, radioTunedAt };
  },
};
