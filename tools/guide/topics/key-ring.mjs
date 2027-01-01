export default {
  title: 'The Key Ring',
  blurb: 'One place for your door keys, house keys, papers and tickets, off your pack.',
  lead: 'Door keys and tickets take up a slot each. The Key Ring hangs them all in one place beside your pack, so those slots are free again.',
  parts: [
    {
      id: 'open-it',
      h: 'Open it',
      p: ['Look for the little ring in your pack bar, beside the magnifier, or press `Shift K` anywhere. Door keys and tickets hang on it automatically and take no pack slots.'],
    },
    {
      id: 'door-keys',
      h: 'Door keys',
      p: ['Every door key there is has its own slot in the key cabinet. The ones you have hang there in colour, with how many. The rest are dark outlines.'],
      demo: {
        q: 'keyring=1&doordemo=GTJ10K7P3812R8F&doorindex=0&doorkey=4',
        settle: 4000,
        setup: [{ wait: 1500 }, { key: 'Shift+K' }],
        alt: 'The Key Ring window: a wooden cabinet with a slot for each of the twelve keys, and beside it the doors that the chosen key opens.',
        steps: [
          { say: 'Click any key to see which doors it opens.', point: '[data-kr="key:door_key_1"]', done: { see: '[data-kr="key:door_key_1"][aria-pressed="true"]' } },
          { say: 'Now the **Teal-Red Hexagon**.', point: '[data-kr="key:door_key_4"]', done: { see: '[data-kr="key:door_key_4"][aria-pressed="true"]' } },
          { say: 'This one is still in your pack. Click **Put on the ring**.', point: '[data-kr="on:door_key_4"]', done: { see: '[data-kr="out:door_key_4"]' } },
          { say: 'It hangs in colour now. **Take one out** puts it back in your pack, to give away for one.', point: '[data-kr="out:door_key_4"]', done: { see: '[data-kr="on:door_key_4"]' } },
        ],
      },
      list: [
        '**Give one** hands a key to somebody beside you, when you play online.',
        '**Drop one** leaves a key at your feet. It asks first, because anybody on the street can pick it up.',
        'Both work with a full pack. **Take one out** needs room in your pack. For a ticket, press **More** to give or drop one.',
      ],
      tip: 'Click a door under **Opens the way to** and the Map opens to show you where it is.',
    },
    {
      id: 'papers-and-tickets',
      h: 'Papers and tickets',
      p: ['**Papers** shows which of your papers are in order: once a paper counts, it is there for good, whatever is in your pack. **Tickets** holds tickets for drinks, races and shows, with a button to use each one.'],
      demo: {
        q: 'keyring=1',
        setup: [{ key: 'Shift+K' }, { wait: 600 }, { click: '#key-ring-tab-tickets' }],
        alt: 'The Tickets tab of the Key Ring, with four tickets and buttons to use each one.',
        steps: [
          { say: 'This player had some tickets already. Click **Put on the ring** beside the first one.', point: '[data-kr="on:paradise_ticket_cloud_rings"]', done: { see: '[data-kr="out:paradise_ticket_cloud_rings"]' } },
          { say: 'Now click **Papers**.', point: '#key-ring-tab-papers', done: { see: '.kring-papers' } },
          { say: 'Pale papers are ones you do not have yet. Each says what it is for. Close the window with the ×, or `Esc`.', point: '.kring-x', done: { gone: '.kring' } },
        ],
      },
    },
    {
      id: 'house-keys',
      h: 'House keys, when you play online',
      p: ['Online there is one more tab, **House keys**. On the left are your homes: choose who may come in to each, press **Give a key** to let a buddy in any time, and press the × beside a name to take that key back. On the right are the keys friends have given you, with **Visit** to go to their house.', 'The pencil beside a home gives it a name of your own, such as Snail Room. You see it here, in Your places, in Find and on the Map. Your friends still see the address.'],
    },
    {
      id: 'put-it-away',
      h: 'Keep new things in your pack instead',
      p: [
        'If you prefer to manage keys and tickets in your pack yourself, turn off **New keys and tickets go on the ring, not in your pack** at the bottom of the window. New items go into your pack, and you can still move any item onto or off the ring by hand.',
      ],
    },
  ],
  more: [
    ['Your pack and bags', '/guide/pack-and-bags/'],
    ['Homes and doors', '/guide/homes-and-doors/'],
  ],
};
