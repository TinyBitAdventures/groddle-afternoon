const AT = 'streetdemo=GLI2V0UN7RD1T2J&streetx=2990&streety=870';

export default {
  title: 'Buying and selling at a vendor',
  blurb: 'Buy a thing, sell a stack, and find the nearest vendor that has what you need.',
  lead: 'Vendors stand on streets all over the world, and each kind sells its own goods. Most of them buy from you as well.',
  parts: [
    {
      id: 'buy',
      h: 'Buy something',
      p: ['Stand by a vendor and press `V`, or click the vendor and choose to buy or sell. The window opens on **Buy**, with a price under each thing.'],
      demo: {
        q: AT,
        alt: 'The street, with a Groceries Vendor beside the player.',
        steps: [
          { say: 'You are next to a Groceries Vendor. Press V.', act: { key: 'v' }, done: { see: '#vendor-panel' } },
          { say: 'Click the honey on the shelf.', point: '[data-vendor-item="honey"]', done: { see: '#vendor-detail' } },
          { say: 'Click + for one more. The button says what they cost together.', point: '#vendor-detail [data-vq="+"]', done: { text: ['#vendor-detail .qty-row', '2 for'] } },
          { say: 'Click Buy.', point: '#vendor-detail [data-v-go]', done: { gone: '#vendor-detail' } },
        ],
      },
      keys: [['V', 'Open or close the vendor beside you'], ['Enter', 'Buy or sell the count you see'], ['J', 'Just one'], ['Esc', 'Back to the shelf, then close']],
      tip: 'You can also type the number you want instead of clicking +. Max means as many as you can pay for and carry.',
    },
    {
      id: 'quick-buy',
      h: 'Buy one, or all you can',
      p: ['Right-click a thing on the shelf (press and hold on a phone) for a short menu: **Buy…**, **Buy 1** and **Buy max**. Rest on a row to see the price. The Sell shelf has the same menu.'],
      demo: {
        q: AT,
        setup: [{ key: 'v' }],
        alt: 'The Groceries Vendor\'s shelf, with the things it sells and their prices.',
        steps: [
          { say: 'Right-click the honey.', point: '[data-vendor-item="honey"]', act: [{ click: '[data-vendor-item="honey"]' }, { wait: 400 }, { key: 'Escape' }, { wait: 300 }, { key: 'Shift+F10' }], done: { see: '#vendor-ctx-menu' } },
          { say: 'Click Buy 1. That is all it takes.', point: '#vendor-ctx-menu [data-vendor-row="one"]', done: { gone: '#vendor-ctx-menu' } },
        ],
      },
    },
    {
      id: 'sell',
      h: 'Sell something',
      p: ['The **Sell** tab lists what this vendor would take from your pack, bags and all, with the price for one. The vendors that buy all take the same things.'],
      demo: {
        q: AT,
        setup: [{ key: 'v' }],
        alt: 'The Groceries Vendor\'s window, with its Buy and Sell tabs.',
        steps: [
          { say: 'Click the Sell tab.', point: '#vendor-panel [data-tab="sell"]', done: { see: '#vendor-sell-drop' } },
          { say: 'Click the first brown bag in your pack to open it.', point: '#pack-items .pack-slot:nth-child(2)', done: { see: '#pack-bag .pack-slot[data-tsid="cherry"]' } },
          { say: 'Drag the cherries from the bag onto the dashed box.', point: '#pack-bag .pack-slot[data-tsid="cherry"]', act: { drag: ['#pack-bag .pack-slot[data-tsid="cherry"]', '#vendor-sell-drop'] }, done: { see: '#vendor-detail' } },
          { say: 'Click Max to sell the whole stack.', point: '#vendor-detail [data-vq="max"]', done: { text: ['#vendor-detail .qty-row', '20 for'] } },
          { say: 'Click Sell. The currants go into your purse at the bottom of the window.', point: '#vendor-detail [data-v-go]', done: { gone: '#vendor-detail' } },
        ],
      },
      tip: 'You don\'t have to drag. Clicking a thing on the Sell shelf does the same.',
    },
    {
      id: 'what-they-will-not-take',
      h: 'When a vendor says no',
      list: ['Something in your pack that is missing from the Sell shelf is something vendors do not buy.', 'A bag has to be empty first.', 'Tools sell one at a time, and a worn one is worth less.', 'If you try to buy more than you can carry, the window says how many fit.', 'A few kinds of vendor only sell and never buy.'],
      p: ['It is nearly always one of these.'],
    },
    {
      id: 'find-a-vendor',
      h: 'Find the vendor you need',
      p: ['Click your currants in the top bar for a list of every kind of vendor, the nearest first.'],
      demo: {
        q: AT,
        setup: [{ click: '#hud-stats .currants' }],
        alt: 'The list of vendors near you, open under the currants in the top bar.',
        steps: [
          { say: 'This list opens when you click your currants. Click Hardware Vendor.', point: '#vendor-finder-pop [data-store="hardware"]', done: { canvas: ['vendorFinder', 'hardware@'] } },
          { say: 'The card at the side shows the way there.', done: { any: true } },
        ],
      },
    },
    {
      id: 'who-sells-it',
      h: 'Find out who sells a thing',
      p: ['A thing\'s Info window says which vendors sell it, and their names are links. One way to open it: pick a thing at a vendor and click **Info** under its name.'],
      demo: {
        q: 'streetdemo=GLI32N0F1UD114O&streetx=1250&streety=930&iteminfo=test_tube',
        setup: [{ wait: 1500 }],
        alt: 'The Info window of a Test Tube, which says which vendors sell it.',
        steps: [
          { say: 'Click Alchemical Goods Vendor. The nearest one becomes your destination.', point: '.item-info-vendor[data-gi="vendor:alchemical"]', done: { canvas: ['vendorFinder', 'alchemical@'] } },
          { say: 'Click OK! and look at the card at the side. It shows the way.', point: '.item-info-ok', done: { gone: '.item-info' } },
        ],
      },
    },
    {
      id: 'shops-of-other-players',
      h: 'Shops other players run',
      p: ['Online, players sell things too, from display boxes in their homes and outside group halls. The box shows what is inside. The club in this demo is made up.',
        'To see who sells a thing, click one in your pack and choose **Find Sellers**. It lists the players who sell one from a display box in their Tower, with the price, and can take you there.'],
      demo: {
        q: 'halldemo=built&hallrole=visitor&hallopen=1&streetx=4260&streety=920',
        alt: 'A row of four wooden boxes on the grass, each showing the thing it sells.',
        steps: [
          { say: 'Click the box with cherries in it.', point: [39.8, 73], done: { see: '#verb-menu [data-verb="hall_buy"]' } },
          { say: 'The menu says what one costs. Click Buy.', point: '#verb-menu [data-verb="hall_buy"]', done: { see: '.hst-store [data-hst-buy]' } },
          { say: 'It works like a vendor: pick how many, then click the Buy button.', point: '.hst-store [data-hst-buy]', done: { any: true } },
        ],
      },
    },
  ],
  more: [['Selling, buying and trading', '/encyclopedia/how/sell-buy-trade/'], ['Every vendor', '/encyclopedia/stores/']],
};
