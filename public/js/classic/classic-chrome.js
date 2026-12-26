/**
 * The Classic interface's chrome (classic-spec build-plan §2-§4): each piece installs once, stays
 * mounted, and shows only under <html data-ui="classic"> (css/classic.css), so the interface can
 * switch both ways at runtime. classic-prefs.js installInterfaceSettings() (called once by game.js)
 * installs this, with the game's engine (its view snapshot, sounds and home) and the player's
 * avatar still (game.js ownerPortraitUrl) for the pictures the 2012 chrome showed.
 */
import { installClassicFrame } from './classic-frame.js?v=831d544a';
import { installClassicTopbar } from './classic-topbar.js?v=cbbe1d2c';
import { installClassicGrowl } from './classic-growl.js?v=af156895';
import { installClassicPanes } from './classic-panes.js?v=f4f68e26';
import { installClassicPack } from './classic-pack.js?v=7f9317f9';
import { installClassicHub } from './classic-hub.js?v=4c09e3eb';
import { installClassicSkills } from './classic-skills.js?v=69ec6e26';

let installed = null;

export function installClassicChrome({ doc = globalThis.document, win = globalThis, engine = null, avatarPortrait = null } = {}) {
  if (installed) return installed;
  installed = {
    frame: installClassicFrame({ doc, win }),
    topbar: installClassicTopbar({ doc, win, avatarPortrait }),
    growl: installClassicGrowl({ doc, win }),
    panes: installClassicPanes({ doc, win }),
    pack: installClassicPack({ doc }),
    hub: installClassicHub({ doc, win, engine, avatarPortrait }),
  };
  // Skills steps back to the hub (classic-skills.js).
  installed.skills = installClassicSkills({ doc, win, engine, hub: installed.hub });
  // QA: the quest-complete box, a Magic Rock conversation and a plain NPC prompt on demand,
  // through the game's own award queue and scripted dialogue.
  win.groddleClassicQA = {
    conversation: () => engine?.scriptedDialogue?.({ title: 'Juice Medley Melee', kicker: 'Magic Rock', beats: [{ text: 'You know what this street needs? Juice. Lots of juice. Make me some?', response: 'Yeah!' }] }),
    prompt: () => engine?.scriptedDialogue?.({ title: 'Mr. Block', kicker: 'Leaving so soon?', cancelable: true, beats: [{ text: 'Oh, are you not having fun here? You can come back and try the riddles again later.', response: 'Leave the playroom' }] }),
    questComplete: () => engine?.award?.({ kind: 'quest', title: 'Juice Medley Melee', body: 'That juice looks mighty bracing, kid. But I forgot something.', subtitle: '+50 iMG · +20 currants', primaryLabel: 'OK' }),
  };
  return installed;
}
