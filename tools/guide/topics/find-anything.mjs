const HOME = 'homedemo=interior&homefloordemo=built&finderdemo=1';

export default {
  title: 'Find anything you own',
  blurb: 'One search for your pack, your bags and everything you keep at home.',
  lead: 'Lost something? The magnifier at the end of your pack looks through everything you own at once: your pack, each bag, and the cabinets, fridges and display boxes in your home. It works from anywhere.',
  parts: [
    {
      id: 'search',
      h: 'Search for something',
      p: [
        'Click the magnifier at the end of your pack, or press `Shift F`. Type two letters or more. Each line is one kind of thing, with how many you have in all. If it is in more than one place, the places are listed under it.',
        'Choose a place and it is shown to you. If it is on you, the bag opens. If it is in the room, the cabinet opens with the thing lit up.',
      ],
      demo: {
        q: HOME,
        alt: 'The search window over a furnished room. Apple was typed: 65 of them, 2 in a Bigger Bag and 63 in a Cabinet.',
        setup: [{ key: 'Shift+F' }],
        steps: [
          { say: 'Type **apple**.', point: '[data-finder] input', act: { type: 'apple' }, done: { text: ['[data-finder] .finder-row', 'Apple'] } },
          { say: 'You have some in a bag and some in a cabinet. Click **Cabinet**.', point: '[data-finder-place="house:0:11"]', done: { see: '.hst-slot.is-lit' } },
          { say: 'The cabinet opened, and there are the apples. Click **Done**.', point: '[data-hst-done]', done: { gone: '.hst-slot' } },
        ],
      },
      tip: 'Searching never moves anything. It only looks.',
    },
    {
      id: 'the-window',
      h: 'The search window, piece by piece',
      p: ['Open it and type nothing, and it lists every place you keep things and how full each one is. That is a good way to find a cabinet with room in it.'],
      shot: {
        file: 'find-anything-window',
        q: HOME,
        setup: [{ key: 'Shift+F' }, { wait: 500 }],
        crop: '.finder',
        narrow: true,
        alt: 'The search window with nothing typed: a list of bags and cabinets with how many slots are used in each.',
        marks: [
          { at: '[data-finder] input', h: 'What are you looking for?', p: 'Type part of a name. A bag or a cabinet can be found by its name too.', edge: 'left' },
          { at: '[data-finder-zone="house"]', h: 'Where to look', p: '**All**, or just one place, such as **On you** or **House**. A Tower, an apartment and a treehouse have their own once you keep things there. `Tab` steps through them.', edge: 'bottom' },
          { at: '#finder-row-0', h: 'A place', p: 'Its name, where it is and how full it is. Click it to open it.', edge: 'right' },
          { at: '.finder-keys', h: 'The keys', p: 'A reminder of what works in this window.', edge: 'left' },
        ],
      },
      keys: [
        ['Shift F / `', 'Open the search'],
        ['Up / Down', 'Move from thing to thing'],
        ['Left / Right', 'Move between the places that have it'],
        ['Tab', 'Change where to look'],
        ['Enter', 'Show me'],
        ['Esc', 'Close it'],
      ],
    },
    {
      id: 'go-to-it',
      h: 'When it is somewhere else',
      p: ['If the thing is in another room, or you are out in the world, you get a small card with a button that takes you there. When you arrive, the right cabinet opens by itself.'],
      demo: {
        q: HOME,
        alt: 'A small card: Refrigerator, House, second floor, with the button Go to the second floor.',
        setup: [{ key: 'Shift+F' }, { wait: 500 }, { click: '#finder-row-9' }],
        steps: [
          { say: 'The fridge is upstairs. Click **Go to the second floor**.', point: '[data-finder-go]', done: { see: '.hst-slot.is-full' } },
          { say: 'You are there, and the fridge is open. Click **Done**.', point: '[data-hst-done]', done: { gone: '.hst-slot' } },
        ],
      },
      tip: 'With the skill [Eyeballery](/encyclopedia/skills/eyeballery_1/) the card also has **Look inside**, so you can check what is there without going.',
    },
    {
      id: 'furniture',
      h: 'Furniture and things on shelves',
      p: [
        'When a search matches furniture standing in your rooms, or things you have set down on a shelf or the floor, a line called **In your home** appears under the rest with how many there are. Click it to unfold the list.',
        'Choose one and you are taken to its room, or, if you are already there, it glows and a line tells you which way to look.',
      ],
      demo: {
        q: HOME,
        alt: 'A furnished room with a lamp, shelves, a table and cabinets, and the pack below with the magnifier at its end.',
        steps: [
          { say: 'Click the magnifier.', point: '#pack-search-btn', done: { see: '[data-finder] input' } },
          { say: 'Type **lamp**.', point: '[data-finder] input', act: { type: 'lamp' }, done: { see: '[data-finder-fold]' } },
          { say: 'Click **In your home** to unfold it.', point: '[data-finder-fold]', done: { see: '[data-finder-thing]' } },
          { say: 'Click the Ceiling Lamp, then look up. It glows, and a line says which way it is.', point: '[data-finder-thing]', done: { gone: '[data-finder]' } },
        ],
      },
    },
    {
      id: 'other-searches',
      h: 'Which search to use',
      p: ['This search only knows what is yours. To find something you do not have yet, there are others:'],
      list: [
        '**Where does this come from?** The little **book** on the menu of any item opens its card, and **Where to find it** names the nearest street. [More about the card](/guide/menus-and-items/#the-item-card)',
        '**Where is the nearest rock, tree or piggy?** Open the Map with `M` and click **Find**. [More about Find](/guide/the-map/#find-a-thing)',
        '**Where is the shop for this?** Click your currants at the top of the screen for the vendors near you.',
        '**Is another player selling it?** Click the item in your pack and choose **Find Sellers**. It works when you play online.',
        '**What can I make with it?** Press `N` and type its name in the Make window.',
        '**What is it, and what is it for?** Press `I` for the [Encyclopedia](/encyclopedia/).',
        '**Looking for something on this website?** Press `Ctrl K` (`Cmd K` on a Mac), or the magnifying glass at the top of any page. It finds every page, item, street, quest and part of this Guide by name.',
      ],
      demo: {
        q: 'bagdemo=hero&streetdemo=GCR10NQRPKJ16H6',
        alt: 'The Cherry\'s card, with a green box called Where to find it and the buttons Set as Destination and Show all on the Map.',
        setup: [{ click: '#pack-items [data-tsid="cherry"]' }, { click: '.pack-pop-info' }],
        steps: [
          { say: 'You want more Cherries. The card names the nearest place. Click **Show all on the Map**.', point: '#item-info [data-finder-map]', done: { see: '#map-panel' } },
          { say: 'The streets with a Fruit Tree are marked, nearest first in the list. Press `Esc` to close the Map.', act: { key: 'Escape' }, done: { gone: '#map-panel' } },
        ],
      },
    },
  ],
  more: [
    ['Your pack and bags', '/guide/pack-and-bags/'],
    ['How to find an animal or a resource', '/encyclopedia/how/find-things/'],
  ],
};
