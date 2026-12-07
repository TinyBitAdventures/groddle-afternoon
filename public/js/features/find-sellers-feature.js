/**
 * Find Sellers (systems audit 2026-11-29: C-client-ui.md and E-records.md M3): look through every
 * player's Storage Display Box shop for an item, see who sells it, how many and at what price, and go
 * to their home street. The rules and words are js/find-sellers.js, the window
 * js/ui/find-sellers-window.js, the search the site's src/BoxSellers.php (GET groddle/v1/homes/sellers:
 * only boxes set to sell that hold the item now, at the site's price).
 *
 * Where Glitch reached it, and where it is here:
 * - The item card's "Find Sellers" tab (GetInfoDialog.as 340-356, 811-820): the remake's item card is
 *   the pack popover, so a held item's popover has Find Sellers (packVerbs), beside Find auctions.
 * - Any other item: the window's search (ours; Glitch's card opened on any item, from a store, the
 *   encyclopedia or the street).
 * - Visit Home Street (ItemSaleUI.as 37-50, 136-143: houses_visit): the same visit the Buddies and House
 *   Keys windows make (features/neighbours-mp-feature.js visitHome), so the owner's blocks and the
 *   tutorial hold, landing on the Tower floor the box stands on (only Tower boxes are listed, Austin
 *   2026-11-29: Glitch's Tower was public). Off there ("You are already here!"); your own row takes you
 *   home.
 *
 * Solo: no other players' shops, so the popover's Find Sellers is off with the reason (FIND_SELLERS_TEXT
 * solo).
 *
 * QA: window.groddleFindSellers: open(cls), show(answer) (draws a site answer as given, for looking at
 * the window), state(); canvas data findSellers (closed | loading | list:<n> | none | error | solo),
 * findSellersVisit (the owner id of the last Visit).
 */

import { exposeQA } from '../qa-gate.js?v=f4e2cd82';
import { createMinnAccount } from '../minn-account.js?v=d71db200';
import { ITEM_CATALOG, itemIcon } from '../inventory.js?v=a765eb41';
import { displayRefusal, isFurniture } from '../home-decor.js?v=41cfc77d';
import { isBagClass } from '../pack-slots.js?v=9dcb853b';
import { canBeTraded } from '../tradeable.js?v=699b3a7f';
import { FIND_SELLERS_TEXT as T, canSeekSellers, normalizeSellers } from '../find-sellers.js?v=c958ec46';
import { createFindSellersWindow } from '../ui/find-sellers-window.js?v=f028c011';

export const FIND_SELLERS_FEATURE_ID = 'find-sellers';
export const FIND_SELLERS_VERB = 'sellers_find';

let win = null;
let account = null;
let asked = 0;

const online = (engine) => engine?.mode === 'multiplayer';

function seekable(cls) {
  const c = String(cls || '');
  // #922: a tool goes in a box (with its wear), so its sellers are listed; #1055: a copy with words of its
  // own too (with them). `tool`: what a box keeps out whatever the copies (the Crafty Bot, a trophy).
  // A class no vendor buys (sellable false: a Book, the Gazette) is not one the trade table sells.
  return canSeekSellers(c, { furniture: isFurniture(c), tool: Boolean(displayRefusal({ classTsid: 'bag_furniture_sdb' }, c)), bag: isBagClass(c), traded: canBeTraded(c) && ITEM_CATALOG[c]?.sellable !== false });
}

function labelFor(cls, n = 1) {
  const meta = ITEM_CATALOG[cls];
  if (meta) return n === 1 ? meta.label : meta.namePlural || meta.label;
  return String(cls).replace(/_/g, ' ').replace(/\b\w/g, (x) => x.toUpperCase());
}

function publish(engine, extra = {}) {
  const s = win?.state;
  let v = 'closed';
  if (s?.open) {
    if (s.mode === 'list') v = s.answer?.sellers?.length ? `list:${s.answer.sellers.length}` : 'none';
    else v = s.mode;
  }
  engine?.setData?.('findSellers', v);
  for (const [k, val] of Object.entries(extra)) engine?.setData?.(k, val);
}

function ensure(engine) {
  if (win || typeof document === 'undefined') return win;
  win = createFindSellersWindow({
    doc: document,
    iconFor: (c) => ITEM_CATALOG[c]?.icon || itemIcon(c),
    labelFor,
    items: () => Object.entries(ITEM_CATALOG).filter(([c, m]) => m?.label && seekable(c)).map(([c, m]) => [c, m.label]),
    buddies: () => new Set((engine.query?.('buddyNames') || []).map((b) => Number(b.id))),
    where: () => ({ streetTsid: engine.streetTsid, home: engine.homeContext?.() || null }),
    onFind: (cls, page) => find(engine, cls, page),
    onVisit: (s) => {
      publish(engine, { findSellersVisit: String(s.owner.id) });
      // The seller's Tower floor, through the home visit (the site's checks, the server's gate, blocks).
      if (engine.query?.('visitHome', s.owner.id, s.owner.name, engine, { tower: s.floor }) == null) engine.toast?.(T.solo, 3600);
    },
    onClose: () => publish(engine),
  });
  return win;
}

async function find(engine, cls, page = 1) {
  const n = ++asked;
  publish(engine);
  if (!online(engine)) {
    win.note(T.solo, { mode: 'solo' });
    publish(engine);
    return;
  }
  account ||= createMinnAccount({ baseUri: document.baseURI, nonce: globalThis.GRODDLE_MP_BOOT?.nonce || '' });
  try {
    const data = await account.boxSellers({ class: cls, page });
    if (n !== asked) return;
    win.show(normalizeSellers(data, cls));
  } catch (err) {
    if (n !== asked) return;
    win.note(String(err?.data?.message || '') || T.failed);
  }
  publish(engine);
}

export const findSellersFeature = {
  id: FIND_SELLERS_FEATURE_ID,

  init(engine) {
    exposeQA('groddleFindSellers', {
      open: (cls) => ensure(engine)?.open(String(cls || '')) ?? false,
      show: (answer) => {
        const a = normalizeSellers(answer, answer?.class);
        asked += 1; // an answer still on its way for another item is dropped
        const ok = ensure(engine)?.preview(a.class, a) ?? false;
        publish(engine);
        return ok;
      },
      state: () => win?.state || null,
    });
  },

  /** The pack popover: Find Sellers (GetInfoDialog.as 344), off in solo with the reason. */
  packVerbs(classTsid, engine) {
    if (!seekable(classTsid)) return null;
    const on = online(engine);
    return [{ id: FIND_SELLERS_VERB, label: T.title, enabled: on, reason: on ? '' : T.solo, tooltip: on ? T.tip : T.solo }];
  },

  runPackVerb(classTsid, verbId, engine) {
    if (verbId !== FIND_SELLERS_VERB) return false;
    if (!online(engine)) {
      engine.toast?.(T.solo, 3600);
      return true;
    }
    ensure(engine)?.open(String(classTsid));
    publish(engine);
    return true;
  },
};
