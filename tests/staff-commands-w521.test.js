/** W521 (Austin 2027-01-01): an administrator's own commands in the "/" list over the chat box, and nobody else's. */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { codeAllowed } from '../public/js/code-mode.js?v=8b00bea9';
import { commandHelp, commandHelpLines, misplacedCommand, slipCommand, staffCommandHelp, strayLetterCommand } from '../public/js/slash-commands.js?v=953b66ca';
import { KEY_WORDS, listedCommands, matchCommands } from '../public/js/ui/command-list.js?v=95998c6c';

const names = (rows) => rows.map(([cmd]) => cmd);
const STAFF = ['/tp', '/fireworks', '/code'];

describe('W521: staff commands in the / list', () => {
  afterEach(() => { delete globalThis.GRODDLE_MP_BOOT; });

  it('an administrator has all three, first; a player, a guest and solo have none', () => {
    globalThis.GRODDLE_MP_BOOT = { admin: true, player: { id: 1 } };
    assert.deepEqual(names(listedCommands()).slice(0, 3), STAFF);
    assert.deepEqual(listedCommands().filter(([, , who]) => KEY_WORDS[who]).map(([cmd, , who]) => [cmd, KEY_WORDS[who]]),
      [['/tp', 'Admins only'], ['/fireworks', 'Admins only'], ['/code', 'Team only']], 'a key on those three and no other');
    assert.deepEqual(names(matchCommands('/f', listedCommands())), ['/fireworks']);
    for (const boot of [undefined, {}, { player: { id: 7 } }, { admin: 'true' }, { admin: 1 }]) {
      globalThis.GRODDLE_MP_BOOT = boot;
      assert.deepEqual(listedCommands(), [...commandHelp()], JSON.stringify(boot));
    }
  });

  it('/code is listed for exactly the ones it works for', () => {
    for (const boot of [{}, { team: true }, { testerLab: true }, { admin: true }, { staffPlaque: true }]) {
      assert.equal(names(staffCommandHelp(boot)).includes('/code'), codeAllowed({ mode: 'multiplayer' }, boot), JSON.stringify(boot));
    }
    assert.deepEqual(names(staffCommandHelp({ team: true })), ['/code']);
  });

  it('what everyone sees never names them, and a slip never runs one', () => {
    globalThis.GRODDLE_MP_BOOT = { admin: true };
    for (const cmd of STAFF) {
      assert.ok(!commandHelpLines().join(' ').includes(`${cmd} `), cmd);
      assert.equal(misplacedCommand(`try ${cmd}`), '');
      assert.equal(strayLetterCommand(`d${cmd}`), '');
      assert.notEqual(slipCommand(`aa${cmd}`)?.run, cmd);
    }
  });
});
