/**
 * The player's account on the Groddle site: every call the game makes. js/minn-account-core.js has
 * the sign-in, the save and what the phone companion reads; the calls below are the game's alone
 * and start from it, so the phone (tests/phone-companion.test.js, 240 KB) never loads them.
 * createMinnAccount() answers one object with both.
 */
import { accountParts, minnUrls } from './minn-account-core.js?v=c79f653a';
import { askHome } from './home-route.js?v=c847a705';
import { HOME_LINK_VIA } from './home-link.js?v=daeadf23';
import { HOME_KINDS, readPlace } from './home-kinds.js?v=c82a73fb';

/** A door on a street a visit can come through: a Quarter lot's front, or the door of a home of a kind with rooms (never the house's own); or a profile's link (I1426). */
const visitDoor = (via) => via === 'lot' || via === HOME_LINK_VIA || HOME_KINDS[readPlace(via)?.kind]?.rooms === true;

export { minnUrls };

/**
 * @param {{ baseUri: string, fetch?: typeof fetch, nonce?: string }} opts
 *   nonce: a REST nonce already in hand (the multiplayer boot data), so the
 *   first call needs no admin-ajax round trip.
 */
export function createMinnAccount(opts = {}) {
  const { account, call, failed, buddyCall, refreshNonce } = accountParts(opts);

  // Assigned onto the account, not spread: its nonce is a live getter.
  return Object.assign(account, {
    /** A page of the Idea List (js/ui/idea-list-window.js ideaQuery): anyone's; with Yours for the player signed in. */
    ideaList(path) {
      return buddyCall('Loading the Idea List', path);
    },

    /** The solo backups: { slots, maxBytes, backups: [{ slot, madeAt, gameDay, size }] }. */
    async listBackups() {
      const r = await call('backups');
      if (!r.ok) throw failed('Listing backups', r);
      return r.data;
    },

    /** One backup with its save. */
    async readBackup(slot) {
      const r = await call(`backups/${Number(slot)}`);
      if (!r.ok) throw failed('Reading the backup', r);
      return r.data;
    },

    /** Backs a solo save (save-store soloSaveSnapshot()) up into a slot. */
    async writeBackup(slot, data, gameDay = '') {
      const r = await call(`backups/${Number(slot)}`, { method: 'PUT', body: { data, gameDay } });
      if (!r.ok) throw failed('Backing up', r);
      return r.data;
    },

    /**
     * A single-use ticket for the realtime server (multiplayer phase 3,
     * groddle-afternoon-site/src/RealtimeTicket.php): { ticket, expiresIn, path }.
     * Throws with .status: 401 signed out, 503 when the site has no realtime
     * secret, 0 when the site cannot be reached. A stale nonce is refreshed
     * once.
     */
    async realtimeTicket() {
      let r;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          r = await call('realtime', { method: 'POST' });
        } catch {
          throw Object.assign(new Error('The Groddle site is not answering'), { status: 0, code: 'offline' });
        }
        if (r.status === 403 && r.data?.code === 'rest_cookie_invalid_nonce' && attempt === 0 && (await refreshNonce())) continue;
        if (r.status === 401 && r.data?.code === 'rest_not_logged_in' && attempt === 0 && (await refreshNonce())) continue;
        break;
      }
      if (!r.ok || typeof r.data?.ticket !== 'string') throw failed('Asking for a realtime ticket', r);
      return r.data;
    },

    /**
     * Made for you (I838, groddle-afternoon-site/src/MadeForYou.php): a tester's one clothing request. Each
     * answers { allowed, request, gifts }. clothingMade(id), one version, is in js/minn-account-core.js.
     */
    async clothingMine() {
      return buddyCall('Loading your request', 'clothing/mine');
    },

    async clothingAsk(text) {
      return buddyCall('Sending your request', 'clothing/mine', { method: 'POST', body: { text: String(text ?? '') } });
    },

    async clothingChange(act, body = {}) {
      return buddyCall('Changing your request', `clothing/mine/${act === 'keep' ? 'keep' : act === 'cancel' ? 'cancel' : 'note'}`, { method: 'POST', body });
    },

    /**
     * Buddies (register G325, groddle-afternoon-site/src/Buddies.php): each
     * call answers the whole list, { limit, group, buddies, reverse,
     * ignoring, watch: { token, expiresIn } }, the token being what the
     * realtime server watches (buddies_watch). addBuddy also answers told,
     * the proof for buddy_tell. A refusal throws with .status, .code and the
     * site's .message.
     */
    // buddies() is in js/minn-account-core.js: the phone reads it.

    async addBuddy(id) {
      return buddyCall('Adding a buddy', 'buddies', { method: 'POST', body: { id: Number(id) } });
    },

    async removeBuddy(id) {
      return buddyCall('Removing a buddy', `buddies/${Number(id)}`, { method: 'DELETE' });
    },

    /** #1926: pins a buddy to the top of the list, or lets go of the pin. */
    async pinBuddy(id, on) {
      return buddyCall('Pinning a buddy', `buddies/${Number(id)}/pin`, { method: 'PUT', body: { on: on === true } });
    },

    async ignorePlayer(id) {
      return buddyCall('Blocking', 'buddies/ignores', { method: 'POST', body: { id: Number(id) } });
    },

    async unignorePlayer(id) {
      return buddyCall('Un-blocking', `buddies/ignores/${Number(id)}`, { method: 'DELETE' });
    },

    /**
     * Groups (register G326, groddle-afternoon-site/src/Groups.php): groups()
     * and every change answer the caller's { max, count, groups, invites,
     * channels: { global, help, trade, silenced }, chats, watch: { token,
     * expiresIn } }, the token being what the realtime server lets the
     * socket open group chat and the channels with (groups_watch).
     * searchGroups answers { q, groups } (public ones), group(id) one group
     * with its people; editGroup (the administrator only) answers as
     * group(id) does. A refusal throws with .status, .code and the site's
     * .message (and .data.fields for a create or an edit).
     */
    async groups() {
      return buddyCall('Loading groups', 'groups');
    },

    /** I1344: private chats of buddies (site BuddyChats.php): 'new' { people, name }, 'add' { people }, 'name' { name } or 'leave'; each answers as groups() does. */
    async buddyChat(what, id, body = {}) {
      const at = `buddy-chats/${Number(id)}`;
      if (what === 'new') return buddyCall('Starting the chat', 'buddy-chats', { method: 'POST', body });
      if (what === 'add') return buddyCall('Adding them', `${at}/people`, { method: 'POST', body });
      if (what === 'name') return buddyCall('Naming the chat', at, { method: 'PUT', body });
      return buddyCall('Leaving the chat', `${at}/people`, { method: 'DELETE' });
    },

    async searchGroups(q = '') {
      return buddyCall('Finding groups', `groups/search?q=${encodeURIComponent(String(q).slice(0, 32))}`);
    },

    async group(id) {
      return buddyCall('Loading the group', `groups/${Number(id)}`);
    },

    /** hallux: { live, online, skills } the skills a group's online members know (Groups::skills). */
    async groupSkills(id) {
      return buddyCall('Checking skills', `groups/${Number(id)}/skills`);
    },

    async createGroup({ name, description = '', mode = 'public' }) {
      return buddyCall('Making a group', 'groups', { method: 'POST', body: { name: String(name ?? ''), description: String(description ?? ''), mode: String(mode) } });
    },

    /** The administrator changes a group (group.js:494-499 admin_edit: its name and description; I461: who can join, `confirm` the yes to going public): only the fields given are sent. */
    async editGroup(id, { name, description, mode, confirm } = {}) {
      const body = {};
      if (name !== undefined) body.name = String(name ?? '');
      if (description !== undefined) body.description = String(description ?? '');
      if (mode !== undefined) body.mode = mode === 'private' || mode === 'request' ? mode : 'public';
      if (confirm === true) body.confirm = true;
      return buddyCall('Saving the group', `groups/${Number(id)}`, { method: 'PUT', body });
    },

    /** groupadmin: the administrator makes `playerId` the group's administrator and becomes an officer (Groups::setMember role admin); answers as group() does. */
    async handOverGroup(id, playerId) {
      return buddyCall('Handing over the group', `groups/${Number(id)}/members/${Number(playerId)}`, { method: 'PUT', body: { role: 'admin' } });
    },

    /** I960: the administrator takes `playerId` out of the group (keepOut: they can't come back), or lets them back in; answers as group() does (site GroupRemovals). */
    async removeFromGroup(id, playerId, keepOut = false) {
      return buddyCall('Removing them', `groups/${Number(id)}/members/${Number(playerId)}`, { method: 'DELETE', body: { keepOut } });
    },

    async letBackInGroup(id, playerId) {
      return buddyCall('Letting them back', `groups/${Number(id)}/removed/${Number(playerId)}`, { method: 'DELETE' });
    },

    async joinGroup(id) {
      return buddyCall('Joining the group', `groups/${Number(id)}/members`, { method: 'POST' });
    },

    /** I804: asks to join a group by request; takes it back; and, for its administrator and officers, answers `playerId`. */
    async askToJoinGroup(id) {
      return buddyCall('Asking to join', `groups/${Number(id)}/requests`, { method: 'POST' });
    },

    async takeBackGroupAsk(id) {
      return buddyCall('Taking it back', `groups/${Number(id)}/requests`, { method: 'DELETE' });
    },

    async answerGroupAsk(id, playerId, yes) {
      return buddyCall('Answering', `groups/${Number(id)}/requests/${Number(playerId)}`, { method: yes ? 'POST' : 'DELETE' });
    },

    async leaveGroup(id) {
      return buddyCall('Leaving the group', `groups/${Number(id)}/members`, { method: 'DELETE' });
    },

    async inviteToGroup(id, playerId) {
      return buddyCall('Inviting', `groups/${Number(id)}/invites`, { method: 'POST', body: { id: Number(playerId) } });
    },

    async declineGroupInvite(id) {
      return buddyCall('Declining', `groups/${Number(id)}/invites`, { method: 'DELETE' });
    },

    /**
     * The chats this character keeps open (Austin 2026-12-02): { channels, muted, closed, quiet }, kept on
     * the site so a phone and a computer match; answers { chats } as stored. Every groups answer carries
     * them as `chats` (null until the first is stored).
     */
    async keepChats({ channels = [], muted = [], closed = [], quiet = [] } = {}) {
      return buddyCall('Saving your chats', 'groups/chats', { method: 'PUT', body: { channels: [...channels], muted: [...muted], closed: [...closed], quiet: [...quiet] } });
    },

    /**
     * The profile's pictures (register G338, groddle-afternoon-site/src/Profiles.php; profile() and
     * saveAbout() are in js/minn-account-core.js, the phone page writes the description too). Pictures
     * are base64 PNGs (the site checks and re-encodes them). A refusal throws with .status, .code and
     * the site's .message.
     */
    async uploadAvatar({ key, avatar, tile }) {
      return buddyCall('Saving your avatar picture', 'profile/avatar', { method: 'PUT', body: { key, avatar, tile } });
    },

    async uploadHome({ key, home }) {
      return buddyCall('Saving your home picture', 'profile/home', { method: 'PUT', body: { key, home } });
    },

    /** The home street as a layout (js/home-layout.js), drawn on the profile as a diorama. */
    async uploadHomeLayout({ key, layout }) {
      return buddyCall('Saving your home street', 'profile/home-layout', { method: 'PUT', body: { key, layout } });
    },

    /** G1283: the Tower's cutaway (every floor, 720 wide) and its name, for the Tower's public page. */
    async uploadTower({ key, tower, name }) {
      return buddyCall('Saving your Tower picture', 'profile/tower', { method: 'PUT', body: { key, tower, name } });
    },

    /**
     * Homes and house keys (register G328, groddle-afternoon-site/src/Neighbours.php).
     * home(id) and visitRandom() answer { owner: { id, name }, home: { owned,
     * style }, homes: <the owner's homes slice>, key, pass: { token,
     * expiresIn } } (the pass the realtime server lets you onto their home
     * with); visitors() / optInVisitors() / optOutVisitors() answer { allow,
     * can: { ok, error, reason } } (and the source's text on a change);
     * houseKeys() and each key change answer { given, received: [{ id, name,
     * at }], houseLimit, playerLimit, hasHouse }, a change also `told` (the
     * proof the realtime server tells the holder with). A refusal throws
     * with .status, .code and the site's .message.
     */
    /**
     * G1018: `inside` is the realtime server's let-in proof (neighbours-mp insideQuery), if any. `via`
     * ('lot', or a home with a number, js/home-kinds.js: 'apartment', 'treehouse:1', 'model:1'): the visit came through that door, so an owner who hides their name there
     * comes back as { id, name: null, hidden: true } (Austin 2026-12-01).
     */
    async home(id, inside = '', via = '') {
      const q = [inside ? `in=${encodeURIComponent(inside)}` : '', visitDoor(via) ? `via=${via}` : ''].filter(Boolean).join('&');
      return askHome(id, (owner) => buddyCall('Finding their home', `homes/${owner}${q ? `?${q}` : ''}`));
    },

    async visitRandom() {
      return buddyCall('Finding a home', 'homes/random', { method: 'POST' });
    },

    async visitors() {
      return buddyCall('Loading your visitors', 'homes/visitors');
    },

    async optInVisitors() {
      return buddyCall('Opting in', 'homes/visitors', { method: 'POST' });
    },

    async optOutVisitors() {
      return buddyCall('Opting out', 'homes/visitors', { method: 'DELETE' });
    },

    /**
     * Each of your places' own door setting (groddle-afternoon-site src/PlaceAccess.php): { access: { house,
     * apartment, treehouse } ('open' | 'knock' | 'locked'), places: { house, apartment, treehouse } (held) }.
     * setPlaceAccess answers the same with { at, text, told } (told: the proof for the realtime server).
     */
    async placeAccess() {
      return buddyCall('Loading your doors', 'homes/access');
    },

    async setPlaceAccess(at, access) {
      return buddyCall('Setting your door', 'homes/access', { method: 'PUT', body: { at: String(at), access: String(access) } });
    },

    /**
     * Greeters (Austin 2026-11-28, groddle-afternoon-site src/Greeters.php): greeterState() answers
     * the caller's State ({ opted, graduated, trainee, great, meh, eligible, why, text, level, need,
     * barredUntil }); optInGreeter() / optOutGreeter() the same with { text } (a refusal throws with
     * the site's reason); greet(token, rating) records a greet the realtime server signed and, with
     * 'great' or 'meh', rates it once ({ status, greeter, graduated, removed }).
     */
    async greeterState() {
      return buddyCall('Loading greeters', 'greeters/me');
    },

    async optInGreeter() {
      return buddyCall('Becoming a greeter', 'greeters/me', { method: 'POST' });
    },

    async optOutGreeter() {
      return buddyCall('Stopping being a greeter', 'greeters/me', { method: 'DELETE' });
    },

    async greet(token, rating = null) {
      return buddyCall('Rating a greet', 'greeters/greets', { method: 'POST', body: { token: String(token || ''), rating: rating === 'great' || rating === 'meh' ? rating : null } });
    },

    async houseKeys() {
      return buddyCall('Loading your keys', 'keys');
    },

    /** A key to one of your homes, by its place name ('house', 'apartment:1'); `one`: that home alone (I772, the site's Neighbours). */
    async giveKey(id, at = 'house') {
      return buddyCall('Giving a key', 'keys', { method: 'POST', body: { id: Number(id), at, one: true } });
    },

    async revokeKey(id, at = 'house') {
      return buddyCall('Revoking the key', `keys/${Number(id)}?at=${encodeURIComponent(at)}&one=1`, { method: 'DELETE' });
    },

    /**
     * G1186: a Quarter block's claimed lots (groddle-afternoon-site src/Quarter.php):
     * { street, lots: [{ lot, owner: { id, name }, house, style }] }. Claims go through the
     * realtime server (quarter.go), which asks the site.
     */
    // I704: `report` { lot, why } reports the Garden Gnome by that apartment's door instead (src/DoorGnomes.php); no new method, so the count test stands.
    async quarter(street, report = null) {
      if (report) return buddyCall('Reporting that Garden Gnome', 'quarter/gnome/report', { method: 'POST', body: { street: String(street || ''), lot: Number(report.lot) || 0, why: String(report.why || '') } });
      return buddyCall('Loading the Quarter', `quarter/${encodeURIComponent(String(street || ''))}`);
    },

    /**
     * #807: the caller's lot's name sign and (Austin 2026-12-05) whether their house style is the lot's own
     * house (groddle-afternoon-site src/Quarter.php): { showName?, name?, homeHouse? } ->
     * { status: 'saved', street, lot, showName, name, homeHouse }.
     * A refused name throws with the site's words (422 groddle_invalid).
     */
    async quarterLook(change = {}) {
      return buddyCall('Saving your lot', 'quarter/look', { method: 'POST', body: change });
    },

    /**
     * I502: purchase a hard-earned extra abode slot deed (groddle-afternoon-site src/Quarter.php):
     * { tier: 1|2, op: 'deed-<16 hex>' } -> { status: 'settled', tier, slotsAdded, currants, op, slots }.
     * Refusals throw with err.data { status: 'refused', why, text, slots }.
     */
    async unlockAbodeSlot(tier, op) {
      return buddyCall('Unlocking an extra abode slot', 'quarter/unlock', { method: 'POST', body: { tier: Number(tier), op: String(op || '') } });
    },

    /**
     * The staff pet cat (groddle-afternoon-site src/PetCat.php): petCat(owner) answers { cat: { name, skin } | null }
     * (none unless the owner is an administrator who keeps one); namePetCat(name) names your own and answers
     * { cat: { name, skin } }, throwing with the site's words when you keep none or nothing is left of the name;
     * skinPetCat(skin) switches your cat's coat ('' or 'tigger') and answers { cat: { name, skin } }.
     */
    async petCat(owner) {
      return buddyCall('Loading the cat', `pet-cat/${Math.max(0, Math.floor(Number(owner) || 0))}`);
    },

    async namePetCat(name) {
      return buddyCall('Naming your cat', 'pet-cat/name', { method: 'POST', body: { name: String(name || '') } });
    },

    async skinPetCat(skin) {
      return buddyCall("Changing your cat's coat", 'pet-cat/skin', { method: 'POST', body: { skin: String(skin || '') } });
    },

    /**
     * G328 slice 2 (groddle-afternoon-site src/ButlerParcels.php,
     * src/HomeTending.php): butlerParcels() answers { parcels: [{ id, from:
     * { id, name }, item: { c, n } | null, text, at }] } the owner's Butler
     * holds; takeParcel(id) { status: taken | done, id, credit, item };
     * tend(owner, acts) { acts: [{ ok, id | text, plot }], tell }; tending()
     * { acts } a key-holder did that the owner's save has not applied.
     */
    async butlerParcels() {
      return buddyCall('Asking your Butler', 'butler');
    },

    async takeParcel(id) {
      return buddyCall('Taking the package', `butler/${encodeURIComponent(String(id))}/take`, { method: 'POST' });
    },

    // Ticket 112: the Butler's gift stock and visits on the site (src/ButlerGifts.php).
    /** I861: the homes whose Butler you have left a package with since then (the site's ms): { given: [{ id, name|null, at }] }. */
    async butlerGiven(since) {
      return buddyCall('Asking the Butlers', `butler/given?since=${Math.max(0, Math.floor(Number(since) || 0))}`);
    },

    async butlerStock() {
      return buddyCall('Asking your Butler', 'butler/stock');
    },

    async butlerGive({ op, c, n, keep, r = null, t = null }) {
      // G974: the copy's own wear (r) and words (t) go with it (ButlerGifts::give).
      const body = { op: String(op), c: String(c), n: Math.floor(Number(n) || 0), keep: keep === true };
      if (r != null) body.r = r;
      if (t != null) body.t = t;
      return buddyCall('Giving the Butler a gift', 'butler/stock', { method: 'POST', body });
    },

    async butlerAdopt() {
      return buddyCall('Asking your Butler', 'butler/stock/adopt', { method: 'POST' });
    },

    async tend(owner, acts) {
      return askHome(owner, (id) => buddyCall('Tending', `homes/${id}/tend`, { method: 'POST', body: { acts } }));
    },

    async tending() {
      return buddyCall('Checking your gardens', 'homes/tending');
    },

    /**
     * #697 (groddle-afternoon-site src/HomeIcons.php): a use of a Giant Icon placed in a home, the
     * Icon's one shared count and last tither: iconAct(owner, { icon, place, act }, inside) answers
     * { ok, icon: { id, place, actions, tither }, tither, tell } or { ok: false, code, text, icon };
     * homeIcons() { icons } the owner's own as the site keeps them. `inside`: the let-in proof.
     */
    async iconAct(owner, body, inside = '') {
      return askHome(owner, (id) => buddyCall('Reaching the Icon', `homes/${id}/icons${inside ? `?in=${encodeURIComponent(inside)}` : ''}`, { method: 'POST', body }));
    },

    async homeIcons() {
      return buddyCall('Checking your Icons', 'homes/icons');
    },

    /**
     * Transcendental Radiation (register G330, groddle-afternoon-site/src/Radiance.php):
     * { rank, cards, watch: { token, expiresIn } }, the skill and cards the save holds,
     * signed for the realtime server (radiance_watch).
     */
    async radiance() {
      return buddyCall('Checking your radiance', 'radiance');
    },

    /**
     * Summons (lane tphard, groddle-afternoon-site/src/Teleportation.php): { rank, watch: { token,
     * expiresIn } }, the Teleportation rank the save holds, signed for the realtime server (summon.go).
     */
    async teleportation() {
      return buddyCall('Checking your Teleportation', 'teleportation');
    },

    /**
     * Gifts between players (register G332, groddle-afternoon-site/src/LedgerGift.php):
     * { gifts: [{ op, side: gave|got, with: { id, name }, items, box, note, ref?, at }] },
     * the gives the site settled that this save has not applied yet.
     */
    async gifts() {
      return buddyCall('Checking your gifts', 'gifts');
    },

    /**
     * Stacks dropped for everyone (register G332, groddle-afternoon-site/src/LedgerDrop.php):
     * { drops: [{ op, side: dropped|took, id, item: { c, n, r? }, why? }] }, the drops and
     * pickups the site settled that this save has not applied yet.
     */
    async drops() {
      return buddyCall('Checking your drops', 'drops');
    },

    /**
     * #846: what lies on the ground on every floor of my own house and Tower (groddle-afternoon-site
     * src/LedgerDrop.php homeFloors): { stacks: [{ id, by, name, street (HOUSE-<me>[-n], TOWER-<me>-<n>), x, y, c, n, at, r?, t? }] }.
     */
    async homeFloorDrops() {
      return buddyCall('Checking your home\'s floors', 'homes/drops');
    },

    /** #891: report a note lying on the shared ground (groddle-afternoon-site src/GroundNotes.php): { status: reported|already }. */
    async reportGroundNote(id, why = '') {
      return buddyCall('Reporting that note', `drops/${encodeURIComponent(id)}/report`, { method: 'POST', body: { why } });
    },

    /**
     * Notice Boards shared online (groddle-afternoon-site/src/LedgerBoard.php):
     * { boards: [{ op, side: pinned|took, id, note: { id, title, body, author, remake, at } }] },
     * the pins and takes the site settled that this save has not applied yet.
     */
    async boards() {
      return buddyCall('Checking your notice board notes', 'boards/mine');
    },

    /**
     * A chat's lines before a line (groddle-afternoon-site src/ChatHistory.php): key global, help,
     * trade or group-<id>; { lines: [{ lid, id, name, text, at, web, r }] newest first, more }.
     */
    async chatEarlier(key, before, limit = 50) {
      return buddyCall('Loading earlier messages', `chat/channels/${encodeURIComponent(key)}?before=${Math.max(0, Math.floor(Number(before)) || 0)}&limit=${limit}`);
    },

    /** An IM conversation's lines before a time (ms): { lines: [{ id, from, text, at, r }] newest first, more, blocked }. */
    async imEarlier(withId, beforeAt, limit = 50) {
      return buddyCall('Loading earlier messages', `chat/ims/${Math.floor(Number(withId)) || 0}?before_at=${Math.max(0, Math.floor(Number(beforeAt)) || 0)}&limit=${limit}`);
    },

    /** Exact case-insensitive character lookup for in-game /im <name> (ChatPeople::find): { player: { id, name } | null }. */
    async findPlayer(name) {
      return buddyCall('Looking up that player', `chat/people/find?name=${encodeURIComponent(String(name || '').trim())}`);
    },

    /**
     * A channel line's thread as the site keeps it (ChatHistory, every reply): key global, help, trade or
     * group-<id>; { parent: Line|null, lines: [{ lid, id, name, text, at, web, r }] oldest first, now }.
     */
    async chatThread(key, lid) {
      return buddyCall('Loading the replies', `chat/channels/${encodeURIComponent(key)}/threads/${Math.max(0, Math.floor(Number(lid)) || 0)}`);
    },

    /**
     * An administrator deletes a channel line (or a thread reply) for everyone (G567; the site's
     * ChatHistory::deleteLine, manage_options only, checked there): key global, help or trade;
     * { status: 'deleted', lid, parent, live }. Anyone else is refused (403) and it throws.
     */
    async deleteChannelLine(key, lid) {
      return buddyCall('Deleting the line', `chat/channels/${encodeURIComponent(key)}/lines/${Math.max(0, Math.floor(Number(lid)) || 0)}`, { method: 'DELETE' });
    },

    /** I922: a chat helper hides a line until the team has looked; slows a channel for an hour, or ends it (src/ChatHelpers.php). */
    async hideChannelLine(key, lid) {
      return buddyCall('Hiding the line', `chat/channels/${encodeURIComponent(key)}/lines/${Math.max(0, Math.floor(Number(lid)) || 0)}/hide`, { method: 'POST', body: {} });
    },
    async slowChannel(key, on) {
      return buddyCall('Slow mode', `chat/channels/${encodeURIComponent(key)}/slow`, { method: 'POST', body: { on: on === true } });
    },

    /**
     * A player deletes a line they said in the last ten minutes (or a thread reply) for everyone (the site's
     * ChatHistory::deleteOwnLine): key global, help, trade, greeters or group-<id>;
     * { status: 'deleted', lid, parent, live }. Not theirs, or too late: it throws with the site's words.
     */
    async deleteOwnChannelLine(key, lid) {
      return buddyCall('Deleting the line', `chat/channels/${encodeURIComponent(key)}/lines/${Math.max(0, Math.floor(Number(lid)) || 0)}/own`, { method: 'DELETE' });
    },

    /**
     * Author edits one of their own channel/group lines (or thread replies) (ChatHistory::editLine):
     * { status: 'edited', lid, parent, text, edited, revisions, live }.
     */
    async editChannelLine(key, lid, text) {
      return buddyCall('Saving your edit', `chat/channels/${encodeURIComponent(key)}/lines/${Math.max(0, Math.floor(Number(lid)) || 0)}/edit`, { method: 'POST', body: { text: String(text ?? '') } });
    },

    /**
     * Edit history of a channel/group line (or thread reply), viewable by all readers (ChatHistory::revisions):
     * { lid, parent, author, at, edited, current: { text, at }, revisions: [{ text, at, replacedAt }] }.
     */
    async chatLineRevisions(key, lid) {
      return buddyCall('Loading edit history', `chat/channels/${encodeURIComponent(key)}/lines/${Math.max(0, Math.floor(Number(lid)) || 0)}/revisions`);
    },

    /** An IM line's thread (the two players only): { lines: [{ id, from, text, at, r, parent }] oldest first, blocked }. */
    async imThread(withId, lineId) {
      return buddyCall('Loading the replies', `chat/ims/${Math.floor(Number(withId)) || 0}/threads/${Math.max(0, Math.floor(Number(lineId)) || 0)}`);
    },

    /**
     * Author edits one of their own IM lines (or IM thread replies) (ChatHistory::editImLine):
     * { status: 'edited', with, line, parent, text, edited, revisions, live }.
     */
    async editImLine(withId, lineId, text, at = 0) {
      const atMs = Math.max(0, Math.floor(Number(at)) || 0);
      return buddyCall('Saving your edit', `chat/ims/${Math.floor(Number(withId)) || 0}/lines/${Math.max(0, Math.floor(Number(lineId)) || 0)}/edit`, {
        method: 'POST',
        body: { text: String(text ?? ''), ...(atMs > 0 ? { at: atMs } : {}) },
      });
    },

    /**
     * Edit history of an IM line (or IM thread reply), strictly for its two participants (ChatHistory::imRevisions):
     * { line, parent, from, at, edited, current: { text, at }, revisions: [{ text, at, replacedAt }] }.
     */
    async imLineRevisions(withId, lineId, at = 0) {
      const atMs = Math.max(0, Math.floor(Number(at)) || 0);
      const q = atMs > 0 ? `?at=${atMs}` : '';
      return buddyCall('Loading edit history', `chat/ims/${Math.floor(Number(withId)) || 0}/lines/${Math.max(0, Math.floor(Number(lineId)) || 0)}/revisions${q}`);
    },

    /**
     * The Community boards' notices the game's Activity has not shown (groddle-afternoon-site
     * src/Community.php, POST community/notices/game): { notices: [{ id, kind, count, from, thread, url, at, text }] };
     * each comes once.
     */
    async communityNotices() {
      return buddyCall('Checking the Community boards', 'community/notices/game', { method: 'POST' });
    },

    /** Report a note on a notice board: { status: reported|already, ticket? }; a refusal throws with the site's words. */
    async reportBoardNote(id, why = '') {
      return buddyCall('Reporting that note', `boards/notes/${encodeURIComponent(id)}/report`, { method: 'POST', body: { why } });
    },

    /**
     * Report another player (G872, groddle-afternoon-site src/PlayerReports.php): { status: reported, ticket, lines, urgent, blocked }.
     * The site adds the relevant server-side chat snapshot (public chat, or the reported IM / group thread); a refusal throws with its words.
     */
    async reportPlayer(id, note = '', opts = null) {
      const body = { note: String(note || '') };
      if (opts && typeof opts === 'object') {
        if (opts.category && opts.category !== 'general') body.category = String(opts.category);
        if (opts.source && opts.source !== 'public') body.source = String(opts.source);
        if (opts.groupId) body.groupId = Math.max(0, Math.floor(Number(opts.groupId)) || 0);
        if (opts.alsoBlock === true) body.alsoBlock = true;
      }
      return buddyCall('Sending your report', `players/${Math.max(0, Math.floor(Number(id)) || 0)}/report`, { method: 'POST', body });
    },

    /**
     * A bug report from the game's header (groddle-afternoon-site src/BugReports.php):
     * { status: sent, id }. A refusal (an empty message, too many just now) throws with the site's words.
     */
    async reportBug(message, context = {}) {
      return buddyCall('Sending your bug report', 'feedback', { method: 'POST', body: { message, context } });
    },

    /**
     * The Auction House (register G333, groddle-afternoon-site/src/LedgerAuction.php).
     * auctions({ q, cat, c, seller, sort, page }) { auctions, total, page, per, cats, rules };
     * myAuctions() { active, ended, deliveries, receipts, listable, rules, now };
     * listAuction({ id, c, n, cost, r?, t?, slip? }) { status: listed, auction, receipt };
     * buyAuction(id) { status: bought, auction, receipt, delivery };
     * cancelAuction(id) { status: cancelled, auction, delivery };
     * collectAuction(id) { status: collected | done, receipt, delivery }.
     * A refusal throws with the site's { status: refused, why, text } as err.data.
     */
    async auctions(params = {}) {
      const q = new URLSearchParams();
      for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
      const query = q.toString();
      return buddyCall('Browsing the auctions', `auctions${query ? `?${query}` : ''}`);
    },

    /**
     * Find Sellers (src/BoxSellers.php): boxSellers({ class, page }) { class, page, per, total, more,
     * sellers: [{ owner: { id, name }, you, uid, qty, price, street }] }, cheapest first.
     */
    async boxSellers(params = {}) {
      const q = new URLSearchParams();
      q.set('class', String(params.class || ''));
      if (params.page > 1) q.set('page', String(Math.floor(params.page)));
      return buddyCall('Finding sellers', `homes/sellers?${q.toString()}`);
    },

    async myAuctions() {
      return buddyCall('Checking your auctions', 'auctions/mine');
    },

    async listAuction(listing) {
      return buddyCall('Posting the auction', 'auctions', { method: 'POST', body: listing });
    },

    async buyAuction(id) {
      return buddyCall('Buying', `auctions/${encodeURIComponent(String(id))}/buy`, { method: 'POST' });
    },

    async cancelAuction(id) {
      return buddyCall('Cancelling the auction', `auctions/${encodeURIComponent(String(id))}/cancel`, { method: 'POST' });
    },

    async collectAuction(id) {
      return buddyCall('Collecting the delivery', `auctions/${encodeURIComponent(String(id))}/collect`, { method: 'POST' });
    },

    /** notes2: report a written note listed at the Auction House (groddle-afternoon-site LedgerAuction::report): { status: reported|already }. */
    async reportAuctionNote(id, why = '') {
      return buddyCall('Reporting that note', `auctions/${encodeURIComponent(String(id))}/report`, { method: 'POST', body: { why } });
    },

    /**
     * A Group Hall's Bookcase and charter wall (lane hallbooks1203, groddle-afternoon-site
     * src/HallLibrary.php), members of the hall's group only:
     * hallLibrary(job) { job, group, admin, capacity, books: [{ key, title, authors, pages, shelvedBy, at }], log };
     * hallBook(key) one Book with its pages [{ title, body, author }];
     * shelveHallBook(job, { op, book }) { status: shelved, book } (a refusal throws with .data { why, text });
     * takeHallBook(job, key) { status: taken, book }; reportHallBook(key, why) { status: reported | already };
     * unbindHallBook(key) { status: ended } (a Book taken out was unbound);
     * hallCharter(job) { group, builtAt, upgrades, members: [{ id, name, role, title, books }], admin };
     * setHallTitle(job, user, title) (an administrator) answers as hallCharter.
     * The Library (lane library408): hallLibrary also answers bays [{ bay, name, count }] and officer, each
     * card its bay; shelveHallBook takes { bay } (1-3; 2 and 3 once the Library is built);
     * nameHallBay(job, bay, name) (the administrator or an officer) answers { bays }.
     */
    async hallLibrary(job, { catalog = false } = {}) {
      return buddyCall('Opening the bookcase', `hall-library/${encodeURIComponent(String(job))}${catalog ? '?catalog=1' : ''}`);
    },

    async hallBook(key) {
      return buddyCall('Opening that book', `hall-library/books/${encodeURIComponent(String(key))}`);
    },

    async shelveHallBook(job, { op, book, bay }) {
      return buddyCall('Shelving that book', `hall-library/${encodeURIComponent(String(job))}/shelve`, { method: 'POST', body: bay ? { op, book, bay } : { op, book } });
    },

    async nameHallBay(job, bay, name = '') {
      return buddyCall('Naming that bay', `hall-library/${encodeURIComponent(String(job))}/bays/${Number(bay)}`, { method: 'PUT', body: { name } });
    },

    async takeHallBook(job, key) {
      return buddyCall('Taking that book out', `hall-library/${encodeURIComponent(String(job))}/take`, { method: 'POST', body: { key } });
    },

    async reportHallBook(key, why = '') {
      return buddyCall('Reporting that book', `hall-library/books/${encodeURIComponent(String(key))}/report`, { method: 'POST', body: { why } });
    },

    /** callfixes: a Book taken out and unbound ends its record (HallLibrary unbind): { status: ended } (a refusal throws, .data.why 'kept'). */
    async unbindHallBook(key) {
      return buddyCall('Ending that book\'s record', `hall-library/books/${encodeURIComponent(String(key))}/unbind`, { method: 'POST' });
    },

    async hallCharter(job) {
      return buddyCall('Reading the charter', `hall-charter/${encodeURIComponent(String(job))}`);
    },

    /**
     * A Book's words while it goes between players (Austin 2026-12-12; groddle-afternoon-site src/Books.php):
     * publishBook({ op, book }) keeps them under a key, { status: published, book } (book as hallBook's, with
     * its key); book(key) reads them back, for anyone signed in who holds that key.
     */
    async publishBook({ op, book }) {
      return buddyCall('Readying that book', 'books', { method: 'POST', body: { op, book } });
    },

    // I588: read true tells the site you turned to its first page (js/book-readers.js); it counts you once.
    async book(key, read = false) {
      return buddyCall('Opening that book', `books/${encodeURIComponent(String(key))}${read ? '/read' : ''}`, read ? { method: 'POST', body: {} } : undefined);
    },

    /** #1545: lock or unlock a Book I bound (the site refuses anyone else). */
    async lockBook(key, locked) {
      return buddyCall('Locking that book', `books/${encodeURIComponent(String(key))}/lock`, { method: 'POST', body: { locked: Boolean(locked) } });
    },

    /** #1545: save a page I wrote, edited in the book view (the site checks writer, lock and limits). */
    async editBookPage(key, page, { title = '', body = '' } = {}) {
      return buddyCall('Saving that page', `books/${encodeURIComponent(String(key))}/pages/${Number(page)}`, { method: 'POST', body: { title, body } });
    },

    /**
     * A signed Glitchmas Card's words while it goes between players (R63, 2026-12-13; groddle-afternoon-site
     * src/GlitchmasCards.php): publishGlitchmasCard({ op, card: { poem, title, body } }) keeps them under a
     * key with you its signer, { status: published, card }; glitchmasCard(key) reads them back
     * ({ key, poem, title, body, signer: { id, name }, at }).
     */
    async publishGlitchmasCard({ op, card }) {
      return buddyCall('Signing that card', 'glitchmas-cards', { method: 'POST', body: { op, card } });
    },

    async glitchmasCard(key) {
      return buddyCall('Opening that card', `glitchmas-cards/${encodeURIComponent(String(key))}`);
    },

    async setHallTitle(job, user, title = '') {
      return buddyCall('Giving that title', `hall-charter/${encodeURIComponent(String(job))}/titles/${Number(user)}`, { method: 'PUT', body: { title } });
    },

    /** #1357: Member Notes on a Group Hall Bulletin Board (HallSocial.php). */
    async hallBoardNotes(groupId) {
      return buddyCall('Reading bulletin board notes', `halls/${Number(groupId)}/notes`);
    },

    async postHallBoardNote(groupId, body = '') {
      return buddyCall('Posting bulletin board note', `halls/${Number(groupId)}/notes`, { method: 'POST', body: { body } });
    },

    async deleteHallBoardNote(groupId, noteId) {
      return buddyCall('Removing bulletin board note', `halls/${Number(groupId)}/notes/${Number(noteId)}`, { method: 'DELETE' });
    },

    /** #1454 (I521): Group Hall Motions & Votes on the Bulletin Board (HallSocial.php). */
    async hallBoardMotions(groupId) {
      return buddyCall('Reading hall motions', `halls/${Number(groupId)}/motions`);
    },

    async createHallBoardMotion(groupId, payload = {}) {
      return buddyCall('Starting a hall motion', `halls/${Number(groupId)}/motions`, { method: 'POST', body: payload });
    },

    /** `on` (I886) ticks or unticks one line of a vote that takes several; other votes send none. */
    async voteHallBoardMotion(groupId, motionId, choice, on) {
      const body = { choice: Number(choice), ...(typeof on === 'boolean' ? { on } : {}) };
      return buddyCall('Casting your vote', `halls/${Number(groupId)}/motions/${Number(motionId)}/vote`, { method: 'POST', body });
    },

    async setHallBoardMotionMulti(groupId, motionId, multi) {
      return buddyCall('Changing a hall vote', `halls/${Number(groupId)}/motions/${Number(motionId)}/multi`, { method: 'POST', body: { multi: multi === true } });
    },

    async closeHallBoardMotion(groupId, motionId) {
      return buddyCall('Closing hall vote', `halls/${Number(groupId)}/motions/${Number(motionId)}/close`, { method: 'POST' });
    },

    async deleteHallBoardMotion(groupId, motionId) {
      return buddyCall('Deleting hall motion', `halls/${Number(groupId)}/motions/${Number(motionId)}`, { method: 'DELETE' });
    },

    /**
     * Mail between players (register G478, groddle-afternoon-site/src/LedgerMail.php).
     * playerMail() { letters, sent, next, receipts, rules, now };
     * sendMail({ id, to, text, item: { c, n, r? } | null, currants, reply }) { status: sent, letter, receipt, tell };
     * collectMail(id) { status: collected | done, receipt, letter };
     * markMailRead(ids), deleteMail(ids): the read and deleted marks the website and the phone share (mail1206).
     * A refusal throws with the site's { status: refused, why, text } as err.data.
     */
    // playerMail() is in js/minn-account-core.js: the phone reads it.

    async sendMail(letter) {
      return buddyCall('Sending your letter', 'mail', { method: 'POST', body: letter });
    },

    async collectMail(id) {
      return buddyCall('Collecting your mail', `mail/${encodeURIComponent(String(id))}/collect`, { method: 'POST' });
    },

    /** mail1206: letters read here ({ status: read, read: [id], unread }); the site keeps the mark for the website and the phone. */
    async markMailRead(ids) {
      return buddyCall('Marking your mail read', 'mail/read', { method: 'POST', body: { ids } });
    },

    /** mail1206: letters deleted here, nothing left in them ({ status: deleted, deleted: [id], refused: [{ id, why, text }], unread }). */
    async deleteMail(ids) {
      return buddyCall('Deleting your mail', 'mail/delete', { method: 'POST', body: { ids } });
    },

    /**
     * Starter bags for a character made before bags (G152, groddle-afternoon-site
     * src/LedgerStarter.php): { status: granted, trade, got, text, again? } |
     * { status: none } | { status: refused, why: new | nosave, text }. Once per
     * character: asking again answers as the site decided.
     */
    async starterBags() {
      return buddyCall('Checking for starter bags', 'ledger/starter-bags', { method: 'POST' });
    },

    async deleteBackup(slot) {
      const r = await call(`backups/${Number(slot)}`, { method: 'DELETE' });
      if (!r.ok) throw failed('Deleting the backup', r);
      return r.data;
    },

    /**
     * Snaps (G332, groddle-afternoon-site src/Snaps.php): snaps() your album
     * { snaps, max, captionMax, profile }; saveSnap({ image, caption, street, x, y })
     * { snap, ...album }; deleteSnap(id); setSnapPublic(id, on) { snap, ...album }
     * (G1240: public on your profile, or private); randomSnap(exclude) the Camera's
     * { snap: { id, url, street, x, y, caption, owner: { id, name } } | null }.
     */
    async snaps() {
      return buddyCall('Loading your snaps', 'snaps');
    },

    /** I961: the snaps your buddies put on the Snaps page (src/Snaps.php buddies): { today, snaps, next }; `before` is the last `next`. */
    async buddySnaps(before = '') {
      return buddyCall('Loading your buddies\' snaps', `snaps/buddies${before ? `?before=${encodeURIComponent(String(before))}` : ''}`);
    },

    async saveSnap(snap) {
      return buddyCall('Saving the snap', 'snaps', { method: 'POST', body: snap });
    },

    async deleteSnap(id) {
      return buddyCall('Deleting the snap', `snaps/${Number(id)}`, { method: 'DELETE' });
    },

    // I471: page true also puts it on the website's Snaps page (only from a button whose words say so).
    async setSnapPublic(id, on, page = false) {
      return buddyCall(on ? 'Making the snap public' : 'Making the snap private', `snaps/${Number(id)}/public`, { method: 'POST', body: { public: Boolean(on), ...(on && page === true ? { page: true } : {}) } });
    },

    /**
     * I342: the Darkroom's change to one of your Snaps (src/Snaps.php edit): { caption?, image?, edit?, whole? }
     * gives { snap, ...album }; a Snap moderators hid answers 403.
     */
    async editSnap(id, change) {
      return buddyCall('Saving your changes', `snaps/${Number(id)}/edit`, { method: 'POST', body: change });
    },
    async randomSnap(exclude = '') {
      const q = exclude ? `?exclude=${encodeURIComponent(String(exclude))}` : '';
      return buddyCall('Finding a snap', `snaps/random${q}`);
    },

    /**
     * #897: a Snap Frame's picture: the owner's (0: yours) Snap `id` while it is public
     * (src/Snaps.php framed): { snap: { id, url, small, caption } | null }.
     */
    async framedSnap(owner, id) {
      return buddyCall('Loading a framed snap', `snaps/framed/${Math.max(0, Math.floor(Number(owner) || 0))}/${Math.floor(Number(id) || 0)}`);
    },
    /** Report another player's Snap (the site's SnapModeration): a ticket with its picture, never an IM. */
    async reportSnap(owner, id, why = '') {
      return buddyCall('Reporting that snap', `snaps/${Math.floor(Number(owner) || 0)}/${Math.floor(Number(id) || 0)}/report`, { method: 'POST', body: { why } });
    },

    /* Host an Event (Testers' Lab Beta, src/HostEvents.php). */
    async createHostEvent(payload) {
      return buddyCall('Creating your event', 'events', { method: 'POST', body: payload });
    },
    async updateHostEvent(id, payload) {
      return buddyCall('Saving room decor', `events/${Math.floor(Number(id) || 0)}`, { method: 'PATCH', body: payload });
    },
    async inviteHostEvent(id, payload = {}) {
      return buddyCall('Sending invites', `events/${Math.floor(Number(id) || 0)}/invite`, { method: 'POST', body: payload });
    },
    async cancelHostEvent(id) {
      return buddyCall('Cancelling event', `events/${Math.floor(Number(id) || 0)}/cancel`, { method: 'POST', body: {} });
    },
    async rotateHostEventLink(id) {
      return buddyCall('Making a new invite link', `events/${Math.floor(Number(id) || 0)}/link`, { method: 'POST', body: {} });
    },
    async myHostEvent() {
      return buddyCall('Checking your event', 'events/mine');
    },
    async openHostEvents() {
      return buddyCall('Checking open events', 'events/open');
    },
    async hostEventByCode(code) {
      return buddyCall('Loading event invite', `events/code/${encodeURIComponent(String(code || '').toUpperCase())}`);
    },
  });
}
