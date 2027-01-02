/**
 * The Get Info window (DOM): Glitch's item card, GetInfoDialog.as with ItemInfoUI.as inside it
 * (glitch-client com/tinyspeck/engine/port/), and the trophy card, TrophyGetInfoDialog.as.
 *
 * GetInfoDialog (540 wide): the item's picture on the left (100 px, 142-163 "See in Encyclopedia"
 * under it), the title and ItemInfoUI's body on the right, an OK! button (269-273). Item links in
 * a card open that item's card (TSLinkedTextField.as 90), and the window keeps the cards seen
 * (StateModel addToGetInfoHistory): Back returns to the one before. TrophyGetInfoDialog (430 wide):
 * the description and the date acquired beside the picture, then the collection's pieces as icons,
 * a Musicblock's playing its tune on a click (addPlayButton 236-252).
 *
 * Pure lines come from js/item-info.js; this file only draws them. Modern styles in style.css
 * (.item-info), Classic restyles the same elements in css/classic.css. role=dialog with
 * aria-modal, so js/window-stack.js puts it over the window it opened from.
 */
import { ITEM_INFO_ART, ITEM_INFO_TEXT } from '../item-info.js?v=071114a1';
import { DISCOVERY_TEXT } from '../item-discovery.js?v=e17e3c1c';
import { DECK_DOTS_MAX, deckCountText } from '../item-discovery-deck.js?v=f204cb12';
import { statIconUrl } from '../stat-icons.js?v=bda12122';
import { armEnterCard, isEnterCardArming } from './enter-primary.js?v=498e0525';
import { vendorLinkKey, vendorLinkTip } from '../vendor-links.js?v=a556053a';
import { artFit, sharpestArtUrl } from '../sharp-art.js?v=c21a3d1c';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/**
 * deps: { host(), iconUrl(cls), linkMarkup(cls) -> html (the Encyclopedia link), onSkill(id),
 *         playSound(key), card(cls) -> itemInfoCard answer (or a Promise of one), label(cls),
 *         findVendor(key) -> the vendor finder's answer with its `line` (#894) }
 */
export function createItemInfoWindow(deps = {}) {
  let root = null;
  let history = [];
  let opener = null;
  let keyHandler = null;
  let shownToken = 0;
  let currentFinderHit = null;
  /** #861: called once when the window closes (the discovery card's place in the screen queue). */
  let sessionClose = null;
  /** I1306: the new items' deck this card is part of (js/item-discovery-deck.js), or null. */
  let deck = null;

  function ensure() {
    if (root?.isConnected) return root;
    const host = deps.host?.() || document.body;
    root = document.createElement('section');
    root.id = 'item-info';
    root.className = 'item-info';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'item-info-title');
    root.hidden = true;
    host.appendChild(root);
    root.addEventListener('click', onClick);
    return root;
  }

  function onClick(e) {
    if (e.target === root) {
      // #1374 (R8): arm backdrop clicks for ENTER_ARM_MS (300 ms) so a stray click right as a
      // queued discovery card opens does not instantly dismiss it.
      if (isEnterCardArming(root)) return;
      onward();
      return;
    }
    const link = e.target.closest?.('[data-gi]');
    if (link) {
      e.preventDefault();
      const [kind, id] = String(link.dataset.gi).split(':');
      if (kind === 'item') openItem(id, { push: true });
      else if (kind === 'vendor') findVendor(link, id);
      else if (kind === 'skill') {
        close();
        deps.onSkill?.(id);
      }
      return;
    }
    if (e.target.closest?.('[data-item-info-close]')) {
      closeAll();
      return;
    }
    if (e.target.closest?.('[data-item-info-ok]')) {
      onward();
      return;
    }
    if (e.target.closest?.('[data-item-info-back]')) {
      history.pop();
      const prev = history[history.length - 1];
      if (prev) draw(prev);
      return;
    }
    const piece = e.target.closest?.('[data-trophy-sound]');
    if (piece?.dataset.trophySound) deps.playSound?.(piece.dataset.trophySound);
    const fDest = e.target.closest?.('[data-finder-dest]');
    if (fDest && currentFinderHit?.nearest) {
      deps.onFinderDest?.({ row: currentFinderHit.nearest, thing: currentFinderHit.thing });
      return;
    }
    const fMap = e.target.closest?.('[data-finder-map]');
    if (fMap && currentFinderHit?.thing) {
      const thingId = currentFinderHit.thing.id;
      close();
      deps.onFinderMap?.({ thingId });
    }
  }

  /** OK, Next or a click beside the card: the deck's next card, or closed after the last one. */
  function onward() {
    if (!deck?.next()) close();
  }

  /** The cross and Escape: every card that waits closes too (Austin 2026-12-30). */
  function closeAll() {
    if (deck) deck.closeAll();
    else close();
  }

  /** "1 of 3 new items" with its dots, the button's word and the cross's name, as the deck stands now. */
  function drawDeck() {
    const foot = root?.querySelector('.item-info-foot');
    if (!foot) return;
    const at = deck?.count() || { at: 1, of: 1 };
    const text = deckCountText(at);
    const more = at.at < at.of;
    foot.querySelector('[data-item-info-count]')?.remove();
    const ok = foot.querySelector('[data-item-info-ok]');
    if (ok) ok.textContent = more ? DISCOVERY_TEXT.next : ITEM_INFO_TEXT.ok;
    ok?.setAttribute('aria-describedby', text ? 'item-info-title item-info-count' : 'item-info-title');
    root.querySelector('[data-item-info-close]')?.setAttribute('aria-label', more ? 'Close all the new items (Esc)' : 'Close (Esc)');
    if (!text) return;
    const dots = at.of <= DECK_DOTS_MAX ? `<span class="item-info-dots" aria-hidden="true">${Array.from({ length: at.of }, (_, i) => `<i${i === at.at - 1 ? ' class="is-on"' : ''}></i>`).join('')}</span>` : '';
    foot.insertAdjacentHTML('afterbegin', `<p class="item-info-count" data-item-info-count>${dots}<span id="item-info-count">${esc(text)}</span></p>`);
  }

  /**
   * A vendor's link (#894, js/vendor-links.js) finds the nearest one; a link to any other item the
   * game has no card for reads as plain words.
   */
  function links(html) {
    return String(html).replace(/<a data-gi="item:([a-z0-9_]+)">([\s\S]*?)<\/a>/g, (whole, cls, words) => {
      const key = vendorLinkKey(cls);
      if (key) return `<a data-gi="vendor:${key}" class="item-info-vendor" title="${esc(vendorLinkTip(words.replace(/<[^>]+>/g, '')))}">${words}</a>`;
      return deps.hasItem?.(cls) === false ? words : whole;
    });
  }

  /**
   * #894: a vendor link sets the route to the nearest one (the vendor finder's), and the card says
   * where under the tip, as Glitch's vendor card did ("The nearest Produce Vendor is in ...",
   * GetInfoDialog.as setFindNearest 1090-1116). The card stays open.
   */
  function findVendor(link, key) {
    const res = deps.findVendor?.(key);
    const line = res?.line || '';
    root.querySelector('[data-item-info-near]')?.remove();
    if (!line) return;
    const tip = link.closest?.('li');
    if (!tip) return;
    tip.insertAdjacentHTML('afterend', `<li class="item-info-near" data-item-info-near data-near-vendor="${esc(key)}" role="status">${esc(line)}</li>`);
    root.querySelector('[data-item-info-near]')?.scrollIntoView?.({ block: 'nearest' });
  }

  /**
   * The picture's size once its file is in (R59b): the box's (style.css .item-info-pic img, 88 css px,
   * 60 on a phone), or smaller when the file is too small to fill it sharply on this screen
   * (js/sharp-art.js artFit). data-art-capped marks a picture held under the box.
   */
  function fitPicture(img) {
    const cs = getComputedStyle(img);
    const fit = artFit({
      w: img.naturalWidth,
      h: img.naturalHeight,
      boxW: parseFloat(cs.getPropertyValue('--item-info-art')) || parseFloat(cs.width) || 0,
      boxH: parseFloat(cs.getPropertyValue('--item-info-art')) || parseFloat(cs.height) || 0,
      dpr: globalThis.devicePixelRatio || 1,
      url: img.currentSrc || img.getAttribute('src') || '',
    });
    if (!fit) return;
    img.dataset.artCapped = fit.capped ? '1' : '';
    if (fit.capped) {
      img.style.width = `${fit.w}px`;
      img.style.height = `${fit.h}px`;
    } else {
      img.style.removeProperty('width');
      img.style.removeProperty('height');
    }
  }

  function rowsHtml(card) {
    const block = (html, warn) => `<li class="item-info-block ${warn ? 'is-warn' : 'is-tip'}"><img src="${warn ? ITEM_INFO_ART.warn : ITEM_INFO_ART.tip}" alt="" class="item-info-block-icon" /><span>${links(html)}</span></li>`;
    const warnings = card.warnings?.length ? `<ul class="item-info-blocks item-info-warnings">${card.warnings.map((w) => block(w, true)).join('')}</ul>` : '';
    const tips = card.tips?.length ? `<ul class="item-info-blocks item-info-tips">${card.tips.map((t) => block(t, false)).join('')}</ul>` : '';
    const rows = card.rows?.length
      ? `<ul class="item-info-rows">${card.rows.map((r) => `<li class="item-info-row" data-info-row="${esc(r.kind)}"><img src="${ITEM_INFO_ART[r.kind] || ''}" alt="" width="20" height="20" /><span>${r.html}</span></li>`).join('')}</ul>`
      : '';
    return `${warnings}${tips}${rows}`;
  }

  /**
   * #861: a new item's line and iMG slug over the title (GetInfoDialog.as 277-293, _jigger 943-949:
   * "You discover a useful new item!" with the Reward.IMAGINATION slug beside it, only when xp > 0).
   */
  function discoveryLine(discovery) {
    if (!discovery) return '';
    const xp = Math.round(Number(discovery.xp) || 0);
    const slug = xp > 0
      ? ` <span class="award-reward award-reward--img item-info-slug" data-item-info-xp="${xp}"><img src="${esc(statIconUrl('imagination'))}" alt="" class="award-reward-icon" />+${xp} iMG</span>`
      : '';
    return `<p class="item-info-new">${esc(DISCOVERY_TEXT.header)}${slug}</p>`;
  }

  function frame({ cls, title, main, side, kind, discovery = null }) {
    const back = history.length > 1 ? '<button type="button" class="item-info-back" data-item-info-back aria-label="Back to the card before">‹</button>' : '';
    const heading = `<h2 id="item-info-title" tabindex="-1">${esc(title)}</h2>`;
    const titles = discovery ? `<div class="item-info-titles">${discoveryLine(discovery)}${heading}</div>` : heading;
    return `<div class="item-info-card${discovery ? ' is-new' : ''}" data-info-kind="${kind}" data-info-class="${esc(cls)}"${discovery ? ' data-info-new="1"' : ''}>
      <div class="item-info-head">${back}${titles}<button type="button" class="item-info-x verb-menu-x" data-item-info-close data-enter-cancel aria-label="Close (Esc)">×</button></div>
      <div class="item-info-cols">
        <div class="item-info-side">${side}</div>
        <div class="item-info-main">${main}</div>
      </div>
      <div class="item-info-foot"><button type="button" class="item-info-ok btn-glitch-primary" data-item-info-ok data-enter-primary>${ITEM_INFO_TEXT.ok}</button></div>
    </div>`;
  }

  function draw(entry) {
    const el = ensure();
    const token = ++shownToken;
    const put = (html) => {
      if (token !== shownToken) return;
      const held = typeof el.contains === 'function' && el.contains(document.activeElement);
      el.innerHTML = html;
      drawDeck();
      if (held) el.querySelector('[data-item-info-ok]')?.focus({ preventScroll: true });
      el.dataset.itemInfo = entry.cls;
      el.dataset.infoKind = entry.kind;
      el.dataset.infoNew = entry.discovery ? '1' : '';
      const art = el.querySelector('.item-info-art');
      if (art) {
        if (art.complete && art.naturalWidth) fitPicture(art);
        else art.addEventListener('load', () => fitPicture(art), { once: true });
      }
    };
    // #861: the burst behind a new item's picture (glitch-client item_info_burst.swf, a slowly turning star).
    const burst = entry.discovery ? `<img class="item-info-burst" src="${ITEM_INFO_ART.burst}" alt="" />` : '';
    // R59b: the sharpest real art for the picture (js/sharp-art.js: its page art render, else its @3x),
    // drawn no bigger than that file holds (fitPicture), never a small icon stretched over the box.
    const pic = `<div class="item-info-pic${burst ? ' has-burst' : ''}">${burst}<img class="item-info-art" src="${esc(sharpestArtUrl(deps.iconUrl?.(entry.cls) || ''))}" alt="" /></div>`;
    if (entry.kind === 'trophy') {
      const t = entry.card;
      const pieces = t.pieces.length
        ? `<ul class="item-info-pieces">${t.pieces.map((p) => `<li${p.sound ? ` data-trophy-sound="${esc(p.sound)}" class="has-sound"` : ''} title="${esc(p.label)}"><img src="${esc(deps.iconUrl?.(p.classTsid) || '')}" alt="${esc(p.label)}" /></li>`).join('')}</ul>`
        : '';
      put(frame({
        cls: entry.cls,
        kind: 'trophy',
        title: entry.title,
        side: pic,
        main: `<div class="item-info-body"><p>${esc(t.body)}</p><p class="item-info-date">${esc(t.date)}</p></div>${pieces}`,
      }));
      return;
    }
    const renderFinderBlock = (hit) => {
      if (!hit?.thing) return '';
      const th = hit.thing;
      const n = hit.nearest;
      const line = n
        ? `${th.verb} from <strong>${esc(th.name)}</strong>. The nearest is on <strong>${esc(n.label)}</strong> (${esc(n.hubName)}), ${n.hops === 0 ? 'right here' : `${n.hops} ${n.hops === 1 ? 'street' : 'streets'} away`}. ${hit.openCount} of ${hit.totalStreets} are open from here.`
        : `${th.verb} from <strong>${esc(th.name)}</strong> (on ${hit.totalStreets} streets; none open from here yet).`;
      return `<div class="item-info-finder" data-item-finder="1">
        <strong class="rf-card-h">Where to find it</strong>
        <p>${line}</p>
        <div class="rf-card-actions">
          ${n && !n.here ? '<button type="button" class="rf-btn primary" data-finder-dest="1">Set as Destination</button>' : ''}
          <button type="button" class="rf-btn" data-finder-map="1">Show all on the Map</button>
        </div>
      </div>`;
    };
    const show = (card) => {
      currentFinderHit = null;
      const body = card ? `<div class="item-info-body"><p>${esc(card.body || ITEM_INFO_TEXT.noInfo)}</p>${card.opens ? `<p class="item-info-opens" data-key-opens>${esc(card.opens)}</p>` : ''}</div><div data-item-finder-slot></div>${rowsHtml(card)}` : `<div class="item-info-body"><p>${ITEM_INFO_TEXT.noInfo}</p></div>`;
      put(frame({ cls: entry.cls, kind: 'item', title: entry.title, side: `${pic}${deps.linkMarkup?.(entry.cls) || ''}`, main: body, discovery: entry.discovery }));
      const fGot = deps.findItem?.(entry.cls);
      const applyFinder = (hit) => {
        if (token !== shownToken || !hit?.thing) return;
        currentFinderHit = hit;
        const slot = el.querySelector('[data-item-finder-slot]');
        if (slot) slot.innerHTML = renderFinderBlock(hit);
      };
      if (fGot && typeof fGot.then === 'function') fGot.then(applyFinder, () => {});
      else if (fGot) applyFinder(fGot);
    };
    const got = deps.card?.(entry.cls);
    if (got && typeof got.then === 'function') {
      put(frame({ cls: entry.cls, kind: 'item', title: entry.title, side: pic, main: `<div class="item-info-body"><p>${ITEM_INFO_TEXT.loading}</p></div>`, discovery: entry.discovery }));
      got.then(show, () => show(null));
    } else show(got);
  }

  function opened() {
    if (!root.hidden) return;
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    root.hidden = false;
    // #861 review: Enter is OK wherever the focus is (js/ui/enter-primary.js; GetInfoDialog.as is a
    // Dialog, whose Enter made its default choice), Back included; a card that pops up as you play
    // waits ENTER_ARM_MS so a key meant for the street is not its answer. game.js keeps every other key
    // off the street while it is up (gameplayInputBlocked, the key handler).
    armEnterCard(root);
    keyHandler = (e) => {
      if (e.key !== 'Escape' || root.hidden) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      closeAll();
    };
    document.addEventListener('keydown', keyHandler, true);
    requestAnimationFrame(() => root?.querySelector('[data-item-info-ok]')?.focus({ preventScroll: true }));
  }

  /**
   * Open an item's card; `push` keeps the card before it for Back (an item link). `discovery`
   * ({ xp }, #861) is a new item's card. #950 (Austin 12-03, ours): every new item's card keeps its
   * new line when several arrive at once, the ones reached by Back too; the client's showItemInfo
   * showed it only on the newest. `onClose` runs once when the window closes. `deck` (I1306): the new
   * items this one came with, { count(), next(), closeAll() }.
   */
  function openItem(cls, { push = false, discovery = null, onClose = null, deck: cards = null } = {}) {
    if (!cls) return;
    ensure();
    const entry = { kind: 'item', cls, title: deps.label?.(cls) || cls };
    if (!push || root.hidden) {
      history = [];
      deck = cards;
    }
    if (discovery) entry.discovery = { xp: Math.round(Number(discovery.xp) || 0) };
    if (typeof onClose === 'function') sessionClose = onClose;
    history.push(entry);
    draw(entry);
    opened();
  }

  /** Open a trophy's card: { cls, title, card } with card from item-info.js trophyInfoCard. */
  function openTrophy({ cls, title, card }) {
    ensure();
    deck = null;
    history = [{ kind: 'trophy', cls, title, card }];
    draw(history[0]);
    opened();
  }

  function close() {
    if (!root || root.hidden) return;
    root.hidden = true;
    history = [];
    deck = null;
    if (keyHandler) document.removeEventListener('keydown', keyHandler, true);
    keyHandler = null;
    const back = opener;
    opener = null;
    if (back?.isConnected) back.focus?.({ preventScroll: true });
    deps.onClose?.();
    const after = sessionClose;
    sessionClose = null;
    after?.();
  }

  return {
    openItem,
    openTrophy,
    close,
    /** I1306: another new item joined the deck while a card is up. */
    refreshDeck: () => { if (root && !root.hidden) drawDeck(); },
    isOpen: () => Boolean(root && !root.hidden),
    current: () => (root && !root.hidden ? root.dataset.itemInfo || '' : ''),
  };
}
