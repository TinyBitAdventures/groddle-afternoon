/** Playing without a mouse. Every way in here was played by keys alone; the full tables of keys are in controls.mjs. */
const BAG = '[data-pack-bag="b1"]';

export default {
  title: 'Playing with just the keyboard',
  blurb: 'Walk, chat, use your pack, shop and decorate without touching the mouse.',
  lead: 'You can put the mouse away. Your keys are always in one place at a time: the street, a chat, your pack or a window. Once you know how to go from one to the next, everything else is arrows and `Enter`.',
  parts: [
    {
      id: 'where-your-keys-go',
      h: 'From one place to the next',
      p: ['A ring shows what your keys are on. With no ring anywhere, they are walking you about.'],
      keys: [
        ['Tab', 'From the street to your chats, and back again'],
        ['Shift B', 'From the street into your pack, and back again'],
        ['Shift Tab', 'From the street to the buttons around the edge of the screen'],
        ['Esc', 'Back out: close what is open, then give your keys back to the street'],
      ],
      tip: 'Lost? Press `Esc` until the arrow keys walk you again.',
    },
    {
      id: 'chat',
      h: 'Chat and walk',
      p: ['`Tab` puts you in the chat you had in front. `Tab` again goes to your other one, and once more takes you back to the street. If the drawer was folded away, it folds itself up again when you leave.'],
      demo: {
        online: true,
        alt: 'A street with three other players on it, and the Social drawer folded to a thin strip at the right.',
        steps: [
          { say: 'Press `Tab` to go to your chat.', act: { key: 'Tab' }, done: { see: '#local-chat-input:focus' } },
          { say: 'Type **hi** and press `Enter`. You stay in the box, ready for the next line.', act: [{ type: 'hi' }, { key: 'Enter' }], done: { text: ['[data-social-log="local"]', 'You\\s*hi'] } },
          { say: 'Press `Tab` for your other chat, then `Tab` once more to walk again.', act: [{ key: 'Tab' }, { wait: 700 }, { key: 'Tab' }], done: { see: '[data-social-expand]' } },
        ],
      },
      list: [
        '`Esc` leaves the box at once, wherever you are.',
        '`↑` and `↓` in the box bring back things you said before.',
        'For a third chat, press `Shift Tab` from the box until you are on the tabs. `←` and `→` move along them, and in **Chats** `↑`, `↓` and `Enter` open one. When your chats are a list at the side, `↑`, `↓` and `Enter` pick one there, and `Delete` closes it.',
        '`/` goes straight to Local with a command begun.',
      ],
    },
    {
      id: 'pack',
      h: 'Your pack',
      p: ['`Shift B` goes to the thing you were last on. Move along with the arrows, and press `Enter` for its menu.'],
      demo: {
        q: 'streetdemo=GCR10NQRPKJ16H6',
        alt: 'A street with a full pack along the bottom of the screen. Its first slot is a red toolbox.',
        steps: [
          { say: 'Press `Shift B` to go into your pack.', act: { key: 'Shift+B' }, done: { see: '#pack-bar .pack-slot:focus' } },
          { say: 'You are on the toolbox. Press `↑` to open it and go inside.', act: { key: 'ArrowUp' }, done: { see: '#pack-bag .pack-slot:focus' } },
          { say: 'Press `→` for the next tool, then `Enter` for its menu.', act: [{ key: 'ArrowRight' }, { key: 'Enter' }], done: { see: '#pack-popover' } },
          { say: '`Esc` closes the menu and leaves you on the tool. Press it now.', act: { key: 'Escape' }, done: { gone: '#pack-popover' } },
        ],
      },
      keys: [
        ['← / →', 'Along the row, or along the open bag'],
        ['↑', 'Open a bag and go into it'],
        ['↓', 'Out of the bag. Once more closes it.'],
        ['Enter', 'What you can do with the thing you are on'],
        ['Shift F10', 'A bag’s own menu, with its name and what it is for'],
        ['Shift B', 'Back to the street'],
      ],
      tip: 'To put something in a bag, choose **Put in** from its menu. `Shift F` finds anything you own by name.',
    },
    {
      id: 'use-things',
      h: 'The things around you',
      p: ['`Enter` uses what you are standing beside. If there are several, it asks which: arrows, then `Enter`. A number picks that row of a menu straight away.'],
      list: [
        'At a signpost, press the number on an arm to take that road.',
        'In a garden, `Enter` starts you tending. The arrows go from plot to plot, `Enter` does the next job, and `Esc` stops.',
        '`F` opens **Eat what?** with your best food already chosen, so `F` and `Enter` is a quick meal.',
      ],
    },
    {
      id: 'windows',
      h: 'Windows',
      p: ['Most windows have a letter: `Q` for Quests, `N` for Make, `M` for the Map. All of them are in [Controls and every key](/guide/controls/#keys-open). The same letter closes the window again.'],
      keys: [
        ['Tab / Shift Tab', 'The next button, or the one before'],
        ['Enter', 'Press it'],
        ['← / →', 'From tab to tab, when you are on one'],
        ['Esc', 'Close the window'],
      ],
      tip: '`X` opens the round Imagination menu. Everything on it has its own letter, so it is a good place to start.',
    },
    {
      id: 'the-map',
      h: 'The Map',
      p: ['Press `M`, then `Tab` until you are on the search box. Type a few letters of a street, pick it with `↓` and press `Enter`. The Map goes there and opens the street’s menu, with **Set as Destination** and **Teleport Here**.'],
      keys: [['= / -', 'Zoom the Map in and out'], ['0', 'The whole region']],
    },
    {
      id: 'shops',
      h: 'Shops',
      p: ['Beside a vendor, press `V`. `Tab` goes from one thing on the shelf to the next and `Enter` picks it. `↑` and `↓` change how many, and `Enter` buys.'],
    },
    {
      id: 'decorating',
      h: 'Decorating',
      p: ['Indoors, `Shift D` starts Decorate. There your arrows look around the room, and `Tab` goes to the tray.'],
      keys: [
        ['Tab', 'To the tray, then along it'],
        ['Enter', 'Take the piece you are on into the room'],
        ['← / → / ↑ / ↓', 'Move a piece you are carrying, or look around the room'],
        ['Enter', 'Set it down'],
        ['[ / ]', 'Choose a piece that is already in the room'],
        ['Enter', 'Go to the chosen piece’s buttons'],
        ['Esc', 'Put it back, then stop decorating'],
      ],
    },
    {
      id: 'still-the-mouse',
      h: 'What still wants a mouse',
      p: ['Putting a thing in one exact slot of your pack is still a drag. If something else stops you, press `R` and say so.'],
    },
  ],
  more: [['Controls and every key', '/guide/controls/'], ['Chat', '/guide/chat/'], ['Your pack and bags', '/guide/pack-and-bags/']],
};
