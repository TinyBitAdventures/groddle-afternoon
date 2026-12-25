export default {
  title: 'The Currants Ledger',
  blurb: 'In testing: where your currants went, and where they came from.',
  lead: 'Had more currants yesterday? The Currants Ledger writes down every one you spend or earn and keeps the last 14 days. Only you can see it. It is for testers for now, and may change.',
  parts: [
    {
      id: 'turn-it-on',
      h: 'Turn it on',
      lab: true,
      p: [
        'Go to the [Testers’ Lab](/guide/testers-lab/), press **Features** at the top, and switch **Currants Ledger** on. Then press your currants on the top bar, anywhere in the game. The vendors near you come first, as always, and **Where your currants went** is under them. On a phone, press the currants in the Menu.',
        'The game has been keeping the ledger for you all along, so there is something to read the first time you open it.',
      ],
      demo: {
        q: 'qa=testerlab&labtier=1',
        settle: 3500,
        setup: [{ wait: 1500 }, { click: '[data-tlab-features]' }],
        alt: 'The Lab features window with the switch for the Currants Ledger.',
        steps: [
          { say: 'Switch **Currants Ledger** on.', point: '[data-tlab-flag="currants-ledger"]', done: { see: '[data-tlab-flag="currants-ledger"][aria-checked="true"]' } },
          { say: 'Click **Done**.', point: '[data-tlab-features-done]', done: { gone: '[data-tlab-features-done]' } },
          { say: 'Press your currants on the top bar.', point: '#currants-stat', done: { see: '[data-vf-ledger]' } },
          { say: 'Click **Where your currants went**.', point: '[data-vf-ledger]', done: { see: '#currants-ledger' } },
        ],
      },
    },
    {
      id: 'read-it',
      h: 'Read a week at a glance',
      lab: true,
      p: ['The line at the top does the sum for you. The bars under it are your days, and the list says what the currants were for.'],
      shot: {
        file: 'currants-ledger-week',
        narrow: true,
        alt: 'The Currants window with a week of days as bars and a list of what was spent, vendors at the top.',
        marks: [
          { h: 'How far back', p: 'Today, 3 days, 7 days or 14 days.', x: 93, y: 14.6 },
          { h: 'The sum', p: 'What you spent, what you earned, and whether you are up or down.', x: 93, y: 22.9 },
          { h: 'Your days', p: 'Orange is spent and green is earned. Press a day to see only that day, and press it again for all of them.', x: 93, y: 33 },
          { h: 'Spent, Earned, In order', p: 'Spent and Earned are sorted into kinds, the biggest first. In order is every line, newest at the top.', x: 62, y: 46.7 },
          { h: 'Find', p: 'Type an item, a street or a kind, such as girder.', x: 93, y: 46.7 },
          { h: 'A kind', p: 'Press it to open it and see each thing, where it was and when.', x: 93, y: 55.2 },
          { h: 'Find a vendor', p: 'Back to the list of shops near you.', x: 95, y: 94.4 },
        ],
      },
    },
    {
      id: 'try-it',
      h: 'Spend something and look',
      lab: true,
      p: ['Every line shows up the moment it happens.'],
      demo: {
        q: 'ledger=1&streetdemo=GLI2V0UN7RD1T2J&streetx=2740&streety=870',
        alt: 'A Groceries Vendor’s window, with shelves of food to buy.',
        setup: [{ key: 'v' }, { wait: 700 }],
        steps: [
          { say: 'Click something on the shelf.', point: '#vendor-list .vendor-tile:nth-child(2)', done: { see: '#vendor-detail' } },
          { say: 'Click **Buy**.', point: '#vendor-detail [data-v-go]', done: { gone: '#vendor-detail' } },
          { say: 'Press `Esc` to leave the shop.', act: { key: 'Escape' }, done: { gone: '#vendor-panel' } },
          { say: 'Now press your currants on the top bar.', point: '#currants-stat', done: { see: '[data-vf-ledger]' } },
          { say: 'Click **Where your currants went**.', point: '[data-vf-ledger]', done: { see: '#currants-ledger' } },
          { say: 'There it is, under **Vendors**. Click it to see what you bought, and where.', point: '#currants-ledger .cled-kind > button', done: { see: '#currants-ledger .cled-kind li' } },
        ],
      },
    },
    {
      id: 'good-to-know',
      h: 'Good to know',
      lab: true,
      p: ['A few lines need explaining:'],
      list: [
        '**Quoins** are one line a day, however many you jumped for.',
        '**While you were away** is what changed when you were not playing, such as an auction that sold.',
        '**Everything else** is anything the game has no name for yet. The ledger still counts it, so it always adds up to what you have.',
        'Switch it off in the Testers’ Lab and only the list of vendors is left. The game still keeps your last 14 days, in case you want it back.',
      ],
    },
  ],
  more: [
    ['The Testers’ Lab', '/guide/testers-lab/'],
    ['Selling, buying and trading', '/encyclopedia/how/sell-buy-trade/'],
  ],
};
