/**
 * Badges told to the street online (I820). GameServerJS players/inc_achievements.js 314-315: everyone else
 * in the location reads "<name> just got the <badge> badge!" in their activity log, the badge a link to its
 * page unless it is secret (achievements_linkify 610-620), except players the earner ignores.
 *
 * Badges earned together go as one line: the ones of a moment are gathered, and a returning player's many
 * never fill the list. The realtime server (groddle-afternoon-server badge_news.go) passes
 * {"t":"badge_news","ids":[...]} on to the street, each badge once, with a limit on how often, and leaves
 * out anyone blocked either way. The names and which are secret are this game's own, so an id it does not
 * know says nothing. A server from before it drops the frame.
 *
 * The name's button opens the badge's card in the Badges window (game.js openBadge).
 *
 * Multiplayer only. QA: canvas data badgeNews (the last line).
 */
import { getAchievementCatalog } from '../content-catalogs.js?v=ba5d10d9';

export const BADGE_NEWS_FEATURE_ID = 'badge-news-mp';
/** Badges earned this close together are one line. */
export const GATHER_MS = 2000;
/** At most one line of yours in this long (badge_news.go badgeNewsEvery); badges earned meanwhile join the next. */
export const EVERY_MS = 10_000;
/** News this old (you were not online) is not told. */
export const STALE_MS = 60_000;
/** The ids one frame carries (badge_news.go badgeNewsMax). */
const MAX_IDS = 60;

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * PURE: the street's line, { text, html }, or null with no badge this game knows. `badges` are
 * [{ id, name, secret }], `n` how many were earned (those past the named ones are a number).
 */
export function badgeNewsLine(who, badges = [], n = badges.length) {
  if (!who || !badges.length) return null;
  const more = Math.max(0, Math.floor(Number(n) || 0) - badges.length);
  const many = badges.length + more > 1;
  const say = (names) => {
    const list = more ? [...names, `${more} more`] : names;
    const joined = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0];
    return ` just got the ${joined} badge${many ? 's' : ''}!`;
  };
  return {
    text: who + say(badges.map((b) => b.name)),
    html: `<span>${esc(who)}${say(badges.map((b) => (b.secret ? esc(b.name) : `<button type="button" class="badge-news" data-badge-news="${esc(b.id)}">${esc(b.name)}</button>`)))}</span>`,
  };
}

/** PURE: the badges of a server's ids that this game knows. */
export function knownBadges(ids, catalog = getAchievementCatalog()) {
  return (Array.isArray(ids) ? ids : []).filter((id) => typeof id === 'string' && Object.hasOwn(catalog, id)).slice(0, 3)
    .map((id) => ({ id, name: String(catalog[id].name || catalog[id].title || 'Achievement'), secret: catalog[id].isSecret === true }));
}

let client = null;
let engineRef = null;
let bound = false;
/** Your badges not told yet, the ms since the first, and the ms since the last line went. */
let waiting = [];
let waitedMs = 0;
let sinceMs = EVERY_MS;

function ensure(engine) {
  if (client) return client;
  const c = engine.query?.('realtimeClient');
  if (!c) return null;
  client = c;
  client.on('msg:badge_news', (msg) => {
    if (engine.query?.('realtimeHidden', Number(msg?.id) || 0) === true) return;
    const badges = knownBadges(msg?.ids);
    const unknown = (Array.isArray(msg?.ids) ? msg.ids.length : 0) - badges.length;
    const line = badgeNewsLine(String(msg?.name || '').trim(), badges, (Number(msg?.n) || 0) - unknown);
    if (!line) return;
    engine.pushActivity?.(line);
    engine.setData?.('badgeNews', line.text);
  });
  return client;
}

export const badgeNewsMpFeature = {
  id: BADGE_NEWS_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    if (bound || typeof document === 'undefined') return;
    bound = true;
    document.addEventListener('click', (e) => {
      const id = e.target?.closest?.('[data-badge-news]')?.dataset.badgeNews;
      if (id && Object.hasOwn(getAchievementCatalog(), id)) engineRef?.openBadge?.(id);
    });
  },

  /** game.js announceAchievementUpdates: the badges just earned. */
  badgesEarned(ids, engine) {
    if (engine?.mode !== 'multiplayer' || !engine.started) return;
    if (!waiting.length) waitedMs = 0;
    for (const id of ids) if (!waiting.includes(id) && waiting.length < MAX_IDS) waiting.push(id);
  },

  onTick(dtMs, _now, engine) {
    if (engine?.mode !== 'multiplayer' || !engine.started) return;
    const c = ensure(engine);
    sinceMs += dtMs;
    if (!waiting.length) return;
    waitedMs += dtMs;
    if (waitedMs > STALE_MS) {
      waiting = [];
      return;
    }
    if (waitedMs < GATHER_MS || sinceMs < EVERY_MS || c?.state !== 'online') return;
    if (c.send('badge_news', { ids: waiting }) === false) return;
    waiting = [];
    sinceMs = 0;
  },

  /** Tests. */
  _reset() {
    client = null;
    waiting = [];
    waitedMs = 0;
    sinceMs = EVERY_MS;
  },
};
