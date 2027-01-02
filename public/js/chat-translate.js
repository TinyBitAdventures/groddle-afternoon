/**
 * I888 (ours; Austin 2027-01-01): a Translate button on other players' lines in public chat. The translator is the
 * browser's own (the Translator and LanguageDetector APIs of Chrome and Edge), which works on the player's own machine:
 * no line is sent anywhere, by us or for us. A browser without one shows no button. Public chat only: an IM, a party's
 * or a group's line never has it. js/ui/social-drawer.js draws the button and the words; nothing here touches the page.
 *
 * The browser makes a translator only from a click (the first one for a language downloads it), and so does the
 * detector until it is on the machine. Until then a rough look at the words decides which lines have the button
 * (looksForeign); from the first translation on, and on later visits, the detector does.
 */
import { withoutBoldMarks } from './chat-style.js?v=6bae024a';

export const TRANSLATE_TEXT = Object.freeze({
  button: 'Translate',
  label: (name) => `Translate what ${name || 'they'} said`,
  hide: 'Hide the translation',
  busy: 'Translating…',
  getting: (language, pct) => `Your browser is getting ${language} ready${pct > 0 ? `: ${pct}%` : '…'}`,
  by: (language) => `Translated from ${language} by your browser`,
  same: (language) => `Your browser reads this as ${language} already.`,
  unsure: 'Your browser can’t tell which language this is.',
  cannot: (language) => `Your browser can’t translate ${language} yet.`,
  again: 'It’s ready. Click Translate once more.',
  failed: 'That didn’t work. Try again in a moment.',
});

/** The chats everybody can read. */
export const PUBLIC_CHATS = Object.freeze(['local', 'global', 'help', 'trade']);

/** How sure the browser must be of a line's language before the button shows by itself. */
export const SURE = 0.6;
const WORDS_KEPT = 400;
const TRANSLATORS_KEPT = 3;

/** PURE: the language a player reads, from the browser's (`en-GB` → `en`); Traditional Chinese keeps its script. */
export function readerLanguage(tag) {
  const s = String(tag || 'en');
  if (/^zh\b.*(hant|tw|hk|mo)/i.test(s)) return 'zh-Hant';
  return s.split('-')[0].toLowerCase() || 'en';
}

const base = (tag) => String(tag || '').split('-')[0].toLowerCase();

/** PURE: one language for a reader. Two Chinese scripts are two. */
export function sameLanguage(a, b) {
  return base(a) === base(b) && (base(a) !== 'zh' || /hant/i.test(a) === /hant/i.test(b));
}

/** PURE: the words of a line as its reader sees them: marks gone, a spoiler still covered, a link as its name. */
export const wordsToTranslate = (text) => withoutBoldMarks(text).trim();

/** PURE: what tells a line's language: no addresses, no names called, no :pictures:, no spoiler mark. */
export function wordsToRead(text) {
  return wordsToTranslate(text).replace(/\(spoiler\)|https?:\/\/\S+|www\.\S+|@\S+|:[a-z0-9_+-]+:/gi, ' ').replace(/[^\p{L}\p{M}'’\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
}

/** PURE: too little to say a language by ("lol", "ok", a smiley). */
export function tooShort(words) {
  const other = /[^\p{Script=Latin}\p{M}'’\s-]/u.test(words);
  return words.replace(/[^\p{L}]/gu, '').length < (other ? 2 : 6) || (!other && !words.includes(' '));
}

const ENGLISH = new Set(('a about all am an and any are as at be been but by can come could did do does done for from get go going good got had has have he her here hey hi his how i if in is it its just know like lol me more my need no not now of off oh ok on one or our out she so some thank thanks that the their them then there they this to too up us was we well went were what when where which who why will with would yes you your hello i\'m it\'s don\'t can\'t i\'ll that\'s').split(' '));

/** PURE: before the browser's detector is there: may a line be in another language than `mine`? */
export function looksForeign(text, mine) {
  const words = wordsToRead(text);
  if (tooShort(words)) return false;
  if (base(mine) !== 'en') return true;
  if (/[^\p{Script=Latin}\p{M}'’\s-]/u.test(words)) return true;
  const list = words.toLowerCase().replace(/’/g, '\'').split(/[\s-]+/).filter(Boolean);
  return list.length > 1 && list.filter((w) => ENGLISH.has(w)).length / list.length < 0.15;
}

/**
 * The translator of one page. `win`: where the browser's APIs are. Returns null where there is none.
 * foreign(text) → true or false at once, or a promise of it; translate(text, onStep) → { ok, text, note, retry }: call it from a
 * click. onStep(words) tells what it is doing meanwhile.
 */
export function createChatTranslator({ win = globalThis, language = win.navigator?.language } = {}) {
  const { Translator, LanguageDetector } = win;
  if (typeof Translator?.create !== 'function' || typeof LanguageDetector?.create !== 'function') return null;
  const mine = readerLanguage(language);
  const names = (() => { try { return new Intl.DisplayNames([language || 'en'], { type: 'language' }); } catch { return null; } })();
  const nameOf = (tag) => { try { return names?.of(tag) || tag; } catch { return tag; } };
  const known = new Map();
  const pairs = new Map();
  let detector = null;
  let looked = null;

  /** The detector, when the browser has it already: never a download nobody asked for. */
  const quietDetector = () => (looked ||= (async () => {
    try {
      if (await LanguageDetector.availability() === 'available') detector ||= await LanguageDetector.create();
    } catch { /* the rough look stands */ }
    return detector;
  })());

  async function languageOf(words) {
    const [top] = await detector.detect(words);
    return top && top.detectedLanguage !== 'und' ? { tag: top.detectedLanguage, sure: top.confidence } : null;
  }

  async function read(text) {
    const words = wordsToRead(text);
    if (tooShort(words)) return false;
    if (!await quietDetector() && !detector) return looksForeign(text, mine);
    try {
      const got = await languageOf(words);
      return Boolean(got && got.sure >= SURE && !sameLanguage(got.tag, mine));
    } catch {
      return looksForeign(text, mine);
    }
  }

  async function translatorFrom(tag, onStep) {
    if (pairs.has(tag)) return pairs.get(tag);
    const pair = { sourceLanguage: tag, targetLanguage: mine };
    const how = await Translator.availability(pair);
    if (how === 'unavailable') return null;
    if (how !== 'available') onStep(TRANSLATE_TEXT.getting(nameOf(tag), 0));
    const made = await Translator.create({
      ...pair,
      monitor: (m) => m.addEventListener('downloadprogress', (e) => onStep(TRANSLATE_TEXT.getting(nameOf(tag), Math.floor((e.loaded / (e.total || 1)) * 100)))),
    });
    pairs.set(tag, made);
    if (pairs.size > TRANSLATORS_KEPT) {
      const [old] = pairs.keys();
      pairs.get(old).destroy?.();
      pairs.delete(old);
    }
    return made;
  }

  return {
    mine,
    foreign(text) {
      const key = String(text ?? '');
      if (!known.has(key)) {
        known.set(key, read(key).then((yes) => { if (known.has(key)) known.set(key, yes); return yes; }));
        if (known.size > WORDS_KEPT) known.delete(known.keys().next().value);
      }
      return known.get(key);
    },
    async translate(text, onStep = () => {}) {
      const no = (note, retry = false) => ({ ok: false, text: '', note, retry });
      try {
        if (!detector) {
          detector = await LanguageDetector.create();
          known.clear(); // the rough looks made before it
        }
        const got = await languageOf(wordsToRead(text));
        if (!got) return no(TRANSLATE_TEXT.unsure);
        if (sameLanguage(got.tag, mine)) return no(TRANSLATE_TEXT.same(nameOf(got.tag)));
        const t = await translatorFrom(got.tag, onStep);
        if (!t) return no(TRANSLATE_TEXT.cannot(nameOf(got.tag)));
        return { ok: true, text: String(await t.translate(wordsToTranslate(text))), note: TRANSLATE_TEXT.by(nameOf(got.tag)) };
      } catch (e) {
        // The click was too long ago by the time a download was done: the next one goes straight through.
        return no(e?.name === 'NotAllowedError' && detector ? TRANSLATE_TEXT.again : TRANSLATE_TEXT.failed, true);
      }
    },
  };
}
