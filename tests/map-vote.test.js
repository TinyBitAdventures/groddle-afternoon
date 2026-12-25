/**
 * COMMUNITY MAPS: "Vote for this map" in a map play's banner (lane mapvote; Austin 2026-11-29:
 * "Everyone should be able to vote on maps"). js/map-vote.js and its use in js/builder/draft-play.js:
 *
 * - the offer comes from the play bundle's draft.vote (the site records the play when the bundle
 *   loads, groddle-afternoon-site src/PlayerMaps.php play): a button only when the player may vote
 *   (played, not their own, signed in with a character) or has voted; a guest or the owner gets none;
 * - loading the map writes nothing: the vote is a POST only when the button is pressed, and a
 *   second press takes it back (DELETE); the button then reads "You voted" (pressed);
 * - a refusal (the rate, say) leaves the button as it was, with the reason in its title.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VOTE_COPY, createMapVoteApi, voteButton, voteButtonState, voteOffer } from '../public/js/map-vote.js?v=2533fdc3';
import { showDraftBanner, startDraftPlay } from '../public/js/builder/draft-play.js?v=53657967';
import { setCommunityMap } from '../public/js/community-map.js?v=d452f4a4';
import { clearStreetCache, clearStreetIndex } from '../public/js/street-loader.js?v=d2ec8002';
import { getStreetEcologyCatalog, setStreetEcologyCatalog } from '../public/js/street-ecology.js?v=c5988860';
import { communityMapZone, playBundle, MAP_DRAFT_ID } from './fixtures/builder/community-map.mjs';

const root = join(import.meta.dirname, '..');

/** A small DOM: elements with children, attributes, dataset, style and click listeners. */
function fakeDoc() {
  const el = (tag) => {
    const listeners = {};
    const node = {
      tag, style: {}, children: [], attrs: {}, dataset: {}, textContent: '', href: '', title: '', disabled: false, type: '', id: '',
      append(...k) { this.children.push(...k); },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
      async click() { for (const fn of listeners.click || []) await fn({ type: 'click' }); },
      remove() {},
    };
    return node;
  };
  return { body: el('body'), getElementById: () => null, createElement: el };
}

const VOTE = { votes: 3, voted: false, played: true, canVote: true, why: null };

describe('the vote the banner offers (js/map-vote.js)', () => {
  it('offers a button only when the player may vote or has voted', () => {
    assert.deepEqual(voteOffer(VOTE), { votes: 3, voted: false });
    assert.deepEqual(voteOffer({ votes: 4, voted: true, played: true, canVote: true, why: null }), { votes: 4, voted: true });
    for (const why of ['signed_out', 'not_player', 'suspended', 'own', 'level_new', 'level', 'new', 'not_played']) {
      assert.equal(voteOffer({ votes: 2, voted: false, played: why !== 'not_played', canVote: false, why }), null, why);
    }
    assert.equal(voteOffer(null), null, 'a map that is not listed, or an older site');
    assert.equal(voteOffer(undefined), null);
  });

  it('reads "Vote for this map", then "You voted" pressed; plain words', () => {
    assert.deepEqual(voteButtonState({ voted: false }), { label: 'Vote for this map', title: VOTE_COPY.voteTitle, pressed: 'false' });
    assert.deepEqual(voteButtonState({ voted: true }), { label: 'You voted', title: VOTE_COPY.votedTitle, pressed: 'true' });
    for (const text of Object.values(VOTE_COPY)) assert.ok(!/—/.test(text), text);
  });

  it('calls POST maps/<id>/vote to vote and DELETE to take it back, with the session\'s nonce', async () => {
    const asked = [];
    const realLocation = globalThis.location;
    globalThis.location = { origin: 'https://groddle.localhost' };
    try {
      const api = createMapVoteApi({
        fetchImpl: async (url, init = {}) => {
          asked.push(`${init.method || 'GET'} ${String(url).replace('https://groddle.localhost', '')} ${init.headers?.['X-WP-Nonce'] ?? ''}`.trim());
          if (String(url).includes('rest-nonce')) return new Response('0123456789');
          return Response.json({ id: MAP_DRAFT_ID, votes: 1, mine: { voted: init.method === 'POST' } });
        },
      });
      await api.vote(MAP_DRAFT_ID);
      await api.unvote(MAP_DRAFT_ID);
    } finally {
      if (realLocation === undefined) delete globalThis.location; else globalThis.location = realLocation;
    }
    assert.deepEqual(asked, [
      'GET /wp-admin/admin-ajax.php?action=rest-nonce',
      `POST /wp-json/groddle/v1/maps/${MAP_DRAFT_ID}/vote 0123456789`,
      `DELETE /wp-json/groddle/v1/maps/${MAP_DRAFT_ID}/vote 0123456789`,
    ]);
  });

  it('the button votes, reads "You voted", takes it back; a refusal keeps it as it was with the reason', async () => {
    const calls = [];
    let refuse = false;
    const api = {
      vote: async (id) => { calls.push(`vote ${id}`); if (refuse) throw Object.assign(new Error('That is a lot of voting at once. Try again in a moment.'), { code: 'maps_rate' }); return { votes: 4, mine: { voted: true } }; },
      unvote: async (id) => { calls.push(`unvote ${id}`); return { votes: 3, mine: { voted: false } }; },
    };
    const doc = fakeDoc();
    const button = voteButton(doc, { id: MAP_DRAFT_ID, offer: { votes: 3, voted: false }, api });
    assert.equal(button.tag, 'button');
    assert.equal(button.type, 'button');
    assert.deepEqual([button.textContent, button.attrs['aria-pressed'], button.dataset.mapVote], ['Vote for this map', 'false', 'vote']);
    await button.click();
    assert.deepEqual([button.textContent, button.attrs['aria-pressed'], button.dataset.mapVote], ['You voted', 'true', 'voted']);
    await button.click();
    assert.deepEqual([button.textContent, button.attrs['aria-pressed']], ['Vote for this map', 'false']);
    refuse = true;
    await button.click();
    assert.deepEqual([button.textContent, button.attrs['aria-pressed'], button.title, button.dataset.mapVoteError], ['Vote for this map', 'false', 'That is a lot of voting at once. Try again in a moment.', 'maps_rate']);
    assert.equal(button.disabled, false);
    assert.deepEqual(calls, [`vote ${MAP_DRAFT_ID}`, `unvote ${MAP_DRAFT_ID}`, `vote ${MAP_DRAFT_ID}`]);
    assert.equal(voteButton(doc, { id: MAP_DRAFT_ID, offer: null, api }), null);
    assert.equal(voteButton(doc, { id: '../x', offer: { votes: 0, voted: false }, api }), null);
  });
});

describe('the banner of a map play (js/builder/draft-play.js)', () => {
  const realFetch = globalThis.fetch;
  const realLocation = globalThis.location;
  afterEach(() => {
    globalThis.fetch = realFetch;
    if (realLocation === undefined) delete globalThis.location; else globalThis.location = realLocation;
    clearStreetIndex();
    clearStreetCache();
    setCommunityMap(null);
  });

  async function play(vote) {
    const asked = [];
    globalThis.location = { origin: 'https://groddle.localhost' };
    const bundle = playBundle(communityMapZone());
    bundle.draft = { ...bundle.draft, shared: true, mine: false, author: { id: 9, name: 'Zz Ada' }, ...(vote === undefined ? {} : { vote }) };
    globalThis.fetch = async (url, init = {}) => {
      asked.push(`${init.method || 'GET'} ${new URL(String(url)).pathname}`);
      if (String(url).includes('rest-nonce')) return new Response('0123456789');
      if (String(url).endsWith(`/wp-json/groddle/v1/maps/drafts/${MAP_DRAFT_ID}/play`)) return Response.json(bundle);
      throw new Error(`unexpected ${url}`);
    };
    const eco = getStreetEcologyCatalog();
    const info = await startDraftPlay(`?mapdraft=${MAP_DRAFT_ID}`);
    setStreetEcologyCatalog(eco);
    return { info, asked };
  }

  it('a player who played it: "Vote for this map" after the way back; loading the map wrote nothing', async () => {
    const { info, asked } = await play(VOTE);
    assert.deepEqual(info.vote, { votes: 3, voted: false });
    assert.ok(asked.every((c) => c.startsWith('GET ')), asked.join('\n'));
    const calls = [];
    const doc = fakeDoc();
    const note = showDraftBanner(doc, info, { voteApi: { vote: async (id) => { calls.push(id); return { votes: 4, mine: { voted: true } }; }, unvote: async () => ({ votes: 3, mine: { voted: false } }) } });
    const button = note.children.at(-1);
    assert.equal(button.tag, 'button');
    assert.equal(note.children.map((c) => c.textContent).join(' '), 'Mossy Hollow by Zz Ada · Back to shared maps Vote for this map');
    assert.match(note.style.cssText, /flex-wrap:wrap/, 'the line wraps at phone width');
    assert.match(note.style.cssText, /max-width:calc\(100vw - 24px\)/);
    await button.click();
    assert.deepEqual(calls, [MAP_DRAFT_ID]);
    assert.equal(button.textContent, 'You voted');
  });

  it('a player who voted already sees "You voted"', async () => {
    const { info } = await play({ votes: 5, voted: true, played: true, canVote: true, why: null });
    const note = showDraftBanner(fakeDoc(), info, { voteApi: { vote: async () => ({}), unvote: async () => ({}) } });
    assert.deepEqual([note.children.at(-1).textContent, note.children.at(-1).attrs['aria-pressed']], ['You voted', 'true']);
  });

  it('no button for a guest, a player below the minimum, one who has not played it, or a site that sends no vote', async () => {
    for (const vote of [
      { votes: 2, voted: false, played: false, canVote: false, why: 'signed_out' },
      { votes: 2, voted: false, played: true, canVote: false, why: 'level' },
      { votes: 2, voted: false, played: false, canVote: false, why: 'not_played' },
      null,
      undefined,
    ]) {
      const { info } = await play(vote);
      assert.equal('vote' in info, false, JSON.stringify(vote));
      const note = showDraftBanner(fakeDoc(), info);
      assert.ok(note.children.every((c) => c.tag !== 'button'), JSON.stringify(vote));
      clearStreetIndex();
      clearStreetCache();
      setCommunityMap(null);
    }
  });

  it('the vote module calls the site only from the button (no feature, no write at load)', () => {
    const src = readFileSync(join(root, 'public/js/map-vote.js'), 'utf8');
    assert.match(src, /button\.addEventListener\('click'/);
    assert.equal((src.match(/calls\.(vote|unvote)\(/g) || []).length, 2, 'the only calls are in the click handler');
    const play = readFileSync(join(root, 'public/js/builder/draft-play.js'), 'utf8');
    assert.match(play, /voteButton\(doc, \{ id: info\.id, offer: info\.vote, api: voteApi, version: info\.versions\?\.find\(\(x\) => x\.n === info\.version\)\?\.name \|\| '' \}\)/, 'for the version being played, by its name (Austin 2026-12-22)');
  });
});
