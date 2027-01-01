/**
 * I1424 (Austin 2026-12-31: "See a group and answer its invitation on the website"): a group's page for somebody outside it
 * (groddle-afternoon-site src/GroupVisit.php, GroupPages::join), on a throwaway database. Most of it tries to get round
 * it: a private group must be as missing as one that never was, whatever address, form or route is asked.
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { dbSkip, engineDir, runFixture } from './php-db.js';

const text = (html) => String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const buttons = (html) => [...String(html ?? '').matchAll(/name="do" value="(\w+)"/g)].map((m) => m[1]);
const people = (html) => [...String(html ?? '').matchAll(/<li class="cgroup-person">.*?cx-label"[^>]*>(.*?)</g)].map((m) => m[1]);

describe('a group seen from outside (throwaway MariaDB)', { skip: dbSkip }, () => {
  let out;
  before(() => { out = runFixture('groups/group-visit.php', [engineDir, SITE_DIR, `${GAME_DIR}/public`]); });

  it('runs', () => assert.equal(out.error, undefined));

  it('a public group: its name, words and size, with Join; no board, chat or administrator\'s controls', () => {
    const p = out.public;
    assert.deepEqual([p.status, p.cache, p.noindex, buttons(p.pane)], [200, 'private, no-store', true, ['join']]);
    assert.match(p.pane, /Group · Public · 4 members/);
    assert.match(p.pane, /We hunt &lt;b&gt;mushrooms&lt;\/b&gt;\./, 'its words are escaped');
    assert.doesNotMatch(p.pane, /\/chat\/group-11\/|c=group-11|data-gm-|cgroup-edit/);
  });

  it('leaves out who they block or are blocked by, and who keeps the group off their own page; the count stays', () => {
    assert.deepEqual(people(out.public.pane), ['Zz Ada', 'Zz &lt;Eve&gt;'], 'not Zz Dot (blocks the reader) nor Zz Bea (left it off her page)');
    assert.match(out.public.pane, /and 2 more\./);
  });

  it('by request: Ask to join, then it says so; nobody walks in', () => {
    assert.deepEqual(buttons(out.request.pane), ['ask']);
    assert.deepEqual([out.ask.status, out.ask.to, out.ask.in], [303, '/chat/groups/12/?said=asked', null]);
    assert.match(out.askedPage.pane, /You asked to join\./);
    assert.deepEqual(buttons(out.askedPage.pane), []);
    assert.deepEqual([out.walksIn.status, out.walksIn.said, out.walksIn.in], [403, 'That group is by request. Ask to join it.', null]);
  });

  it('invited: who asked them, Accept and Decline, a private group too', () => {
    assert.match(out.invited.pane, /<strong>Zz Ada<\/strong> invited you to join this group\./);
    assert.deepEqual(buttons(out.invited.pane), ['accept', 'decline']);
    assert.match(text(out.blockedInviter.pane), /You are invited to join this group\./, 'no name of somebody who blocks them');
    assert.doesNotMatch(out.blockedInviter.pane, /Zz Dot/);
    assert.deepEqual([out.accept.status, out.accept.in, out.invitesLeft], [303, 'member', 0]);
  });

  it('a private group is exactly as missing as no group: page, every form, every route, and the work it takes', () => {
    const [secret, none] = out.private;
    assert.deepEqual(secret, { status: 'miss', queries: none.queries });
    assert.deepEqual(none.status, 'miss');
    assert.equal(out.privateAsks.status, 'miss');
    assert.equal(out.invitedOther.status, 'miss', 'somebody else\'s invitation opens nothing');
    for (const [k, [a, b]] of Object.entries(out.posts)) assert.deepEqual([a, a.status, a.in], [b, 'miss', null], k);
    for (const pair of out.postsNoNonce) assert.deepEqual(pair, ['miss', 'miss']);
    for (const pair of out.postsSignedOut) assert.deepEqual(pair, [401, 401]);
    for (const [k, [a, b]] of Object.entries(out.rest)) assert.deepEqual([a, a.status], [b, 404], k);
  });

  it('signed out, every group is the same sign-in page', () => {
    const [pub, secret, none] = out.signedOut.map(({ queries, ...p }) => p);
    assert.deepEqual(pub, secret);
    assert.deepEqual(pub, none);
    assert.match(text(pub.pane), /Sign in to see groups and manage yours\./);
  });

  it('declining a private invitation ends at the Groups page, the group missing again; a public one stays readable', () => {
    assert.deepEqual([out.declinePrivate.status, out.declinePrivate.to, out.declinePrivate.in], [303, '/chat/groups/?said=declined', null]);
    assert.equal(out.afterDecline.status, 'miss');
    assert.deepEqual([out.acceptAfterDecline.status, out.acceptAfterDecline.in], ['miss', null]);
    assert.equal(out.declinePublic.to, '/chat/groups/15/?said=declined');
    assert.match(out.declinedPage.pane, /You declined the invitation\./);
    assert.deepEqual(buttons(out.declinedPage.pane), ['join']);
  });

  it('joins once, with a nonce of their own; refuses in words', () => {
    assert.deepEqual([out.join.status, out.join.to, out.join.in], [303, '/chat/groups/11/?said=joined', 'member']);
    assert.match(out.joinedPage.pane, /You are in the group now\./);
    assert.doesNotMatch(out.lie.pane, /You are in the group now\./, 'an address alone says nothing');
    for (const k of ['badNonce', 'othersNonce', 'staffJoins', 'keptOut', 'suspended']) assert.deepEqual([out[k].status, out[k].in, Boolean(out[k].said)], [403, null, true], k);
    for (const k of ['uninvitedAccept', 'uninvitedRequestAccept']) assert.deepEqual([out[k].status, out[k].in, out[k].said], [409, null, 'That invitation is not there any more.'], k);
    assert.deepEqual([out.nothing.status, out.nothing.in], [303, null]);
    assert.match(text(out.staff.pane), /Only players can join\./);
  });

  it('its members keep their own page', () => assert.match(out.member.pane, /data-group-manage="11"/));
});
