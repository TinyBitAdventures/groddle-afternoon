const BAG = '#pack-items [data-pack-bag="b1"]';
const inPack = (cls) => `#pack-items [data-tsid="${cls}"]`;
const inBag = (cls) => `#pack-bag [data-tsid="${cls}"]`;

export default {
  title: 'Your pack and bags',
  blurb: 'What the row at the bottom holds, how bags work, and what happens when it is full.',
  lead: 'The row along the bottom is your pack. It has 16 slots, and a bag takes just one slot however much is in it. So bags are how you carry a lot.',
  parts: [
    {
      id: 'open-a-bag',
      h: 'Open a bag',
      p: [
        'Click a bag and it opens above the row. Click it again, or the × in its corner, to close it. Only one bag is open at a time, so opening another closes the first.',
        'The small bar under a bag shows how full it is. A bag with a grey square behind it is full.',
      ],
      demo: {
        q: 'streetdemo=GCR10NQRPKJ16H6',
        alt: 'The pack along the bottom of the screen. A red toolbox in it is open, showing sixteen tools.',
        setup: [{ click: BAG }],
        steps: [
          { say: 'The Red Toolbox is open. Click the bag beside it to open that one instead.', point: '#pack-items [data-pack-bag="b2"]', done: { see: '#pack-bag[data-pack-bag="b2"]' } },
          { say: 'Rest your pointer on anything to read its name. Then click the × to close the bag.', point: '.pack-bag-close', done: { gone: '#pack-bag' } },
        ],
      },
    },
    {
      id: 'read-the-row',
      h: 'What the little marks mean',
      p: ['Everything in the row tells you something about itself.'],
      shot: {
        file: 'pack-and-bags-row',
        q: 'streetdemo=GCR10NQRPKJ16H6&bagdemo=hero&discoverydemo=batch&discoveryitem=bag_generic&discovery=off',
        setup: [{ wait: 4500 }],
        crop: '#pack-row',
        pad: 20,
        alt: 'The pack row close up: a bag, stacks of food with their counts, tools with coloured bars, the slot count and a magnifier.',
        marks: [
          { at: '#pack-items .pack-bag', h: 'A bag', p: 'The bar under it fills up as the bag does.', edge: 'top' },
          { at: inPack('cherry'), h: 'A stack', p: 'Things of one kind share a slot. The number is how many you have there.', edge: 'top' },
          { at: inPack('hatchet'), h: 'A tool', p: 'The bar is how much use it has left before it needs a repair.', edge: 'top' },
          { at: '#pack-search-btn', h: 'Search', p: 'Finds anything you own. `Shift F` does the same.', edge: 'top' },
        ],
      },
      tip: 'The two numbers beside the magnifier are how many of your 16 slots are used.',
    },
    {
      id: 'move-things',
      h: 'Move things about',
      p: [
        'Drag a stack to another slot, into an open bag, or straight onto a closed bag to drop it inside. If the same kind of thing is already there, the two stacks join up. Over a closed bag, a tag says which bag it is, or that nothing more fits.',
        'No dragging needed, though: click the stack and choose **Put in** or **Take out of** from its menu. On a phone, hold a finger still on a stack until it lifts, then slide it.',
      ],
      demo: {
        q: 'streetdemo=GCR10NQRPKJ16H6&bagdemo=1',
        alt: 'An empty bag open above the pack, with a full row of food and seeds under it.',
        setup: [{ click: BAG }],
        steps: [
          { say: 'Drag the Orange up into the open bag.', point: inPack('orange'), act: { drag: [inPack('orange'), '#pack-bag .pack-slot[data-pack-index="2"]'] }, done: { see: inBag('orange') } },
          { say: 'Now drag the Lemon onto the bag itself. That works when a bag is closed, too.', point: inPack('lemon'), act: { drag: [inPack('lemon'), BAG] }, done: { see: inBag('lemon') } },
          { say: 'To take something out without dragging, click it.', point: inBag('orange'), done: { see: '[data-feature-pack-verb="bags_take:b1"]' } },
          { say: 'Click **Take out of Generic Bag**.', point: '[data-feature-pack-verb="bags_take:b1"]', done: { see: inPack('orange') } },
        ],
      },
      list: [
        'A stack always moves whole. To part with only some of it, use a menu choice that asks how many, such as **Drop**.',
        'A bag cannot go inside another bag.',
        '**Bag packing** in Settings decides what happens to gaps. **Pack tightly** closes them up, and dropping something in the middle moves the rest along. **Fixed slots** leaves everything where you put it, and dropping one thing on another swaps the two.',
      ],
    },
    {
      id: 'name-a-bag',
      h: 'Give a bag a name',
      p: ['Every bag has its own menu. Open the bag and click the three dots, or right-click the bag in the row. **Rename** is there, and the name shows on the bag, in its menu and when you search.'],
      demo: {
        q: 'streetdemo=GCR10NQRPKJ16H6&bagdemo=full',
        alt: 'A full bag open above the pack, with its menu beside it: Rename, Create link for chat, Keep this bag and Drop.',
        setup: [{ click: BAG }, { click: '[data-pack-tray-button="options"]' }],
        steps: [
          { say: 'This is the bag\'s menu. Click **Rename**.', point: '[data-feature-pack-verb="bags_rename"]', done: { see: '.name-prompt input' } },
          { say: 'Type a name for it, such as Snacks, and press **OK**.', point: '.name-prompt .prompt-ok', act: [{ type: 'Snacks' }, { click: '.name-prompt .prompt-ok' }], done: { gone: '.name-prompt' } },
          { say: 'The new name is at the top of the open bag. Click the × when you have seen it.', point: '.pack-bag-close', done: { gone: '#pack-bag' } },
        ],
      },
      tip: 'Leave the box empty to give a bag its old name back.',
    },
    {
      id: 'sort-a-bag',
      h: 'Tell a bag what to collect',
      p: [
        'With the upgrade card [Internal Sortitude](/encyclopedia/imagination/pack_internal_sortitude/), a Generic Bag or a Bigger Bag gets a **Sort** choice in its menu. Pick a kind, such as Food or Herbs, and new things of that kind go to that bag first.',
        'A small picture on the bag then shows what it is sorted for. Two more cards add **Magic sort**, which moves what you already have into the right bags, and **Stack up**, which joins half-full stacks.',
      ],
      demo: {
        q: 'streetdemo=GCR10NQRPKJ16H6&bagdemo=full&imgdemo=1&imgcard=pack_internal_sortitude&imgautoplay=card',
        alt: 'The Sort list of a bag, with a small picture beside each kind: Keys, Cards, Alchemy, Mining, Herbs, Crops, Drinks, Food and more.',
        setup: [{ wait: 3500 }, { key: 'Enter' }, { wait: 900 }, { key: 'Esc' }, { wait: 700 }, { click: BAG }, { click: '[data-pack-tray-button="options"]' }, { click: '[data-feature-pack-sub="bags_sort"]' }],
        steps: [
          { say: 'The bag is open at its **Sort** list. Click **Crops, etc.**', point: '[data-feature-pack-verb="bags_sort:sort_crops"]', done: { text: ['#pack-bag', 'Crops'] } },
          { say: 'The bag took the name of its sort. Click its three dots to change your mind.', point: '[data-pack-tray-button="options"]', done: { see: '[data-feature-pack-sub="bags_sort"]' } },
          { say: 'Click **Sort**. The first choice, **All**, turns sorting off again.', point: '[data-feature-pack-sub="bags_sort"]', done: { see: '[data-feature-pack-verb="bags_sort:sort_all"]' } },
        ],
      },
    },
    {
      id: 'special-bags',
      h: 'Toolboxes and other special bags',
      p: ['Some bags hold only one kind of thing, and turn down everything else. They have no **Sort** in their menu, because they are sorted already.'],
      list: [
        'A [Red Toolbox](/encyclopedia/items/bag_toolbox_red/) and its cousins hold tools, and only tools. Your tools go in by themselves once you have the Internal Sortitude card.',
        'A [Spice Rack](/encyclopedia/items/bag_spicerack/) holds spices, an [Alchemistry Kit](/encyclopedia/items/bag_alchemistry_kit/) holds compounds, and a [Cubimal Case](/encyclopedia/items/bag_cubimal_case/) holds Cubimals. New ones go in by themselves while there is room.',
        'An [Elemental Pouch](/encyclopedia/items/bag_elemental_pouch/) holds Elements. They live nowhere else, so you need the pouch before you can carry any.',
      ],
    },
    {
      id: 'where-did-it-go',
      h: 'Where did it go?',
      p: ['When the row has no room, what you pick up goes into a bag with a free slot. You will not see it land if the bag is closed, so the bag lights up for a few seconds, and the message at the top of the screen says which one.'],
      demo: {
        q: 'streetdemo=GCR10NQRPKJ16H6&bagdemo=1',
        alt: 'Some plums on the ground, and a small menu over them with one choice, Pick up.',
        setup: [{ key: 'e' }, { click: '[aria-label^="Plum"]' }],
        steps: [
          { say: 'There are Plums on the ground, and no free slot in the row. Click **Pick up**.', point: '#verb-menu [data-verb="pickup"]', done: { see: '#verb-menu .count-pop-go' } },
          { say: 'Take them all, and watch the bag at the start of the row.', point: '#verb-menu .count-pop-go', done: { see: '.pack-bag-arrived' } },
          { say: 'Click the bag. There are the Plums.', point: BAG, done: { see: inBag('plum') } },
        ],
      },
    },
    {
      id: 'when-it-is-full',
      h: 'When everything is full',
      p: [
        'You cannot pick things up off the ground with no room at all: the menu says **Your inventory is full!** But something you were given or have made is never lost. Your **magic rock** holds on to it, and sits at the end of the row with a number on it.',
        'Make room, by eating, selling or putting something away, and the rock hands things back by itself.',
      ],
      demo: {
        q: 'streetdemo=GCR10NQRPKJ16H6&bagdemo=full&discoverydemo=batch&discoveryitem=plank&discovery=off',
        notices: true,
        alt: 'A full pack, 16 of 16. At its end is a small grey rock, and a message says a Plank went to your magic rock.',
        setup: [{ wait: 3500 }],
        steps: [
          { say: 'Everything is full, and the magic rock has a Plank of yours. Click the rock to read what it holds.', point: '.pack-rock', done: { any: true } },
          { say: 'Make room. Click the Sammich.', point: inPack('sammich'), done: { see: '#pack-popover [data-pack-use]' } },
          { say: 'Click **Eat**, and look for the Plank in the row.', point: '#pack-popover [data-pack-use]', done: { see: inPack('plank') } },
        ],
      },
    },
  ],
  more: [
    ['Menus, eating, dropping and tools', '/guide/menus-and-items/'],
    ['Find anything you own', '/guide/find-anything/'],
    ['The Bigger Bag in the Encyclopedia', '/encyclopedia/items/bag_bigger/'],
  ],
};
