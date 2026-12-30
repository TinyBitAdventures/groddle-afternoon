/**
 * I502 (Austin 2026-12-20, W13; simplified 2026-12-27): the Home window's extra abodes and its slot cards.
 *
 * Three abode kinds: House (your home street / Quarter lot, plus any estate), Apartment, and Treehouse.
 * Everyone starts with 1 of each (3 base total, with your starter house already counting as 1/1). Two deeds
 * add slots of any kind: A Second Key (+1, 25,000 currants, level 25) and Master of Many Doors (+2, 75,000
 * currants, level 35, after the first) up to 6 abodes total. The rules and the sale are
 * features/quarter-feature.js's and the site's (src/Quarter.php); this module only draws them:
 *  - abodeRows: one row for each abode of a kind you hold two or more of (one of a kind keeps its own row, as before;
 *    a model home has its row here from the first), each with Teleport and Sell (the sale is asked at the abode's door, so its checks are the door's own).
 *  - abodeDeedModel: the base slots, what is held and the two deeds, each unlocked, ready to buy, short of
 *    currants, or locked with what it still needs.
 *  - abodeSlotsHtml: the fold under the places list.
 * Pure: no DOM, no engine.
 */

export const ABODE_KINDS = Object.freeze(['lot', 'apartment', 'treehouse', 'model']);
/** The 3 abode slot kinds: house (`lot`), apartment, treehouse. */
export const ABODE_SLOT_KINDS = Object.freeze(['lot', 'apartment', 'treehouse']);

export const ABODE_TEXT = Object.freeze({
  kind: Object.freeze({ lot: 'Quarter lot', apartment: 'Apartment', treehouse: 'Treehouse', model: 'Estate' }),
  slotKind: Object.freeze({ lot: 'Home', apartment: 'Apartment', treehouse: 'Treehouse' }),
  kinds: Object.freeze({ lot: 'Quarter lots', apartment: 'Apartments', treehouse: 'Treehouses', model: 'Estates' }),
  extraOf: (kind, i, n) => `${ABODE_TEXT.kind[kind] || 'Abode'} ${i} of ${n}`,
  go: 'Teleport',
  goTip: (label) => `Teleport to the door of ${label}`,
  sell: 'Sell',
  sellTip: (label) => `Go to the door of ${label} and sell it there`,
  fold: 'Abode slots',
  held: (held, cap) => `${held} of ${cap}`,
  base: 'Everyone',
  baseNote: 'One of each kind',
  deedSlots: (n) => `+${n} abode${n === 1 ? '' : 's'} of any kind`,
  price: (n) => `${n.toLocaleString('en-US')} currants`,
  level: (n) => `Level ${n}`,
  unlocked: 'Unlocked',
  buy: 'Buy deed',
  buyTip: (title, price) => `Buy the ${title} deed for ${price.toLocaleString('en-US')} currants`,
  needQuest: (title) => `Finish the quest ${title}`,
  needLevel: (n) => `Reach level ${n}`,
  needTier: 'Unlock the first deed',
  needCurrants: (n) => `${n.toLocaleString('en-US')} more currants`,
  // #1732, #1738: what a For Sale sign says after "sell it first": the other way, a deed.
  hintBuy: (title, price) => `Or keep it and own another: buy the ${title} deed (${price.toLocaleString('en-US')} currants) in Your places, under Abode slots (X, then Shift+H).`,
  hintQuest: (title) => `Or keep it and own another: finish the quest ${title}.`,
  hintLevel: (title, n) => `Or keep it and own another: reach level ${n} for the ${title} deed.`,
  // When the occupied base slot is your starter house (which can't be sold).
  hintUnlockBuy: (title, price) => `Buy the ${title} deed (${price.toLocaleString('en-US')} currants) in Your places, under Abode slots (X, then Shift+H).`,
  hintUnlockQuest: (title) => `Finish the quest ${title} to unlock an extra abode slot.`,
  hintUnlockLevel: (title, n) => `Reach level ${n} for the ${title} deed.`,
  bonus: (used, free) => `Extra slots: ${used} used, ${free} free`,
});

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const sameBody = (a, b) => Boolean(a && b) && String(a).slice(1) === String(b).slice(1);

/** One holding's id in the window ("apartment:GDO...:240"). */
export function abodeId(h) {
  return `${h?.kind || 'lot'}:${h?.street || ''}:${Number(h?.lot) || 0}`;
}

/**
 * The rows for kinds held twice or more, and for every model home (`holdings`: { kind, street, lot, label, paid }), in kind order and each
 * kind by its label, numbered "Apartment 1 of 2". `here`: the abode you stand in ({ kind, street, lot } or for a
 * treehouse { kind, street, label }, which has no lot), marked `here` and given no Teleport. `all` lists a kind
 * held once too (I947, js/places-signpost.js).
 */
export function abodeRows(holdings = [], here = null, { all = false } = {}) {
  const list = (Array.isArray(holdings) ? holdings : []).filter((h) => h && ABODE_KINDS.includes(h.kind) && h.street && Number(h.lot) > 0);
  const rows = [];
  for (const kind of ABODE_KINDS) {
    const mine = list.filter((h) => h.kind === kind).sort((a, b) => String(a.label).localeCompare(String(b.label), 'en', { numeric: true }));
    if (mine.length < (all || kind === 'model' ? 1 : 2)) continue;
    mine.forEach((h, i) => {
      const isHere = Boolean(here) && here.kind === kind && sameBody(here.street, h.street)
        && (here.lot ? Number(here.lot) === Number(h.lot) : !here.label || here.label === h.label);
      rows.push({
        id: abodeId(h),
        kind,
        street: h.street,
        lot: Number(h.lot),
        label: String(h.label || ''),
        sub: mine.length > 1 ? ABODE_TEXT.extraOf(kind, i + 1, mine.length) : ABODE_TEXT.kind[kind],
        paid: Math.max(0, Math.floor(Number(h.paid) || 0)),
        here: isHere,
        // R99: its own room, and so its own door setting (js/home-rooms.js placeName).
        room: Number(h.room) || 0,
      });
    });
  }
  return rows;
}

/** The kinds `abodeRows` lists (their single-holding rows in the window give way to these). */
export function multiKinds(rows = []) {
  return new Set(rows.map((r) => r.kind));
}

/**
 * The slot fold's model from quarter-feature getAbodeSlots (`slots`: counts, bonusUnlocked, bonusUsed,
 * bonusRemaining, totalHeld, totalCapacity, tiers [{ tier, unlocked }]) and the deeds (`deeds`: ABODE_DEED_TIERS),
 * with what the player has: `completed` quest ids, `level`, and `currants`.
 */
export function abodeDeedModel(slots, deeds = [], { completed = [], level = 1, currants = 0 } = {}) {
  const s = slots || {};
  const counts = { lot: 1, apartment: 0, treehouse: 0, ...(s.counts || {}) };
  const unlockedTiers = new Set((s.tiers || []).filter((t) => t?.unlocked).map((t) => Number(t.tier)));
  const done = new Set(Array.isArray(completed) ? completed : []);
  const purse = Math.max(0, Math.floor(Number(currants) || 0));
  const lvl = Math.max(1, Math.floor(Number(level) || 1));
  const cards = deeds.map((d) => {
    const unlocked = unlockedTiers.has(d.tier);
    const needs = [];
    if (!unlocked) {
      if (d.requiresTier && !unlockedTiers.has(d.requiresTier)) needs.push(ABODE_TEXT.needTier);
      if (!done.has(d.quest)) needs.push(ABODE_TEXT.needQuest(d.title));
      if (lvl < d.minLevel) needs.push(ABODE_TEXT.needLevel(d.minLevel));
    }
    const short = Math.max(0, d.price - purse);
    const state = unlocked ? 'unlocked' : needs.length ? 'locked' : short > 0 ? 'short' : 'ready';
    if (state === 'short') needs.push(ABODE_TEXT.needCurrants(short));
    return { tier: d.tier, title: d.title, slots: d.slots, price: d.price, minLevel: d.minLevel, state, needs };
  });
  const totalHeld = Number(s.totalHeld) || counts.lot + counts.apartment + counts.treehouse;
  return {
    counts,
    base: { lot: 1, apartment: 1, treehouse: 1, ...(s.base || {}) },
    totalHeld,
    totalCapacity: Number(s.totalCapacity) || 3,
    bonusUnlocked: Number(s.bonusUnlocked) || 0,
    bonusUsed: Number(s.bonusUsed) || 0,
    bonusRemaining: Number(s.bonusRemaining) || 0,
    cards,
    // Open by itself when a deed can be bought now.
    open: cards.some((c) => c.state === 'ready'),
  };
}

/**
 * #1732, #1738: a refused buy ("You already own an apartment, which you'll need to sell") named only the sale,
 * so players who had finished A Second Key never found its deed. The next deed's step in words, '' with every
 * deed bought or no model. `m`: abodeDeedModel. `sellable`: false when blocked by the starter house (which can't be sold).
 */
export function abodeDeedHint(m, { sellable = true } = {}) {
  const c = m?.cards?.find((card) => card.state !== 'unlocked');
  if (!c) return '';
  if (c.state !== 'locked') return sellable ? ABODE_TEXT.hintBuy(c.title, c.price) : ABODE_TEXT.hintUnlockBuy(c.title, c.price);
  const needQuest = c.needs.includes(ABODE_TEXT.needQuest(c.title));
  if (sellable) return needQuest ? ABODE_TEXT.hintQuest(c.title) : ABODE_TEXT.hintLevel(c.title, c.minLevel);
  return needQuest ? ABODE_TEXT.hintUnlockQuest(c.title) : ABODE_TEXT.hintUnlockLevel(c.title, c.minLevel);
}

/**
 * The fold under the Home window's places: the 3 base slots (House, Apartment, Treehouse), the deeds, and the extra
 * slots line. `open`: as the player has it while the window draws again (a deed just bought keeps its Unlocked in view);
 * without it, the model's own.
 */
export function abodeSlotsHtml(m, { open = m?.open } = {}) {
  if (!m) return '';
  const kindChip = (kind) => {
    const n = m.counts[kind] || 0;
    const base = m.base[kind] || 1;
    const extra = Math.max(0, n - base);
    return `<li class="abode-kind${n ? ' is-held' : ''}" data-abode-kind="${kind}"><span>${esc(ABODE_TEXT.slotKind[kind] || ABODE_TEXT.kind[kind])}</span><b>${n}/${base}${extra ? ` <small>+${extra}</small>` : ''}</b></li>`;
  };
  const card = (c) => {
    const action = c.state === 'ready'
      ? `<button type="button" class="btn-glitch-primary abode-deed-buy" data-abode-deed="${c.tier}" title="${esc(ABODE_TEXT.buyTip(c.title, c.price))}">${esc(ABODE_TEXT.buy)}</button>`
      : c.state === 'unlocked' ? `<span class="abode-deed-badge">${esc(ABODE_TEXT.unlocked)}</span>` : '';
    const needs = c.needs.length ? `<ul class="abode-deed-needs">${c.needs.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : '';
    return `<li class="abode-deed is-${c.state}" data-abode-tier="${c.tier}" data-abode-state="${c.state}">
        <span class="abode-deed-plus" aria-hidden="true">+${c.slots}</span>
        <span class="abode-deed-words"><strong>${esc(c.title)}</strong><small>${esc(ABODE_TEXT.deedSlots(c.slots))} · ${esc(ABODE_TEXT.price(c.price))} · ${esc(ABODE_TEXT.level(c.minLevel))}</small>${needs}</span>
        ${action}
      </li>`;
  };
  return `<details class="abode-slots" data-abode-slots${open ? ' open' : ''}>
      <summary><span>${esc(ABODE_TEXT.fold)}</span><span class="abode-slots-count" data-abode-held>${esc(ABODE_TEXT.held(m.totalHeld, m.totalCapacity))}</span></summary>
      <div class="abode-base"><span class="abode-base-head">${esc(ABODE_TEXT.base)} <small>${esc(ABODE_TEXT.baseNote)}</small></span>
        <ul class="abode-kinds">${ABODE_SLOT_KINDS.map(kindChip).join('')}</ul></div>
      <ul class="abode-deeds">${m.cards.map(card).join('')}</ul>
      ${m.bonusUnlocked ? `<p class="abode-bonus" data-abode-bonus>${esc(ABODE_TEXT.bonus(m.bonusUsed, m.bonusRemaining))}</p>` : ''}
    </details>`;
}
