export default {
  title: 'Routes and getting around',
  blurb: 'Pick a street and be led there, step on the subway, teleport, and go home and back.',
  lead: 'You never have to learn the roads. Pick a street on the Map and an arrow leads you there, one signpost at a time.',
  parts: [
    {
      id: 'set-a-destination',
      h: 'Set a destination',
      p: ['Click any street on the Map and choose what to do with it. **Set as Destination** draws the way there in orange, with a pin at the end.'],
      demo: {
        setup: [{ key: 'm' }, { wait: 900 }],
        alt: 'The Map open on a region, with the line that says no destination is set.',
        steps: [
          { say: 'Click the street called Switchback, on the left of the map.', point: '.map-street[data-label="Switchback"]', done: { see: '#map-street-menu [data-map-row="destination"]' } },
          { say: 'Choose Set as Destination.', point: '#map-street-menu [data-map-row="destination"]', done: { text: ['.map-route-body', 'To: Switchback'] } },
          { say: 'Close the Map. Your route is on a small card at the top right.', point: '#map-close', done: { gone: '#map-panel' } },
        ],
      },
      list: [
        'The **Set a destination** button does the same in one click: press it, then click a street.',
        'A row with a small lock can\'t be used right now. Point at it to read why.',
        'You can set a destination from other places too: a street project, a street found with **Find**, or a buddy\'s name.',
      ],
    },
    {
      id: 'follow-the-arrow',
      h: 'Follow the arrow',
      p: [
        'The card says where you are going, which street comes next, and how many hops are left. The signpost to take glows.',
        'Click the yellow arrow and you walk to that signpost and take it. On the next street, click it again.',
      ],
      demo: {
        q: 'routedemo=GLI23TBNDHD19F2',
        alt: 'A street with the route card at the top right: To Tii Street, next Thicket, 2 hops.',
        steps: [
          { say: 'Click the words on the card to see the whole trip.', point: '.route-gps-text', done: { see: '#route-gps-legs' } },
          { say: 'Click Add a note. It is for you: what is this trip for?', point: '[data-route-errand-add]', done: { see: '[data-route-errand-form]' } },
          { say: 'Type a few words and press Enter.', point: '[data-route-errand-form] input', act: [{ click: '[data-route-errand-form] input' }, { type: 'Buy oats' }, { key: 'Enter' }], done: { text: ['.route-gps-errand-words', '\\S'] } },
          { say: 'Click the yellow arrow to start walking.', point: '.route-gps-arrow', done: { canvas: ['routeWalk', '.'] } },
        ],
      },
      list: [
        'Any movement key takes over from the arrow. Your route stays.',
        'Walk off the route and it finds a new way from where you are.',
        'The X on the card clears the route.',
      ],
    },
    {
      id: 'choose-the-way',
      h: 'Shortest, or streets only',
      p: [
        'A route is the shortest there is, and that can mean a subway ride. If you would rather walk and see the sights, press **Streets only**.',
        '**Routes** opens the planner: up to 8 stops in a row, and routes you can save and name. **Share** copies a link for chat: whoever clicks it sees the streets first, then starts the route or saves it.',
      ],
      demo: {
        q: 'routedemo=GLI23TBNDHD19F2',
        setup: [{ key: 'm' }, { wait: 900 }, { click: '[data-route-planner-toggle]' }],
        alt: 'The Map with a route set and the route planner open.',
        steps: [
          { say: 'Click Streets only. It stays on for every route until you click it again.', point: '[data-route-streets-only]', done: { see: '[data-route-streets-only][aria-pressed="true"]' } },
          { say: 'Click + Add stop.', point: '[data-route-add-stop]', done: { canvas: ['routeMode', '.'] } },
          { say: 'Click another street, such as Adanac on the left.', point: '.map-street[data-label="Adanac"]', done: { canvas: ['routeStopCount', '2'] } },
        ],
      },
      tip: 'Settings has the same choice, under Routes.',
    },
    {
      id: 'signposts',
      h: 'Signposts',
      p: [
        'Streets are joined by signposts. Walk up to one and its arms get numbers. Press the number, or click the arm, and you go.',
      ],
      demo: {
        q: 'streetdemo=GCR1356LOEM1NUI',
        alt: 'You beside a signpost with three arms, numbered 1, 2 and 3.',
        steps: [
          { say: 'You are standing at a signpost with three arms. Press Enter to hold it.', act: { key: 'Enter' }, done: { canvas: ['signpostFocus', '^1'] } },
          { say: 'Press the down arrow to choose another arm.', act: { key: 'ArrowDown' }, done: { canvas: ['signpostFocus', '^2'] } },
          { say: 'Press Enter to go there. Next time, just press the number on the arm.', act: { key: 'Enter' }, done: { text: ['#street-name', 'Switchback|Blue Mountain|Adanac'] } },
        ],
      },
      keys: [['1-9', 'Take that arm of the signpost you stand at'], ['Enter', 'Hold a signpost with several arms, then choose with the up and down arrows']],
    },
    {
      id: 'teleport-points',
      h: 'Teleport points',
      p: [
        'Once you learn Teleportation you can save a few spots and jump back to them. Press `Shift T`, or open **Shortcuts** on the Map.',
        'Each point can have a note that only you see, so you remember what is there.',
      ],
      demo: {
        q: 'teleportdemo=1&teleportrank=3',
        settle: 6000,
        setup: [{ wait: 5000 }, { click: '.map-extras > summary' }],
        alt: 'The Shortcuts on the Map, with three teleport points. The first is set.',
        steps: [
          { say: 'Click Add note beside Point 1.', point: '.tp-note-edit', done: { see: '.tp-note-input' } },
          { say: 'Type a note and click Save.', point: '.tp-note-input', act: [{ click: '.tp-note-input' }, { type: 'Piggies here' }, { key: 'Enter' }], done: { text: ['.tp-note-words', 'Piggies|\\w'] } },
          { say: 'Click Teleport to go there.', point: '[data-teleport-point="1"]', done: { text: ['#street-name', 'Hechey Track'] } },
        ],
      },
      list: [
        '**Set this location as Teleport Point** saves the exact spot where you stand.',
        'Later ranks of the skill add **Teleport Here** to the menu of a street on the Map, for streets you have been to.',
        'A Teleportation Script in your pack is a one way trip to the street named on it.',
      ],
      keys: [['Shift T', 'Your teleport points']],
    },
    {
      id: 'the-subway',
      h: 'The subway',
      p: [
        'Twelve stations join faraway regions. Go down the stairs of a station, walk to the gate, and press **A Red Button** for a ticket.',
        'The Red Line goes round one way and the Blue Line the other. At each stop you are asked if you want to get off.',
      ],
      demo: {
        q: 'subwaydemo=1&subwaypapers=1&subwayautoplay=gate&subwayfast=1',
        settle: 4000,
        alt: 'A subway station. The gate asks which line you would like to ride.',
        steps: [
          { say: 'Click Red Line to buy a ticket and board.', point: '.subway-dialog-actions button', done: { gone: '.subway-dialog-actions button' } },
          { say: 'Watch the stations go by. When the train stops, choose whether to get off.', done: { any: true } },
        ],
      },
      list: ['You need Your Papers to ride, and each ride costs currants. The Encyclopedia says where to get them.'],
    },
    {
      id: 'home-and-back',
      h: 'Going home, and back again',
      p: ['Once you have a home street it is two keys away from anywhere: `X`, then `H`. The game remembers the street you left, so `X` and then `B` puts you back there.'],
      demo: {
        q: 'homedemo=owned',
        setup: [{ key: 'x' }],
        alt: 'The Imagination menu, with tiles for Skills, Quests, Home and Back to Ur.',
        steps: [
          { say: 'This is the Imagination menu, on X. Click Home, or press H.', point: '[data-hub-tile="home"]', done: { text: ['#street-name', 'Your Home Street'] } },
          { say: 'You are home. Press X again.', act: { key: 'x' }, done: { see: '[data-hub-tile="back"]' } },
          { say: 'Click Back to Ur, or press B.', point: '[data-hub-tile="back"]', done: { text: ['#street-name', 'Hechey Track'] } },
        ],
      },
      list: [
        'The Map does the same: **Teleport home** and **Back to Ur** are under Shortcuts.',
        'So does the signpost in front of your home. Its top arm says Back to Ur.',
        'To land inside your house, open the Home window with `Shift` and `H`, then click **Go inside**.',
        'On a phone, open the Menu: **Back to Ur** is the first row while you are away from the street.',
      ],
      keys: [['X H', 'Go home. Press one, then the other'], ['X B', 'Back to the street you left']],
    },
  ],
  more: [
    ['How do I get around?', '/encyclopedia/how/get-around/'],
    ['How do I get a home?', '/encyclopedia/how/get-a-home/'],
  ],
};
