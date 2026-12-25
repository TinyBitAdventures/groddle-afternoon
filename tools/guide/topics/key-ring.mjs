export default {
  title: 'The Key Ring',
  blurb: 'In testing: one place for keys, papers and tickets, off your pack.',
  lead: 'Door keys and tickets take up a slot each. The Key Ring hangs them all in one place beside your pack, so those slots are free again. It is for testers for now, and may change.',
  parts: [
    {
      id: 'turn-it-on',
      h: 'Turn it on',
      lab: true,
      p: ['Go to the [Testers’ Lab](/guide/testers-lab/), press **Features** at the top, and switch **Key Ring** on. From then on it works everywhere. A little ring appears at the end of your pack.'],
      demo: {
        q: 'qa=testerlab&labtier=1',
        settle: 3500,
        setup: [{ wait: 1500 }, { click: '[data-tlab-features]' }],
        alt: 'The Lab features window with the switch for the Key Ring.',
        steps: [
          { say: 'Switch **Key Ring** on.', point: '[data-tlab-flag="key-ring"]', done: { see: '[data-tlab-flag="key-ring"][aria-checked="true"]' } },
          { say: 'Click **Done**.', point: '[data-tlab-features-done]', done: { gone: '[data-tlab-features-done]' } },
          { say: 'There is the ring, at the end of your pack. Click it, or press `Shift K`.', point: '#key-ring-btn', done: { see: '.kring' } },
        ],
      },
    },
    {
      id: 'door-keys',
      h: 'Door keys',
      lab: true,
      p: ['Every door key there is has its place on the rail. The ones hanging there are in colour, with how many. The rest are pale.'],
      demo: {
        q: 'keyring=1&doordemo=GTJ10K7P3812R8F&doorindex=0&doorkey=4',
        settle: 4000,
        setup: [{ wait: 1500 }, { key: 'Shift+K' }],
        alt: 'The Key Ring window: twelve keys on two rails, and beside them the doors that the chosen key opens.',
        steps: [
          { say: 'Click any key to see which doors it opens.', point: '[data-kr="key:door_key_1"]', done: { see: '[data-kr="key:door_key_1"][aria-pressed="true"]' } },
          { say: 'Now the **Teal-Red Hexagon**.', point: '[data-kr="key:door_key_4"]', done: { see: '[data-kr="key:door_key_4"][aria-pressed="true"]' } },
          { say: 'This one is still in your pack. Click **Put on the ring**.', point: '[data-kr="on:door_key_4"]', done: { see: '[data-kr="out:door_key_4"]' } },
          { say: 'It hangs in colour now. **Take one out** puts it back in your pack, to give away for one.', point: '[data-kr="out:door_key_4"]', done: { see: '[data-kr="on:door_key_4"]' } },
        ],
      },
      tip: 'Click a door under **Opens the way to** and the Map opens to show you where it is.',
    },
    {
      id: 'papers-and-tickets',
      h: 'Papers and tickets',
      lab: true,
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
      lab: true,
      p: ['Online there is one more tab, **House keys**. On the left are your homes: choose who may come in to each, press **Give a key** to let a buddy in any time, and press the × beside a name to take that key back. On the right are the keys friends have given you, with **Visit** to go to their house.'],
    },
    {
      id: 'put-it-away',
      h: 'Not for you?',
      lab: true,
      p: [
        'The switch at the bottom of the window, **New keys and tickets go on the ring, not in your pack**, is the gentle way: turn it off and new things go in your pack, and what hangs there stays.',
        'To be rid of the ring, go back to the Testers’ Lab and switch **Key Ring** off. Every key and ticket goes back in your pack. Nothing is lost.',
      ],
    },
  ],
  more: [
    ['The Testers’ Lab', '/guide/testers-lab/'],
    ['Your pack and bags', '/guide/pack-and-bags/'],
  ],
};
