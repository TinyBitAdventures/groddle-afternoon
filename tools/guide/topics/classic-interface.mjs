/** The 2012 look (js/classic/*), chosen in Settings; css/classic.css restyles the same windows. */
const STREET = 'streetdemo=GCRVT5V0BDO1HLF&streetx=3480';
const CLASSIC = { 'groddle.ui': 'classic' };

export default {
  title: 'The Classic interface',
  blurb: 'The look from 2012: how to switch to it and back, and where everything went.',
  lead: 'If you played back then, this will feel like home. It is the same game with the same character. Only the frame around it changes, and you can swap whenever you like.',
  parts: [
    {
      id: 'switch',
      h: 'Switch to Classic',
      p: ['It takes one click and nothing is lost. Your game carries on where it was.'],
      demo: {
        q: STREET,
        alt: 'The Settings window, with Interface at the top set to Modern.',
        setup: [{ key: ',' }],
        steps: [
          { say: 'Beside **Interface**, click **Classic**.', point: '[data-interface-control] [data-value="classic"]', done: { see: 'html[data-ui="classic"] #pack-bar' } },
          { say: 'Welcome back to 2012. Press `,` to open Preferences.', act: { key: ',' }, done: { see: '#prefs-window' } },
          { say: 'Click **Modern** to go back, or stay.', point: '[data-prefs-ui="modern"]', done: { see: 'html[data-ui="modern"] #pack-bar' } },
        ],
      },
      tip: 'Classic needs a window at least 960 by 540. In a smaller one you see Modern, and Classic returns when the window grows. It is not on phones.',
    },
    {
      id: 'what-is-where',
      h: 'What is where',
      shot: {
        file: 'classic-interface-all',
        q: STREET,
        storage: CLASSIC,
        settle: 9000,
        alt: 'The game with the Classic interface: a round face at the top left, a pale frame around the street, and the pack underneath it.',
        marks: [
          { at: '.ring.mood', h: 'Your face', p: 'It shows your mood: rays when you are very happy, rain when you are very sad. Click it for your player menu.' },
          { at: '.ring.energy', edge: 'bottom', h: 'Energy', p: 'The curved green band. It shrinks as you tire.' },
          { at: '#stat-img', edge: 'right', h: 'iMG', p: 'How much imagination you have. The cloud beside it opens the seven clouds, and so does `X`.' },
          { at: '#stat-currants', edge: 'right', h: 'Currants', p: 'Your money, at the bottom left of the street.' },
          { at: '#quest-btn', edge: 'bottom', h: 'Quests, Make, Map, Mail and the Menu', p: 'The Menu is a plain list here, with everything the Modern one has.' },
          { at: '#street-nameplate', edge: 'left', h: 'Current location', p: 'Where you are. Click it for the Map.' },
          { at: '#classic-help-btn', edge: 'bottom', h: 'Help', p: 'Click it to see every key.' },
          { at: '#sound-btn', edge: 'bottom', h: 'Sound', p: 'The waves show how loud it is.' },
          { at: '#classic-date', edge: 'bottom', h: 'Day, time and date', p: 'By the game’s own calendar, where a day is four real hours.' },
          { at: '#street-minimap', edge: 'bottom', h: 'Street map', p: 'Click it to walk.' },
          { at: '#pack-items .pack-slot', edge: 'top', h: 'Your pack', p: 'Under the street, in the frame. Each bag says how full it is.' },
        ],
      },
    },
    {
      id: 'the-clouds',
      h: 'The seven clouds',
      p: ['`X` opens the clouds: Skills, Quests, Upgrades, Your looks, Teleport, Go home and Back to world. Click one, use the arrow keys and `Enter`, or press its letter.'],
      demo: {
        q: STREET,
        storage: CLASSIC,
        alt: 'The Classic imagination menu: seven clouds around your Glitch, over a darkened street.',
        setup: [{ key: 'x' }],
        steps: [
          { say: 'Click the **Skills** cloud.', point: '[data-hub-cloud="skills"]', done: { see: '.classic-skills-select' } },
        ],
      },
      keys: [['S', 'Skills'], ['Q / L', 'Quests'], ['U', 'Upgrades'], ['Y', 'Your looks'], ['T', 'Teleport'], ['H', 'Go home'], ['B', 'Back to world']],
    },
    {
      id: 'preferences',
      h: 'Preferences instead of Settings',
      p: ['`,` opens Preferences, with most of the Modern Settings window’s choices in one long list. One is only here: **Original window size** keeps the street at the size it had in 2012, 1000 by 600.'],
      demo: {
        q: STREET,
        storage: CLASSIC,
        alt: 'The Classic Preferences window, a grey list of choices with a Done button.',
        setup: [{ key: ',' }],
        steps: [
          { say: 'Tick **Original window size** and look at the street behind.', point: '#prefs-original-size', done: { see: 'html[data-ui-size="original"] #prefs-window' } },
          { say: 'Untick it to fill your window again.', point: '#prefs-original-size', done: { see: 'html[data-ui-size="fill"] #prefs-window' } },
        ],
      },
    },
    {
      id: 'what-differs',
      h: 'Small differences to expect',
      list: [
        'Notices come one at a time, in white at the bottom left of the street.',
        'Chat has its own column at the right, and Local Chat stays at the bottom of it while another chat is open above. Drag the line between them to share the room out.',
        'In a narrow window that column folds to a thin strip. Its arrow opens it.',
        'The keys open the same windows as in Modern. Only the letters inside the seven clouds differ a little.',
      ],
    },
  ],
  more: [['Settings', '/guide/settings/'], ['Everything on your screen', '/guide/the-screen/'], ['Controls and every key', '/guide/controls/']],
};
