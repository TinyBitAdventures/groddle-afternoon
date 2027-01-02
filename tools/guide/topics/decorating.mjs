export default {
  title: 'Decorating',
  blurb: 'Set down furniture, move it about, change its style, and paper the walls.',
  lead: 'Decorate is how you furnish a room you own. Your furniture waits in a tray along the bottom, and everything in the room can be picked up, moved and changed. Nothing can break, and Undo takes back a move.',
  parts: [
    {
      id: 'the-tray',
      h: 'Open Decorate, and what is on the screen',
      p: [
        'Go inside a home of yours and click **Decorate** at the top of the room, or press `Shift D`. It works in your house, your Tower, your apartment and your treehouse. The button only shows indoors: out on your street, the button is **Cultivate**.',
        'Your pack makes way for a tray with your furniture in it, and your character steps out of sight until you leave.',
      ],
      shot: {
        file: 'decorating-screen',
        q: 'homedemo=decorate',
        alt: 'A room in Decoration Mode: a bar of buttons across the top, a furnished room, and a tray of furniture along the bottom.',
        marks: [
          { at: '[data-home-expand="house"]', h: 'Expand and Un-expand', p: 'Make the house one wall segment wider, or take one away. Expand shows what the next segment takes before anything happens.', edge: 'top' },
          { at: '[data-home-arrange="undo"]', h: 'Undo and Redo', p: 'Take back your last moves. `Ctrl Z` and `Ctrl Shift Z` do the same.', edge: 'top' },
          { at: '[data-home-arrange="grid"]', h: 'Grid and Guides', p: 'Help with lining things up. They stay grey until you learn the skill Nudgery II.', edge: 'top' },
          { at: '#homes-bar .hb-close', h: 'Leave', p: 'This, `Esc` or `Shift D` ends decorating. Everything is already saved.', edge: 'right' },
          { at: '#homes-tab-wall', h: 'Tabs', p: '**Pack** holds the things you carry, **Furniture** what you have in storage. **Walls**, **Floors** and **Ceilings** hold wallpaper and the rest.', edge: 'top' },
          { at: '[data-furniture="furniture_armchair"]', h: 'Your furniture', p: 'One tile a kind. The green number is how many you have. Roll the mouse wheel over the tray, or use the arrows at its ends, to see more.', edge: 'top' },
          { at: '[data-home-filter="lights"]', h: 'Show one kind', p: 'Only lights, only seating and so on.', edge: 'bottom' },
          { at: '[data-home-store]', h: 'Furniture Store', p: 'Buy furniture without leaving the room. Click it again to close the store.', edge: 'left' },
          { at: '[data-home-quiet-decor]', h: 'Quiet finished decor', p: 'Turn this on when you are done, and pieces that are only for show stop lighting up as you walk by. Lamps, cabinets, seats and the like still work.', edge: 'top' },
        ],
      },
    },
    {
      id: 'place-a-piece',
      h: 'Set something down',
      p: [
        'Click a tile and the piece follows your pointer. Click in the room to set it down. You can also press on a tile and drag it straight in. On a phone, pull the tile up out of the tray.',
        'Pieces know where they belong: a picture goes on the wall, a ceiling lamp on the ceiling. If the **Place** button under the piece is grey, it does not fit there.',
      ],
      demo: {
        q: 'homedemo=decorate',
        setup: [{ click: '[data-home-filter="seating"]' }],
        alt: 'A furnished room in Decoration Mode, with only chairs and armchairs showing in the tray along the bottom.',
        steps: [
          { say: 'Click the Armchair in the tray.', point: '[data-furniture="furniture_armchair"]', done: { see: '#homes-place' } },
          { say: 'Click an empty bit of floor, by the lamp, to set it down.', point: [57, 47], done: { text: ['#homes-pop', 'Armchair'] } },
          { say: 'It stays picked, so its buttons are beside it. Click **Flip** to turn it round.', point: '[data-home-action="flip"]', done: { see: '[data-home-arrange="undo"]:not([data-why-off])' } },
          { say: 'Changed your mind? Click **Pick up** to put it back in the tray.', point: '[data-home-action="pickup"]', done: { see: '[data-furniture="furniture_armchair"]' } },
        ],
      },
      tip: 'To cancel a piece you are carrying, press `Esc`. It goes back in the tray.',
    },
    {
      id: 'move-and-layer',
      h: 'Move it, and choose what stands in front',
      p: [
        'Click any piece in the room to pick it, then drag it where you want it. Drag it up the floor to stand it by the wall, or down to bring it nearer to you. Drop it on the tray to put it away.',
        'Two pieces in the same place? **In front** and **Behind** choose which one is drawn on top. **Foreground** goes further: with it on, your character walks behind the piece.',
      ],
      demo: {
        q: 'homedemo=decorate',
        setup: [{ click: '[data-furniture="furniture_armchair"]' }, { wait: 400 }, { click: '#homes-place' }],
        alt: 'An armchair in the room is picked: a yellow frame round it and a card with Move, Upgrade, Flip, In front, Behind and Pick up.',
        steps: [
          { say: 'The armchair is picked, but a chair hides it. Click **In front**.', point: '[data-home-action="forward"]', done: { see: '[data-home-arrange="undo"]:not([data-why-off])' } },
          { say: 'Click **Undo** at the top, and it goes behind again.', point: '[data-home-arrange="undo"]', done: { see: '[data-home-arrange="redo"]:not([data-why-off])' } },
          { say: 'Now press on the sofa and drag it a little to the left.', point: [74, 38], act: { drag: [[74, 38], [67, 38]] }, done: { text: ['#homes-pop', 'Sofa'] } },
        ],
      },
      list: [
        'Something hiding behind something else? Click the front piece, wait a moment, and click the same spot again: that picks the one behind it.',
        'In a room of your own you can drag furniture without opening Decorate at all. Press on it and pull. You only need Decorate to bring out new pieces and to put them away.',
      ],
    },
    {
      id: 'styles',
      h: 'Give it a new style',
      p: [
        'Plain furniture is only the start. **Upgrade** on a picked piece shows every style it comes in. Some are **Free for everyone**, others cost currants, and the price is under each one.',
        'Click a style to see it on the piece in your room. Nothing is spent until you press the button at the bottom. A style you buy belongs to that one piece.',
        'More of the same in the room? Tick **All 12 boxes like this in the room** and they all change together. The button shows the full price, pieces that own the style already are not charged again, and one **Undo** puts them all back. Currants spent stay spent, and the style stays yours.',
      ],
      demo: {
        q: 'homedemo=decorate',
        setup: [{ click: '[data-furniture="furniture_armchair"]' }, { wait: 400 }, { click: '#homes-place' }, { wait: 400 }, { click: '[data-home-action="upgrade"]' }],
        alt: 'The window Choose a new style, with pictures of armchairs and their prices, beside the armchair in the room.',
        steps: [
          { say: 'An armchair was picked, and **Upgrade** clicked. Click another style and watch the one in the room.', point: '.furn-upgrade .fu-grid button:nth-child(2)', done: { see: '.furn-upgrade .fu-grid button.on:nth-child(2)' } },
          { say: 'Not today? Click **Cancel**, and it goes back to how it was.', point: '.furn-upgrade footer button:nth-of-type(2)', done: { gone: '.furn-upgrade' } },
        ],
      },
      tip: 'Outside Decorate, right-click a piece for the same window. On a phone, press and hold.',
    },
    {
      id: 'walls-floors-ceilings',
      h: 'Walls, floors and ceilings',
      p: [
        'Every wallpaper, floor and ceiling is free, and you can change them as often as you like. Pick one, then click the room. It stays on your pointer, so you can keep going until you press `Esc`.',
        'Walls are made of segments. Click near the middle of one to paper only that segment. Click anywhere else on the wall to paper the whole room.',
        'Rather choose first? Press **Whole room** or **One section** under Paint in the tray, and any spot on the wall does. Press the lit one again to go back.',
      ],
      demo: {
        q: 'homedemo=decorate',
        setup: [{ click: '[data-home-tab="wall"]' }, { wait: 500 }, { click: '[data-home-filter="Nature"]' }],
        alt: 'The Walls tab of the tray, with a row of wallpapers, under a room with striped walls.',
        steps: [
          { say: 'Click the **Underwater Landscape Wallpaper**.', point: '[data-swatch="wall:sea_wallpaper"]', done: { canvas: ['homeStamping', 'sea_wallpaper'] } },
          { say: 'Click the wall between the lamp and the window, near the top.', point: [38, 22], done: { canvas: ['homeDecorWalls', 'sea_wallpaper'] } },
          { say: 'Try the **Floors** tab the same way.', point: '[data-home-tab="floor"]', done: { see: '[data-swatch^="floor:"]' } },
        ],
      },
    },
    {
      id: 'line-things-up',
      h: 'Line things up',
      p: [
        'Three skills in the Skills window make arranging finer, one after the other. The buttons for them are in the bar already, grey until you know the skill.',
      ],
      list: [
        '**Nudgery I** lets you move the things you have planted in your yard.',
        '**Nudgery II** adds the grid, the guides, moving a piece a hair at a time with the arrow keys, and swapping two pieces of the same kind by dropping one on the other.',
        '**Nudgery III** picks several pieces at once (`Shift` and click, or drag a box round them), lines them up, spaces them evenly, tilts small decorations, and saves up to three layouts of a room.',
      ],
      demo: {
        q: 'homedemo=decorate&nudgery=2',
        alt: 'The room with a faint grid drawn over the wall and floor, and Grid and Guides lit in the bar at the top.',
        setup: [{ click: '[data-home-arrange="grid"]' }, { wait: 300 }, { click: '[data-home-arrange="grid-size"]' }],
        steps: [
          { say: 'The grid is on, and pieces snap to it as you drag. Click **Coarse** for the next size.', point: '[data-home-arrange="grid-size"]', done: { see: '[data-home-arrange="grid-size"][title*="Fine"]' } },
          { say: 'Click **Grid** to turn it off.', point: '[data-home-arrange="grid"]', done: { gone: '[data-home-arrange="grid-size"]' } },
          { say: 'Click the sofa.', point: [74, 38], done: { text: ['#homes-pop', 'Sofa'] } },
          { say: 'Press `Left` a few times. Each press moves it a tiny step, and `Shift` makes it a bigger one.', point: [70, 45], act: [{ key: 'ArrowLeft' }, { key: 'ArrowLeft' }], done: { see: '[data-home-arrange="undo"]:not([data-why-off])' } },
        ],
      },
      tip: 'Hold `Alt` while you drag to ignore the grid and the guides for that one drop.',
    },
    {
      id: 'keys-and-slips',
      h: 'Keys, and things that catch people out',
      keys: [
        ['Shift D', 'Start or stop decorating'],
        ['Left / Right', 'Look along the room (hold `Shift` to go faster)'],
        ['[ / ]', 'Pick the piece before or after this one'],
        ['Enter', 'Go to the picked piece’s buttons, or set down what you carry'],
        ['Ctrl Z / Ctrl Shift Z', 'Undo, redo'],
        ['Shift G', 'Grid on or off (Nudgery II)'],
        ['Esc', 'One step back: drop what you carry, then let go of the piece, then leave'],
      ],
      list: [
        '**You can’t pick up a cabinet with things in it.** Empty it first. A display box is the same. To take one to another floor of your house or Tower, click it and choose **Send upstairs** or **Send downstairs**, or pick the floor by name. It goes with everything still inside. Turn off **Go with it** to stay where you are.',
        '**A Door stays once its new floor is being built.** It slides left and right, but it can’t be put away.',
        '**Putting a piece away keeps its style.** It goes to your furniture storage, not your pack, and waits in the tray.',
        '**Things from your pack** (a cubimal, an apple, a trophy) are on the **Pack** tab. Drag them onto a shelf or a table, and back onto the pack to pick them up.',
        '**To share something on your table**, click it and turn on **Guests may take this**. The first guest to pick it up keeps it.',
        '**On a phone**, swipe the tray down by its handle to see the whole room, and drag the bare floor to look along it.',
      ],
    },
  ],
  more: [
    ['How do I furnish and decorate my home?', '/encyclopedia/how/furnish-and-decorate/'],
    ['How do I add a floor to my house?', '/encyclopedia/how/house-floors/'],
    ['What it costs to widen a home', '/encyclopedia/how/home-costs/'],
  ],
};
