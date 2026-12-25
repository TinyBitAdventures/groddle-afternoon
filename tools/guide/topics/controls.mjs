/** Moving, using things and every key. The tables come from game.js's keydown handler and js/client-hotkeys.js. */
const MEADOW = 'streetdemo=GCRVT5V0BDO1HLF&streetx=3480';

export default {
  title: 'Controls and every key',
  blurb: 'Walking, jumping, climbing, using things, zooming, and the whole list of shortcuts.',
  lead: 'You can play with a mouse, with the keyboard, or with both. Four keys and the mouse are enough to start. Everything below that is a shortcut for later.',
  parts: [
    {
      id: 'walk-and-jump',
      h: 'Walk and jump',
      p: ['Hold a key to walk, let go to stop. You can jump while you walk, and that is how you get up onto ledges.', 'If the keys do nothing, click the street once. The keyboard may still be in a window or the chat box.'],
      demo: {
        q: MEADOW,
        alt: 'A Glitch standing on a flowery meadow.',
        steps: [
          { say: 'Hold `D` or `→` to walk to the right.', act: { hold: 'd', ms: 900 }, done: { canvas: ['playerX', '^(?!34[789])'] } },
          { say: 'Tap `Space`, `W` or `↑` to jump.', act: { hold: ' ', ms: 120 }, done: { canvas: ['playerAnim', 'jump|air|fall|lift'] } },
        ],
      },
      keys: [
        ['A / ←', 'Walk left'],
        ['D / →', 'Walk right'],
        ['Space / W / ↑', 'Jump'],
      ],
    },
    {
      id: 'climb',
      h: 'Climb a ladder',
      p: ['Ladders, vines, notches in a tree and steps in a rock face all work the same way: stand in front and hold `↑` or `W`. Hold `↓` or `S` to come down. `Space` jumps off.'],
      demo: {
        q: 'streetdemo=GCRHJHOFQNL1PHP&streetx=2175',
        alt: 'A Glitch in front of a tall wooden ladder in a cave.',
        steps: [
          { say: 'Hold `↑` or `W` to climb.', act: { hold: 'ArrowUp', ms: 1200 }, done: { canvas: ['playerY', '^(?!123|124)'] } },
          { say: 'Hold `↓` or `S` to climb back down.', act: { hold: 'ArrowDown', ms: 2500 }, done: { canvas: ['playerY', '^12[34]'] } },
        ],
      },
    },
    {
      id: 'use-things',
      h: 'Use a thing',
      p: ['Animals, trees, shops, rocks and machines all have a menu of what you can do. Walk up to one and press `Enter` (or `E`), or click it from where you are.', 'If more than one thing is close, `Enter` shows them all and you choose.'],
      demo: {
        q: 'streetdemo=GCRVT5V0BDO1HLF&streetx=4040',
        alt: 'A menu open over a fruit tree, with numbered choices.',
        setup: [{ key: 'Enter' }],
        steps: [
          { say: 'This is a menu. `↑` and `↓` move through it, and a number picks that row. Press `Esc` to close it.', act: { key: 'Escape' }, done: { gone: '#verb-menu, #enter-chooser' } },
          { say: 'Press `Enter` to open it again.', act: { key: 'Enter' }, done: { see: '#verb-menu, #enter-chooser' } },
        ],
      },
      list: [
        'A greyed row says why you cannot do it yet. Rest on it and read the line at the bottom.',
        'Some things have one obvious use, so a single click just does it: doors, mailboxes, switches, cabinets and garden plots.',
        'Right-click one of those when you want its full menu instead.',
        'Clicking an arm of a signpost walks you to the post and takes that road.',
      ],
    },
    {
      id: 'zoom',
      h: 'See more of the street',
      p: ['You start close in. Zoom out to see more of the street at once. The bigger your window, the more there is to gain.'],
      demo: {
        q: 'streetdemo=GCR3MQK9NPJ191K&streetx=480',
        storage: { 'groddle.zoom': '0' },
        alt: 'A rocky mountain street seen from further away, with a signpost, a pig and trees in view.',
        steps: [
          { say: 'This is as far out as it goes. Press `0` for the closest view.', act: { key: '0' }, done: { canvas: ['worldZoom', '^1$'] } },
          { say: 'Press `-` a few times to step back out.', act: [{ key: '-' }, { key: '-' }, { key: '-' }], done: { canvas: ['worldZoom', '^0[.]?[0-7]'] } },
        ],
      },
      keys: [
        ['-', 'Zoom out'],
        ['= / +', 'Zoom in'],
        ['0', 'Back to the closest view'],
      ],
      tip: 'There is a Zoom slider in [Settings](/guide/settings/), and a switch there that turns these three keys off.',
    },
    {
      id: 'the-key-list',
      h: 'The list you can always see',
      p: ['Hold `?` in the game (`Shift` and `/` on most keyboards) to see the main keys and the chat commands. Let go and it is gone. If the list is taller than your screen, every key is on this page too.'],
      shot: {
        file: 'controls-the-key-list',
        alt: 'A dark sheet over the game, headed Hotkeys and Shortcuts, with the keys in three columns and the chat commands under them.',
      },
    },
    {
      id: 'keys-open',
      h: 'Keys that open a window',
      p: ['Most close again with the same key, and nearly everything closes with `Esc`.'],
      keys: [
        ['M / G', 'The Map'],
        ['Q', 'Quests'],
        ['N', 'Make'],
        ['K / Shift S', 'Skills'],
        ['U', 'Upgrades'],
        ['X', 'Imagination, the round menu of seven big buttons. With it open, each button’s own letter opens it, and `Shift H` opens the Home window.'],
        ['Z', 'Your player card'],
        ['B', 'Badges'],
        ['Y', 'Buffs'],
        ['H', 'The Feat'],
        ['P', 'Projects'],
        ['L', 'Look, where you change how you appear'],
        ['Shift L', 'Look, on the looks you have saved'],
        ['I', 'The Encyclopedia, on the thing you are looking at'],
        [',', 'Settings'],
        ['Shift K', 'Your keys to other homes (online)'],
        ['R', 'Report a problem (online)'],
      ],
    },
    {
      id: 'keys-do',
      h: 'Keys that do something',
      keys: [
        ['Enter / E', 'Use what is beside you'],
        ['F', 'Eat what? with your best food already chosen'],
        ['V', 'Open the shop of a vendor beside you'],
        ['1-9', 'At a signpost, take the road with that number'],
        ['Enter', 'At a signpost with several roads: `↑` and `↓` choose one, and `Enter` again takes it'],
        ['Shift T', 'Teleport, once you have places to go'],
        ['Shift F / `', 'Find anything you own, by typing a few letters'],
        ['Shift M', 'Show or hide the street map'],
        ['C', 'Camera Mode, for looking along the street and taking pictures'],
        ['/', 'Start typing in chat'],
        ['Esc', 'Close the window on top, or stop what you are doing'],
      ],
    },
    {
      id: 'keys-menu',
      h: 'Keys inside a menu',
      keys: [
        ['↑ / ↓', 'Move through the rows. `W` and `S` do the same.'],
        ['1-9', 'Pick the row with that number'],
        ['Enter', 'Pick the row you are on'],
        ['0 / Backspace', 'Go back one step'],
        ['J', 'When it asks how many: just one'],
        ['Esc', 'Close it'],
        ['Shift F10 / Menu', 'What a right-click would open'],
      ],
    },
    {
      id: 'keys-say',
      h: 'Keys that say something',
      p: ['Your Glitch acts it out, and everyone on the street sees it.'],
      keys: [
        ['1', 'Surprised'],
        ['2', 'Angry'],
        ['3', 'Happy'],
        ['4', 'Away. You doze off until you move.'],
        ['5', 'Say hi'],
      ],
      tip: 'Next to a signpost the numbers take roads instead. Step away from it first.',
    },
    {
      id: 'keys-home',
      h: 'Keys at home',
      p: ['Decorate works inside your house, Cultivate in your yard and on your home street. [Decorating](/guide/decorating/) shows them in use.'],
      keys: [
        ['Shift D', 'Decorate'],
        ['Shift C', 'Cultivate'],
        ['Ctrl Z', 'Undo a move'],
        ['Ctrl Shift Z', 'Do it again'],
      ],
    },
    {
      id: 'chat-commands',
      h: 'Commands you type',
      p: ['Some things are quicker to type. Press `/` and a list of commands opens over the chat box. `/home` takes you home, and `/stuck` gets you out of a corner.', 'Each one is explained in [What chat commands can I use?](/encyclopedia/how/chat-commands/)'],
      demo: {
        q: MEADOW,
        alt: 'The chat box at the right with a slash typed in it, and the list of commands open above it.',
        setup: [{ key: '/' }],
        steps: [
          { say: 'The slash is already typed for you. Type **who** after it and press `Enter`, to see who is here.', act: [{ click: '#local-chat-input' }, { type: 'who' }, { key: 'Enter' }], done: { text: ['[data-social-log]', 'here'] } },
          { say: 'The answer is in the list. Press `Esc` to give the keys back to your feet.', act: { key: 'Escape' }, done: { any: true } },
        ],
      },
    },
  ],
  more: [['Everything on your screen', '/guide/the-screen/'], ['Phones and tablets', '/guide/phones-and-tablets/'], ['What chat commands can I use?', '/encyclopedia/how/chat-commands/']],
};
