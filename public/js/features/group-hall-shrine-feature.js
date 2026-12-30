/**
 * A group hall's shrine (stage 2A of the group halls, lane hallshrine; ours, invention mark
 * hall-shrine). Rules and words in js/group-hall-shrine.js; the server keeps the shrine
 * (group_hall_shrine.go), the site checks who asks (src/HallShrine.php). Behind the hall work's
 * switch (js/group-hall-lot.js HALL_FEATURES, hallGatedFeature in features/index.js).
 *
 * - The shrine itself is the game's own (game.js spawnShrine): the hall street's ecology names the
 *   group's Giant and the shrine's spot (hallShrinePlace, asked by features/group-hall-street-feature.js
 *   ecologyOverride), so it is a shrine like any other, with Glitch's donate verb and values. No
 *   Giant yet, no shrine. When the Giant changes while you stand there, the street is planned again
 *   where you stand (as a built-up hall is).
 * - A member's donation there (the favor_daily:<giant> event, donateToShrine's dailyFavor) also adds
 *   group favor: hall_shrine_give, which the server counts within its caps.
 * - The shrine's extra verbs for members: look (the group's Giant, favor, perks and vote), vote (while
 *   a vote is open), open a vote (the founder and officers), receive blessing (once a game day, with
 *   the blessing perk; the server says yes, this save applies it once a game day).
 * - Menu > Groups: the group's shrine under its hall row (groupHallExtras).
 * - Perks the rest of the game asks for: hallShrinePerk(id, job) (machine-rooms-feature's second
 *   bonus roll); the emblem on the hall's sign is drawn here, on the lot's sign.
 * - I427 (Austin 2026-12-11, #1181; ours): before the group has a Giant, the empty dais stands at the
 *   shrine's spot for members (the shrine plinth), with the vote while one is open (a lead's open a vote
 *   otherwise, and look). While a vote is open, a member who hasn't voted gets a notice (the prompt
 *   stack) with Vote, once a session: on log-in (the site's view of each hall group) or on reaching the
 *   hall street; Not now keeps it away for that vote (saved), voting takes it away. A group channel note
 *   (the server's "... opened a vote", group_hall_shrine.go) asks again, so a vote opened while you play
 *   shows it too.
 *
 * QA (solo): ?autostart=1&fresh=1&questoffer=off&halldemo=built&hallstart=shrine&hallshrine=<stage>
 * (js/hall-shrine-demo.js: none | vote | chosen | blessing | emblem | bonus | blessing2) and
 * &hallgiant=<giant>; &hallshrineautoplay=look|vote|open|bless|give|plinth opens or runs that (plinth: the
 * plinth's first verb). &hallshrine=vote shows the vote notice. Canvas data:
 * hallShrine (the hall job here, else ''), hallShrineGiant, hallShrineFavor, hallShrinePerks,
 * hallShrineVote (open:<votes>|''), hallShrineLast, hallShrineEmblem (the lot sign's emblem giant), hallShrineAutoplay (the step log's word),
 * hallShrinePlinth (on:<x>:<y>, the plinth's foot in street px, or ''), hallShrineNotice (the vote key shown, or '').
 */

import { HALL_SHRINE_DAIS_ART, HALL_SHRINE_GIANTS, HALL_SHRINE_PERKS, HALL_SHRINE_SPOTS, HALL_SHRINE_TEXT, cleanVoteNoticeOff, daisPlacement, emblemIcon, giantName, hasPerk, plinthVerbs, shrineRows, shrineSub, shrineView, voteNoticeDue, voteNoticeKey, voteNoticeOff } from '../group-hall-shrine.js?v=67b64d35';
import { hallShrineDemo, hallShrineDemoFrom, hallShrineDemoView } from '../hall-shrine-demo.js?v=e2c76c31';
import { hallDemo, hallDemoGroups } from '../hall-demo.js?v=6e99b250';
import { HALL_STREET_JOBS, hallOwnerOf, hallStreetJob } from '../group-hall-street.js?v=22ed396c';
import { hallRoomJob as machineRoomJob } from '../group-hall-room.js?v=bd836a40';
import { LOT_NAME_SIGN, floorYAt, hallFeatures } from '../group-hall-lot.js?v=69600f67';
import { gainMetabolic } from '../metabolics.js?v=48f784bf';
import { isLoaded, onLoaded, textureFromUrl } from '../textures.js?v=fd83a729';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { announceCharacterChanged, characterHeaders, characterOf, isCharacterChanged } from '../character-guard.js?v=510034a7';
import { exposeQA } from '../qa-gate.js?v=49b01be4';
import { autoplayLog } from '../autoplay-log.js?v=55bb4823';
import { itemZ } from '../item-bands.js?v=ef8603a4';
import { openListDialog, openPickDialog, closeStorageWindow } from '../ui/storage-windows.js?v=f9502bd9';

export const GROUP_HALL_SHRINE_FEATURE_ID = 'group-hall-shrine';

const VERBS = Object.freeze({ look: 'hall_shrine_look', vote: 'hall_shrine_vote', open: 'hall_shrine_open', bless: 'hall_shrine_bless' });
const EMBLEM_LABEL = 'group-hall-shrine-emblem';
/** The far post's middle, in from the sign's edge. */
const EMBLEM_POST_IN = 16;

let views = new Map(); // hall job -> shrine view (js/group-hall-shrine.js shrineView)
let planned = null; // { tsid, giant }: the giant the hall street was planned with
let blessedDays = {}; // hall job -> game day this save last applied a blessing there (#1476)
let legacyBlessedDay = null; // v1 save fallback (no job key); never blocks another hall
let last = '';
let bound = null;
let site = null;
let autoplayed = false;
let exposed = false;
let synced = ''; // the street (and socket) this page last asked the server about
let asked = new Map(); // hall job -> when Menu > Groups last asked the site for its shrine
// I427: the open-vote notice and the plinth.
let noticeShown = new Set(); // vote keys (voteNoticeKey) shown or answered this session
let noticeOff = []; // vote keys answered Not now (saved)
let notices = new Map(); // vote key -> { uid, job } of a notice up now
let checkedGroups = new Set(); // group ids whose shrine this session asked about for the notice
let noted = new Map(); // group id -> when a channel note last asked
let checkAt = 0; // when checkGroups last read your group list
let plinth = null; // { job, root, target, x, y } the empty dais at the shrine's spot
let streetHere = null; // the street file entered (its bounds place the plinth)

const demoOn = (engine) => Boolean(hallDemo()) && engine?.mode !== 'multiplayer';
const online = (engine) => engine?.mode === 'multiplayer';

/* ------------------------------------------------------------------ */
/* Who and where                                                       */
/* ------------------------------------------------------------------ */

/** The hall job of the street here ('' elsewhere), only for halls with a shrine spot. */
function hallHere(engine) {
  const job = hallStreetJob(engine?.streetTsid);
  return job && HALL_SHRINE_SPOTS[job] ? job : '';
}

/** The hall job whose Community Machine Room this is ('' elsewhere), so reloading or visiting there syncs the 5K bonus perk. */
function machineRoomHere(engine) {
  const job = machineRoomJob(engine?.streetTsid);
  return job && HALL_SHRINE_SPOTS[job] ? job : '';
}

/** Any hall location that needs the group's shrine view synced (hall street, lot street, or Machine Room). */
function syncJobHere(engine) {
  return hallHere(engine) || lotHere(engine) || machineRoomHere(engine);
}

const LOT_JOB_BY_BODY = new Map();
for (const [job, row] of Object.entries(HALL_STREET_JOBS)) {
  const body = String(row?.lot || '').slice(1);
  if (body && HALL_SHRINE_SPOTS[job] && !LOT_JOB_BY_BODY.has(body)) LOT_JOB_BY_BODY.set(body, job);
}
let lastLotTsid = null;
let lastLotJob = '';

/** The hall job whose lot stands on the street here ('' elsewhere). */
function lotHere(engine) {
  const tsid = engine?.streetTsid || '';
  if (tsid === lastLotTsid) return lastLotJob;
  lastLotTsid = tsid;
  if (!tsid) return (lastLotJob = '');
  const t = String(tsid).slice(1);
  return (lastLotJob = (t ? LOT_JOB_BY_BODY.get(t) || '' : ''));
}

/** The owning group of hall `job` ({ id, name }), or null. */
function ownerOf(engine, job) {
  return hallOwnerOf(engine, job)?.group || null;
}

/** Your row in the owning group of hall `job` ({ id, name, role }), or null when you aren't in it. */
function myGroupRow(engine, job) {
  const owner = ownerOf(engine, job);
  if (demoOn(engine)) return (hallDemoGroups() || []).find((g) => g.hall?.job === job) || null;
  if (!owner) return null;
  const list = engine?.query?.('myGroupList', engine);
  return Array.isArray(list) ? list.find((g) => Number(g.id) === Number(owner.id)) || null : null;
}

const isLead = (row) => Boolean(row) && row.role !== 'member';

/* ------------------------------------------------------------------ */
/* The site and the server                                             */
/* ------------------------------------------------------------------ */

function createSite() {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  let nonce = /^[0-9a-f]{10}$/.test(String(boot.nonce || '')) ? String(boot.nonce) : '';
  const api = new URL('wp-json/groddle/v1/', document.baseURI).href;
  const nonceUrl = boot.nonceUrl || new URL('wp-admin/admin-ajax.php?action=rest-nonce', document.baseURI).href;
  const character = characterOf(globalThis);
  async function refresh() {
    try {
      const res = await fetchRetry(nonceUrl, { credentials: 'same-origin', cache: 'no-store' });
      const text = String(await res.text()).trim();
      if (res.ok && /^[0-9a-f]{10}$/.test(text)) {
        nonce = text;
        return true;
      }
    } catch { /* the answer below stands */ }
    return false;
  }
  async function call(path, { method = 'GET', body } = {}) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const headers = { ...characterHeaders(character) };
      if (nonce) headers['X-WP-Nonce'] = nonce;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      let res;
      try {
        res = await fetchRetry(api + path, { method, credentials: 'same-origin', cache: 'no-store', headers, body: body === undefined ? undefined : JSON.stringify(body) });
      } catch {
        throw Object.assign(new Error(HALL_SHRINE_TEXT.offline), { status: 0 });
      }
      const fresh = res.headers?.get?.('X-WP-Nonce');
      if (fresh) nonce = fresh;
      let data = null;
      try { data = await res.json(); } catch { /* not JSON */ }
      if (res.status === 403 && data?.code === 'rest_cookie_invalid_nonce' && attempt === 0 && (await refresh())) continue;
      if (character && isCharacterChanged(res.status, data)) announceCharacterChanged(globalThis, { character, path });
      if (!res.ok) throw Object.assign(new Error(typeof data?.text === 'string' ? data.text : typeof data?.message === 'string' ? data.message : HALL_SHRINE_TEXT.offline), { status: res.status, code: data?.code || data?.why || '' });
      return data;
    }
    throw new Error(HALL_SHRINE_TEXT.offline);
  }
  const p = (gid) => `halls/${Number(gid)}/shrine`;
  return {
    show: (gid) => call(p(gid)),
    vote: (gid, giant) => call(`${p(gid)}/vote`, { method: 'POST', body: { giant } }),
    open: (gid) => call(`${p(gid)}/vote/open`, { method: 'POST', body: {} }),
  };
}

/** The site's routes, or the demo's stand-in. */
function siteApi(engine) {
  if (demoOn(engine)) return { show: () => hallShrineDemo.show(), vote: (_g, giant) => hallShrineDemo.vote(giant), open: () => hallShrineDemo.open() };
  return (site ||= createSite());
}

function client(engine) {
  return online(engine) ? engine.query?.('realtimeClient') || null : null;
}

/**
 * Keep `raw` as hall `job`'s shrine; replans the hall street when its Giant changed. `notice`: this view
 * may show the open-vote notice (log-in, the hall street, a group note); any view takes a notice away
 * once you have voted or the vote is over.
 */
function keep(engine, job, raw, { notice = false, row = null } = {}) {
  if (!job || !raw) return null;
  const view = shrineView(raw);
  views.set(String(job), view);
  settleNotices(engine, String(job), view);
  if (notice) considerNotice(engine, String(job), row);
  publish(engine);
  replanIfGiantChanged(engine);
  return view;
}

/** Ask for hall `job`'s shrine: the demo's, the server's (on a socket), or the site's. */
async function sync(engine, job, gid = 0) {
  if (!job) return null;
  if (demoOn(engine)) return keep(engine, job, hallShrineDemoView(), { notice: true });
  const c = client(engine);
  if (c?.state === 'online') {
    c.send('hall_shrine_sync', { job: String(job) });
    return views.get(String(job)) || null;
  }
  const id = gid || ownerOf(engine, job)?.id;
  if (!id) return null;
  try {
    const a = await siteApi(engine).show(id);
    return keep(engine, job, a?.shrine, { notice: true });
  } catch {
    return null;
  }
}

function bind(engine) {
  const c = client(engine);
  if (!c || bound === c) return;
  bound = c;
  c.on('hello', () => { synced = ''; });
  c.on('msg:hall_shrine', (msg) => keep(engine, String(msg?.job || ''), msg?.shrine, { notice: true }));
  // I427: a group note (a vote opened or ended) asks that group's shrine again, for the notice.
  c.on('msg:channel_note', (msg) => heardGroupNote(engine, String(msg?.channel || '')));
  c.on('msg:hall_shrine_blessed', (msg) => blessed(engine, msg));
  c.on('msg:hall_shrine_refused', (msg) => {
    last = `refused:${msg?.why || ''}`;
    if (msg?.text && msg.why !== 'away' && msg.why !== 'member') engine.toast?.(String(msg.text), 3600);
    publish(engine);
  });
}

/* ------------------------------------------------------------------ */
/* The street                                                          */
/* ------------------------------------------------------------------ */

/**
 * Hall `job`'s shrine for its street's ecology ({ giantId, shrineSpot } in street px), or null (no
 * Giant yet, or the hall work off). `street` is the street file (world px).
 */
export function shrinePlace(engine, job, street) {
  if (!hallFeatures()) return null;
  const spot = HALL_SHRINE_SPOTS[String(job || '')];
  const view = views.get(String(job || '')) || (demoOn(engine) && hallShrineDemoFrom() ? shrineView(hallShrineDemoView()) : null);
  // What this street is planned with now, so a later change of Giant plans it again (replanIfGiantChanged).
  if (spot && street?.tsid) planned = { tsid: street.tsid, giant: view?.giant || '' };
  if (!spot || !view?.giant) return null;
  const B = street?.bounds || { l: -3000, t: -1000 };
  const y = floorYAt(street?.platforms || [], spot.x, spot.nearY);
  return { giantId: view.giant, shrineSpot: { x: spot.x - (Number(B.l) || 0), y: y - (Number(B.t) || 0) } };
}

/** The Giant changed while you stand on the hall street: plan it again where you stand. */
async function replanIfGiantChanged(engine) {
  const job = hallHere(engine);
  if (!job || !engine?.player) return;
  const giant = views.get(job)?.giant || '';
  const was = planned?.tsid === engine.streetTsid ? planned.giant : '';
  if (giant === was) return;
  if (engine.busy?.()) return;
  planned = { tsid: engine.streetTsid, giant };
  last = `replanned:${giant}`;
  // R46: a re-entry that failed has said so; plan again on the next look rather than keep a plan never drawn.
  if ((await engine.enter?.(engine.streetTsid, { spawnX: engine.player.x, spawnY: engine.player.y, useTransition: false, quiet: true })) === false) {
    planned = null;
    last = 'replan:failed';
  }
}

/** Is target the shrine of the hall street here (a member's group shrine)? */
function groupShrine(target, engine) {
  if (!String(target?.classId || '').startsWith('npc_shrine_')) return '';
  const job = hallHere(engine);
  return job && target.state?.giantId === views.get(job)?.giant ? job : '';
}

/** The emblem on the hall's sign by its lot (the emblem perk). */
function dressLotSign(engine) {
  const job = lotHere(engine);
  const layer = engine?.entityLayer;
  if (!job || !layer?.children || !engine.PIXI) return;
  const sign = layer.children.find((c) => c?.label === 'group-hall-lot-sign' && !c.destroyed);
  if (!sign) return;
  const view = views.get(job);
  const want = hasPerk(view, 'emblem') ? view.giant : '';
  const have = sign.children.find((c) => c?.label === EMBLEM_LABEL);
  if ((have?.giantId || '') === want) return;
  if (have) have.destroy();
  if (want) {
    const pic = new engine.PIXI.Sprite(textureFromUrl(emblemIcon(want)));
    pic.label = EMBLEM_LABEL;
    pic.giantId = want;
    // Scaled, not sized (a sprite sized before its picture loads keeps the wrong size): the 46 px
    // icon at 0.75, a medallion on the head of the sign's far post (the board is the sign's first child,
    // its corner at its x and y). The middle of the beam is the group's crest's (#2121).
    const board = sign.children.find((c) => c?.label !== EMBLEM_LABEL);
    const top = Number(board?.y) || -109;
    const k = 0.75;
    pic.scale.set(k);
    pic.x = -(Number(board?.x) || -LOT_NAME_SIGN.w / 2) - EMBLEM_POST_IN - (46 * k) / 2;
    pic.y = top - 46 * k + 12;
    sign.addChild(pic);
  }
  engine.setData?.('hallShrineEmblem', want);
}

/**
 * The dais under the hall's shrine (job 19, the taller arch): once the game's shrine stands on the hall street, the
 * dais goes behind it, its bottom on the floor where the shrine stood, and the shrine is lifted onto its
 * top; the group's crest (stage 3, features/hall-extras-feature.js) hangs in the arch's medallion.
 */
const DAIS_LABEL = 'group-hall-shrine-dais';
function dressDais(engine) {
  const job = hallHere(engine);
  const layer = engine?.entityLayer;
  if (!job || !layer?.children || !engine.PIXI) return;
  const shrine = layer.children.find((c) => c?.shrineTarget && !c.destroyed && String(c.shrineTarget.classId || '').startsWith('npc_shrine_'));
  if (!shrine) return;
  if (shrine._hallDais) {
    // The crest in the medallion, once stage 3 answers (it may come on after the dais is drawn).
    if (!shrine._hallDaisCrest && !shrine._hallDais.destroyed) shrine._hallDaisCrest = askCrest(engine, job, shrine._hallDais, shrine._hallDaisAt);
    if (!shrine._hallDaisCloth && !shrine._hallDais.destroyed) shrine._hallDaisCloth = askCloth(engine, job, shrine._hallDais);
    return;
  }
  const k = Math.abs(Number(shrine.scale?.y) || 1);
  const at = daisPlacement(shrine.x, shrine.y, k);
  const dais = new engine.PIXI.Sprite(textureFromUrl(HALL_SHRINE_DAIS_ART.url));
  dais.label = DAIS_LABEL;
  dais.x = at.x;
  dais.y = at.y;
  const size = () => {
    if (dais.destroyed) return;
    dais.width = at.w;
    dais.height = at.h;
  };
  size();
  if (dais.texture?.source && !isLoaded(dais.texture.source)) onLoaded(dais.texture.source, size);
  dais.zIndex = (Number(shrine.zIndex) || 0) - 0.01;
  layer.addChild(dais);
  shrine._hallDais = dais;
  shrine._hallDaisAt = at;
  // #1494 (Austin's decision): a shrine on its dais (`_hallDais`) never auto-claims on a walk past
  // (js/shrines.js `inEmblemHitbox`), giving members the manual "Claim Emblem" vs "Learn Faster?"
  // choice as a Group Hall Shrine perk.
  shrine.y = at.shrineY;
  shrine._hallDaisCrest = askCrest(engine, job, dais, at);
  shrine._hallDaisCloth = askCloth(engine, job, dais);
  engine.setData?.('hallShrineDais', `on:${Math.round(at.medallion.x)}:${Math.round(at.y + at.h - at.shrineY)}`);
}

/** The group's crest in the dais's medallion (stage 3 on and the group has one): true once placed. */
function askCrest(engine, job, dais, at) {
  const m = at.medallion;
  return engine.query?.('hallSignShown', { job, x: m.x, y: m.y + m.size * 0.42, at: 'over', size: Math.round(m.size * 0.84), z: dais.zIndex + 0.005 }, engine) === true;
}

/** #2035: the arch's pennants in the group's banner cloth (stage 3 on): true once its group is known. */
function askCloth(engine, job, spr) {
  return engine.query?.('hallArchShown', { job, spr }, engine) === true;
}

function publish(engine) {
  const job = syncJobHere(engine);
  const v = job ? views.get(job) : null;
  engine?.setData?.('hallShrine', hallHere(engine));
  engine?.setData?.('hallShrineGiant', v?.giant || '');
  engine?.setData?.('hallShrineFavor', v ? String(v.favor) : '');
  engine?.setData?.('hallShrinePerks', v ? v.perks.join(',') : '');
  engine?.setData?.('hallShrineVote', v?.vote ? `open:${v.vote.votes}` : '');
  engine?.setData?.('hallShrineLast', last);
}

/* ------------------------------------------------------------------ */
/* The verbs and windows                                               */
/* ------------------------------------------------------------------ */

function title(engine, job) {
  const g = ownerOf(engine, job) || (demoOn(engine) ? (hallDemoGroups() || [])[0] : null);
  return HALL_SHRINE_TEXT.title(g?.name || '');
}

function openLook(engine, job) {
  const view = views.get(job) || shrineView(null);
  const rows = shrineRows(view);
  last = 'look';
  publish(engine);
  return openListDialog({ title: title(engine, job), sub: shrineSub(view), rows });
}

async function openVote(engine, job, gid) {
  const view = views.get(job) || shrineView(null);
  if (!view.vote) return null;
  const items = HALL_SHRINE_GIANTS.map((g) => ({ cls: g, icon: emblemIcon(g), label: giantName(g) + (view.vote.mine === g ? ' (your vote)' : ''), count: view.vote.tally[g] || 0 }));
  last = 'vote:open';
  publish(engine);
  return openPickDialog({
    title: HALL_SHRINE_TEXT.voteTitle,
    items,
    onPick: async (giant) => {
      try {
        const a = await siteApi(engine).vote(gid, giant);
        keep(engine, job, a?.shrine);
        last = `voted:${giant}`;
        engine.toast?.(HALL_SHRINE_TEXT.voted(giantName(giant)), 3200);
      } catch (err) {
        last = 'vote:refused';
        engine.toast?.(err?.message || HALL_SHRINE_TEXT.offline, 3600);
      }
      publish(engine);
    },
  });
}

async function openVoteNow(engine, job, gid) {
  try {
    const a = await siteApi(engine).open(gid);
    // You opened it: no notice of it for you this session (the toast says it).
    const key = voteNoticeKey(job, shrineView(a?.shrine));
    if (key) noticeShown.add(key);
    keep(engine, job, a?.shrine);
    last = 'opened';
    engine.toast?.(HALL_SHRINE_TEXT.opened, 3600);
  } catch (err) {
    last = 'open:refused';
    engine.toast?.(err?.message || HALL_SHRINE_TEXT.offline, 3600);
  }
  publish(engine);
}

function askBlessing(engine, job) {
  const view = views.get(job);
  if (!hasPerk(view, 'blessing')) {
    engine.toast?.(HALL_SHRINE_TEXT.blessLocked(HALL_SHRINE_PERKS[0].favor), 3200);
    return;
  }
  if (demoOn(engine)) {
    const msg = hallShrineDemo.bless();
    if (msg.t === 'hall_shrine_blessed') blessed(engine, { ...msg, job });
    else engine.toast?.(msg.text, 3200);
    keep(engine, job, hallShrineDemoView());
    return;
  }
  client(engine)?.send?.('hall_shrine_bless', { job });
}

function cleanBlessedDays(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    const job = String(k || '').trim();
    if (!job || v === null || v === undefined || v === '') continue;
    const day = Number(v);
    if (Number.isFinite(day)) out[job] = day;
  }
  return out;
}

/** The server's yes: the blessing, once a game day per hall for this save (#1476). */
function blessed(engine, msg) {
  const day = Number(msg?.day);
  const job = String(msg?.job || hallHere(engine) || '').trim();
  const hasDay = Number.isFinite(day);
  const already = hasDay && (
    job
      ? (blessedDays[job] === day || (msg?.again === true && legacyBlessedDay === day))
      : legacyBlessedDay === day
  );
  if (already) {
    last = 'blessed:again';
    engine.toast?.(HALL_SHRINE_TEXT.blessedToday, 3200);
    publish(engine);
    return;
  }
  if (hasDay) {
    if (job) {
      blessedDays[job] = day;
      for (const k of Object.keys(blessedDays)) {
        if (blessedDays[k] < day) delete blessedDays[k];
      }
      if (legacyBlessedDay !== null && legacyBlessedDay < day) legacyBlessedDay = null;
    } else {
      legacyBlessedDay = day;
    }
  }
  const pc = engine.pc;
  const mood = Math.round(gainMetabolic(pc, 'mood', Number(msg?.mood) || 0));
  const energy = Math.round(gainMetabolic(pc, 'energy', Number(msg?.energy) || 0));
  engine.updateHud?.();
  const name = giantName(msg?.giant);
  engine.toast?.(HALL_SHRINE_TEXT.blessed(name, mood, energy), 3600);
  engine.pushActivity?.(HALL_SHRINE_TEXT.blessed(name, mood, energy));
  const p = engine.player;
  if (p) engine.floatText?.(p.x, (p.y || 0) - 130, `+${mood} mood${energy ? `, +${energy} energy` : ''}`, 0xffe066);
  last = `blessed:${mood}:${energy}`;
  engine.save?.();
  publish(engine);
}

/** A donation at the group's shrine adds the favor it earned the member to the group's (within the caps). */
function gave(engine, giant, amount) {
  const job = hallHere(engine);
  const view = job ? views.get(job) : null;
  if (!job || !view?.giant || view.giant !== giant || !myGroupRow(engine, job)) return;
  const favor = Math.max(0, Math.floor(Number(amount) || 0));
  if (!favor) return;
  if (demoOn(engine)) {
    const add = hallShrineDemo.give(giant, favor);
    keep(engine, job, hallShrineDemoView());
    last = `gave:${add}`;
    if (add) {
      const p = engine.player;
      if (p) engine.floatText?.(p.x, (p.y || 0) - 170, HALL_SHRINE_TEXT.gave(add, giantName(giant)), 0x9fd8ff);
    }
    publish(engine);
    return;
  }
  client(engine)?.send?.('hall_shrine_give', { job, giant, favor });
  last = `gave:${favor}`;
  publish(engine);
}

/* ------------------------------------------------------------------ */
/* I427: the open-vote notice                                          */
/* ------------------------------------------------------------------ */

/** Your row in hall `job`'s group: the one given, the hall's owner's, or your list's row for that hall. */
function rowFor(engine, job, row = null) {
  if (row) return row;
  const mine = myGroupRow(engine, job);
  if (mine) return mine;
  const list = demoOn(engine) ? hallDemoGroups() : engine?.query?.('myGroupList', engine);
  return Array.isArray(list) ? list.find((g) => String(g?.hall?.job || '') === String(job)) || null : null;
}

/** Show the notice for hall `job`'s open vote if it is due (voteNoticeDue). */
function considerNotice(engine, job, row = null) {
  const view = views.get(job);
  const me = rowFor(engine, job, row);
  if (!voteNoticeDue({ job, view, member: Boolean(me), shown: noticeShown, off: noticeOff })) return false;
  if (typeof engine?.prompt !== 'function') return false;
  const key = voteNoticeKey(job, view);
  noticeShown.add(key);
  const T = HALL_SHRINE_TEXT;
  const gid = Number(me?.id) || 0;
  const uid = engine.prompt({
    text: T.notice(String(me?.name || '')),
    choices: [{ label: T.noticeLater, value: 'later' }, { label: T.noticeVote, value: 'vote' }],
    timeout: 30,
    timeoutValue: 'timeout',
    onChoice: (v) => {
      notices.delete(key);
      if (v === 'vote') {
        last = 'notice:vote';
        openVote(engine, job, gid);
      } else if (v === 'later') {
        noticeOff = voteNoticeOff(noticeOff, key);
        last = 'notice:later';
        engine.save?.();
      }
      engine.setData?.('hallShrineNotice', '');
      publish(engine);
    },
  });
  notices.set(key, { uid, job });
  last = 'notice:shown';
  engine.setData?.('hallShrineNotice', key);
  return true;
}

/** A notice up for hall `job` whose vote you've voted in, or that is over: taken away. */
function settleNotices(engine, job, view) {
  for (const [key, n] of [...notices]) {
    if (n.job !== job) continue;
    if (view.vote && !view.vote.mine && voteNoticeKey(job, view) === key) continue;
    notices.delete(key);
    if (n.uid) engine?.removePrompt?.(n.uid);
    engine?.setData?.('hallShrineNotice', '');
  }
}

/** Your groups with a hall that has a shrine spot: { id, job, row }. */
function hallGroupsOf(engine) {
  const list = demoOn(engine) ? hallDemoGroups() : online(engine) ? engine.query?.('myGroupList', engine) : null;
  if (!Array.isArray(list)) return null;
  return list.map((g) => ({ id: Number(g?.id) || 0, job: String(g?.hall?.job || ''), row: g })).filter((g) => g.id > 0 && HALL_SHRINE_SPOTS[g.job]);
}

/** Ask hall group `g`'s shrine (the site's view, or the demo's) and show the notice if it is due. */
async function askForNotice(engine, g) {
  if (demoOn(engine)) {
    keep(engine, g.job, hallShrineDemoView(), { notice: true, row: g.row });
    return;
  }
  try {
    keep(engine, g.job, (await siteApi(engine).show(g.id))?.shrine, { notice: true, row: g.row });
  } catch { /* offline: the hall street or the next note asks again */ }
}

/** Log-in: once a session, each of your hall groups' shrines (as soon as your group list has come). */
function checkGroups(engine) {
  // Each tick until the list comes, then a look a second for a group joined later.
  if (Date.now() - checkAt < 1000) return;
  const groups = hallGroupsOf(engine);
  if (!groups) return;
  checkAt = Date.now();
  for (const g of groups) {
    if (checkedGroups.has(g.id)) continue;
    checkedGroups.add(g.id);
    askForNotice(engine, g);
  }
}

/** A note on a group's channel ("group:<id>"): that group's shrine asked again (at most every 5 s). */
function heardGroupNote(engine, channel) {
  const m = /^group:(\d+)$/.exec(channel);
  if (!m) return;
  const g = (hallGroupsOf(engine) || []).find((x) => x.id === Number(m[1]));
  if (!g || Date.now() - (noted.get(g.id) || 0) < 5000) return;
  noted.set(g.id, Date.now());
  askForNotice(engine, g);
}

/* ------------------------------------------------------------------ */
/* I427: the shrine plinth (before the group has a Giant)              */
/* ------------------------------------------------------------------ */

const PLINTH_CLASS = 'group_hall_shrine_plinth';
const PLINTH_SCALE = 0.78; // the shrine's own (game.js spawnShrine)

function clearPlinth(engine) {
  if (!plinth) return;
  if (plinth.target) engine?.unregister?.(plinth.target);
  if (plinth.root && !plinth.root.destroyed) plinth.root.destroy({ children: true });
  plinth = null;
  engine?.setData?.('hallShrinePlinth', '');
}

/** Should the plinth stand here: the hall street, its view says no Giant yet, and you are a member. */
function plinthWanted(engine) {
  const job = hallHere(engine);
  if (!job || engine?.transientInstance?.()) return '';
  const view = views.get(job);
  return view && !view.giant && myGroupRow(engine, job) ? job : '';
}

/** The empty dais at the shrine's spot (its bottom on the floor), a target with the vote. */
function dressPlinth(engine) {
  const job = plinthWanted(engine);
  if (plinth && plinth.job !== job) clearPlinth(engine);
  if (plinth && !plinth.cloth) plinth.cloth = askCloth(engine, plinth.job, plinth.art);
  if (!job || plinth || !engine.PIXI || !engine.entityLayer) return;
  const spot = HALL_SHRINE_SPOTS[job];
  const B = streetHere?.bounds || { l: -3000, t: -1000 };
  const x = spot.x - (Number(B.l) || 0);
  const floor = floorYAt(engine.platforms || [], x, spot.nearY - (Number(B.t) || 0));
  const A = HALL_SHRINE_DAIS_ART;
  const root = new engine.PIXI.Container();
  root.label = 'group-hall-shrine-plinth';
  const art = new engine.PIXI.Sprite(textureFromUrl(A.url));
  // Scaled, not sized (a sprite sized before its picture loads keeps the wrong size): the @3x file draws at its 1x size.
  art.scale.set(PLINTH_SCALE);
  art.x = -A.stand.x * PLINTH_SCALE;
  art.y = -A.h * PLINTH_SCALE;
  root.addChild(art);
  root.x = x;
  root.y = floor;
  root.zIndex = itemZ('npc_shrine_cosma', 8) - 0.01;
  root._worldHitW = A.w * PLINTH_SCALE;
  root._worldHitH = A.h * PLINTH_SCALE;
  engine.entityLayer.addChild(root);
  const target = engine.register?.({ featureId: GROUP_HALL_SHRINE_FEATURE_ID, classId: PLINTH_CLASS, label: HALL_SHRINE_TEXT.plinth, subtitle: HALL_SHRINE_TEXT.plinthSub, sprite: root, hallPlinth: job }) || null;
  plinth = { job, root, art, target, x, y: floor, cloth: askCloth(engine, job, art) };
  engine.setData?.('hallShrinePlinth', `on:${Math.round(x)}:${Math.round(floor)}`);
}

function plinthVerbsFor(engine, target) {
  const job = target?.hallPlinth;
  if (!job || job !== hallHere(engine)) return null;
  const row = myGroupRow(engine, job);
  if (!row) return null;
  return plinthVerbs(views.get(job), { lead: isLead(row) }).map((v, i) => ({ ...v, enabled: true, energy: 0, durationMs: 0, primary: i === 0 }));
}

function runPlinthVerb(engine, target, verbId) {
  const job = target?.hallPlinth;
  const gid = myGroupRow(engine, job)?.id;
  if (verbId === VERBS.vote) openVote(engine, job, gid);
  else if (verbId === VERBS.open) openVoteNow(engine, job, gid);
  else if (verbId === VERBS.look) openLook(engine, job);
  else return false;
  return true;
}

/* ------------------------------------------------------------------ */
/* Menu > Groups                                                       */
/* ------------------------------------------------------------------ */

function el(tag, attrs = {}, text = '') {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, String(v));
  if (text) e.textContent = text;
  return e;
}

/** The group's shrine under its row in Menu > Groups ({ group } the site's row with its hall). */
function groupSection(args, engine) {
  const g = args?.group;
  const job = String(g?.hall?.job || '');
  if (!job || !HALL_SHRINE_SPOTS[job] || typeof document === 'undefined') return null;
  const box = el('div', { class: 'grp-shrine', 'data-group-shrine': job });
  box.append(el('h4', {}, HALL_SHRINE_TEXT.section));
  const fill = (view) => {
    box.querySelectorAll('[data-shrine-row], [data-shrine-actions]').forEach((n) => n.remove());
    for (const r of shrineRows(view)) {
      const row = el('p', { 'data-shrine-row': r.key });
      if (r.icon) {
        const img = el('img', { src: r.icon, alt: '', width: '20', height: '20', class: 'grp-shrine-emblem' });
        row.append(img, document.createTextNode(' '));
      }
      row.append(document.createTextNode(r.note ? `${r.name}: ${r.note}` : r.name));
      box.append(row);
    }
    const actions = el('div', { class: 'sw-inl', 'data-shrine-actions': '' });
    if (view.vote) {
      const b = el('button', { type: 'button', class: 'sw-btn is-primary', 'data-shrine-vote': job }, HALL_SHRINE_TEXT.vote);
      b.addEventListener('click', () => openVote(engine, job, g.id));
      actions.append(b);
    } else if (isLead(g) && view.nextVote <= Date.now()) {
      const b = el('button', { type: 'button', class: 'sw-btn', 'data-shrine-open': job }, HALL_SHRINE_TEXT.openVote);
      b.addEventListener('click', () => openVoteNow(engine, job, g.id).then(() => fill(views.get(job) || shrineView(null))));
      actions.append(b);
    }
    if (actions.childNodes.length) box.append(actions);
  };
  const have = views.get(job);
  if (have) fill(have);
  else box.append(el('p', { 'data-shrine-row': 'loading' }, '...'));
  // The Groups window draws its rows again on every refresh: ask the site at most every 15 s a hall.
  if (have && Date.now() - (asked.get(job) || 0) < 15_000) return [box];
  asked.set(job, Date.now());
  (async () => {
    let view = null;
    if (demoOn(engine)) view = keep(engine, job, hallShrineDemoView());
    else {
      try {
        view = keep(engine, job, (await siteApi(engine).show(g.id))?.shrine);
      } catch { /* the rows above stand */ }
    }
    if (view) fill(view);
  })();
  return [box];
}

/* ------------------------------------------------------------------ */
/* QA                                                                  */
/* ------------------------------------------------------------------ */

function autoplay(engine) {
  if (autoplayed || !demoOn(engine)) return;
  const want = engine.param?.('hallshrineautoplay');
  const job = hallHere(engine);
  if (!want || !job || !views.get(job)) return;
  autoplayed = true;
  const gid = (hallDemoGroups() || [])[0]?.id || 1;
  // G971: the one step is logged only once the shrine's own `last` says it happened.
  const log = autoplayLog([want]);
  const done = {
    look: () => last === 'look',
    vote: () => last === 'vote:open',
    open: () => last === 'opened',
    bless: () => /^blessed:/.test(last),
    give: () => /^gave:[1-9]/.test(last),
    plinth: () => last === 'vote:open' || last === 'opened' || last === 'look',
  };
  setTimeout(async () => {
    if (want === 'look') openLook(engine, job);
    else if (want === 'vote') await openVote(engine, job, gid);
    else if (want === 'open') await openVoteNow(engine, job, gid);
    else if (want === 'bless') askBlessing(engine, job);
    else if (want === 'give') gave(engine, views.get(job)?.giant, 120);
    else if (want === 'plinth' && plinth?.target) {
      const first = plinthVerbsFor(engine, plinth.target)?.[0];
      if (first) await runPlinthVerb(engine, plinth.target, first.id);
    }
    log.step(want, Boolean(done[want]?.()));
    engine.setData?.('hallShrineAutoplay', log.finish('done'));
  }, 400);
}

/* ------------------------------------------------------------------ */
/* The feature                                                         */
/* ------------------------------------------------------------------ */

export const groupHallShrineFeature = {
  id: GROUP_HALL_SHRINE_FEATURE_ID,

  /** group-hall-street-feature's ecologyOverride asks: the shrine on hall `job`'s street. */
  hallShrinePlace(job, street, engine) {
    return shrinePlace(engine, job, street);
  },

  /** Is perk `id` unlocked for hall `job`'s group (machine-rooms-feature: 'bonus')? */
  hallShrinePerk(id, job) {
    return hasPerk(views.get(String(job || '')), String(id || '')) || null;
  },

  /** Menu > Groups: the shrine under a group's row (groups-feature expandFor). */
  groupHallExtras(args, engine) {
    return groupSection(args, engine);
  },

  onStreetEnter(street, engine) {
    clearPlinth(engine);
    streetHere = street || null;
    if (online(engine)) bind(engine);
    const job = syncJobHere(engine);
    if (job) sync(engine, job);
    publish(engine);
  },

  onTick(_dtMs, _now, engine) {
    if (!exposed) {
      exposed = true;
      // QA (local hosts and solo only, js/qa-gate.js): what the shrine knows here.
      exposeQA('groddleHallShrine', {
        state: () => {
          const job = syncJobHere(engine);
          const shrine = engine.entityLayer?.children?.find((c) => c?._hallDais);
          const crest = engine.entityLayer?.children?.filter((c) => c?.label === 'hall-sign-crest').map((c) => [Math.round(c.x), Math.round(c.y), Math.round(c.height), c.zIndex, c.visible]);
          return { job, here: hallHere(engine), view: views.get(job) || null, owner: ownerOf(engine, job), member: myGroupRow(engine, job), synced, last, blessedDays: { ...blessedDays }, dais: shrine ? { crest: shrine._hallDaisCrest === true, zIndex: shrine._hallDais.zIndex, signs: crest } : null };
        },
      });
    }
    if (online(engine)) {
      bind(engine);
      // Online the hall work turns on with the server's hello, after the street was entered: ask
      // once the socket is up on each street (and again on a new socket).
      const c = client(engine);
      const job = syncJobHere(engine);
      const key = `${engine.streetTsid}|${c?.id ?? ''}`;
      if (job && c?.state === 'online' && synced !== key) {
        synced = key;
        sync(engine, job);
      }
    }
    if (lotHere(engine)) dressLotSign(engine);
    if (hallHere(engine)) dressDais(engine);
    if (plinth || hallHere(engine)) dressPlinth(engine);
    checkGroups(engine);
    autoplay(engine);
  },

  onStreetClear(engine) {
    clearPlinth(engine);
  },

  /** The shrine plinth's verbs (I427). */
  verbsFor(target, engine) {
    if (target?.featureId !== GROUP_HALL_SHRINE_FEATURE_ID) return null;
    return plinthVerbsFor(engine, target) || [];
  },

  runVerb(target, verbId, engine) {
    if (target?.featureId !== GROUP_HALL_SHRINE_FEATURE_ID) return false;
    return runPlinthVerb(engine, target, verbId);
  },

  /** A donation at the group's shrine (game.js doShrineDonation's quest events). */
  onEvent(counter, amount, engine) {
    const m = /^favor_daily:([a-z]+)$/.exec(String(counter || ''));
    if (m) gave(engine, m[1], amount);
  },

  decorateVerbs(target, verbs, engine) {
    const job = groupShrine(target, engine);
    if (!job || !Array.isArray(verbs)) return null;
    const row = myGroupRow(engine, job);
    if (!row) return null;
    const view = views.get(job);
    const T = HALL_SHRINE_TEXT;
    const out = [...verbs, { id: VERBS.look, label: T.look, tooltip: T.lookTip, enabled: true, sort: 60, energy: 0, durationMs: 0 }];
    if (hasPerk(view, 'blessing')) out.push({ id: VERBS.bless, label: T.bless, tooltip: T.blessTip, enabled: !view.blessed, reason: view.blessed ? T.blessedToday : '', sort: 61, energy: 0, durationMs: 0 });
    if (view?.vote) out.push({ id: VERBS.vote, label: T.voteVerb, tooltip: T.voteTip, enabled: true, sort: 62, energy: 0, durationMs: 0 });
    else if (isLead(row) && view && view.nextVote <= Date.now()) out.push({ id: VERBS.open, label: T.openVote.toLowerCase(), tooltip: T.openVoteTip, enabled: true, sort: 63, energy: 0, durationMs: 0 });
    return out;
  },

  runVerbOverride(target, verbId, engine) {
    if (!Object.values(VERBS).includes(verbId)) return null;
    const job = groupShrine(target, engine);
    if (!job) return null;
    const gid = myGroupRow(engine, job)?.id;
    if (verbId === VERBS.look) openLook(engine, job);
    else if (verbId === VERBS.vote) openVote(engine, job, gid);
    else if (verbId === VERBS.open) openVoteNow(engine, job, gid);
    else if (verbId === VERBS.bless) askBlessing(engine, job);
    return true;
  },

  save() {
    const out = { version: 2, blessedDays: { ...blessedDays } };
    if (noticeOff.length) out.voteNoticeOff = [...noticeOff];
    return out;
  },

  restore(slice) {
    blessedDays = cleanBlessedDays(slice?.blessedDays);
    const rawLegacy = slice?.blessedDay;
    legacyBlessedDay = (typeof rawLegacy === 'number' && Number.isFinite(rawLegacy))
      ? rawLegacy
      : (typeof rawLegacy === 'string' && rawLegacy.trim() !== '' && Number.isFinite(Number(rawLegacy)) ? Number(rawLegacy) : null);
    noticeOff = cleanVoteNoticeOff(slice?.voteNoticeOff);
  },

  /** Tests and QA. */
  _state() {
    return { views: Object.fromEntries(views), planned, blessedDays: { ...blessedDays }, legacyBlessedDay, last, noticeShown: [...noticeShown], noticeOff: [...noticeOff], notices: Object.fromEntries(notices), plinth: plinth ? { job: plinth.job, x: plinth.x, y: plinth.y, target: plinth.target } : null };
  },
  _keep(engine, job, raw) {
    return keep(engine, job, raw);
  },
  _reset() {
    views = new Map();
    planned = null;
    blessedDays = {};
    legacyBlessedDay = null;
    last = '';
    bound = null;
    site = null;
    autoplayed = false;
    asked = new Map();
    synced = '';
    exposed = false;
    noticeShown = new Set();
    noticeOff = [];
    notices = new Map();
    checkedGroups = new Set();
    noted = new Map();
    checkAt = 0;
    plinth = null;
    streetHere = null;
    closeStorageWindow();
  },
};
