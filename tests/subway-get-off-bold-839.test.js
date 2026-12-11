/**
 * #839, lane auditfix: the reply to #839 (v0.86.0) promised the station and its region in bold in the
 * Get off train? prompt. #1186 (lane subwayride) moved the prompt into the corner prompt stack as plain
 * text, so the bold went. The stack now takes the words as parts (strings and { b }, js/subway.js
 * messageParts) and draws the picked-out ones in <b>, never as HTML; its plain `text` stays for the log,
 * QA and shown(). Both skins show the bold: Modern's Nunito goes to 900 over the prompt's 700; Classic's
 * Helvetica / Arial have nothing over bold, so a prompt with bold words reads regular with them bold.
 * Glitch's own prompt (inc_transit.js 378-388) was plain txt, drawn as htmlText (PromptView.as 237).
 *
 * Run: systemd-run --user --scope -q -p MemoryMax=6G -- node --test tests/subway-get-off-bold-839.test.js
 */
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAR_TSID, STATIONS, createRide, nextStation, rideTiming } from '../public/js/subway.js?v=e7be04c6';
import { subwayFeature } from '../public/js/features/subway-feature.js?v=428b5100';
import { PROMPT_STACK_CSS, createPromptStack, normalizePrompt, promptParts } from '../public/js/prompt-stack.js?v=d58ffe7b';
import { page } from './social-fake-dom.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const classic = readFileSync(join(root, 'public/css/classic.css'), 'utf8');

/** A ride standing at the stop after `from`, its doors open. */
function standingRide(from = STATIONS[0].id) {
  const ride = createRide({ stop: from, direction: 'forwards', now: Date.now() - 60000, timing: rideTiming() });
  const here = nextStation(from, 'forwards');
  Object.assign(ride, { stop: here.id, phase: 'stopped', stops: 1, doorsClosed: false, departAt: Date.now() + 9000, doorsAt: Date.now() + 6000 });
  return { ride, here };
}

function carEngine() {
  const data = {};
  const engine = {
    started: true,
    mode: 'solo',
    streetTsid: CAR_TSID,
    data,
    prompts: [],
    setData: (k, v) => { data[k] = v; },
    playSound() {},
    query: () => null,
    param: () => null,
    prompt(opts) { engine.prompts.push(opts); return `prompt-${engine.prompts.length}`; },
    removePrompt() { return true; },
  };
  return engine;
}

/** A small DOM: elements with children, classes and text, and text nodes. */
function fakeDoc() {
  const byId = new Map();
  const make = (tag) => {
    const node = {
      tagName: tag.toUpperCase(),
      nodeType: 1,
      style: {},
      dataset: {},
      children: [],
      parent: null,
      classes: new Set(),
      _text: '',
      set textContent(v) { node._text = String(v); node.children = []; },
      get textContent() { return node.children.length ? node.children.map((c) => c.textContent).join('') : node._text; },
      set id(v) { node._id = v; byId.set(v, node); },
      get id() { return node._id; },
      set className(v) { node.classes = new Set(String(v).split(/\s+/).filter(Boolean)); },
      get className() { return [...node.classes].join(' '); },
      classList: {
        add: (c) => node.classes.add(c),
        remove: (c) => node.classes.delete(c),
        contains: (c) => node.classes.has(c),
        toggle: (c, on) => (on ? node.classes.add(c) : node.classes.delete(c)),
      },
      setAttribute() {},
      appendChild(child) { child.parent = node; node.children.push(child); return child; },
      prepend(child) { child.parent = node; node.children.unshift(child); },
      remove() { if (node.parent) node.parent.children = node.parent.children.filter((c) => c !== node); node.parent = null; },
      addEventListener() {},
      removeEventListener() {},
      querySelectorAll: () => [],
      getBoundingClientRect: () => ({ width: 0, height: 0 }),
    };
    return node;
  };
  const head = make('head');
  const body = make('body');
  const doc = { head, body, createElement: make, createTextNode: (t) => ({ nodeType: 3, textContent: String(t) }), getElementById: (id) => byId.get(id) || null };
  return { doc, body };
}

function stack() {
  const { doc, body } = fakeDoc();
  const s = createPromptStack({ document: doc, win: {}, mount: () => body, viewHeight: () => 0, measure: () => 0, playSound() {}, setData() {}, later: () => () => {}, every: () => () => {}, timer: () => () => {} });
  const words = () => doc.getElementById('prompt-stack').children[0].children[0];
  return { s, words };
}

let saved;
beforeEach(() => {
  saved = { document: globalThis.document, window: globalThis.window };
  globalThis.document = page().doc;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
});
afterEach(() => {
  globalThis.document = saved.document;
  globalThis.window = saved.window;
  subwayFeature._test.setRide(null, { pendingBoard: null });
});

describe('#839 the Get off train? prompt names the station and its region in bold', () => {
  it('the subway asks with the words as parts: the station and the region picked out, the plain text as before', () => {
    const engine = carEngine();
    const { ride, here } = standingRide();
    subwayFeature._test.setRide(ride, { state: { stop: here.id, inCar: true } });
    subwayFeature._test.getOffPrompt(engine, here);
    const p = engine.prompts[0];
    assert.equal(p.text, `This stop is ${here.name} in ${here.hubName}. Get off train?`);
    const parts = promptParts(p.parts);
    assert.deepEqual(parts, ['This stop is ', { b: here.name }, ' in ', { b: here.hubName }, '. Get off train?']);
  });

  it('your chosen stop says so first, and still picks out the station and region', () => {
    const engine = carEngine();
    const { ride, here } = standingRide();
    subwayFeature._test.setRide(ride, { state: { stop: here.id, inCar: true } });
    subwayFeature._test.chooseStop(engine, here.id);
    subwayFeature._test.getOffPrompt(engine, here);
    const p = engine.prompts[0];
    assert.equal(p.text, `Your stop! This stop is ${here.name} in ${here.hubName}. Get off train?`);
    assert.deepEqual(promptParts(p.parts), ['Your stop! ', 'This stop is ', { b: here.name }, ' in ', { b: here.hubName }, '. Get off train?']);
    subwayFeature._test.chooseStop(engine, here.id);
  });

  it('the corner prompt draws them in <b> (text nodes, never HTML), its plain text kept', () => {
    const { s, words } = stack();
    s.add({ text: 'This stop is Mallos Means in Bortola. Get off train?', parts: ['This stop is ', { b: 'Mallos Means' }, ' in ', { b: '<i>Bortola</i>' }, '. Get off train?'], choices: [{ label: 'yes', value: 1 }, { label: 'no', value: 0 }], iconButtons: true });
    const p = words();
    assert.ok(p.classList.contains('has-bold'));
    const bold = p.children.filter((c) => c.tagName === 'B').map((c) => c.textContent);
    assert.deepEqual(bold, ['Mallos Means', '<i>Bortola</i>'], 'the names in <b>, as text');
    assert.equal(p.textContent, 'This stop is Mallos Means in <i>Bortola</i>. Get off train?');
    assert.deepEqual(s.shown().map((x) => x.text), ['This stop is Mallos Means in Bortola. Get off train?']);
  });

  it('a prompt without parts is drawn as before: its text alone, nothing bold', () => {
    const { s, words } = stack();
    s.add({ text: 'Ready to leave?', choices: [{ label: 'OK', value: 'ok' }] });
    const p = words();
    assert.equal(p.textContent, 'Ready to leave?');
    assert.equal(p.children.length, 0);
    assert.ok(!p.classList.contains('has-bold'));
    assert.equal(normalizePrompt({ text: 'x', parts: [] }).parts, null);
    assert.equal(normalizePrompt({ text: 'x', parts: 'no' }).parts, null);
    assert.deepEqual(promptParts(['', 'a', { b: '' }, { b: 'c' }, null, 7]), ['a', { b: 'c' }]);
  });

  it('bold shows in both skins: Modern 900 over the prompt\'s 700; Classic regular with bold words', () => {
    assert.match(PROMPT_STACK_CSS, /\.prompt-stack \.game-prompt \{[^}]*font: 700 /);
    assert.match(PROMPT_STACK_CSS, /\.prompt-stack \.game-prompt p b \{ font-weight: 900; \}/);
    assert.match(classic, /:root\[data-ui="classic"\] #prompt-stack \.game-prompt p\.has-bold \{ font-weight: 400; \}/);
    assert.match(classic, /:root\[data-ui="classic"\] #prompt-stack \.game-prompt p\.has-bold b \{ font-weight: 700; \}/);
  });
});
