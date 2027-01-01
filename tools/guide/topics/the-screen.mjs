/** The page people land on first: everything on the screen, named, then its parts for real. */
const STREET = 'streetdemo=GCRVT5V0BDO1HLF&streetx=3480';

export default {
  title: 'Everything on your screen',
  blurb: 'One picture that names it all, then the bar, the map, the notices and the Menu to try.',
  lead: 'The street is the game, and everything else floats around its edges. Here is what each piece is, and what happens when you press it.',
  parts: [
    {
      id: 'all-of-it',
      h: 'All of it, in one picture',
      p: ['Press a number to see what it is. You do not need to learn it all today: you, the street and the row at the bottom are enough to start.'],
      shot: {
        file: 'the-screen-all',
        online: true,
        q: 'streetdemo=GCRVT5V0BDO1HLF&streetx=4040&favordemo=62',
        settle: 9000,
        alt: 'A green street with a white-haired player beside a fruit tree and other players nearby, a bar of numbers and buttons along the top, a strip of chat buttons at the right and a row of things along the bottom.',
        marks: [
          { x: 43.4, y: 71, h: 'You', p: 'Your Glitch. Walk with `A` and `D`, or the arrow keys.' },
          { x: 60, y: 88, h: 'Something you can use', p: 'A pale blue line around a thing means you are close enough. Press `Enter`, or click it.' },
          { x: 21.2, y: 57.5, h: 'Another player', p: 'With their name over them. In a crowd, point at or tap a player to see theirs. Click them to say hello, give them something or add them as a buddy.' },
          { at: '.ring.energy', edge: 'bottom', h: 'Energy', p: 'What you spend by doing things. Click it for something to eat.' },
          { at: '.ring.mood', edge: 'bottom', h: 'Mood', p: 'How happy you are. Click it for something to cheer you up.' },
          { at: '#player-menu-btn', edge: 'bottom', h: 'Level', p: 'The blue ring fills as you get nearer the next level. Click it, or press `Z`, for your player card.' },
          { at: '.img-stat-link', edge: 'bottom', h: 'iMG', p: 'Short for imagination. You earn it by doing almost anything, and spend it on upgrades.' },
          { at: '#currants-stat', edge: 'bottom', h: 'Currants', p: 'Your money. Click it to find the vendors near you.' },
          { at: '#favor-stat', edge: 'bottom', h: 'Favor with the Giants', p: 'Here once any Giant likes you. Click it for all eleven, then click one to be shown the way to their nearest shrine. See [your favor](/guide/giants-and-buffs/#favor).' },
          { at: '#quoin-stat', edge: 'bottom', h: 'Quoins today', p: 'How many of the spinning coins you have picked up today, and how much each one is multiplied.' },
          { at: '#street-nameplate', edge: 'bottom', h: 'Where you are, and the time', p: 'The street, its region and the clock. The name opens the Map and the clock opens the Calendar.' },
          { at: '#study-chip', edge: 'bottom', h: 'Skills', p: 'What you are learning, or how many skills you could start.' },
          { at: '#map-btn', edge: 'bottom', h: 'Quests, Make, Map, Imagination', p: 'The four you will use most. The small letter under each is its key.' },
          { at: '#sound-btn', edge: 'bottom', h: 'Mail, help and sound', p: 'Your letters, a place to report a problem, and the volume.' },
          { at: '#more-btn', edge: 'right', h: 'The Menu', p: 'Everything else is in here, Settings included.' },
          { at: '#street-minimap', edge: 'bottom', h: 'Street map', p: 'The whole street, small. The dot is you. Click it to walk there.' },
          { at: '.social-rail', edge: 'left', h: 'Activity and chat', p: 'Folded away until you want it. From the top: open it, what the game has told you, the chat on this street, the chat everyone shares, your buddies, and every other chat.' },
          { at: '#pack-items .pack-slot', edge: 'top', h: 'Your pack', p: 'What you are carrying. The numbers say how many. See [Your pack and bags](/guide/pack-and-bags/).' },
          { at: '#pack-search-btn', edge: 'top', h: 'Find a thing', p: 'Type a few letters and it tells you which bag it is in.' },
          { at: '#key-ring-btn', edge: 'top', h: 'Your Key Ring', p: 'Keys and tickets hang here and take no room in your pack. See [The Key Ring](/guide/key-ring/).' },
        ],
      },
    },
    {
      id: 'rings',
      h: 'The three rings',
      p: ['Energy, mood and level. Each ring empties or fills as its number changes. Energy and mood turn amber when they run low, and red when they are nearly gone.', 'They are buttons too, and the quickest way to eat.'],
      demo: {
        q: STREET,
        alt: 'The top left of the screen with a small window open under the energy ring, listing food in the pack.',
        setup: [{ click: '.ring.energy' }],
        steps: [
          { say: 'This is **Something to eat**: the food you are carrying, and what each gives. Click the mood ring for what cheers you up.', point: '.ring.mood', done: { text: ['#vitals-menu', 'lift your mood'] } },
          { say: 'Now click the level ring for your player card.', point: '#player-menu-btn', done: { see: '#player-menu' } },
          { say: 'Click the ring again to put it away.', point: '#player-menu-btn', done: { gone: '#player-menu' } },
        ],
      },
      tip: 'Rest the pointer on any part of the bar and it tells you its name and its key.',
    },
    {
      id: 'money-and-place',
      h: 'Your money and the street’s name do things',
      p: ['Two of the most useful buttons do not look like buttons. The currants find you a shop, and the clock opens the Calendar.'],
      demo: {
        q: STREET,
        alt: 'A list called Vendors near you, open under the currants, with how many streets away each one is.',
        setup: [{ click: '#currants-stat' }],
        steps: [
          { say: 'These are the kinds of vendor near you, and how far. Pick one and the game shows you the way. For now, click the currants again to close the list.', point: '#currants-stat', done: { gone: '#vendor-finder-pop' } },
          { say: 'Click the clock to see the Calendar.', point: '#dametime-clock', done: { see: '.ur-calendar' } },
        ],
      },
      tip: 'Once a Giant likes you, there is a third: a small Giant with a number joins the bar. It is your favor with the Giant of this street. Click it to see all eleven, and click one of them to be shown the way to their nearest shrine. See [See your favor](/guide/giants-and-buffs/#favor).',
    },
    {
      id: 'street-map',
      h: 'The street map',
      p: ['The small picture at the top right is the street you are on. You are the dot with the glow, other players are plain dots, and the little posts are signposts to other streets.', 'Click anywhere on it and you walk there. Any walking key stops you.'],
      demo: {
        q: 'streetdemo=GCR11EIB3EL15ID&streetx=2760',
        alt: 'A meadow at sunset, with its small map at the top right.',
        steps: [
          { say: 'Click near the left end of the street map, and watch yourself go.', point: '#street-minimap', act: { at: [81, 11] }, done: { canvas: ['streetMapWalk', '.'] } },
          { say: 'Press `Shift M` to hide the map.', act: { key: 'Shift+M' }, done: { gone: '#street-minimap' } },
          { say: 'A small round button is left in its place. Click it, and the map is back.', point: '.smm-show', done: { see: '#street-minimap' } },
        ],
      },
      tip: 'On a tall street the map shows only a slice. Rest the pointer on it for two seconds and it unrolls.',
    },
    {
      id: 'notices',
      h: 'Notices, and where they go',
      p: ['When something happens, a line appears under the street’s name for a few seconds. Missed one? Nothing is lost. They are all kept in Activity, at the right edge.'],
      demo: {
        q: STREET,
        alt: 'The Activity list open at the right side of the screen, with the lines the game has shown.',
        notices: true,
        setup: [{ click: '[data-social-expand]' }],
        steps: [
          { say: 'This is **Activity**: everything so far, newest at the bottom. Click the magnifying glass to search it.', point: '[data-social-find]', done: { see: '#social-find-input' } },
          { say: 'Click the arrow to fold it away.', point: '[data-social-collapse]', done: { gone: '#social-body' } },
          { say: 'A red number shows up here when something new comes in. Click the arrow to open it again.', point: '[data-social-expand]', done: { see: '#social-body' } },
        ],
      },
      tip: 'Lines going too fast? **Pop-ups stay** in [Settings](/guide/settings/) keeps them up longer, or until you close them.',
    },
    {
      id: 'the-menu',
      h: 'The Menu',
      p: ['The three lines at the top right open the Menu. The keys are written beside each thing, so you can learn the ones you like and never open the Menu for them again.'],
      demo: {
        online: true,
        q: STREET,
        alt: 'The Menu open at the top right, with tiles for Upgrades, Projects, Feat, Calendar, Encyclopedia and I’m stuck, then lists headed You and Social and trade.',
        setup: [{ click: '#more-btn' }],
        steps: [
          { say: 'Have a look down the list. Then click **Buffs**.', point: '#buffs-btn', done: { see: '#buffs-panel' } },
          { say: 'Press `Esc`. It closes nearly any window in the game.', act: { key: 'Escape' }, done: { gone: '#buffs-panel' } },
        ],
      },
      list: [
        '**I’m stuck** takes you back to where you came onto the street. Use it when you cannot get out of somewhere.',
        '**What’s new** says what changed lately.',
        '**Encyclopedia** opens in its own tab, so your game waits for you.',
        '**Social and trade** is there when you play online, with your buddies, groups, auctions, trades and keys.',
      ],
    },
  ],
  more: [['Controls and every key', '/guide/controls/'], ['Settings', '/guide/settings/'], ['Get around, in the Encyclopedia', '/encyclopedia/how/get-around/']],
};
