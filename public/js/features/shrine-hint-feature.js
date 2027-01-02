/**
 * Shrine hint (npc_shrine_base onPlayerCollision): until the Giant devotion
 * quest (donate_to_all_shrines) has been offered, walking past three
 * different shrines brings the voice of the Giants once:
 * "Lo, a shrine to <Giant>//Try donating something." (announce_vog_fade;
 * '//' separates the faded pages). The shrine's hitbox is 400x400, the same
 * size as its emblem hitbox (js/shrines.js inEmblemHitbox).
 *
 * QA: ?autostart=1&fresh=1&resetgame=1&shrinedemo=1&shrinehint=2 counts two
 * other shrines as passed, so the street's own shrine is the third.
 *
 * "I love you <Giant>" (G94, rules in js/giant-love.js): said in the Local
 * chat box within 200 px of that Giant's shrine (the closest shrine there),
 * the Giant's screen opens: the Giant's cut-out painting with a soft glow
 * (#759), "<Giant> says..." / "I love you too, <your name>" ("friend" solo),
 * on the Giant's colour, with GONG_GIANTS as the fade-in ends. Click
 * anywhere, Enter or Escape once the line is up closes it (GiantView.as 128
 * listens for a click anywhere, BaseScreenView.as 224-226 for Escape and
 * Enter; Space is not one of them, G364). While it is up it has the keyboard,
 * as the award screens do (screen-fx.js screenInput). It waits in the game's
 * screen queue like the client's GIANT_SCREEN (NCMsgHandler.as 1025-1031:
 * engine.queueScreen, G364). The chat line itself still shows, as in the
 * source. No favor, no daily cap.
 * QA: ?autostart=1&fresh=1&resetgame=1&questoffer=off&shrinedemo=1
 *   &giantloveautoplay=1 types "I love you <this shrine's Giant>" into the
 *   chat box and sends it 2.5 s in (&giantlovesay=<line> sends that line
 *   instead). Canvas: giantLove (screen:<giant> | no-shrine:<giant> |
 *   wrong-shrine:<giant>), giantLoveScreen (open | ready | closed),
 *   giantLoveLine, giantLoveSound, giantLoveArt, giantLoveLayout.
 * - I928 (ours): an administrator speaks as a Giant to everyone online (the server's giant_says): the same
 *   screen, once what the player is doing is over. Canvas: giantSays (waiting:<why> | showing | '').
 * - I1663: a Giant introduces itself after your first gift to it, until Respect for the Beginnings is done
 *   (include/shrines.js 593-625; the words: giant-love.js giantMeetsScreen). Classic: this screen with its opening words
 *   and its full text. Modern: one card, the Giant beside the words, on top of them on a phone held upright.
 *   QA: &giantmeet=<config.giants id> shows one 2.5 s in. Canvas: giantMeets (<giant> | '').
 */
import { questStatus } from '../quest-offers.js?v=e547ec37';
import { GIANT_CUT, GIANT_LAYOUT, GIANT_SCREEN_FADE_MS, GIANT_SCREEN_TIMES, GIANT_SAYS_CLICK_MS, GIANT_SAYS_KEEP_MS, GIANT_OPENING_MS, giantCutArt, giantLoveResponse, giantMeetsScreen, giantSaysScreen, giantScreenLayout, giantScreenScale } from '../giant-love.js?v=81bd781e';
import { pcLabel } from '../pc-label.js?v=d54da634';
import { GIANTS, inEmblemHitbox, takeGiantTip } from '../shrines.js?v=b51d978c';
import { vogPages } from '../newxp.js?v=da65876b';
import { screenInput, typingElsewhere } from '../screen-fx.js?v=c3dcfbad';
import { communityMap } from '../community-map.js?v=d452f4a4';

export const SHRINE_HINT_FEATURE_ID = 'shrine-hint';
export const SHRINES_TO_PASS = 3;

let state = { passed: {}, announced: false };
let inside = false;
let ui = null;
let eng = null;
let love = { ui: null, open: false, ready: false, queued: false, autoAt: 0, autoDone: false, timers: [], anims: [], giant: '', layout: null, meets: false };
/** I928: a Giant's words to everyone online, waiting for this player: [{ id, giant, screen, at }], and the last ids had. */
let says = { waiting: [], seen: [], going: false, checkAt: 0 };
/** I1663: the Giants about to introduce themselves, in the order of the gifts. */
let meet = { waiting: [], going: false, checkAt: 0, ui: null, demoAt: 0 };

export function shrineHintText(giantName) {
  return `Lo, a shrine to ${giantName}//Try donating something.`;
}

/** One pass of a shrine; returns the hint text on the third distinct shrine. */
export function passShrine(hint, key, giantName, questState) {
  if (hint.announced || questStatus(questState, 'donate_to_all_shrines') !== 'none') return null;
  hint.passed[key] = (hint.passed[key] || 0) + 1;
  if (Object.keys(hint.passed).length !== SHRINES_TO_PASS) return null;
  hint.announced = true;
  return shrineHintText(giantName);
}

function shrineTarget(engine) {
  return engine.interactables.find((t) => t.classId?.startsWith('npc_shrine_') && t.sprite && !t.sprite.destroyed) || null;
}

function ensureUi() {
  if (ui) return ui;
  const style = document.createElement('style');
  style.textContent = `.shrine-vog{position:fixed;z-index:calc(var(--z-modal) + 19);display:flex;align-items:center;justify-content:center;text-align:center;
  background:color-mix(in srgb, var(--c-black) 45%, transparent);cursor:pointer;color:var(--text-inverse);font:800 var(--fs-3xl)/var(--lh-snug) var(--font-round);
  text-shadow:0 2px 4px color-mix(in srgb, var(--c-black) 50%, transparent);padding:var(--sp-10);box-sizing:border-box;opacity:0;transition:opacity .4s}
.shrine-vog.on{opacity:1}
.shrine-vog[hidden]{display:none!important}`;
  document.head.appendChild(style);
  const el = document.createElement('div');
  el.className = 'shrine-vog';
  el.hidden = true;
  el.setAttribute('role', 'status');
  document.body.appendChild(el);
  ui = el;
  return ui;
}

async function showVog(engine, text) {
  const el = ensureUi();
  const r = engine.canvas?.getBoundingClientRect?.() || document.querySelector('canvas')?.getBoundingClientRect();
  if (r) Object.assign(el.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  for (const page of vogPages(text)) {
    el.textContent = page;
    el.hidden = false;
    engine.setData('shrineHint', page);
    requestAnimationFrame(() => el.classList.add('on'));
    await new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        el.removeEventListener('click', done);
        resolve();
      };
      const timer = setTimeout(done, Math.max(2600, page.length * 70));
      el.addEventListener('click', done);
    });
    el.classList.remove('on');
    await new Promise((resolve) => setTimeout(resolve, 400));
    el.hidden = true;
  }
  engine.setData('shrineHint', '');
}

// —— "I love you <Giant>" (G94) ———————————————————————————————————————————

/** The live shrines as { giant, x, y } (sprite anchor at the base, like the player's feet). */
function liveShrines(engine) {
  return (engine?.interactables || [])
    .filter((t) => t?.classId?.startsWith('npc_shrine_') && t.sprite && !t.sprite.destroyed && t.sprite.visible !== false)
    .map((t) => ({ giant: t.state?.giantId || t.classId.slice('npc_shrine_'.length), x: t.sprite.x, y: t.sprite.y }));
}

/** doLocalChat's love check for one line you said. Returns the giantLoveResponse result. */
export function sayLoveLine(engine, text) {
  const p = engine?.player;
  // main.js 1819: "I love you too, " + pc.getLabel(): your name online, "friend" solo (#759).
  const res = giantLoveResponse(text, { shrines: liveShrines(engine), x: Number(p?.x), y: Number(p?.y), label: pcLabel(engine) });
  if (res.reason === 'not-love') return res;
  engine.setData?.('giantLove', res.ok ? `screen:${res.giant}` : `${res.reason}:${res.giant}`);
  if (res.ok && !love.open && !love.queued) queueGiantScreen(engine, res.screen, res.giant);
  return res;
}

/** G364: the Giant's screen waits its turn behind award screens and the queue's gates. */
function queueGiantScreen(engine, screen, giantId) {
  love.queued = true;
  const run = () => showGiantScreen(engine, screen, giantId);
  const shown = typeof engine?.queueScreen === 'function' ? engine.queueScreen(run) : run();
  Promise.resolve(shown).finally(() => {
    love.queued = false;
  });
}

// —— A Giant speaks to everyone online (I928) ————————————————————————————————

/** What the player is in the middle of, in a word, or '': a Giant's words wait until it is over and never end it. */
export function giantSaysHold(engine) {
  if (!engine?.started) return 'loading';
  if (love.open || love.queued) return 'giant';
  const shared = engine.query?.('realtimeStreet', engine);
  if (engine.query?.('holdsScreens', engine) || /^(RACE|CROWNS|MAYHEM)_/.test(String(shared || ''))) return 'race';
  if (engine.canvas?.dataset?.meditationActive === '1') return 'meditation';
  if (engine.makingNow?.()) return 'making';
  if (engine.acting?.()) return 'acting';
  // The Rook's attack, a quest room, a familiar's talk, the tutorial. A community map holds quest offers all the time.
  if (!communityMap() && engine.questOffersHeld?.()) return 'held';
  return engine.busy?.({ ignoreHome: true, ignoreInstance: true, ignoreHold: true }) ? 'busy' : '';
}

/** The server's giant_says: kept until the player is free (giantSaysStep). */
function hearGiant(engine, msg) {
  const said = giantSaysScreen(msg);
  if (!said || says.seen.includes(said.id)) return false;
  says.seen = [...says.seen, said.id].slice(-10);
  says.waiting = [...says.waiting, { ...said, at: Date.now() }].slice(-3);
  says.checkAt = 0;
  return true;
}

/** Twice a second while a Giant waits: shown when nothing holds it. */
function giantSaysStep(engine, t = Date.now()) {
  if (!says.waiting.length || says.going || t < says.checkAt) return;
  says.checkAt = t + 500;
  says.waiting = says.waiting.filter((w) => t - w.at < GIANT_SAYS_KEEP_MS);
  const hold = says.waiting.length ? giantSaysHold(engine) : '';
  engine.setData?.('giantSays', hold ? `waiting:${hold}` : '');
  const next = says.waiting[0];
  if (hold || !next) return;
  says.going = true;
  const run = () => {
    // The screen queue may have kept it a while: something may have begun since.
    if (giantSaysHold(engine)) return null;
    says.waiting = says.waiting.filter((w) => w !== next);
    engine.setData?.('giantSays', 'showing');
    return showGiantScreen(engine, next.screen, next.giant);
  };
  const shown = typeof engine.queueScreen === 'function' ? engine.queueScreen(run) : run();
  Promise.resolve(shown).catch(() => {}).finally(() => {
    says.going = false;
    engine.setData?.('giantSays', '');
  });
}

// —— A Giant introduces itself after your first gift to it (I1663) ———————————————————————————

/** The Rook's attack, a quest room, the tutorial: whatever holds quest offers holds an introduction. */
const meetHeld = (engine) => Boolean(engine.questOffersHeld?.());

/**
 * game.js doShrineDonation: your first gift to `giant`. True when its introduction comes up now, in place of the shrine's
 * own answer; null where there is none (a community map) or it waits for what is going on, and the shrine answers as ever.
 */
function meetGiant(engine, giant) {
  if (communityMap() || !giantMeetsScreen(giant)) return null;
  if (!meet.waiting.includes(giant)) meet.waiting.push(giant);
  const now = !meetHeld(engine);
  meetStep(engine);
  return now ? true : null;
}

function meetStep(engine, t = Date.now()) {
  if (!meet.waiting.length || meet.going || t < meet.checkAt) return;
  meet.checkAt = t + 500;
  if (meetHeld(engine)) return;
  meet.going = true;
  const run = () => {
    // The queue may have kept it a while: an attack may have begun since.
    if (meetHeld(engine)) return null;
    const giant = meet.waiting.shift();
    // The source moves on to its next tip only when a screen shows one.
    const screen = giantMeetsScreen(giant, takeGiantTip(engine.shrineState));
    engine.save?.();
    engine.setData?.('giantMeets', giant);
    if (typeof document === 'undefined') return '';
    return document.documentElement.dataset.ui === 'modern' ? showMeetCard(engine, screen) : showGiantScreen(engine, screen, giant);
  };
  const shown = typeof engine.queueScreen === 'function' ? engine.queueScreen(run) : run();
  Promise.resolve(shown).catch(() => {}).finally(() => {
    meet.going = false;
    meet.checkAt = 0;
    engine.setData?.('giantMeets', '');
  });
}

function ensureMeetUi() {
  if (meet.ui) return meet.ui;
  const style = document.createElement('style');
  // The card is the dialog card (style.css "DIALOG CARD"); these are the Giant's colour, its painting and the tip.
  style.textContent = `#giant-meets-panel{--gm-art:min(532px,80vh)}
#giant-meets-panel .quest-dialogue-shade{background:color-mix(in srgb,var(--gm-bg) 80%,transparent)}
#giant-meets-panel .quest-dialogue-card{left:14px;top:14px;width:min(712px,100%);padding:30px 30px 28px 292px;text-align:left}
#giant-meets-panel .gm-art{position:absolute;left:-34px;bottom:14px;width:318px;height:var(--gm-art);object-fit:contain;object-position:center bottom;pointer-events:none;
  filter:drop-shadow(0 0 3px var(--c-white)) drop-shadow(0 0 12px color-mix(in srgb,var(--c-white) 80%,transparent)) drop-shadow(0 0 34px color-mix(in srgb,var(--c-white) 55%,transparent))}
#giant-meets-panel .quest-dialogue-card>:not(.gm-art){position:relative}
#giant-meets-panel .gm-copy{flex:0 1 auto;min-height:0;margin:14px -8px 0;padding:0 8px;overflow-y:auto;overscroll-behavior:contain;font-size:var(--fs-lead);line-height:var(--lh-body);color:var(--text-muted);text-wrap:pretty}
#giant-meets-panel .gm-copy p{margin:0}
#giant-meets-panel .qd-facts{justify-content:flex-start;margin:0 0 14px}
#giant-meets-panel .qd-facts li{padding:0 14px}
#giant-meets-panel .gm-tip{margin:16px 0 0;padding:12px 16px;border-radius:var(--radius-m);background:var(--surface-sunken);color:var(--text);font-size:var(--fs-lg);line-height:var(--lh-snug)}
#giant-meets-panel .gm-tip b{display:block;margin-bottom:2px;font-weight:var(--fw-heavy);color:var(--accent)}
@media (min-width:701px) and (max-height:520px){
  #giant-meets-panel .quest-dialogue-card{left:10px;top:0;padding:18px 20px 16px 216px}
  #giant-meets-panel .gm-art{left:-20px;bottom:8px;width:232px}
  #giant-meets-panel .quest-dialogue-actions{margin-top:12px}
}
@media (max-width:700px){
  #giant-meets-panel{--gm-art:clamp(120px,27vh,250px);padding-top:calc(var(--gm-art) * .84 + var(--safe-t) + 8px)}
  #giant-meets-panel .quest-dialogue-card{left:0;top:0;width:min(520px,100%);padding:calc(var(--gm-art) * .16 + 8px) 20px 18px;text-align:center}
  #giant-meets-panel .gm-art{left:50%;bottom:auto;top:calc(var(--gm-art) * -.84);width:calc(var(--gm-art) * 1.3);margin-left:calc(var(--gm-art) * -.65)}
  #giant-meets-panel .qd-facts{justify-content:center}
  #giant-meets-panel .gm-copy{margin-top:10px;font-size:var(--fs-lg)}
  #giant-meets-panel .gm-tip{margin-top:12px;padding:10px 14px;font-size:var(--fs-l)}
  #giant-meets-panel .quest-dialogue-actions{margin-top:14px}
}`;
  document.head.appendChild(style);
  const el = document.createElement('div');
  // An id ending in -panel holds engine.busy(), so the quest the gift brings waits behind it.
  el.id = 'giant-meets-panel';
  el.className = 'quest-dialogue';
  el.dataset.look = 'plain';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-labelledby', 'giant-meets-title');
  el.innerHTML = '<div class="quest-dialogue-shade"></div><div class="quest-dialogue-card"><img class="gm-art" alt="" decoding="async"><p class="mr-kicker"></p><h2 id="giant-meets-title"></h2><div class="gm-copy"><ul class="qd-facts"></ul><p class="gm-text"></p><div class="gm-tip"><b></b><span></span></div></div><div class="quest-dialogue-actions"><button type="button" class="btn-glitch-primary"></button></div></div>';
  (document.getElementById('quest-dialogue')?.parentNode || document.body).appendChild(el);
  meet.ui = el;
  return el;
}

/** Modern: the whole introduction on one card. Resolves with how it was closed (its button, Enter or Escape). */
async function showMeetCard(engine, screen) {
  const el = ensureMeetUi();
  const words = screen.meets;
  el.style.setProperty('--gm-bg', screen.bg);
  const img = el.querySelector('.gm-art');
  img.src = keyedArt(screen.art.src2x);
  el.querySelector('.mr-kicker').textContent = words.kicker;
  el.querySelector('h2').textContent = words.heading;
  el.querySelector('.qd-facts').replaceChildren(...words.traits.map((trait) => Object.assign(document.createElement('li'), { textContent: trait })));
  el.querySelector('.gm-text').textContent = words.text;
  el.querySelector('.gm-tip b').textContent = words.tipTitle;
  el.querySelector('.gm-tip span').textContent = words.tip;
  const button = el.querySelector('button');
  button.textContent = words.button;
  // The painting comes with the card, unless it is slow to arrive.
  await Promise.race([img.decode?.().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 800))]);
  el.hidden = false;
  el.querySelector('.gm-copy').scrollTop = 0;
  button.focus?.({ preventScroll: true });
  engine.playSound?.(screen.sound, { volume: 0.7 });
  const input = screenInput(el, { button });
  // A key or a click meant for the shrine's window closes nothing.
  const armed = setTimeout(() => input.ready(), 350);
  const how = await input.done;
  clearTimeout(armed);
  input.release();
  button.blur?.();
  el.hidden = true;
  return how;
}

/** &giantmeet=<giant>: that Giant introduces itself. */
function meetDemo(engine, t = Date.now()) {
  if (meet.demoAt < 0) return;
  const giant = engine.started ? engine.param?.('giantmeet') : '';
  if (!giant) return;
  if (!meet.demoAt) meet.demoAt = t + 2500;
  if (t < meet.demoAt) return;
  meet.demoAt = -1;
  meetGiant(engine, giant);
}

function ensureLoveUi() {
  if (love.ui) return love.ui;
  const style = document.createElement('style');
  // #759: the Giant's cut-out painting with a soft white glow, over the street dimmed in the Giant's colour
  // (players' snaps of GiantView); positions and sizes come from giant-love.js giantScreenLayout.
  style.textContent = `.giant-screen{position:fixed;z-index:calc(var(--z-screen) + 16);box-sizing:border-box;cursor:default;opacity:0;transition:opacity .8s linear;color:var(--text-inverse);overflow:hidden;--gs-k:1}
.giant-screen.on{opacity:1}
.giant-screen.out{opacity:0;transition-duration:.4s}
.giant-screen[hidden]{display:none!important}
.giant-screen.ready{cursor:pointer}
.gs-stage{position:absolute;left:0;top:0;width:100%;height:100%}
.gs-slide{position:absolute;left:0;top:0;will-change:transform}
.gs-grow{width:100%;height:100%;opacity:0;transform:scale(.2);will-change:transform,opacity}
.gs-art{display:block;width:100%;height:100%;
  filter:drop-shadow(0 0 calc(var(--gs-k) * 3px) var(--c-white)) drop-shadow(0 0 calc(var(--gs-k) * 10px) color-mix(in srgb, var(--c-white) 85%, transparent)) drop-shadow(0 0 calc(var(--gs-k) * 26px) color-mix(in srgb, var(--c-white) 60%, transparent))}
.gs-text{position:absolute;left:0;top:0;box-sizing:border-box;clip-path:inset(0 0 100% 0)}
.giant-screen.stacked .gs-text{text-align:center}
.gs-name{margin:0;white-space:nowrap;font:800 calc(var(--gs-k) * 48px)/1.15 var(--font-round);text-shadow:0 3px 3px color-mix(in srgb, var(--c-black) 35%, transparent)}
.giant-screen.stacked .gs-name{white-space:normal}
.gs-tip{margin:.2em 0 0;font:500 max(13px, calc(var(--gs-k) * 21px))/1.3 var(--font-round);opacity:.9;text-shadow:0 3px 3px color-mix(in srgb, var(--c-black) 35%, transparent)}
.gs-more{max-width:100%}
.gs-more p{margin:.7em 0 0;font:500 max(13px, calc(var(--gs-k) * 19px))/1.32 var(--font-round);text-wrap:pretty;text-shadow:0 2px 3px color-mix(in srgb, var(--c-black) 35%, transparent)}
.gs-more p.gs-nature{margin-top:0;opacity:.9;font:500 max(13px, calc(var(--gs-k) * 21px))/1.3 var(--font-round)}
.gs-more b{display:block;font-weight:800}
.gs-open{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;opacity:0;pointer-events:none}
.gs-open p{margin:0;font:700 clamp(18px, calc(var(--gs-k) * 30px), 40px)/1.2 var(--font-round);text-shadow:0 3px 3px color-mix(in srgb, var(--c-black) 35%, transparent)}
.gs-open p+p{font:800 clamp(34px, calc(var(--gs-k) * 66px), 84px)/1.15 var(--font-round)}
.gs-ok{position:absolute;left:50%;bottom:30px;transform:translateX(-50%);display:flex;align-items:center;gap:var(--sp-4);white-space:nowrap;
  padding:var(--sp-3) var(--sp-8) var(--sp-3) var(--sp-6);border-radius:var(--radius-2xl);background:linear-gradient(var(--c-grey-94),var(--c-grey-87));color:var(--c-grey-39);
  font:700 var(--fs-base)/18px var(--font-round);box-shadow:0 2px 0 color-mix(in srgb, var(--c-black) 25%, transparent);opacity:0;transition:opacity .5s linear;pointer-events:none}
.gs-ok::before{content:"";border-left:8px solid var(--c-grey-57);border-top:5px solid transparent;border-bottom:5px solid transparent}
.giant-screen.ready .gs-ok{opacity:1}
@media (max-height:420px){.gs-ok{bottom:12px}}`;
  document.head.appendChild(style);
  const el = document.createElement('div');
  // An id ending in -panel holds engine.busy() (quest offers, autoplay) while it is up.
  el.id = 'giant-screen-panel';
  el.className = 'giant-screen';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-live', 'polite');
  el.innerHTML = '<div class="gs-stage"><div class="gs-slide"><div class="gs-grow"><img class="gs-art" alt="" decoding="async"></div></div><div class="gs-text"><p class="gs-name"></p><p class="gs-tip"></p><div class="gs-more" hidden><p class="gs-nature"></p><p class="gs-body"></p><p class="gs-advice"><b></b><span></span></p></div></div><div class="gs-open"><p></p><p></p></div><div class="gs-ok">Click anywhere...</div></div>';
  document.body.appendChild(el);
  window.addEventListener('resize', () => {
    if (love.open) placeGiantScreen(true);
  });
  love.ui = el;
  return el;
}

function hexToRgba(hex, alpha) {
  const n = parseInt(String(hex).replace('#', ''), 16) || 0;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** An art URL with its content key (js/data-urls.js groddleDataUrl); as it is in Node and on a page without the map. */
const keyedArt = (url) => (typeof globalThis.groddleDataUrl === 'function' ? globalThis.groddleDataUrl(url) : url);

/** GiantView.as easings as CSS. */
const EASE_OUT_BACK = 'cubic-bezier(.34,1.56,.64,1)';
const EASE_IN_SINE = 'cubic-bezier(.12,0,.39,0)';
const EASE_OUT_QUART = 'cubic-bezier(.25,1,.5,1)';

/**
 * Lays the screen out over the game view (GiantView.as draw): the art's size and both of its
 * centres, the text block beside it. `settle` jumps to where everything ends (a resize while it is up).
 */
function placeGiantScreen(settle = false) {
  const el = love.ui;
  const giant = love.giant;
  if (!el || !giant) return null;
  const r = eng?.canvas?.getBoundingClientRect?.() || document.querySelector('canvas')?.getBoundingClientRect();
  const w = r?.width || window.innerWidth;
  const fullH = r?.height || window.innerHeight;
  Object.assign(el.style, { left: `${r?.left || 0}px`, top: `${r?.top || 0}px`, width: `${w}px`, height: `${fullH}px` });
  // GiantView lays out in the location viewport (loc_vp_h: the stage less the pack, TSMainView.as 1229-1257);
  // the colour still dims the whole game view.
  const pack = document.getElementById('pack-bar');
  const packTop = pack && pack.offsetParent !== null ? pack.getBoundingClientRect().top - (r?.top || 0) : fullH;
  const h = packTop > fullH * 0.5 && packTop < fullH ? packTop : fullH;
  el.querySelector('.gs-stage').style.height = `${h}px`;
  // #759 review: lay the Giant and its words out left of the Social drawer (--inset-r), as the street's
  // other screens do; the colour still dims the whole view.
  const insetR = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--inset-r')) || 0;
  const lw = Math.max(w * 0.6, w - insetR);
  const text = el.querySelector('.gs-text');
  const layAt = (k) => {
    el.style.setProperty('--gs-k', String(k));
    // Measure the text at this k: the line wraps at MAX_BODY_W (350 px at the snaps' scale), the stage edge on a phone.
    const widest = Math.min((GIANT_LAYOUT.maxTextW / 0.627) * k, lw - 2 * GIANT_LAYOUT.edge);
    // I1663: an introduction's words take the room beside the painting, where that is a readable line.
    const beside = lw - 2 * GIANT_LAYOUT.edge - (GIANT_CUT[giant].w + GIANT_LAYOUT.gap) * k;
    text.style.maxWidth = `${Math.floor(love.meets && beside >= 280 ? Math.min(widest, beside) : widest)}px`;
    el.classList.remove('stacked');
    const size = { w: lw, h, textW: text.offsetWidth, textH: text.offsetHeight, k };
    const side = giantScreenLayout(giant, size);
    if (!side.stacked) return side;
    el.classList.add('stacked');
    return giantScreenLayout(giant, { ...size, textW: text.offsetWidth, textH: text.offsetHeight });
  };
  let lay = layAt(giantScreenScale(giant, lw, h));
  // I1663: an introduction is ten lines and more, so the painting gives way until they fit over "Click anywhere...".
  const room = (l) => h - 76 - 2 * GIANT_LAYOUT.edge - (l.stacked ? l.artH + GIANT_LAYOUT.gap * l.k : 0);
  for (let n = 0; love.meets && n < 16 && text.offsetHeight > room(lay); n++) lay = layAt(lay.k * 0.92);
  const slide = el.querySelector('.gs-slide');
  Object.assign(slide.style, { width: `${lay.artW}px`, height: `${lay.artH}px`, left: `${lay.start.x - lay.artW / 2}px`, top: `${lay.start.y - lay.artH / 2}px` });
  Object.assign(text.style, { left: `${lay.text.x}px`, top: `${lay.text.y}px` });
  love.layout = lay;
  if (settle) {
    for (const a of love.anims) a.cancel();
    love.anims = [];
    slide.style.transform = `translate(${lay.end.x - lay.start.x}px, ${lay.end.y - lay.start.y}px)`;
    Object.assign(el.querySelector('.gs-grow').style, { transform: 'scale(1)', opacity: '1' });
    text.style.clipPath = 'inset(0 0 -100% 0)';
  }
  eng?.setData?.('giantLoveLayout', `${lay.stacked ? 'stacked' : 'side'}:${Math.round(lay.artW)}x${Math.round(lay.artH)}`);
  return lay;
}

/**
 * GiantView.show with start_with_tip: the Giant's colour, its cut-out painting with a glow growing in the
 * middle, sliding over beside "<Giant> says..." and the line, then Click anywhere (GiantView.as 255-459).
 * Resolves with how it closed once it has faded out.
 */
function showGiantScreen(engine, screen, giantId) {
  if (typeof document === 'undefined') return Promise.resolve('');
  const el = ensureLoveUi();
  const art = screen.art || giantCutArt(giantId);
  el.style.background = hexToRgba(screen.bg, screen.alpha);
  const img = el.querySelector('.gs-art');
  img.src = keyedArt(art.src);
  img.srcset = `${keyedArt(art.src)} 1x, ${keyedArt(art.src2x)} 2x`;
  el.querySelector('.gs-name').textContent = screen.title;
  el.querySelector('.gs-tip').textContent = screen.tipBody;
  el.setAttribute('aria-label', `${screen.title} ${screen.tipBody}`);
  // I1663: an introduction's own words, and "A donation to..." before the painting.
  const meets = screen.meets || null;
  love.meets = Boolean(meets);
  el.querySelector('.gs-more').hidden = !meets;
  el.querySelector('.gs-nature').textContent = meets?.nature || '';
  el.querySelector('.gs-body').textContent = meets?.text || '';
  el.querySelector('.gs-advice b').textContent = meets ? meets.tipTitle : '';
  el.querySelector('.gs-advice span').textContent = meets?.tip || '';
  const [over, named] = el.querySelectorAll('.gs-open p');
  over.textContent = meets?.over || '';
  named.textContent = meets?.name || '';
  if (meets) el.setAttribute('aria-label', `${meets.over} ${meets.name}. ${screen.title} ${screen.tipBody}. ${meets.nature}. ${meets.text} ${meets.tipTitle}: ${meets.tip}`);
  el.classList.remove('on', 'out', 'ready', 'stacked');
  for (const a of love.anims || []) a.cancel();
  love.anims = [];
  const slide = el.querySelector('.gs-slide');
  const grow = el.querySelector('.gs-grow');
  const text = el.querySelector('.gs-text');
  slide.style.transform = '';
  Object.assign(grow.style, { transform: '', opacity: '' });
  text.style.clipPath = '';
  el.hidden = false;
  love.open = true;
  love.ready = false;
  love.giant = giantId;
  for (const t of love.timers) clearTimeout(t);
  love.timers = [];
  engine.setData('giantLoveScreen', 'open');
  engine.setData('giantLoveLine', `${screen.title} ${screen.tipBody}`);
  engine.setData('giantLoveArt', art.src);
  const lay = placeGiantScreen();
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The opening words push everything after them back (GiantView.as animate: start_with_tip skips them).
  const late = meets && !still ? GIANT_OPENING_MS : 0;
  const T = { ...GIANT_SCREEN_TIMES, growAt: GIANT_SCREEN_TIMES.growAt + late, slideAt: GIANT_SCREEN_TIMES.slideAt + late, textAt: GIANT_SCREEN_TIMES.textAt + late, readyAt: GIANT_SCREEN_TIMES.readyAt + late };
  const run = (node, frames, opts) => {
    if (typeof node.animate !== 'function') return;
    love.anims.push(node.animate(frames, { fill: 'forwards', ...opts }));
  };
  if (late) {
    const words = el.querySelector('.gs-open');
    run(words, [{ opacity: 0 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], { delay: GIANT_SCREEN_FADE_MS / 2, duration: late, easing: 'linear' });
  }
  const dx = lay ? lay.end.x - lay.start.x : 0;
  const dy = lay ? lay.end.y - lay.start.y : 0;
  if (still) {
    // Reduced motion: the art fades in where it ends, no growing or sliding.
    slide.style.transform = `translate(${dx}px, ${dy}px)`;
    grow.style.transform = 'scale(1)';
    run(grow, [{ opacity: 0 }, { opacity: 1 }], { delay: T.growAt, duration: T.growMs, easing: 'linear' });
  } else {
    // Grows in the middle (scale .2 to 1, easeOutBack; alpha from .2, easeInSine), holds, slides over.
    run(grow, [{ transform: 'scale(.2)' }, { transform: 'scale(1)' }], { delay: T.growAt, duration: T.growMs, easing: EASE_OUT_BACK });
    run(grow, [{ opacity: 0.2 }, { opacity: 1 }], { delay: T.growAt, duration: T.growMs, easing: EASE_IN_SINE, composite: 'replace' });
    run(slide, [{ transform: 'translate(0,0)' }, { transform: `translate(${dx}px, ${dy}px)` }], { delay: T.slideAt, duration: T.slideMs, easing: EASE_OUT_QUART });
  }
  // The text mask grows down to twice the text's height: the text is all there halfway through.
  run(text, [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 -100% 0)' }], { delay: still ? T.growAt + T.growMs : T.textAt, duration: T.textMs, easing: 'linear' });
  // BaseScreenView.as 76: the sound plays as the fade-in ends.
  love.timers.push(setTimeout(() => {
    engine.playSound?.(screen.sound, { volume: 0.7 });
    engine.setData('giantLoveSound', screen.sound);
  }, GIANT_SCREEN_FADE_MS));
  // A click anywhere on it (GiantView.as 128), Enter or Escape (BaseScreenView.as 224-226).
  // I928: nobody asked for this one, so a click before its words are up brings them at once; the next closes it.
  const opened = Date.now();
  const hurry = (event) => {
    if (love.ready || !love.open || Date.now() - opened < GIANT_SAYS_CLICK_MS) return;
    if (event.type === 'keydown' && (event.repeat || typingElsewhere(event, el) || (event.key !== 'Enter' && event.key !== 'Escape'))) return;
    placeGiantScreen(true);
    love.timers.push(setTimeout(ready, 0));
  };
  if (screen.early) {
    el.addEventListener('click', hurry);
    window.addEventListener('keydown', hurry, true);
  }
  const input = screenInput(el, { button: el });
  const ready = () => {
    if (love.ready || !love.open) return;
    love.ready = true;
    input.ready();
    el.classList.add('ready');
    engine.setData('giantLoveScreen', 'ready');
  };
  // GiantView: input waits for the text to finish (onAnimateTextComplete 454-459).
  love.timers.push(setTimeout(ready, still ? T.growAt + T.growMs + T.textMs : T.readyAt));
  return input.done.then((how) => closeGiantScreen(how)).finally(() => {
    input.release();
    el.removeEventListener('click', hurry);
    window.removeEventListener('keydown', hurry, true);
  });
}

function closeGiantScreen(how = '') {
  const el = love.ui;
  if (!el || !love.open) return Promise.resolve(how);
  love.open = false;
  love.ready = false;
  el.classList.add('out');
  el.classList.remove('on');
  eng?.setData?.('giantLoveScreen', 'closed');
  eng?.setData?.('giantLoveClosedBy', how);
  return new Promise((resolve) => {
    love.timers.push(setTimeout(() => {
      if (!love.open) el.hidden = true;
      resolve(how);
    }, 400));
  });
}

/** The Local chat box (read in the capture phase, before the form clears it). */
function onChatSubmit(e) {
  if (!eng?.started || e.target?.id !== 'local-chat-form') return;
  const input = document.getElementById('local-chat-input');
  sayLoveLine(eng, String(input?.value || ''));
}

/** &giantloveautoplay=1: type the line into the real chat box and send it. */
function loveAutoplay(engine) {
  if (love.autoDone || typeof engine?.param !== 'function' || engine.param('giantloveautoplay') !== '1' || !engine.started) return;
  const t = Date.now();
  if (!love.autoAt) {
    love.autoAt = t + 2500;
    return;
  }
  if (t < love.autoAt) return;
  love.autoDone = true;
  const form = document.getElementById('local-chat-form');
  const input = document.getElementById('local-chat-input');
  const near = liveShrines(engine)[0];
  const said = engine.param('giantlovesay') || `I love you ${near?.giant === 'ti' ? 'Tii' : near?.giant || 'Mab'}`;
  if (!form || !input) return;
  input.value = said;
  form.requestSubmit();
}

export const shrineHintFeature = {
  id: SHRINE_HINT_FEATURE_ID,

  init(engine) {
    eng = engine;
    if (typeof document !== 'undefined') document.addEventListener('submit', onChatSubmit, true);
  },

  onStreetEnter(street, engine) {
    inside = false;
    const demo = Number(engine.param('shrinehint'));
    if (demo > 0 && !state.announced) {
      for (let i = 0; i < Math.min(demo, SHRINES_TO_PASS - 1); i++) state.passed[`demo-${i}`] = 1;
    }
  },

  /** I928: js/features/realtime-feature.js passes the server's giant_says on. */
  giantSays(msg, engine) {
    return hearGiant(engine || eng, msg) ? true : null;
  },

  /** I1663: game.js doShrineDonation, a first gift to a Giant still to introduce itself (quest-offers.js giantStillToMeet). */
  giantMeets(giant, engine) {
    return meetGiant(engine || eng, giant);
  },

  onTick(dtMs, now, engine) {
    loveAutoplay(engine);
    meetDemo(engine);
    meetStep(engine);
    giantSaysStep(engine);
    const target = shrineTarget(engine);
    const player = engine.player;
    const now_inside = Boolean(target && player) && inEmblemHitbox(target.sprite, player.x, player.y);
    const entered = now_inside && !inside;
    inside = now_inside;
    if (!entered || state.announced) return;
    const giant = GIANTS[target.state?.giantId];
    const text = passShrine(state, `${engine.streetTsid}:${giant?.id || ''}`, giant?.name || 'the Giants', engine.questState);
    engine.setData('shrinesPassed', String(Object.keys(state.passed).length));
    if (text) showVog(engine, text);
  },

  save() {
    return { version: 1, passed: { ...state.passed }, announced: state.announced };
  },

  restore(slice) {
    const passed = slice?.passed && typeof slice.passed === 'object' ? slice.passed : {};
    state = { passed: { ...passed }, announced: Boolean(slice?.announced) };
  },

  /** Tests. */
  _reset() {
    state = { passed: {}, announced: false };
    inside = false;
    says = { waiting: [], seen: [], going: false, checkAt: 0 };
    meet = { waiting: [], going: false, checkAt: 0, ui: null, demoAt: 0 };
  },

  /** Tests: the Giant screen state. */
  _love() {
    return { open: love.open, ready: love.ready, queued: love.queued };
  },
};
