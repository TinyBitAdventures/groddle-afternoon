export default {
  title: 'Storage and machines',
  blurb: 'Cabinets, display boxes that can sell, trophy cases, machines and the Crafty Bot.',
  lead: 'Your pack is small and your home is not. Put things in cabinets, show them off in display boxes, and find any of it again with one search.',
  parts: [
    {
      id: 'cabinets',
      h: 'Put things in a cabinet, and take them out',
      p: [
        'Click a cabinet to open it. Your pack stays on the screen, so you can drag things from the pack onto a slot, and from a slot back onto your pack.',
        'Rather not drag? Click a stack in the cabinet to take some out. For the other way, open a cabinet, then click something in your pack: its menu has a line for putting it in.',
      ],
      demo: {
        q: 'homedemo=interior&homefloordemo=built&finderdemo=look&homex=400',
        setup: [{ wait: 800 }, { key: 'Enter' }, { wait: 500 }, { click: '#verb-menu [data-verb="cabinet_open"]' }],
        alt: 'A cabinet window with stacks of cherries, planks and apples on its shelves, over a room.',
        steps: [
          { say: 'The cabinet is open. Click the cherries.', point: '[data-hst-slot="0"]', done: { see: '[data-hst-take]' } },
          { say: 'Click **Just One** to take a single cherry, or type a number and click **Take out**.', point: '[data-hst-one]', done: { gone: '[data-hst-take]' } },
          { say: 'Click **Done**.', point: '[data-hst-done]', done: { gone: '[data-hst="cabinet"]' } },
        ],
      },
      list: [
        'A cabinet has to be empty before you can pick it up. It can go to another floor full: in Decorate, click it and choose **Send upstairs** or **Send downstairs**, or pick the floor by name. Turn off **Go with it** to stay where you are.',
        'A **Refrigerator** opens the same way and takes only food and drinks.',
        'Making things? **Use for making** in the cabinet\'s window lets **Make** use what is inside. It starts off, so nothing you put away is used until you say so.',
        'Only you, and players you gave a key, can open your cabinets.',
      ],
    },
    {
      id: 'display-boxes',
      h: 'Show things off, or sell them',
      p: [
        'A Storage Display Box holds one kind of thing and shows it on the front. Click it for its menu: **Deposit** adds more, **Remove** takes some out, and **Set selling price** puts it up for sale to visitors. You can also drag a stack from your pack onto the box, and it asks how many to put in.',
        'With two or more boxes in a room showing things you carry, **Put away** in a box\'s menu puts each kind into its own box in one go. Untick anything you want to keep with you.',
        '**Keep back** in the price window is for things you want to keep. That many stay in the box, and only the rest are for sale. When something sells, the currants wait in the box until you choose **Collect currants**.',
        'You can also write a **Slip for the buyer** in the price window: a few words, up to 140 letters, shown to buyers as your own. It goes when the box sells out or you stop selling.',
      ],
      demo: {
        q: 'homedemo=interior&homefloordemo=built&finderdemo=look&homex=700',
        setup: [{ wait: 800 }, { key: 'Enter' }],
        alt: 'A display box with a cherry on the front, standing on the floor of a room, with its menu open.',
        steps: [
          { say: 'The box with the cherry is clicked, and this is its menu. Choose **Set selling price**.', point: '[data-verb="sdb_set_price"]', done: { see: '[data-hst-price]' } },
          { say: 'Type 5, the price of one cherry.', point: '[data-hst-price]', act: [{ click: '[data-hst-price]' }, { key: 'Ctrl+A' }, { type: '5' }], done: { text: ['[data-hst-price]', '^5$'] } },
          { say: 'Click **Set price**. The box shows its price from now on.', point: '[data-hst-setprice]', done: { gone: '[data-hst-price]' } },
        ],
      },
      tip: 'To stop, click the box again and choose **Stop selling**. A price of 0 stops it too.',
    },
    {
      id: 'find-it-again',
      h: 'Find where you put it',
      p: [
        'Press `Shift F`, or click the magnifying glass at the end of your pack, and type part of a name. The search looks in your pack and bags, and in every cabinet, box and refrigerator in your homes. Before you type, it lists all of them, with how full each one is.',
      ],
      demo: {
        q: 'homedemo=interior&homefloordemo=built&finderdemo=look',
        setup: [{ key: 'Shift+F' }],
        alt: 'The search window over a room, with a box to type in.',
        steps: [
          { say: 'Type **cherry**.', point: '[data-finder] input', act: { type: 'cherry' }, done: { text: ['[data-finder-row]', 'Cherry'] } },
          { say: 'It lists every place that has some, and how many. Click the **Refrigerator** upstairs.', point: '[data-finder-hit="3"]', done: { see: '[data-finder-way]' } },
        ],
      },
      keys: [
        ['Up / Down', 'Another item'],
        ['Left / Right', 'Another place that has it'],
        ['Tab', 'Only look on you, only in the house, or everywhere'],
        ['Enter', 'Show me'],
      ],
    },
    {
      id: 'trophy-cases',
      h: 'Trophy cases',
      p: [
        'Trophies you earn wait in your furniture storage. A trophy case puts them on show. Click the case and choose **Open**: the trophies on top are what everyone sees, and **Private Trophy Storage** inside holds the rest.',
        'Click a trophy inside to put it on show, and click one on top to put it away. While decorating you can also drag a trophy from the tray and drop it right on the case.',
      ],
      tip: 'Take every trophy out before you pick the case up.',
    },
    {
      id: 'machines',
      h: 'Machines on your floor',
      p: [
        'A machine you own can stand on your home street, in your house, its back yard or your Tower, and in a treehouse, tower apartment or extra Quarter house of yours. An Alakol estate or a Bottletree apartment has no place for one. Click it in your pack and choose **Place**, and it goes down where you stand. Then click it to use it.',
        'Each machine needs some space around it. If it says to stand further from the others, take a few steps and try again. **Pick up** puts it back in your pack, fuel and all.',
      ],
      demo: {
        q: 'homedemo=interior&homex=560&homemachinedemo=fuelmaker',
        setup: [{ wait: 800 }, { click: '[data-pack-bag="b2"]' }],
        alt: 'An open bag above the pack in a room at home, with two machines among the things in it.',
        steps: [
          { say: 'Click the Fuelmaker in your bag.', point: '#pack-bag [data-tsid="fuelmaker"]', done: { text: ['#pack-popover', 'Place'] } },
          { say: 'Choose **Place**.', point: '#pack-popover [data-feature-pack-verb="machine_place"]', done: { canvas: ['hmMachines', 'fuelmaker'] } },
          { say: 'You are standing at it. Press `Enter` to see what it can make.', act: { key: 'Enter' }, done: { any: true } },
        ],
      },
    },
    {
      id: 'crafty-bot',
      h: 'Give the Crafty Bot a job',
      p: [
        'The Crafty Bot makes things while you do something else. Choose **Craft** on it to open its window. Pick a tool, then a recipe, then how many. It fetches what it needs from your house and your pack.',
        'Its window shows the jobs in a row, with the one it is working on first. The bottom shows its crystals, how many items the queue can hold, and its fuel.',
      ],
      demo: {
        q: 'homedemo=interior&craftybotdemo=bot&craftybotpanel=jobs',
        setup: [{ wait: 1500 }],
        alt: 'The Craftybot window: no jobs yet, a Start Crafting button, and its fuel along the bottom.',
        steps: [
          { say: 'Click **Start Crafting**.', point: '[data-cb-add]', done: { see: '[data-cb-tool]' } },
          { say: 'Pick a tool: the Fruit Changing Machine.', point: '[data-cb-tool="fruit_changing_machine"]', done: { see: '[data-cb-recipe]' } },
          { say: 'Pick what to make: an Apple.', point: '[data-cb-recipe="apple"]', done: { see: '[data-cb-queue]' } },
          { say: 'The list shows each step it will take. Click **Add to Queue**.', point: '[data-cb-queue]', done: { gone: '[data-cb-queue]' } },
        ],
      },
      tip: 'A finished job waits for you. Press **Collect** in this window to get what it made.',
    },
  ],
  more: [
    ['How do I use the Crafty Bot?', '/encyclopedia/how/use-the-crafty-bot/'],
    ['How do I sell, buy and trade?', '/encyclopedia/how/sell-buy-trade/'],
    ['How do I furnish and decorate my home?', '/encyclopedia/how/furnish-and-decorate/'],
  ],
};
