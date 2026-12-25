/**
 * "Ask Claude" (Austin 2026-12-22): type what you want to wear, copy one line to your own Claude, and the outfit
 * it draws appears on the Glitchen here. Claude reads claude.md beside this page and draws one SVG
 * (js/outfit-svg.js). A Claude that can run commands sends it with the code in that line (the site's
 * ClothingInbox, asked every few seconds while this page is showing); any other Claude's answer is pasted or
 * dropped here. A drawing is read by outfit-svg.js, never put on the page as markup.
 */
import { DRAWINGS_KEY, keptDrawings } from '../js/builder/editor-wardrobe.js?v=3f5101c2';
import { createBuilderApi } from '../js/builder/api.js?v=d3f93eb4';
import { OUTFIT_SLOTS, drawnArticle, normalizeDrawnRecord, readOutfit } from '../js/outfit-svg.js?v=e56e86aa';

const API = '../wp-json/groddle/v1/clothing/inbox';
/** Who may post, in words (the site's CommunityClothes::NOT_ALLOWED says the same to a request). */
export const POST_WORDS = Object.freeze({
  signedOut: 'Testers can post what they make. Sign in on the Play page first, then come back: your outfit stays in your closet.',
  testers: 'Posting is for testers, as the map maker is: players whose reports have helped the game. Make and wear what you like here, and vote for what others posted.',
});
const CODE_KEY = 'groddle_clothing_sandbox_code_v1';
/** The drawings made in this browser, newest first: the map maker's Wardrobe offers them (js/builder/editor-wardrobe.js). */
const DRAWINGS_KEPT = 24;
const POLL_MS = 4000;
/** Nothing sent for this long while showing: ask less often. */
const SLOW_AFTER_MS = 20 * 60_000;
export const OUTFIT_EXAMPLES = Object.freeze([
  Object.freeze({ file: 'star-patrol', name: 'Star Patrol armour' }),
  Object.freeze({ file: 'cowboy', name: 'Cowboy suit' }),
  Object.freeze({ file: 'sombrero', name: 'Fiesta sombrero' }),
  Object.freeze({ file: 'toadstool', name: 'Toadstool outfit' }),
  Object.freeze({ file: 'beekeeper', name: 'Beekeeper suit' }),
  Object.freeze({ file: 'valley-farmhand', name: 'Valley farmhand' }),
  Object.freeze({ file: 'dragon-rider', name: 'Dragon rider leathers' }),
  Object.freeze({ file: 'blue-sky-armour', name: 'Armour of the blue sky' }),
]);

/** PURE: the line a player gives their Claude. */
export function claudeLine({ wish = '', origin = '', code = '' } = {}) {
  const want = String(wish || '').replace(/\s+/g, ' ').trim() || 'an outfit of your choice, something whimsical';
  return `Read ${origin}/clothing-maker/claude.md and make me this to wear in Groddle Afternoon: ${want}${/[.!?]$/.test(want) ? '' : '.'}${code ? ` If you can run commands, send it to my open sandbox with the code ${code}; if not, give me the SVG to paste in.` : ' Give me the SVG to paste into the sandbox.'}`;
}

/** PURE: the closet records an outfit's pieces become, all worn. */
export function outfitRecords(got, { now = Date.now() } = {}) {
  return got.pieces.map((p, i) => normalizeDrawnRecord({ ...p, id: `d_${now.toString(36)}_${i}`, outfit: got.name, worn: true, createdAt: now })).filter(Boolean);
}

/** PURE: ?wear=<id>, the community piece the page was opened to try on, or 0. */
export function wearParam(search) {
  const id = new URLSearchParams(String(search || '')).get('wear') || '';
  return /^\d{1,18}$/.test(id) ? Number(id) : 0;
}

export function createClaudePanel({ state, rebuild, persist, renderCloset, clearDrafts, fetch: fetchFn = (...a) => globalThis.fetch(...a) }) {
  const $ = (id) => document.getElementById(id);
  let code = '';
  let after = 0;
  let timer = 0;
  let lastNews = Date.now();
  let undo = null;
  let current = null; // the drawing put on last: { name, svg }, what Submit sends
  const site = createBuilderApi();
  // Articles are made once a design (the compositor keeps a path cache by name).
  const made = new Map();
  const entryFor = (rec) => { if (!made.has(rec.id)) made.set(rec.id, drawnArticle(rec)); return { label: rec.name, article: made.get(rec.id) }; };

  const say = (text, bad = false) => { const n = $('claude-feedback'); if (n) { n.textContent = text; n.classList.toggle('is-bad', bad); } };
  const line = () => { const n = $('claude-line'); if (n) n.value = claudeLine({ wish: $('claude-wish')?.value, origin: location.origin, code }); };
  const link = (text) => { const n = $('claude-link'); if (n) n.textContent = text; };

  /** Put an outfit on: its pieces go in the closet and are worn, in place of whatever had their slots. */
  async function wear(text, from) {
    const got = readOutfit(text);
    const list = $('claude-fixes');
    if (list) { list.textContent = ''; for (const p of [...got.problems, ...got.notes]) { const li = document.createElement('li'); li.textContent = p; list.append(li); } list.hidden = !list.children.length; }
    if (!got.ok) { say(from === 'sent' ? 'Claude sent a drawing that could not be read. Send it the notes below.' : 'That could not be read. The notes below say why: give them back to Claude.', true); return false; }
    const recs = outfitRecords(got);
    const slots = new Set(recs.map((r) => r.slot));
    undo = state.closet.map((c) => ({ id: c.id, worn: c.worn }));
    // A whole outfit goes on by itself; a single piece goes with what is worn.
    for (const c of state.closet) if (recs.length > 1 || slots.has(c.slot) || recs.some((r) => OUTFIT_SLOTS[r.slot].clears.includes(c.slot))) c.worn = false;
    state.closet.unshift(...recs);
    try {
      const svg = text.match(/<svg[\s\S]*<\/svg>/i)[0];
      const kept = keptDrawings(localStorage.getItem(DRAWINGS_KEY)).filter((d) => d.svg !== svg && d.name !== got.name);
      localStorage.setItem(DRAWINGS_KEY, JSON.stringify([{ name: got.name, svg }, ...kept].slice(0, DRAWINGS_KEPT)));
    } catch { /* storage is full: the outfit is worn all the same */ }
    current = from === 'community' || from === 'example' ? null : { name: got.name, svg: text.match(/<svg[\s\S]*<\/svg>/i)[0] };
    renderSubmit();
    clearDrafts(recs.length > 1 ? null : [...slots]);
    persist(); renderCloset(); await rebuild();
    say(`${got.name} is on: ${recs.map((r) => r.name).join(', ')}. It is in your closet too. Try Walk, Jump and Climb.`);
    const b = $('claude-undo'); if (b) b.hidden = false;
    return true;
  }

  async function ask(path = '', init = {}) {
    const r = await fetchFn(new URL(`${API}${path}`, document.baseURI).href, { credentials: 'omit', ...init });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw Object.assign(new Error(j?.message || `The site answered ${r.status}.`), { status: r.status, code: j?.code });
    return j;
  }
  async function openInbox({ fresh = false } = {}) {
    try {
      const kept = fresh ? null : JSON.parse(sessionStorage.getItem(CODE_KEY) || 'null');
      if (kept?.code && kept.until > Date.now()) { ({ code } = kept); after = kept.after || 0; } else {
        const got = await ask('', { method: 'POST' });
        code = String(got.code || ''); after = 0;
        sessionStorage.setItem(CODE_KEY, JSON.stringify({ code, after, until: Date.now() + (got.expiresIn - 600) * 1000 }));
      }
      link('Waiting for Claude. Leave this page open and the outfit will put itself on.');
      schedule();
    } catch {
      code = '';
      link('Ask Claude for the SVG, then paste it below.');
    }
    line();
  }
  function schedule() { clearTimeout(timer); if (code) timer = setTimeout(poll, Date.now() - lastNews > SLOW_AFTER_MS ? POLL_MS * 8 : POLL_MS); }
  async function poll() {
    if (document.visibilityState === 'hidden') { schedule(); return; }
    try {
      const { drawings = [] } = await ask(`/${code}?after=${after}`);
      for (const d of drawings) { after = Math.max(after, Number(d.id) || 0); lastNews = Date.now(); await wear(String(d.svg || ''), 'sent'); }
      if (drawings.length) { const k = JSON.parse(sessionStorage.getItem(CODE_KEY) || '{}'); sessionStorage.setItem(CODE_KEY, JSON.stringify({ ...k, after })); }
    } catch (err) {
      if (err.status === 404) { sessionStorage.removeItem(CODE_KEY); await openInbox({ fresh: true }); return; }
    }
    schedule();
  }

  // —— Post it to be voted on (the site's CommunityClothes; the listing at /clothes/): testers', as the map maker is ——
  let may = null;
  /** Whether this player may post, asked once: the map maker's own gate (maps/me). */
  function whoMayPost() {
    may ||= site.call('maps/me').then((me) => (me.allowed ? '' : String(me.reason || 'not_allowed')), (err) => (err?.status === 401 ? 'signed_out' : 'not_allowed'));
    return may.then((why) => {
      $('claude-submit-form').hidden = why !== '';
      $('claude-submit-who').hidden = why === '';
      $('claude-submit-who').textContent = why === '' ? '' : why === 'signed_out' ? POST_WORDS.signedOut : POST_WORDS.testers;
    });
  }
  function renderSubmit() {
    const card = $('claude-submit');
    if (!card) return;
    card.hidden = !current;
    if (!current) return;
    $('claude-submit-name').value = current.name;
    $('claude-submit-cc0').checked = false;
    $('claude-submit-said').textContent = '';
    $('claude-submit-go').disabled = false;
    whoMayPost();
  }
  async function submit() {
    const said = $('claude-submit-said');
    if (!$('claude-submit-cc0').checked) { said.textContent = 'Tick the box first: it has to be yours to give.'; return; }
    $('claude-submit-go').disabled = true;
    try {
      const { item } = await site.call('clothes', { method: 'POST', body: { name: $('claude-submit-name').value.trim(), svg: current.svg, cc0: true } });
      said.textContent = item.state === 'live' ? `${item.name} is up. Anyone can try it on and vote.` : `Thank you! ${item.name} is waiting for a quick look, then anyone can try it on and vote.`;
    } catch (err) {
      $('claude-submit-go').disabled = false;
      said.textContent = err?.status === 401 ? 'Sign in on the Play page first, then come back: your outfit stays in your closet.' : err?.message || 'That did not work. Try again in a moment.';
    }
  }

  /** Opened from a card's Try it on: wear it, tell the site (which is what lets you vote), and offer the vote. */
  async function tryOn(id) {
    const bar = $('claude-community');
    try {
      const { item } = await site.call(`clothes/${id}`);
      if (!(await wear(item.svg, 'community'))) return;
      let mine = item.mine;
      try { mine = (await site.call(`clothes/${id}/worn`, { method: 'POST' })).mine; } catch { /* signed out: worn all the same */ }
      let votes = item.votes;
      const words = $('claude-community-words');
      const b = $('claude-community-vote');
      const draw = () => {
        words.textContent = `${item.name} by ${item.author}. ${votes === 1 ? '1 vote' : `${votes} votes`}.${mine?.voted || mine?.canVote ? '' : ` ${mine?.words || ''}`}`;
        b.hidden = !(mine?.voted || mine?.canVote);
        b.textContent = mine?.voted ? 'You voted' : 'Vote for it';
        b.setAttribute('aria-pressed', String(Boolean(mine?.voted)));
      };
      b.onclick = async () => {
        b.disabled = true;
        try { const r = await site.call(`maps/c-${id}/vote`, { method: mine.voted ? 'DELETE' : 'POST' }); votes = r.votes; mine = { ...r.mine, words: '' }; } catch (err) { say(err?.message || 'That did not work. Try again in a moment.', true); }
        b.disabled = false;
        draw();
      };
      bar.hidden = false;
      draw();
    } catch (err) {
      say(err?.message || 'That one is not on the rail any more.', true);
    }
  }

  async function example(file) {
    const r = await fetchFn(new URL(`examples/${file}.svg`, document.baseURI).href);
    if (r.ok) await wear(await r.text(), 'example'); else say('That example did not load. Try again in a moment.', true);
  }

  return {
    entryFor,
    wear,
    init() {
      const row = $('claude-examples');
      for (const e of OUTFIT_EXAMPLES) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'sb-btn'; b.textContent = e.name; b.dataset.outfit = e.file;
        b.addEventListener('click', () => example(e.file));
        row?.append(b);
      }
      $('claude-wish')?.addEventListener('input', line);
      $('claude-copy')?.addEventListener('click', async () => {
        const t = $('claude-line');
        try { await navigator.clipboard.writeText(t.value); } catch { t.focus(); t.select(); document.execCommand?.('copy'); }
        lastNews = Date.now(); schedule();
        say('Copied. Paste it to Claude, in Claude Code or on claude.ai.');
      });
      $('claude-wear')?.addEventListener('click', async () => { const t = $('claude-svg'); if (await wear(t.value, 'pasted')) t.value = ''; });
      $('claude-file')?.addEventListener('change', async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) await wear(await f.text(), 'file'); });
      const box = $('claude-svg');
      box?.addEventListener('dragover', (e) => { e.preventDefault(); });
      box?.addEventListener('drop', async (e) => { const f = e.dataTransfer?.files?.[0]; if (f) { e.preventDefault(); await wear(await f.text(), 'file'); } });
      $('claude-undo')?.addEventListener('click', async () => {
        const was = new Map((undo || []).map((c) => [c.id, c.worn]));
        for (const c of state.closet) c.worn = was.get(c.id) === true;
        $('claude-undo').hidden = true;
        persist(); renderCloset(); await rebuild();
        say('Back to what you wore before. The outfit is still in your closet.');
      });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { lastNews = Date.now(); clearTimeout(timer); if (code) poll(); } });
      $('claude-submit-go')?.addEventListener('click', submit);
      line();
      openInbox();
      const id = wearParam(location.search);
      if (id) tryOn(id);
    },
  };
}
