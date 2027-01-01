/** I1371: a route shared in chat is a link; a click shows its streets, and nothing changes until Start route or Save for later. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROUTE_LINK_NAME_MAX, ROUTE_LINK_STOPS, gameLinkSegments, plainGameLinks, readGameLink, routeChatLink } from '../public/js/chat-game-links.js?v=458cf8ed';
import { appendLinkedText, bindChatLinks, setRouteStreetNames } from '../public/js/chat-links.js?v=f75aaa2a';
import { ROUTE_MAX_STOPS, ROUTE_NAME_MAX_LEN, decodeRouteShare, encodeRouteShare } from '../public/js/map-routes.js?v=980e90b2';
import { chatGameLinksFeature, followChatLink, onPaste } from '../public/js/features/chat-game-links-feature.js?v=e292995a';
import { pendingChatLinks } from '../public/js/chat-game-links.js?v=458cf8ed';
import { namedPlace } from '../public/js/named-place.js?v=84cacee2';
import { ROUTE_CARD_TEXT, closeRouteCard, openRouteCard } from '../public/js/ui/route-card.js?v=17630c46';
import { ARCADE_COTTAGES } from '../public/js/model-home.js?v=0d774d68';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const STREETS = JSON.parse(read('public/assets/streets/index.json')).streets;
const id = (label) => Object.keys(STREETS).find((k) => STREETS[k].label === label);
const [HUMMOCK, GRANGE] = ['Estevan Hummock', 'Gregarious Grange'].map(id);
const names = (t) => namedPlace(t, null, STREETS)?.label || '';

/** Enough of a page for the link and the card. */
class El {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.nodeType = 1; this.kids = []; this.attrs = {}; this.dataset = {}; this.style = {}; this.on = {}; this.own = ''; this.className = ''; this.id = ''; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  append(...k) { for (const x of k) { const n = typeof x === 'string' ? { text: x } : x; if (n.nodeType) n.parent = this; this.kids.push(n); } }
  remove() { if (this.parent) this.parent.kids = this.parent.kids.filter((k) => k !== this); }
  set textContent(v) { this.kids = []; this.own = String(v); }
  get textContent() { return this.own + this.kids.map((k) => k.text ?? k.textContent).join(''); }
  addEventListener(t, f) { (this.on[t] ||= []).push(f); }
  fire(t, e = {}) { for (const f of this.on[t] || []) f({ preventDefault() {}, stopPropagation() {}, target: this, ...e }); }
  all() { return [this, ...this.kids.flatMap((k) => (k.all ? k.all() : []))]; }
  contains(n) { return this.all().includes(n); }
  closest(sel) { return sel === 'a[data-game-link]' && this.attrs['data-game-link'] ? this : null; }
  focus() { this.focused = true; }
}
const page = () => {
  const doc = new El('document');
  Object.assign(doc, { createElement: (t) => new El(t), createTextNode: (text) => ({ text }), getElementById: (i) => doc.all().find((n) => n.id === i) || null, head: new El('head'), body: new El('body') });
  doc.append(doc.head, doc.body);
  doc.removeEventListener = (t, f) => { doc.on[t] = (doc.on[t] || []).filter((x) => x !== f); };
  return doc;
};
const draw = (text) => { const doc = page(); const p = new El('p'); appendLinkedText(p, text, { doc, snaps: false }); return p; };
const linkOf = (p) => p.all().find((n) => n.attrs['data-game-link'] === 'route');

describe('the link', () => {
  it('carries the name as plain words, and fits what an older game reads as words', () => {
    const { markup, display } = routeChatLink([HUMMOCK, GRANGE], 'Meadow round');
    assert.equal(markup, `!##TS##!route|${HUMMOCK},${GRANGE}|Route: Meadow round!##TS##!`);
    assert.equal(display, '[Route: Meadow round]');
    const longest = Object.keys(STREETS).sort((a, b) => b.length - a.length).slice(0, 8);
    const big = routeChatLink(longest, 'W'.repeat(60)).markup;
    assert.ok(big.length - 16 <= 200, `${big.length - 16} between the wraps`);
    assert.deepEqual([ROUTE_LINK_STOPS, ROUTE_LINK_NAME_MAX], [ROUTE_MAX_STOPS, ROUTE_NAME_MAX_LEN]);
  });
  it('reads "Route: <name> (<n> stops)", counting the stops itself', () => {
    setRouteStreetNames(names);
    const a = linkOf(draw(`try ${routeChatLink([HUMMOCK, GRANGE], 'Meadow round').markup}!`));
    assert.equal(a.textContent, 'Route: Meadow round (2 stops)');
    assert.equal(a.attrs['data-game-id'], `${HUMMOCK},${GRANGE}`);
    assert.equal(plainGameLinks(`x ${routeChatLink([HUMMOCK], 'One').markup}`), 'x Route: One (1 stop)');
  });
  it('an old code is a link named by its first and last street: its own name, unread by the filter, is never shown', () => {
    setRouteStreetNames(names);
    const p = draw(`here: ${encodeRouteShare({ stops: [HUMMOCK, GRANGE], name: 'Bad Word' })}. nice`);
    assert.equal(p.textContent, 'here: Route: Estevan Hummock to Gregarious Grange (2 stops). nice');
    assert.equal(linkOf(p).attrs['data-game-name'], '');
    assert.doesNotMatch(JSON.stringify(linkOf(p).attrs), /Bad/);
    setRouteStreetNames(null); // the website has no streets to look in
    assert.equal(linkOf(draw(encodeRouteShare({ stops: [HUMMOCK, GRANGE], name: 'Bad Word' }))).textContent, 'Route (2 stops)');
  });
  it('untrusted: unknown, hidden and forged streets are left out; none left means no link; words stay text', () => {
    setRouteStreetNames(names);
    const a = linkOf(draw(`!##TS##!route|${HUMMOCK},GNOSUCHSTREET1,${ARCADE_COTTAGES[0].tsid},<img>,${GRANGE}|Route: <img src=x onerror=alert(1)>!##TS##!`));
    assert.equal(a.textContent, 'Route: <img src=x onerror=alert(1)> (2 stops)');
    assert.equal(a.attrs['data-game-id'], `${HUMMOCK},${GRANGE}`);
    assert.equal(a.kids.length, 0, 'text, not elements');
    const lab = draw(`!##TS##!route|${ARCADE_COTTAGES[0].tsid}|Route: Secret!##TS##!`);
    assert.equal(linkOf(lab), undefined);
    assert.equal(lab.textContent, 'Route: Secret');
    const junk = `groddle-route:v1:GNOSUCHSTREET1`;
    assert.equal(draw(junk).textContent, junk);
    for (const bad of ['', 'x', `${HUMMOCK}|`, 'javascript:alert(1)', ','.repeat(400)]) assert.equal(readGameLink('route', bad === `${HUMMOCK}|` ? 'G#,|' : bad), null);
    assert.equal(readGameLink('route', Array(40).fill(`${HUMMOCK},${GRANGE}`).join(',')).stops.length, 8);
    assert.equal(gameLinkSegments('!##TS##!route|bad|Route: x!##TS##!')[0].link, undefined);
  });
  it('the Map\'s import box takes the link too, and the old code as before', () => {
    const got = decodeRouteShare(routeChatLink([HUMMOCK, GRANGE], '50% off').markup);
    assert.deepEqual([got.ok, got.stops, got.name], [true, [HUMMOCK, GRANGE], '50% off']);
    assert.equal(decodeRouteShare(encodeRouteShare({ stops: [HUMMOCK], name: 'Old' })).name, 'Old');
  });
});

describe('the click', () => {
  it('asks the Map for the card with the streets and the name in the line; nothing else', () => {
    const doc = page();
    const root = new El('div');
    const p = new El('p');
    setRouteStreetNames(names);
    appendLinkedText(p, routeChatLink([HUMMOCK, GRANGE], 'Meadow round').markup, { doc, snaps: false });
    root.append(p);
    const sent = [];
    bindChatLinks(root, { doc, win: { CustomEvent: class { constructor(type, o) { Object.assign(this, { type }, o); } }, dispatchEvent: (e) => sent.push(e) } });
    root.fire('click', { type: 'click', target: linkOf(p), detail: 1 });
    const asked = [];
    followChatLink({ query: (hook, what) => { asked.push([hook, what]); return true; } }, sent[0].detail);
    assert.equal(asked[0][0], 'openSharedRoute');
    assert.deepEqual([asked[0][1].stops, asked[0][1].name, asked[0][1].keys], [[HUMMOCK, GRANGE], 'Meadow round', false]);
  });
  it('the card lists the streets, says it replaces yours, and closes only when a button worked', () => {
    const doc = page();
    const did = [];
    const stops = [namedPlace(HUMMOCK, null, STREETS), namedPlace(GRANGE, null, STREETS)];
    const open = (o = {}) => openRouteCard({ name: '<b>x</b>', by: 'Nettie', stops, replaces: true, onStart: () => { did.push('start'); }, onSave: () => false, ...o }, { doc, win: { innerWidth: 390, innerHeight: 700 } });
    const card = open();
    assert.match(card.textContent, /^<b>x<\/b>×A route from Nettie\. 2 stops in Groddle Meadow\.Estevan HummockGregarious GrangeIt takes the place of the route you have now\.Start routeSave for later$/);
    assert.deepEqual(did, []);
    card.all().find((n) => 'routeCardSave' in n.dataset).fire('click');
    assert.ok(doc.contains(card), 'saving failed (20 saved): it stays');
    card.all().find((n) => 'routeCardStart' in n.dataset).fire('click');
    assert.deepEqual([did, doc.contains(card)], [['start'], false]);
    const again = open({ name: '', by: '', replaces: false });
    assert.match(again.textContent, /^Estevan Hummock to Gregarious Grange×A shared route\./);
    doc.fire('keydown', { key: 'Escape' });
    assert.equal(doc.contains(again), false);
    assert.equal(ROUTE_CARD_TEXT.about('You', 1, ['Alakol']), 'Your route. 1 stop in Alakol.');
    closeRouteCard();
  });
});

describe('the paste', () => {
  const paste = (text, showing) => {
    chatGameLinksFeature._reset();
    const box = { value: 'go ', selectionStart: 3, selectionEnd: 3, closest: () => box, setRangeText(t) { this.value += t; }, dispatchEvent() {} };
    let stopped = false;
    onPaste({ target: box, clipboardData: { getData: () => text }, preventDefault() { stopped = true; } }, { showing });
    return [box.value, stopped, pendingChatLinks().length];
  };
  it('reads [Route: name] in the box and goes out as the link; an IM and other words are left to the browser', () => {
    const { markup } = routeChatLink([HUMMOCK], 'Meadow round');
    assert.deepEqual(paste(markup, 'local'), ['go [Route: Meadow round]', true, 1]);
    assert.deepEqual(paste(markup, 'im:7'), ['go ', false, 0]);
    assert.deepEqual(paste('hello', 'local'), ['go ', false, 0]);
  });
});

it('an address with a route in it shows the card too, without its name', () => {
  const f = read('public/js/features/map-routes-feature.js');
  const setup = f.slice(f.indexOf('function urlRouteSetup'), f.indexOf('function demoSetup'));
  assert.match(setup, /openSharedRoute\(engine, \{ stops: decoded\.stops \}\)/);
  assert.doesNotMatch(setup, /importRouteFromText/);
  // The online page drops everything after a ?, so the web chat's link is a # one, and it is read once.
  assert.match(setup, /startsWith\('#'\)[^]*replaceState/);
});
