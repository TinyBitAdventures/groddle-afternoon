/**
 * Local player mail modeled on GameServerJS/players/inc_mail.js.
 *
 * Original rules preserved here:
 * - base postage is 2 currants;
 * - one item stack may be attached;
 * - item postage is 10% of base cost, minimum 1;
 * - currant postage is 10% of the enclosed amount;
 * - postage is capped at 200 before enclosed currants are added;
 * - messages have delivery times, read/archive/reply state, and attachments
 *   are claimed independently from reading.
 */

import { noteCurrants } from './currants-note.js?v=413baa0a';
import { filterText } from './word-filter.js?v=bbb92ee0';
import { houseRadioRefusal } from './house-radio-rule.js?v=94bae63a';
import { keptLine } from './kept-with-you.js?v=62cbfd95';

export const MAIL_BASE_COST = 2;
export const MAIL_TEXT_LIMIT = 500;
export const MAIL_COMPANIONS = Object.freeze([
  'Amp',
  'Bumbishfish',
  'Lily Linguistic',
]);

const COMPANION_SET = new Set(MAIL_COMPANIONS);

/**
 * Who the game's own letters come from (lane HOMEMAIL). They said "Tiny Speck Post" or
 * "Tiny Speck" before; letters already in a save (solo, or the site's stored save online) are
 * read under the new name as they load. No other sender changes.
 */
export const MAIL_POST_SENDER = 'Groddle Afternoon Post';
const OLD_POST_SENDERS = new Set(['Tiny Speck Post', 'Tiny Speck']);

/** A letter's sender as the mailbox shows it: the old post office names read as the new one. */
export function mailSender(value) {
  const name = String(value || '').trim().slice(0, 80);
  return OLD_POST_SENDERS.has(name) ? MAIL_POST_SENDER : name || MAIL_POST_SENDER;
}

/**
 * G570: a letter's title in the reader. The game's own letters carry a subject (ours: the
 * original's mail had none, MailReadUI.as shows From, Received and the words); a letter without
 * one (a player's, or one saved before subjects) keeps the old title. A reply adds "Re: ".
 */
export const MAIL_SUBJECT_LIMIT = 80;
export function mailTitle(message) {
  const subject = String(message?.subject || '').trim();
  const base = subject || (message?.outgoing ? 'Sent message' : 'Delivered message');
  return `${message?.replyTo ? 'Re: ' : ''}${base}`;
}

/** G570: the subjects of the game's own letters (ours; plain and short). */
export const MAIL_SUBJECTS = Object.freeze({
  welcome: 'Your new mailbox',
  ampWelcome: 'Welcome home',
  companionReply: 'Your letter',
});

function finiteInt(value, fallback = 0, max = 999_999) {
  const number = Math.floor(Number(value));
  return Number.isFinite(number) ? Math.max(0, Math.min(max, number)) : fallback;
}

function finiteTimestamp(value, fallback = 0) {
  const number = Math.floor(Number(value));
  return Number.isFinite(number)
    ? Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, number))
    : fallback;
}

function cleanId(value) {
  return String(value || '').trim().replace(/[^a-zA-Z0-9_:-]/g, '').slice(0, 100);
}

function cleanText(value, max = MAIL_TEXT_LIMIT) {
  return String(value || '').trim().slice(0, max);
}

function cleanParty(value, fallback = MAIL_POST_SENDER) {
  return cleanText(value, 80) || fallback;
}

function normalizeAttachment(seed) {
  const classTsid = cleanId(seed?.classTsid || seed?.class_tsid);
  const count = finiteInt(seed?.count, 0, 999);
  if (!classTsid || count < 1) return null;
  return { classTsid, count };
}

function normalizeMessage(seed = {}, index = 0) {
  const sentAt = finiteTimestamp(seed?.sentAt ?? seed?.received);
  const deliveryAt = finiteTimestamp(seed?.deliveryAt ?? seed?.delivery_time, sentAt);
  const attachment = normalizeAttachment(seed?.attachment || seed?.item);
  const currants = finiteInt(seed?.currants);
  return {
    id: cleanId(seed?.id || seed?.message_id) || `mail-${index + 1}`,
    sender: mailSender(seed?.sender?.label || seed?.sender),
    // G570: a letter the game writes has a subject; a player's (and an old saved letter) has none.
    ...(cleanText(seed?.subject, MAIL_SUBJECT_LIMIT) ? { subject: cleanText(seed.subject, MAIL_SUBJECT_LIMIT) } : {}),
    recipient: cleanParty(seed?.recipient, 'You'),
    text: cleanText(seed?.text),
    sentAt,
    deliveryAt,
    read: seed?.read === true || seed?.is_read === true,
    archived: seed?.archived === true,
    deleted: seed?.deleted === true,
    replied: seed?.replied === true || finiteInt(seed?.replied) > 0,
    replyTo: cleanId(seed?.replyTo || seed?.in_reply_to?.message_id) || null,
    attachment,
    currants,
    attachmentsClaimed: seed?.attachmentsClaimed === true || (!attachment && currants === 0),
    outgoing: seed?.outgoing === true,
    // #2141: a letter you sent with something in it: whether they have collected it (the site's word, js/player-mail.js sentRow).
    ...(seed?.outgoing === true && typeof seed?.collectedBy === 'boolean' ? { collectedBy: seed.collectedBy } : {}),
    // Express (G121): a letter carrying an item is added with to_mailbox false (main.js 6677,
    // 6716; inc_mail.js 1583), so the AFLC Frog brings it (js/mail-courier.js) until it is handed
    // over or sent on to the mailbox (inMailbox; is_expedited once there). Older letters have none.
    ...(seed?.express === true ? { express: true, inMailbox: seed?.inMailbox === true, expedited: seed?.expedited === true } : {}),
    // Multiplayer only (G333): an attachment the site's ledger holds until it is received
    // (features/auctions-feature.js mailReceive). Solo letters never carry one.
    ...(/^(auc-[0-9a-f]{16}-d|mail-[0-9a-f]{16}-c)$/.test(String(seed?.ledger || '')) ? { ledger: String(seed.ledger) } : {}),
    // Ticket 74: an auction delivery (purchased, cancelled or expired) the red AFLC Frog brings
    // (js/mail-courier.js isAuctionPending; mail_add_stack 1290-1296 auction_action).
    ...(['purchased', 'cancelled', 'expired'].includes(seed?.auction) ? { auction: seed.auction } : {}),
    // Multiplayer only (G478): a letter from (or back to) a real player, kept by the site
    // (features/player-mail-feature.js): its id there, the sender's id for a reply, the words it answers.
    ...(/^[0-9a-f]{16}$/.test(String(seed?.playerMail || '')) ? { playerMail: String(seed.playerMail) } : {}),
    ...(finiteInt(seed?.fromId, 0, Number.MAX_SAFE_INTEGER) > 0 ? { fromId: finiteInt(seed.fromId, 0, Number.MAX_SAFE_INTEGER) } : {}),
    ...(seed?.quote && typeof seed.quote === 'object' && seed.quote.text ? { quote: { text: cleanText(seed.quote.text), from: cleanText(seed.quote.from, 80) } } : {}),
  };
}

/** Whether a letter to you still holds an item or currants not taken (MailReadUI.as 540-541). */
export function mailHolds(message) {
  return Boolean(message) && !message.outgoing && !message.attachmentsClaimed && Boolean(message.attachment || message.currants);
}

/**
 * How many letters a save keeps. A deleted letter stays in the save as a mark, and the list was cut at its
 * end, so after 250 letters ever (deleted and sent ones counted) each new one was lost as it came, with
 * whatever was in it. Past that many, the oldest go in this order: deleted, sent, read; then archived, then
 * unread ones. A letter that holds something never goes.
 */
export const MAILBOX_KEEP = 250;
function keepLetters(messages) {
  let over = messages.length - MAILBOX_KEEP;
  if (over <= 0) return messages;
  const rank = (m) => (mailHolds(m) ? 9 : m.deleted ? 0 : m.outgoing ? 1 : m.archived ? 3 : m.read ? 2 : 4);
  const gone = new Set();
  for (let r = 0; r <= 4 && over > 0; r += 1) {
    for (const m of messages) {
      if (over <= 0) break;
      if (rank(m) !== r) continue;
      gone.add(m);
      over -= 1;
    }
  }
  return messages.filter((m) => !gone.has(m));
}

export function normalizeMailboxState(seed = {}) {
  const messages = keepLetters((Array.isArray(seed?.messages) ? seed.messages : []).map(normalizeMessage));
  const ids = new Set();
  for (const message of messages) {
    if (ids.has(message.id)) message.id = `${message.id}-${ids.size + 1}`;
    ids.add(message.id);
  }
  return {
    messages,
    nextId: Math.max(finiteInt(seed?.nextId, 1), messages.length + 1),
    totalSent: finiteInt(seed?.totalSent),
    totalReceived: finiteInt(seed?.totalReceived),
  };
}

export function createMailboxState(seed = {}) {
  return normalizeMailboxState(seed);
}

export function mailCost({
  itemBaseCost = 0,
  itemCount = 0,
  currants = 0,
  includeEnclosedCurrants = true,
} = {}) {
  let postage = MAIL_BASE_COST;
  if (itemCount > 0) {
    postage += Math.round(Math.max(1, finiteInt(itemBaseCost) * 0.1 * finiteInt(itemCount)));
  }
  const enclosed = finiteInt(currants);
  if (enclosed > 0) postage += Math.round(enclosed * 0.1);
  postage = Math.min(200, postage);
  return postage + (includeEnclosedCurrants ? enclosed : 0);
}

function nextMessageId(state) {
  const id = `mail-${finiteInt(state.nextId, 1)}`;
  state.nextId = finiteInt(state.nextId, 1) + 1;
  return id;
}

function findMessage(state, id) {
  return state.messages.find((message) => message.id === cleanId(id)) || null;
}

export function deliverMail(state, message = {}) {
  const normalized = normalizeMailboxState(state);
  Object.assign(state, normalized);
  // G121: an item makes a letter express unless the caller says otherwise (express: false);
  // a letter the site's ledger settles (G333 auctions) is the frog's only when asked.
  // A player's parcel (G478, ledger mail-) is the frog's too; it hands it over through the site.
  // An auction delivery (ticket 74) is the red frog's when the auctions feature says so (express: true).
  const ledgerOk = !message.ledger || /^mail-/.test(message.ledger) || (message.express === true && Boolean(message.auction));
  const express = message.express !== false && ledgerOk && Boolean(normalizeAttachment(message.attachment || message.item));
  const row = normalizeMessage({
    ...message,
    id: message.id || nextMessageId(state),
    outgoing: false,
    ...(express ? { express: true, inMailbox: message.inMailbox === true, expedited: message.expedited === true } : { express: false }),
  }, state.messages.length);
  state.messages.push(row);
  state.totalReceived += 1;
  return row;
}

/**
 * G478: one of your letters to a real player, as the site sent it
 * (features/player-mail-feature.js): a Sent row, nothing moved here (the
 * site's receipt already took the postage and what went with it).
 */
export function recordSentMail(state, row = {}) {
  const normalized = normalizeMailboxState(state);
  Object.assign(state, normalized);
  const sent = normalizeMessage({ ...row, outgoing: true, read: true, attachmentsClaimed: true, express: false }, state.messages.length);
  if (state.messages.some((m) => m.id === sent.id)) return null;
  state.messages.push(sent);
  state.totalSent += 1;
  return sent;
}

export function seedMailbox(state, now = Date.now()) {
  const normalized = normalizeMailboxState(state);
  Object.assign(state, normalized);
  if (state.messages.length) return state;
  deliverMail(state, {
    sender: MAIL_POST_SENDER,
    subject: MAIL_SUBJECTS.welcome,
    text: 'Your mailbox is ready. Messages may carry one item stack and a little bundle of currants. Open a message to collect either.',
    sentAt: now - 120_000,
    deliveryAt: now - 120_000,
    currants: 25,
  });
  deliverMail(state, {
    sender: 'Amp',
    subject: MAIL_SUBJECTS.ampWelcome,
    text: 'Home already? Lovely. Send me a note when the kettle has decided what it wants to be.',
    sentAt: now - 60_000,
    deliveryAt: now - 60_000,
    attachment: { classTsid: 'apple', count: 1 },
    // The welcome letters wait in the new mailbox (no frog).
    express: false,
  });
  return state;
}

/**
 * R70: the no_trade classes the remake never hands out, refused in a letter: the inventory's
 * excluded (admin and test classes, retired recipes), unbuilt_original (Tiny Speck never handed
 * them out) and lost ones (research/coverage/inventory.sqlite, 2026-12-06) that nothing in the
 * game or the site names outside the item tables (tests/mail-unobtainable.test.js keeps both in
 * step). The no_trade classes the remake does hand out (trophies, Crabpod Headphones, its own
 * keepsakes) still go.
 */
export const MAIL_UNOBTAINABLE = Object.freeze([
  'admin_widget', 'artifact_bag_of_tent_pegs', 'artifact_ball_of_string', 'artifact_bee_key',
  'artifact_bronze_ladle', 'artifact_butterfly_windchimes', 'artifact_button_bird', 'artifact_button_cloud',
  'artifact_button_frog', 'artifact_button_wasp', 'artifact_carved_ear', 'artifact_caterpillar_trousers',
  'artifact_daybag', 'artifact_disembodied_dentures', 'artifact_ear_trumpet', 'artifact_ebony_teaspoon',
  'artifact_fan', 'artifact_gold_butter_knife', 'artifact_handbag_clasp',
  'artifact_heart_shaped_lump', 'artifact_ivory_coffeestick', 'artifact_metal_tap', 'artifact_nose_of_plaster',
  'artifact_nose_of_wool', 'artifact_paper_bag', 'artifact_plastic_spoon',
  'artifact_scarf', 'artifact_see_through_bottle', 'artifact_seed_pouch', 'artifact_silver_spoon',
  'artifact_small_water_glass', 'artifact_sock_garters', 'artifact_sock_hook',
  'artifact_stainless_precious_metal_fork', 'artifact_three_cornered_hat', 'artifact_toenail_clippers',
  'artifact_top_hat', 'artifact_twenty_nine_cornered_hat', 'beachball', 'bean_garden', 'classic_axe',
  'cornucopia_herbs', 'fox_permit', 'invoking_beryl_rock', 'invoking_dirt_pile',
  'invoking_dullite_rock', 'invoking_garden', 'invoking_herb_garden', 'invoking_mailbox', 'invoking_metal_rock',
  'invoking_mine', 'invoking_patch', 'invoking_post', 'invoking_rock', 'invoking_shrine', 'invoking_sparkly_rock',
  'junked_tool_part', 'legitimate_post', 'mailbox_kit', 'mental_abstraction', 'mental_anxiety',
  'mental_apprehension', 'mental_bummer', 'mental_concept', 'mental_consideration', 'mental_contemplation',
  'mental_desire', 'mental_ennui', 'mental_hope', 'mental_ideal', 'mental_image', 'mental_meditation',
  'mental_memory', 'mental_mirage', 'mental_perception', 'mental_reverie', 'mental_rumination', 'mental_theory',
  'mental_thought', 'mental_worry', 'million_craant_trophy', 'mountain_permit', 'mountaineering_permit',
  'mountaineering_permit2', 'npc_letterblock_a', 'npc_letterblock_b', 'npc_letterblock_e', 'npc_letterblock_m',
  'npc_letterblock_s', 'npc_letterblock_t', 'padding', 'paper_plane', 'party_pack_monster_bash',
  'potion_avatar_mixup', 'race_ticket_cloudhopolis', 'set_square', 'signpost_permit', 'token_of_appreciation',
  'upgrade_card_craftybot_lesson'
]);

/**
 * R70 (Austin 2026-12-07, "retired = refuse"): no_trade classes Glitch's last inventory retired that
 * the remake's code still names (a verb, a quest note, a drop table) but no longer hands out, refused
 * in a letter as the others are.
 */
export const MAIL_RETIRED = Object.freeze([
  'bag_moving_box', 'butterfly_net', 'cornucopia_crops', 'dusty_stick', 'fireworks', 'juju_shoo_shoo_powder',
  'mental_feeling', 'mental_figment', 'mental_inkling', 'mental_musing', 'mental_notion', 'musicblock_trumpets',
  'note_manor_mystery', 'npc_combat_cubimal', 'paradise_ticket_aerial_boost', 'paradise_ticket_drafty_uplift',
  'paradise_ticket_updraft', 'pareidolic_cosma_toast', 'potion_alphabet_sauce', 'potion_rocky_regeneration_solution',
  'potion_xp', 'spigot', 'treasure_map_1', 'tree_poison', 'tree_poison_antidote'
]);

/**
 * What a letter may not hold, the same table the site refuses by (tools/build-mail.mjs refused,
 * written into the site's data/mail.json): items tagged no_mail (items/catalog_tags.js 2198-2201),
 * stacks soulbound to the sender and the hogtied piggy (AbstractMailUI.as isDroppable 60-74,
 * RESTRICTED_ITEMS 22), the wrapped Gift Box, a bag that always holds something
 * (inc_mail.js mail_can_send 26-29), and (R70) the classes the remake never hands out or has retired.
 * tests/mail-attach-1197.test.js keeps the two equal.
 */
export const MAIL_REFUSED = Object.freeze({
  bag_gift_box_wrapped: 'bag',
  conch: 'no_mail',
  faded_heart: 'no_mail',
  greeter_twig: 'soulbound',
  hogtied_piggy: 'restricted',
  play_cube: 'soulbound',
  ...Object.fromEntries([...MAIL_UNOBTAINABLE, ...MAIL_RETIRED].map((c) => [c, 'unobtainable'])),
});

/**
 * G1197: the stacks Attach offers, from every pack slot (js/inventory.js listPackSlots): all of
 * them but what Glitch refused, tools too. Glitch's mail took any itemstack dragged from the pack
 * (AbstractMailUI.as isDroppable 60-74; main.js doMailSend 6654-6666 checks only mail_can_send),
 * so a pick, a Quill or a Teleportation Script went by mail. The old list left tools out and kept
 * only the first 80 classes in catalog order, so a pack with many kinds of things lost the later
 * ones (a Teleportation Script comes about 390th of some 800).
 */
export function mailAttachSlots(slots = [], catalog = null) {
  // #782: never the House Radio (a hard rule, js/house-radio-rule.js; the site refuses a class its ledger does not carry).
  // #1201: nor the Gazette, nor a Book not yet ready to travel (js/kept-with-you.js): the site refused them after you picked one.
  // #1843: nor items whose entry in `catalog` carries `no_mail` (e.g. Glitchmas Tree and String of Lights keepsakes).
  // The caller hands the catalog over (game.js): the phone page loads this module, and importing it made that page 100 KB heavier.
  return (Array.isArray(slots) ? slots : []).filter((slot) => {
    if (!slot || !(Number(slot.count) > 0)) return false;
    if (Object.hasOwn(MAIL_REFUSED, slot.classTsid)) return false;
    if (houseRadioRefusal(slot.classTsid) || keptLine(slot.classTsid)) return false;
    const tags = catalog?.[slot.classTsid]?.tags;
    if (Array.isArray(tags) && tags.includes('no_mail')) return false;
    return true;
  });
}

/** #1201: the lines for what Attach leaves out of these pack slots because it stays with you (keptLine), each once. */
export function mailKeptLines(slots = []) {
  return [...new Set((Array.isArray(slots) ? slots : []).filter((slot) => slot && Number(slot.count) > 0).map((slot) => keptLine(slot.classTsid)).filter(Boolean))];
}

/**
 * A letter to a companion (solo). `beforeTake(item)`: called once the letter will go, just before
 * the attached stack's count goes down (R18 G974: the copy chosen in Attach moves last so it is the
 * one that leaves, js/copy-picks.js takeCopies).
 */
export function sendMail(
  state,
  player,
  inventory,
  {
    recipient,
    text,
    attachment = null,
    attachmentBaseCost = 0,
    currants = 0,
    replyTo = null,
    now = Date.now(),
    replyDelayMs = 8_000,
    beforeTake = null,
  } = {}
) {
  const normalized = normalizeMailboxState(state);
  Object.assign(state, normalized);
  const to = cleanParty(recipient, '');
  const body = filterText(cleanText(text)); // the remake's own word filter (js/word-filter.js)
  if (!COMPANION_SET.has(to)) return { ok: false, reason: 'recipient' };
  if (!body) return { ok: false, reason: 'empty' };

  const item = normalizeAttachment(attachment);
  if (attachment && !item) return { ok: false, reason: 'attachment' };
  if (item && (houseRadioRefusal(item.classTsid) || Object.hasOwn(MAIL_REFUSED, item.classTsid))) return { ok: false, reason: 'refused', item };
  if (item && finiteInt(inventory?.[item.classTsid]) < item.count) {
    return { ok: false, reason: 'missing_item', item };
  }
  const enclosed = finiteInt(currants);
  const cost = mailCost({
    itemBaseCost: attachmentBaseCost,
    itemCount: item?.count || 0,
    currants: enclosed,
  });
  if (finiteInt(player?.currants) < cost) {
    return { ok: false, reason: 'no_money', cost, shortfall: cost - finiteInt(player?.currants) };
  }

  player.currants = finiteInt(player.currants) - cost;
  noteCurrants(player, -enclosed, 'mail', { l: 'Sent in letters' });
  noteCurrants(player, enclosed - cost, 'mail', { l: 'Postage' });
  if (item && typeof beforeTake === 'function') beforeTake(item);
  if (item) inventory[item.classTsid] = finiteInt(inventory[item.classTsid]) - item.count;
  const id = nextMessageId(state);
  const sent = normalizeMessage({
    id,
    sender: 'You',
    recipient: to,
    text: body,
    sentAt: finiteTimestamp(now),
    deliveryAt: finiteTimestamp(now),
    replyTo,
    attachment: item,
    currants: enclosed,
    attachmentsClaimed: true,
    read: true,
    outgoing: true,
  });
  state.messages.push(sent);
  state.totalSent += 1;
  const original = findMessage(state, replyTo);
  if (original) original.replied = true;

  const reply = deliverMail(state, {
    sender: to,
    subject: MAIL_SUBJECTS.companionReply,
    text: companionReply(to, body),
    sentAt: finiteTimestamp(now),
    deliveryAt: finiteTimestamp(now + Math.max(0, Number(replyDelayMs) || 0)),
    replyTo: id,
  });
  return { ok: true, id, cost, postage: cost - enclosed, replyId: reply.id };
}

function companionReply(name, body) {
  const subject = cleanText(body, 44);
  if (name === 'Amp') return `I got your note about “${subject}”. It arrived with all its corners intact.`;
  if (name === 'Bumbishfish') return `Mail received! I read “${subject}” aloud to a rock. The rock had no corrections.`;
  return `Your message about “${subject}” found me. Words travel surprisingly well in little envelopes.`;
}

export function listMailboxMessages(state, { now = Date.now(), archived = false, outgoing = false } = {}) {
  const mailbox = normalizeMailboxState(state);
  return mailbox.messages
    .filter((message) =>
      !message.deleted &&
      message.archived === archived &&
      message.outgoing === outgoing &&
      message.deliveryAt <= now
    )
    .sort((a, b) => b.deliveryAt - a.deliveryAt);
}

/**
 * The letters in the mailbox not read yet: listMailboxMessages(state, { now }) without the read ones,
 * counted straight off the saved rows with normalizeMessage's own rules (#1045: the HUD and homeContext
 * ask every frame, and a normalized copy of every letter each time was most of the idle garbage at home).
 */
export function unreadMailCount(state, now = Date.now()) {
  const list = Array.isArray(state?.messages) ? state.messages : [];
  let count = 0;
  for (let i = 0; i < list.length; i += 1) {
    const seed = list[i];
    if (seed?.deleted === true || seed?.archived === true || seed?.outgoing === true) continue;
    if (seed?.read === true || seed?.is_read === true) continue;
    const sentAt = finiteTimestamp(seed?.sentAt ?? seed?.received);
    if (finiteTimestamp(seed?.deliveryAt ?? seed?.delivery_time, sentAt) <= now) count += 1;
  }
  return count;
}

export function readMail(state, id, now = Date.now()) {
  const message = findMessage(state, id);
  if (!message || message.deleted || message.outgoing || message.deliveryAt > now) {
    return { ok: false, reason: 'missing' };
  }
  message.read = true;
  return { ok: true, message };
}

export function receiveMailAttachments(state, inventory, player, id, now = Date.now()) {
  const result = readMail(state, id, now);
  if (!result.ok) return result;
  const message = result.message;
  if (message.attachmentsClaimed || (!message.attachment && !message.currants)) {
    return { ok: false, reason: 'nothing_to_receive', message };
  }
  if (message.attachment) {
    inventory[message.attachment.classTsid] =
      finiteInt(inventory?.[message.attachment.classTsid]) + message.attachment.count;
  }
  player.currants = finiteInt(player?.currants) + finiteInt(message.currants);
  noteCurrants(player, finiteInt(message.currants), 'mail', { l: 'Came in a letter' });
  message.attachmentsClaimed = true;
  // Collected at the mailbox: the frog has nothing left to bring.
  if (message.express) message.inMailbox = true;
  return {
    ok: true,
    item: message.attachment,
    currants: message.currants,
    message,
  };
}

export function archiveMail(state, id, archived = true) {
  const message = findMessage(state, id);
  if (!message || message.deleted || message.outgoing) return { ok: false, reason: 'missing' };
  message.archived = archived === true;
  return { ok: true, message };
}

export function deleteMail(state, id) {
  const message = findMessage(state, id);
  if (!message || message.deleted || message.outgoing) return { ok: false, reason: 'missing' };
  message.deleted = true;
  return { ok: true, message };
}
