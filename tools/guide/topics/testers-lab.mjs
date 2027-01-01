export default {
  title: 'The Testers’ Lab',
  blurb: 'A room for testers, with switches for things that are not finished yet.',
  lead: 'The Testers’ Lab is a dark little room where testers try things before everybody else. Everything on this page is for testers, and any of it may change or go away.',
  parts: [
    {
      id: 'getting-in',
      h: 'Who gets in, and how',
      lab: true,
      p: [
        'Helping is the way in. When you report something that goes wrong, or an idea, and it helps the game, you earn report points. **Over 25 points** and the Lab is open to you, on all by itself.',
        'Click the bug on the top bar to open Reports, and **Write to us** to send one. Once you are a tester, a line at the top says **The Testers’ Lab**, with an **Enter** button. The Lab is also a card in Your places.',
        'A community map you made helps too, once the Lab is open to you. When 10 other players have voted for it, it adds 10 points, for up to two maps. The points last while the map is shared and keeps its votes. **Clearance** shows how each one is doing.',
        'More points open more of the room:',
      ],
      list: [
        '**26 points: Field Tester.** The room, its features and its prototypes, and a few furniture styles.',
        '**100 points: Lab Technician.** More hidden furniture styles.',
        '**250 points: Lead Investigator.** Two frames for the walls of your house.',
        '**500 points: Chief Debugger.** The Weird Door, into odd rooms and streets that are not on the Map.',
        '**1,000 points: Architect of Ur.** More fronts for your house, and a plaque to hang on it if you want one.',
      ],
      tip: 'A good report says what you did, what you expected, and what happened instead.',
    },
    {
      id: 'the-room',
      h: 'Around the room',
      lab: true,
      p: ['The blue bar at the top opens every window in the Lab, so you never have to walk to anything. The things in the room open them too: walk up and press `Enter`.'],
      shot: {
        file: 'testers-lab-room',
        q: 'qa=testerlab&labtier=1',
        settle: 4500,
        alt: 'The Testers’ Lab: a dark room with a door, a glowing teleporter, a workbench and a red button, and a blue bar of buttons along the top.',
        marks: [
          { at: '#tester-lab-hud .tlab-tier-pill', edge: 'bottom', h: 'Your tier', p: 'How far up the ladder you are.' },
          { at: '[data-tlab-features]', edge: 'bottom', h: 'Features', p: 'New things you can switch on for the whole game. A number says how many are new to you.' },
          { at: '[data-tlab-host-event]', edge: 'bottom', h: 'Host an Event', p: 'Make a room for a party and invite people. In testing too.' },
          { at: '[data-tlab-prototypes]', edge: 'bottom', h: 'Prototypes', p: 'Playgrounds that open by themselves, away from your game.' },
          { at: '[data-tlab-clearance]', edge: 'bottom', h: 'Clearance', p: 'What each tier opens, and how far it is to the next.' },
          { at: '[data-tlab-guide]', edge: 'bottom', h: 'Lab Guide', p: 'A short page on how the Lab works.' },
          { at: '[data-tlab-leave]', edge: 'bottom', h: 'Leave lab', p: 'Back to the street you came from.' },
        ],
      },
    },
    {
      id: 'features',
      h: 'Switch a feature on',
      lab: true,
      p: ['Each feature has a switch of its own. Once it is on it works everywhere in the game, not only in the Lab, and a line under it says how to use it. Switch it off here whenever you like.'],
      demo: {
        q: 'qa=testerlab&labtier=1',
        settle: 3500,
        setup: [{ wait: 1500 }, { click: '[data-tlab-features]' }],
        alt: 'The Lab features window, a list of features with a switch beside each.',
        steps: [
          { say: 'Switch **Currants Ledger** on.', point: '[data-tlab-flag="currants-ledger"]', done: { see: '[data-tlab-flag="currants-ledger"][aria-checked="true"]' } },
          { say: 'Read the line that appeared: it says how to use it. Then click **Done**.', point: '[data-tlab-features-done]', done: { gone: '[data-tlab-features-done]' } },
          { say: 'It works straight away. Press your currants on the top bar.', point: '#currants-stat', done: { see: '[data-vf-ledger]' } },
          { say: 'Click **Where your currants went**, under the vendors.', point: '[data-vf-ledger]', done: { see: '#currants-ledger' } },
        ],
      },
      list: [
        '[Currants Ledger](/guide/currants-ledger/): where your currants went.',
        '**Sign for Your Places**: a small wooden sign outside the front door of every place you own. At an apartment it is a row of pictures over the door, at a treehouse a board under your name. Click it to see them all on a map and go to one.',
      ],
      tip: 'When something new arrives, the Lab asks you about it once, the next time you visit.',
    },
    {
      id: 'prototypes',
      h: 'Try a prototype',
      lab: true,
      p: ['Prototypes are bigger experiments. Most open on a page of their own with a copy of your character, and nothing you do there is saved to your game.'],
      demo: {
        q: 'qa=testerlab&labtier=1',
        settle: 3500,
        setup: [{ wait: 1500 }, { click: '[data-tlab-prototypes]' }],
        alt: 'The Prototype Teleporter window with a card for each experiment.',
        steps: [
          { say: 'This is the list. Scroll down it to see what is being tried now.', done: { any: true } },
          { say: 'Close it with the ×.', point: '.tlab-close', done: { gone: '.tlab-card-list' } },
        ],
      },
    },
  ],
  more: [
    ['Players and their report points', '/contribute/#thanks'],
  ],
};
