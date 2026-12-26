/**
 * COMMUNITY MAPS: "Vote for this map" in the banner of a map being played (lane mapvote; Austin
 * 2026-11-29: "Everyone should be able to vote on maps"). The rules are the site's
 * (groddle-afternoon-site src/MapVotes.php): up only, one a player (a login: alternate characters
 * share it), after playing the map; makers too (Austin 2026-12-22).
 *
 * - When the map's play bundle loads for a signed-in player, the site records the play and answers
 *   draft.vote: {votes, voted, played, canVote, why} (src/PlayerMaps.php play). The banner
 *   (js/builder/draft-play.js showDraftBanner) offers the button only when the player may vote or
 *   has voted (voteOffer): never to a guest.
 * - Pressing it is the one write a map play makes, and only on that press: POST
 *   groddle/v1/maps/<id>/vote (DELETE takes it back), the session's REST nonce, never a map key.
 *   Nothing else in the play reaches the site (the practice copy, js/practice-mode.js), and a visit
 *   (js/map-visit.js) still writes nothing to the character.
 * - A vote is for the version being played (Austin 2026-12-22, "votes need tracked per version"), by its name.
 * - The button then reads "You voted" (pressed); a second press takes the vote back.
 */
import { createBuilderApi } from './builder/api.js?v=d7bd464f';

/** The words (plain, no em dashes). */
export const VOTE_COPY = Object.freeze({
  vote: 'Vote for this map',
  voted: 'You voted',
  voteTitle: 'Vote for this map on Community maps',
  votedTitle: 'You voted for this map. Press again to take your vote back.',
  failed: 'That didn\'t work. Try again in a moment.',
});

const MAP_ID = /^[a-z][a-z0-9-]{2,47}$/;

/**
 * PURE: the vote the banner offers from a bundle's draft.vote, or null (no button): the player may
 * vote (they have played it, they are signed in with a character, and their login
 * meets the minimum: level 5 and an account 3 days old) or has voted.
 */
export function voteOffer(vote) {
  if (!vote || typeof vote !== 'object') return null;
  const voted = vote.voted === true;
  if (!voted && vote.canVote !== true) return null;
  return { votes: Math.max(0, Number(vote.votes) || 0), voted };
}

/** PURE: the button's label, title and pressed state for an offer. */
export function voteButtonState(offer) {
  const voted = Boolean(offer?.voted);
  return { label: voted ? VOTE_COPY.voted : VOTE_COPY.vote, title: voted ? VOTE_COPY.votedTitle : VOTE_COPY.voteTitle, pressed: voted ? 'true' : 'false' };
}

/** The vote route (groddle/v1/maps/<id>/vote) with the session's REST nonce: vote(id) and unvote(id). */
export function createMapVoteApi(opts) {
  const api = createBuilderApi(opts);
  const path = (id, version) => `maps/${encodeURIComponent(id)}/vote${version ? `?v=${encodeURIComponent(version)}` : ''}`;
  return {
    vote: (id, version = '') => api.call(path(id, version), { method: 'POST' }),
    unvote: (id, version = '') => api.call(path(id, version), { method: 'DELETE' }),
  };
}

/**
 * The banner's vote button for map `id` and its offer (voteOffer), or null. A press calls the
 * route and the button follows the answer; a refusal says why in its title (data-map-vote-error).
 * @param {Document} doc
 * @param {{ id: string, offer: { votes: number, voted: boolean } | null, api?: { vote: Function, unvote: Function } }} opts
 */
export function voteButton(doc, { id, offer, api = null, version = '' }) {
  if (!doc?.createElement || !offer || !MAP_ID.test(String(id || ''))) return null;
  const button = doc.createElement('button');
  button.type = 'button';
  button.id = 'map-vote';
  button.dataset.mapVote = offer.voted ? 'voted' : 'vote';
  button.style.cssText = [
    'font:inherit', 'cursor:pointer', 'padding:2px 10px', 'border-radius:999px', 'border:1px solid #ffe7a0',
    'min-height:24px', 'white-space:nowrap',
  ].join(';');
  let state = { ...offer };
  let busy = false;
  const show = () => {
    const s = voteButtonState(state);
    button.textContent = s.label;
    button.title = s.title;
    button.setAttribute('aria-pressed', s.pressed);
    button.dataset.mapVote = state.voted ? 'voted' : 'vote';
    button.style.background = state.voted ? '#ffe7a0' : 'transparent';
    button.style.color = state.voted ? '#30462c' : '#ffe7a0';
  };
  show();
  const calls = api || createMapVoteApi();
  button.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    button.disabled = true;
    try {
      const r = await (state.voted ? calls.unvote(id, version) : calls.vote(id, version));
      state = { votes: Math.max(0, Number(r?.votes) || 0), voted: r?.mine?.voted === true };
      show();
    } catch (e) {
      button.title = e?.message || VOTE_COPY.failed;
      button.dataset.mapVoteError = e?.code || 'failed';
    } finally {
      busy = false;
      button.disabled = false;
    }
  });
  return button;
}
