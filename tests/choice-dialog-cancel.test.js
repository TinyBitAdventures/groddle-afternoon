/**
 * #1040 (root R8): a choice dialog that offers a way out (Cancel, Never mind, Not right now) must let
 * Escape and a click outside take it, as Glitch's ChoicesDialog did with its cancel_value
 * (ChoicesDialog.as _escKeyHandler 1472-1500). The Keycutter Tonic's key chooser offered "Cancel"
 * with no cancel wiring, so Escape did nothing and Enter quaffed the first key.
 *
 * Every choice list in public/ that holds a dismiss choice is found with acorn and checked against
 * the helper it is passed to. A new helper fails here until its cancel wiring is added below.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createRequire } from 'node:module';
import { cancelChoice, isDismissChoice, DISMISS_LABEL } from '../public/js/features/quest-instances-feature.js?v=b456829c';

const root = join(import.meta.dirname, '..');
const acorn = createRequire(import.meta.url)('acorn');

/** Helpers that resolve the cancel with cancelChoice (quest-instances-feature converse). */
const CONVERSE = new Set(['questRoomConverse', 'converse', 'ask', 'talk']);
/** engine.prompt / greeters modal: a modal prompt's second of two choices is its cancel (game.js prompt). */
const PROMPT = new Set(['prompt', 'modal']);
/** Dialogs with their own Escape, X and backdrop close (butler-feature ensureDialog). */
const OWN_CLOSE = new Set(['openDialog']);
/** party-spaces showModal: Escape and the shade run the button marked `cancel`. */
const MARKED = new Set(['showModal']);
/** Choice lists built outside a call, with their own Escape: file -> why. */
const LOOSE = new Map([['public/js/enter-chooser.js', 'onKey takes Escape as the Cancel tile']]);
/** Choice lists built outside a call and handed to a CONVERSE helper: file -> [the file that does, how]. */
const BUILT = new Map([['public/js/stick-radius.js', ['public/js/features/animal-husbandry-feature.js', /questRoomConverse\(engine, \{[^}]*\}\],\s+choices: stickRadiusChoices\(entity\.row\),/]]]);

function files(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) {
      if (!['vendor', 'assets', 'node_modules'].includes(n)) files(p, out);
    } else if (/\.m?js$/.test(n)) out.push(p);
  }
  return out;
}

const prop = (obj, key) => obj?.properties?.find((p) => p.key && (p.key.name === key || p.key.value === key))?.value;
const lit = (node) => (node?.type === 'Literal' ? node.value : undefined);

/** Every object in a choice list that reads as a way out, with the call it goes to. */
function dismissChoices() {
  const found = [];
  for (const file of files(join(root, 'public'))) {
    let ast;
    try {
      ast = acorn.parse(readFileSync(file, 'utf8'), { ecmaVersion: 'latest', sourceType: 'module', locations: true, allowHashBang: true });
    } catch {
      continue;
    }
    const calls = [];
    const visit = (n) => {
      if (!n || typeof n.type !== 'string') return;
      if (n.type === 'CallExpression') calls.push(n);
      if (n.type === 'ArrayExpression') {
        const objs = n.elements.filter((e) => e?.type === 'ObjectExpression');
        const plain = objs.map((o) => ({ label: lit(prop(o, 'label')) ?? lit(prop(o, 'txt')), value: lit(prop(o, 'value')), cancel: lit(prop(o, 'cancel')) }));
        plain.forEach((c, i) => {
          if (!isDismissChoice(c)) return;
          const call = calls.at(-1);
          const helper = call ? call.callee.property?.name || call.callee.name || '?' : '';
          const modalArg = call?.arguments?.find((a) => a.type === 'ObjectExpression' && prop(a, 'modal'));
          found.push({
            where: `${relative(root, file)}:${objs[i].loc.start.line}`,
            file: relative(root, file),
            helper,
            choices: plain,
            index: i,
            count: n.elements.length,
            modal: helper === 'modal' || lit(prop(modalArg, 'modal')) === true,
          });
        });
      }
      for (const k of Object.keys(n)) {
        if (k === 'loc') continue;
        const v = n[k];
        if (Array.isArray(v)) v.forEach((c) => visit(c));
        else if (v && typeof v.type === 'string') visit(v);
      }
      if (n.type === 'CallExpression') calls.pop();
    };
    visit(ast);
  }
  return found;
}

describe('#1040 a dismiss choice is the dialog cancel', () => {
  it('cancelChoice takes a choice valued cancel or labelled as a way out', () => {
    for (const label of ['Cancel', 'Never mind', 'Nevermind', 'Never mind.', 'Not right now', 'Not now', 'Not yet', 'No thanks', 'Maybe later']) {
      assert.match(label, DISMISS_LABEL, label);
      assert.equal(cancelChoice([{ label: 'Key 1', value: 'k1' }, { label, value: 'x' }]), 'x', label);
    }
    assert.equal(cancelChoice([{ label: 'Key 1', value: 'k1' }, { label: 'Cancel', value: 'cancel' }]), 'cancel', 'the Keycutter list');
    assert.equal(cancelChoice([{ label: 'Go', value: 'go' }, { label: 'Back off', value: 'cancel' }]), 'cancel', 'valued cancel');
    assert.equal(cancelChoice([{ label: 'Cancel', value: 'c' }, { label: 'Stay', value: 'stay', cancel: true }]), 'stay', 'the marked one wins');
    assert.equal(cancelChoice([{ label: 'Cancel', value: 'c' }], 'given'), 'given', 'an explicit cancel wins');
    assert.equal(cancelChoice([{ label: 'Yes', value: 'yes' }, { label: 'Leave', value: 'leave' }]), undefined, 'no way out, no cancel');
    assert.equal(cancelChoice([{ label: 'Cancel the trade', value: 'x' }]), undefined, 'a verb that starts with cancel is not a way out');
  });

  it('every choice dialog that offers a way out wires it', () => {
    const found = dismissChoices();
    assert.ok(found.length >= 15, `the scan finds the known lists (${found.length})`);
    const bad = [];
    for (const f of found) {
      if (CONVERSE.has(f.helper)) {
        if (cancelChoice(f.choices) === undefined) bad.push(`${f.where} ${f.helper}: no cancel`);
      } else if (PROMPT.has(f.helper)) {
        // A prompt-stack prompt (not modal) is not a dialog: it never holds the keys or the world.
        if (f.modal && !(f.index === 1 && f.count === 2)) bad.push(`${f.where} ${f.helper}: a modal prompt's cancel is its second of two choices`);
      } else if (OWN_CLOSE.has(f.helper)) {
        // butler-feature: Escape, the X and the backdrop close the dialog.
      } else if (MARKED.has(f.helper)) {
        if (f.choices[f.index].cancel !== true) bad.push(`${f.where} ${f.helper}: mark it cancel: true`);
      } else if (!f.helper && LOOSE.has(f.file)) {
        // Its own Escape (LOOSE says where).
      } else if (!f.helper && BUILT.has(f.file)) {
        const [by, how] = BUILT.get(f.file);
        if (!how.test(readFileSync(join(root, by), 'utf8'))) bad.push(`${f.where}: ${by} no longer hands it to a conversation`);
        if (f.choices[f.index].cancel !== true) bad.push(`${f.where}: mark it cancel: true`);
      } else bad.push(`${f.where} ${f.helper || '(no call)'}: unknown choice helper; wire its Escape to the dismiss choice and list it here`);
    }
    assert.deepEqual(bad, []);
  });

  it('the reported lists carry the cancel', () => {
    const at = (file, label) => readFileSync(join(root, 'public', file), 'utf8').split('\n').find((l) => l.includes(`label: '${label}'`)) || '';
    assert.match(at('js/features/potions-feature.js', 'Cancel'), /cancel: true/, 'Keycutter Tonic');
    assert.match(at('js/features/smuggling-feature.js', 'Not right now'), /cancel: true/, 'Smuggle the Smuggler offer');
    const party = readFileSync(join(root, 'public/js/features/party-spaces-feature.js'), 'utf8');
    assert.match(party, /modal\.cancel\.run\(\)/, 'party modal: Escape runs the cancel button');
  });
});
