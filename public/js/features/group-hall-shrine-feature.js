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
 *
 * QA (solo): ?autostart=1&fresh=1&questoffer=off&halldemo=built&hallstart=shrine&hallshrine=<stage>
 * (js/hall-shrine-demo.js: none | vote | chosen | blessing | emblem | bonus | blessing2) and
 * &hallgiant=<giant>; &hallshrineautoplay=look|vote|open|bless|give opens or runs that. Canvas data:
 * hallShrine (the hall job here, else ''), hallShrineGiant, hallShrineFavor, hallShrinePerks,
 * hallShrineVote (open:<votes>|''), hallShrineLast, hallShrineEmblem (the lot sign's emblem giant), hallShrineAutoplay (the step log's word).
 */

import { HALL_SHRINE_DAIS_ART, HALL_SHRINE_GIANTS, HALL_SHRINE_PERKS, HALL_SHRINE_SPOTS, HALL_SHRINE_TEXT, daisPlacement, emblemIcon, giantName, hasPerk, shrineRows, shrineSub, shrineView } from '../group-hall-shrine.js?v=d63060d1';
import { hallShrineDemo, hallShrineDemoFrom, hallShrineDemoView } from '../hall-shrine-demo.js?v=bb35a7ec';
import { hallDemo, hallDemoGroups } from '../hall-demo.js?v=0f59de58';
import { HALL_STREET_JOBS, hallStreetJob } from '../group-hall-street.js?v=ea3f9b7b';
import { floorYAt, hallFeatures } from '../group-hall-lot.js?v=bf0ae0dc';
import { gainMetabolic } from '../metabolics.js?v=48f784bf';
import { isLoaded, onLoaded, textureFromUrl } from '../textures.js?v=a795644d';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { announceCharacterChanged, characterHeaders, characterOf, isCharacterChanged } from '../character-guard.js?v=510034a7';
import { exposeQA } from '../qa-gate.js?v=f4e2cd82';
import { autoplayLog } from '../autoplay-log.js?v=55bb4823';
import { openListDialog, openPickDialog, closeStorageWindow } from '../ui/storage-windows.js?v=1b35167e';

export const GROUP_HALL_SHRINE_FEATURE_ID = 'group-hall-shrine';

const VERBS = Object.freeze({ look: 'hall_shrine_look', vote: 'hall_shrine_vote', open: 'hall_shrine_open', bless: 'hall_shrine_bless' });
const EMBLEM_LABEL = 'group-hall-shrine-emblem';

let views = new Map(); // hall job -> shrine view (js/group-hall-shrine.js shrineView)
let planned = null; // { tsid, giant }: the giant the hall street was planned with
let blessedDay = null; // the game day this save last applied a blessing
let last = '';
let bound = null;
let site = null;
let autoplayed = false;
let exposed = false;
let synced = ''; // the street (and socket) this page last asked the server about
let asked = new Map(); // hall job -> when Menu > Groups last asked the site for its shrine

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

/** The hall job whose lot stands on the street here ('' elsewhere). */
function lotHere(engine) {
  const t = String(engine?.streetTsid || '').slice(1);
  if (!t) return '';
  for (const [job, row] of Object.entries(HALL_STREET_JOBS)) if (row.lot.slice(1) === t && HALL_SHRINE_SPOTS[job]) return job;
  return '';
}

/** The owning group of hall `job` ({ id, name }), or null. */
function ownerOf(engine, job) {
  return engine?.query?.('groupHallOwner', job)?.group || null;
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

/** Keep `raw` as hall `job`'s shrine; replans the hall street when its Giant changed. */
function keep(engine, job, raw) {
  if (!job || !raw) return null;
  const view = shrineView(raw);
  views.set(String(job), view);
  publish(engine);
  replanIfGiantChanged(engine);
  return view;
}

/** Ask for hall `job`'s shrine: the demo's, the server's (on a socket), or the site's. */
async function sync(engine, job, gid = 0) {
  if (!job) return null;
  if (demoOn(engine)) return keep(engine, job, hallShrineDemoView());
  const c = client(engine);
  if (c?.state === 'online') {
    c.send('hall_shrine_sync', { job: String(job) });
    return views.get(String(job)) || null;
  }
  const id = gid || ownerOf(engine, job)?.id;
  if (!id) return null;
  try {
    const a = await siteApi(engine).show(id);
    return keep(engine, job, a?.shrine);
  } catch {
    return null;
  }
}

function bind(engine) {
  const c = client(engine);
  if (!c || bound === c) return;
  bound = c;
  c.on('hello', () => { synced = ''; });
  c.on('msg:hall_shrine', (msg) => keep(engine, String(msg?.job || ''), msg?.shrine));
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
    // icon at 0.75, a medallion stood on the middle of the sign's top (the board is the sign's first
    // child, its top edge at its y; the hall's name sign's beam, or the lot's plain sign).
    const board = sign.children.find((c) => c?.label !== EMBLEM_LABEL);
    const top = Number(board?.y) || -109;
    const k = 0.75;
    pic.scale.set(k);
    pic.x = -(46 * k) / 2;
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
  shrine.y = at.shrineY;
  shrine._hallDaisCrest = askCrest(engine, job, dais, at);
  engine.setData?.('hallShrineDais', `on:${Math.round(at.medallion.x)}:${Math.round(at.y + at.h - at.shrineY)}`);
}

/** The group's crest in the dais's medallion (stage 3 on and the group has one): true once placed. */
function askCrest(engine, job, dais, at) {
  const m = at.medallion;
  return engine.query?.('hallSignShown', { job, x: m.x, y: m.y + m.size * 0.42, at: 'over', size: Math.round(m.size * 0.84), z: dais.zIndex + 0.005 }, engine) === true;
}

function publish(engine) {
  const job = hallHere(engine) || lotHere(engine);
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

/** The server's yes: the blessing, once a game day for this save. */
function blessed(engine, msg) {
  const day = Number(msg?.day);
  if (Number.isFinite(day) && blessedDay === day) {
    last = 'blessed:again';
    engine.toast?.(HALL_SHRINE_TEXT.blessedToday, 3200);
    publish(engine);
    return;
  }
  blessedDay = Number.isFinite(day) ? day : blessedDay;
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
  };
  setTimeout(async () => {
    if (want === 'look') openLook(engine, job);
    else if (want === 'vote') await openVote(engine, job, gid);
    else if (want === 'open') await openVoteNow(engine, job, gid);
    else if (want === 'bless') askBlessing(engine, job);
    else if (want === 'give') gave(engine, views.get(job)?.giant, 120);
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
    if (online(engine)) bind(engine);
    const job = hallHere(engine) || lotHere(engine);
    if (job) sync(engine, job);
    publish(engine);
  },

  onTick(_dtMs, _now, engine) {
    if (!exposed) {
      exposed = true;
      // QA (local hosts and solo only, js/qa-gate.js): what the shrine knows here.
      exposeQA('groddleHallShrine', {
        state: () => {
          const job = hallHere(engine) || lotHere(engine);
          const shrine = engine.entityLayer?.children?.find((c) => c?._hallDais);
          const crest = engine.entityLayer?.children?.filter((c) => c?.label === 'hall-sign-crest').map((c) => [Math.round(c.x), Math.round(c.y), Math.round(c.height), c.zIndex, c.visible]);
          return { job, here: hallHere(engine), view: views.get(job) || null, owner: ownerOf(engine, job), member: myGroupRow(engine, job), synced, last, blessedDay, dais: shrine ? { crest: shrine._hallDaisCrest === true, zIndex: shrine._hallDais.zIndex, signs: crest } : null };
        },
      });
    }
    if (online(engine)) {
      bind(engine);
      // Online the hall work turns on with the server's hello, after the street was entered: ask
      // once the socket is up on each street (and again on a new socket).
      const c = client(engine);
      const job = hallHere(engine) || lotHere(engine);
      const key = `${engine.streetTsid}|${c?.id ?? ''}`;
      if (job && c?.state === 'online' && synced !== key) {
        synced = key;
        sync(engine, job);
      }
    }
    if (lotHere(engine)) dressLotSign(engine);
    if (hallHere(engine)) dressDais(engine);
    autoplay(engine);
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
    return { version: 1, blessedDay };
  },

  restore(slice) {
    blessedDay = Number.isFinite(Number(slice?.blessedDay)) && slice?.blessedDay !== null ? Number(slice.blessedDay) : null;
  },

  /** Tests and QA. */
  _state() {
    return { views: Object.fromEntries(views), planned, blessedDay, last };
  },
  _keep(engine, job, raw) {
    return keep(engine, job, raw);
  },
  _reset() {
    views = new Map();
    planned = null;
    blessedDay = null;
    last = '';
    bound = null;
    site = null;
    autoplayed = false;
    asked = new Map();
    synced = '';
    exposed = false;
    closeStorageWindow();
  },
};
