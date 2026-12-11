/**
 * The Encyclopedia's chat commands guide (Austin 2026-12-09: "We should document the commands
 * somewhere"), /encyclopedia/how/chat-commands/, drawn from the game's own list
 * (js/slash-commands.js commandHelp) and answers (slashPlan) by tools/encyclopedia/commands.mjs:
 *  - the built page lists exactly the game's commands, in its order, with each one's line, and
 *    `node tools/encyclopedia/commands.mjs --check` fails when they differ;
 *  - every "It says no when" line is the game's own answer in that case;
 *  - administrators' commands (/tp) and Glitch's staff commands are never on it;
 *  - the in-game list links it: the last line of /help in chat and the hold-? sheet.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ADMIN_ONLY,
  COMMANDS_PAGE,
  COMMAND_CASES,
  checkCommandsPage,
  commandRefusals,
  commandsGuide,
  guideCommands,
  refusalLine,
} from '../tools/encyclopedia/commands.mjs';
import { GUIDES } from '../tools/encyclopedia/guides.mjs';
import { COMMAND_HELP_GUIDE, COMMAND_HELP_LEFT_OUT, SLASH_TEXT, STUCK_TEXT, commandGuideLine, commandHelp, commandHelpLines } from '../public/js/slash-commands.js?v=e80f9010';
import { chatCommandsSection } from '../public/js/client-hotkeys.js?v=b1772a6c';
import { setHallFeatures } from '../public/js/group-hall-lot.js?v=bf0ae0dc';

setHallFeatures(true);

const spike = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(spike, rel), 'utf8');
const page = () => read(`public/${COMMANDS_PAGE}`);

describe('the chat commands guide (tools/encyclopedia/commands.mjs)', () => {
  it('is one of the How do I… guides, drawn from the game list', () => {
    const g = GUIDES.find((x) => x.slug === 'chat-commands');
    assert.ok(g, 'in GUIDES');
    assert.deepEqual(guideCommands().map(([c]) => c), commandHelp().map(([c]) => c));
    assert.deepEqual(g.parts.filter((p) => p.h.startsWith('/')).map((p) => p.h), commandHelp().map(([c]) => c));
    for (const [cmd, what] of commandHelp()) assert.equal(g.parts.find((p) => p.h === cmd).p[0], `${what}.`, cmd);
    assert.ok(read('public/encyclopedia/how/index.html').includes('href="chat-commands/"'), 'on the guides index');
  });

  it('the built page agrees with the list (node tools/encyclopedia/commands.mjs --check)', () => {
    assert.deepEqual(checkCommandsPage(page()), []);
    const run = spawnSync(process.execPath, [join(spike, 'tools/encyclopedia/commands.mjs'), '--check'], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr || run.stdout);
  });

  it('a command added to or dropped from the list, or a changed line, makes the check fail', () => {
    const html = page();
    // Dropped from the page (as when the list gains a command the page was not rebuilt for).
    const [first, firstWhat] = commandHelp()[0];
    assert.ok(checkCommandsPage(html.replace(`>${first}</h2>`, '>x</h2>')).some((p) => p.startsWith('the page lists')));
    assert.ok(checkCommandsPage(html.replace(`${firstWhat}.`, 'Something else.')).some((p) => p.includes(first)));
    // An extra section the list does not have.
    assert.ok(checkCommandsPage(html.replace('<h2 id="how-1">', '<h2 id="how-99">/treehouse</h2><h2 id="how-1">')).length > 0);
    assert.deepEqual(checkCommandsPage(null), [`${COMMANDS_PAGE} is not built (node tools/encyclopedia/build.mjs)`]);
  });

  it('never shows an administrator command, a staff command or an easter egg', () => {
    assert.ok(ADMIN_ONLY.includes('/tp'));
    const main = page().split('<main')[1];
    for (const cmd of [...ADMIN_ONLY, ...Object.keys(COMMAND_HELP_LEFT_OUT)]) {
      assert.doesNotMatch(main, new RegExp(`${cmd.replace('/', '\\/')}(?![a-z_])`), cmd);
    }
    assert.ok(checkCommandsPage(page().replace('</main>', '<p>/tp Bo</p></main>')).some((p) => p.includes('/tp')));
  });

  it('each refusal is the game answer in that case, and the cooldown is named', () => {
    const stuck = commandRefusals('/stuck').map(refusalLine);
    assert.ok(stuck.includes(`You are dead: "${STUCK_TEXT.dead}"`));
    assert.ok(stuck.includes('You used it less than 5 minutes ago: "You can use /stuck again in 4 minutes."'));
    assert.deepEqual(commandRefusals('/tower')[0], { when: 'You have no tower yet', say: SLASH_TEXT.noTower });
    assert.deepEqual(commandRefusals('/leave'), [{ when: 'You are not at home', say: SLASH_TEXT.leaveNotHome }]);
    assert.deepEqual(commandRefusals('/who'), []);
    assert.ok(page().includes('Go back to where you arrived on this street (once every 5 minutes).'));
    for (const c of COMMAND_CASES) assert.doesNotMatch(c.when, /[—–]/);
    for (const t of commandsGuide().parts.flatMap((p) => [...(p.p || []), ...(p.list || [])])) assert.doesNotMatch(t, /[—–]/);
  });
});

describe('the in-game list links the guide', () => {
  it('/help in chat ends with the guide address, which a note makes a link', () => {
    assert.equal(commandHelpLines().at(-1), commandGuideLine());
    assert.equal(commandGuideLine(), 'Every command, and when it works: groddleafternoon.com/encyclopedia/how/chat-commands/');
    assert.equal(`public${COMMAND_HELP_GUIDE.path}index.html`, `public/${COMMANDS_PAGE}`);
    assert.match(read('public/js/ui/social-drawer.js'), /const note = el\('p', \{ class: 'social-msg is-note' \}\);\n\s+appendLinkedText\(note,/);
  });

  it('the hold-? sheet has the guide link under the commands', () => {
    assert.deepEqual(chatCommandsSection().guide, { text: 'Every command, and when it works', href: '/encyclopedia/how/chat-commands/' });
    assert.match(read('public/js/client-hotkeys.js'), /box\.append\(h, note, list, more\);/);
  });
});
