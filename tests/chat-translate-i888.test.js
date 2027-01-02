/** I888: Translate on a public chat line, by the browser's own translator (js/chat-translate.js, js/ui/social-drawer.js). */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PUBLIC_CHATS, TRANSLATE_TEXT, createChatTranslator, looksForeign, readerLanguage, sameLanguage, tooShort, wordsToRead, wordsToTranslate } from '../public/js/chat-translate.js?v=4d6e5c91';
import { mountSocialDrawer } from '../public/js/ui/social-drawer.js?v=a59cc906';
import { createNotifier } from '../public/js/notify.js?v=ad1a1b27';
import { memoryStore, page } from './social-fake-dom.js';

const PT = 'Oi! Alguém sabe onde encontro um porquinho?';
const tick = () => new Promise((r) => { setTimeout(r, 5); });

/** A browser with the two APIs. `detector` / `pair`: what availability says. */
function browser({ detector = 'available', pair = 'available', fail = null } = {}) {
  const log = [];
  const langs = (t) => (/Alguém|porquinho/.test(t) ? [{ detectedLanguage: 'pt', confidence: 0.98 }] : /\?\?\?/.test(t) ? [{ detectedLanguage: 'und', confidence: 1 }] : [{ detectedLanguage: 'en', confidence: 0.95 }]);
  return {
    log,
    LanguageDetector: { availability: async () => detector, create: async () => { log.push('detector'); return { detect: async (t) => langs(t) }; } },
    Translator: {
      availability: async () => pair,
      create: async (o) => {
        log.push(`${o.sourceLanguage}>${o.targetLanguage}`);
        if (fail) { const e = new Error('no'); e.name = fail; fail = null; throw e; }
        o.monitor?.({ addEventListener: (_, fn) => fn({ loaded: 0.34, total: 1 }) });
        return { translate: async (t) => `EN(${t})`, destroy() {} };
      },
    },
  };
}

describe('I888: what a line\'s language is told by', () => {
  it('the reader\'s language', () => {
    assert.equal(readerLanguage('en-GB'), 'en');
    assert.equal(readerLanguage('pt-BR'), 'pt');
    assert.equal(readerLanguage('zh-TW'), 'zh-Hant');
    assert.ok(sameLanguage('pt-PT', 'pt'));
    assert.ok(!sameLanguage('zh', 'zh-Hant'));
  });
  it('addresses, names, pictures and covered words say nothing, and a few letters are too little', () => {
    assert.equal(wordsToRead('@Ada olha :pig: https://x.test/a ||segredo|| aqui!'), 'olha aqui');
    for (const s of ['lol', 'ok!', 'hahahahaha', '😀 😀']) assert.ok(tooShort(wordsToRead(s)), s);
    assert.ok(!tooShort(wordsToRead('Bom dia!')));
    assert.ok(!tooShort(wordsToRead('こんにちは')));
  });
  it('a spoiler stays covered in what is translated', () => {
    assert.equal(wordsToTranslate('**Foi** ||o mordomo||'), 'Foi (spoiler)');
  });
  it('the rough look, before the detector is there', () => {
    for (const s of [PT, 'Bom dia pessoal', 'Привет всем', 'wo finde ich ein Schwein']) assert.ok(looksForeign(s, 'en'), s);
    for (const s of ['Off to feed the piggies. Back in a bit!', 'What does everyone do with this many Cherries?', 'lol']) assert.ok(!looksForeign(s, 'en'), s);
    assert.ok(looksForeign('What does everyone do', 'pt'));
  });
});

describe('I888: the browser\'s translator', () => {
  it('none in the browser: none here', () => assert.equal(createChatTranslator({ win: {}, language: 'en' }), null));
  it('the detector decides, and nothing is downloaded before a click', async () => {
    const b = browser({ detector: 'downloadable' });
    const t = createChatTranslator({ win: b, language: 'en-US' });
    assert.equal(await t.foreign(PT), true);
    assert.deepEqual(b.log, []);
    const got = await t.translate(PT);
    assert.deepEqual([got.ok, got.text, got.note], [true, `EN(${PT})`, 'Translated from Portuguese by your browser']);
    assert.deepEqual(b.log, ['detector', 'pt>en']);
    await t.translate(PT);
    assert.equal(b.log.length, 2, 'one translator a language');
  });
  it('says what it is doing, and why it can not', async () => {
    const steps = [];
    await createChatTranslator({ win: browser({ pair: 'downloadable' }), language: 'en' }).translate(PT, (s) => steps.push(s));
    assert.deepEqual(steps, ['Your browser is getting Portuguese ready…', 'Your browser is getting Portuguese ready: 34%']);
    const say = async (b, text) => (await createChatTranslator({ win: browser(b), language: 'en' }).translate(text));
    assert.equal((await say({ pair: 'unavailable' }, PT)).note, TRANSLATE_TEXT.cannot('Portuguese'));
    assert.equal((await say({}, 'Cheezy Sammiches')).note, TRANSLATE_TEXT.same('English'));
    assert.deepEqual(await say({ fail: 'NotAllowedError' }, PT), { ok: false, text: '', note: TRANSLATE_TEXT.again, retry: true });
    assert.equal((await say({ fail: 'NetworkError' }, PT)).note, TRANSLATE_TEXT.failed);
  });
  it('sends nothing anywhere', () => {
    const js = readFileSync(new URL('../public/js/chat-translate.js', import.meta.url), 'utf8');
    assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|innerHTML/);
  });
});

describe('I888: the button in the drawer', () => {
  const names = ['document', 'addEventListener', 'location', 'Translator', 'LanguageDetector'];
  const saved = Object.fromEntries(names.map((k) => [k, globalThis[k]]));
  afterEach(() => { for (const k of names) if (saved[k] === undefined) delete globalThis[k]; else globalThis[k] = saved[k]; });
  function drawerWith(b) {
    const p = page();
    globalThis.document = p.doc;
    globalThis.addEventListener = () => {};
    globalThis.location = { host: 'groddleafternoon.com' };
    Object.assign(globalThis, { Translator: b?.Translator, LanguageDetector: b?.LanguageDetector });
    let drawer = null;
    const notifier = createNotifier({ now: () => 1, clock: () => 1, onChange: () => drawer?.update() });
    drawer = mountSocialDrawer({ root: p.game, dock: p.dock, notifier, mode: 'online', storage: memoryStore(), width: () => 1440, canChat: () => true, streetName: () => 'Hechey Track', setData: () => {} });
    drawer.open();
    return { p, drawer };
  }
  const line = (more = {}) => ({ name: 'Ada', text: PT, at: 1e12, playerId: 8, rk: 'l:1', ...more });
  async function shown(id, l, b = browser()) {
    const { p, drawer } = drawerWith(b);
    drawer.channel(id, { label: id });
    drawer.select(id);
    drawer.setLines(id, [l]);
    await tick();
    return { p, drawer, btn: p.dock.querySelector('[data-line-translate]') };
  }

  it('on a line in another language, in the chats everybody reads, and nowhere else', async () => {
    assert.deepEqual([...PUBLIC_CHATS], ['local', 'global', 'help', 'trade']);
    for (const id of ['global', 'help', 'trade']) assert.ok((await shown(id, line())).btn, id);
    for (const id of ['im:8', 'party', 'group:3', 'butler']) assert.ok(!(await shown(id, line())).btn, id);
  });
  it('not on your own line, one in your language, or with no translator', async () => {
    assert.ok(!(await shown('global', line({ mine: true }))).btn);
    assert.ok(!(await shown('global', line({ text: 'What does everyone do with this many Cherries?' }))).btn);
    assert.ok(!(await shown('global', line(), null)).btn);
  });
  it('a press shows the words under the line, a second puts them away, and a redraw keeps them', async () => {
    const { p, drawer, btn } = await shown('global', line());
    btn.click();
    await tick();
    const box = () => p.dock.querySelector('[data-line-translation]');
    assert.match(box().textContent, /EN\(Oi! Alguém.*Translated from Portuguese by your browser/);
    assert.equal(btn.getAttribute('aria-pressed'), 'true');
    drawer.select('activity');
    drawer.select('global');
    await tick();
    assert.match(box()?.textContent || '', /EN\(/);
    p.dock.querySelector('[data-line-translate]').click();
    await tick();
    assert.equal(box(), null);
  });
  it('one that did not work is tried again by the next press', async () => {
    const { p, btn } = await shown('global', line(), browser({ fail: 'NotAllowedError' }));
    btn.click();
    await tick();
    assert.match(p.dock.querySelector('[data-line-translation]').textContent, /Click Translate once more/);
    btn.click();
    await tick();
    assert.match(p.dock.querySelector('[data-line-translation]').textContent, /EN\(/);
  });
});
