const OPEN = [{ click: '#more-btn' }, { click: '#auctions-btn' }, { wait: 1500 }];
const SORT = '.auc-tools .combo-input[aria-label="Sort"]';
const SAMMICH = '[data-auction="a000000000000001"]';
const PRICE = '[data-auctions-cost]';

export default {
  title: 'Auctions and trades',
  blurb: 'Buy from other players, sell what you do not need, and swap things face to face.',
  lead: 'There are two ways to do business with other players. At an auction, a thing waits for anyone to buy it, even while you are away. In a trade, two players on the same street swap things there and then. The players in these demos are pretend.',
  parts: [
    {
      id: 'look-around',
      h: 'Look around the auctions',
      p: ['Press `O`, or open the Menu and choose **Auctions**. **All auctions** shows what other players are selling. Your own are under **Your auctions**.'],
      shot: {
        online: true,
        file: 'auctions-and-trades-window',
        q: '',
        setup: OPEN,
        crop: '.auc-win',
        narrow: true,
        alt: 'The Auctions window, with a list of things for sale. Each has a picture, a name, a seller, a price and a Buy button.',
        marks: [
          { at: '[data-auctions-q]', h: 'Search', p: 'Type at least 3 letters of a thing or of a seller\'s name.', edge: 'left' },
          { at: '.auc-tools .combo-input[aria-label="Browse by type"]', h: 'Type', p: 'Only food, only tools, and so on.', edge: 'right' },
          { at: SORT, h: 'Order', p: 'Newest first, cheapest first, or ending soonest.', edge: 'right' },
          { at: `${SAMMICH} .auc-info`, h: 'The picture', p: 'Click it to read what the thing is and does.', edge: 'left' },
          { at: `${SAMMICH} [data-auction-seller]`, h: 'The seller', p: 'Click the name to see everything they are selling.', edge: 'top' },
          { at: `${SAMMICH} .auc-price`, h: 'The price', p: 'For the whole stack, with the price of one under it.', edge: 'top' },
          { at: '[data-auction-slip="a000000000000001"]', h: 'A slip', p: 'A few words from the seller, and only the seller\'s words. The picture tells you what the thing really does.', edge: 'right' },
        ],
      },
      list: [
        'Click a thing in your pack and choose **Find auctions** to see who else is selling it. A vendor\'s Buy window can do the same.',
        'Click a player on your street and choose **View Auctions** to see what that player has for sale.',
        'A thing\'s page in the [Encyclopedia](/encyclopedia/items/) says how many are on auction now and the lowest price for one. **See them in the game** opens them here.',
      ],
    },
    {
      id: 'find-a-bargain',
      h: 'Find a bargain',
      p: ['A big stack can look dear and still be cheap for each one. **Lowest price each** sorts that out for you.'],
      demo: {
        online: true,
        alt: 'The Auctions window with its list of orders open: Latest auctions, Lowest price each, Lowest total price and Ending soonest.',
        setup: [...OPEN],
        steps: [
          { say: 'Click **Latest auctions** to see the other orders.', point: SORT, done: { see: '.combo-list [data-value="unit"]' } },
          { say: 'Choose **Lowest price each**.', point: '.combo-list [data-value="unit"]', done: { see: '[data-auctions-list] > [data-class="cherry"]:first-child' } },
          { say: 'Now look for one thing. Click the search box and type **salad**.', point: '[data-auctions-q]', act: [{ click: '[data-auctions-q]' }, { type: 'salad' }], done: { see: '[data-auctions-list] > [data-class="fruit_salad"]:only-child' } },
          { say: 'Click its picture to read about it.', point: '[data-auctions-list] .auc-info', done: { canvas: ['auctionsInfo', 'fruit_salad'] } },
        ],
      },
    },
    {
      id: 'buy',
      h: 'Buy something',
      p: ['Every auction has one price, and the first player to pay it gets the whole stack. There is no bidding. **Buy** takes two clicks, so a slip of the finger costs nothing.'],
      demo: {
        online: true,
        alt: 'The Auctions window. The first row is a stack of four Cheezy Sammiches, with a Buy button.',
        setup: OPEN,
        steps: [
          { say: 'Click **Buy** beside the Cheezy Sammiches.', point: '[data-auction-buy="a000000000000001"]', done: { see: '[data-auction-confirm]' } },
          { say: 'The button now shows the price. Click it again within 5 seconds.', point: '[data-auction-buy="a000000000000001"]', done: { text: ['[data-auctions-status]', 'You bought'] } },
          { say: 'Click **Your auctions**. A green note at the top says when it will arrive.', point: '[data-auctions-tab="mine"]', done: { see: '[data-auctions-deliveries]' } },
        ],
      },
      tip: 'If the button says Buy again, the 5 seconds were up. Nothing was bought. Click it twice more.',
    },
    {
      id: 'the-delivery',
      h: 'Your delivery arrives',
      p: [
        'About ten minutes after you buy, a message says **Special delivery!** and a frog brings your things to you, wherever you are. Talk to it and they go into your pack.',
        'If you were not playing when it came, the delivery is in your mailbox instead. You collect it at any [mailbox](/guide/mail/#take-a-parcel) on a street.',
      ],
      demo: {
        q: 'streetdemo=GLI32G3NUTD100I&streetx=2870&maildemo=auction',
        alt: 'A small frog with a red box, hovering beside the player on a street.',
        setup: [{ wait: 3500 }, { click: '#quest-dialogue-next' }, { wait: 5000 }],
        steps: [
          { say: 'The frog is here with something you bought. Click it, or press `Enter`.', point: [41, 68], act: { key: 'Enter' }, done: { see: '#verb-menu [data-verb="talk_to"]' } },
          { say: 'Click **Talk to**.', point: '#verb-menu [data-verb="talk_to"]', done: { see: '#qi-dialogue [data-qi-choices] button' } },
          { say: 'Click **Thanks!** Sometimes the frog has a story for you first. Keep answering, and your things go into your pack.', point: '#qi-dialogue [data-qi-choices] button', act: [{ click: '#qi-dialogue [data-qi-choices] button' }, { wait: 1500 }, { key: 'Enter' }, { wait: 1500 }, { key: 'Enter' }], done: { canvas: ['mailCourierLast', 'frog:(delivered|yoga|pose|leave|gone)'] } },
        ],
      },
      tip: 'No room in your pack? The frog asks whether you want to make some, or have it sent to your mailbox.',
    },
    {
      id: 'sell',
      h: 'Sell something of yours',
      p: [
        'Click a stack in your pack and choose **Sell at auction**, or open Auctions and its **Sell** tab. The whole stack is chosen to start with. Change the number if you want to keep some.',
        'The window tells you the lowest price others are asking, and works out what the sale will cost you before you post it.',
      ],
      demo: {
        online: true,
        alt: 'The Sell tab. Cherries are chosen from the pack, and under them are the number to sell and a box for the price.',
        setup: [{ click: '#pack-items [data-tsid="cherry"]' }, { click: '[data-feature-pack-verb="auctions_sell"]' }, { wait: 1200 }],
        steps: [
          { say: 'Your 20 Cherries are chosen. The price is for all of them together, so type **60** in the price box.', point: PRICE, act: [{ click: PRICE }, { key: 'Ctrl+a' }, { type: '60' }], done: { text: ['[data-auctions-each]', ': 3\\D'] } },
          { say: 'Scroll down to **Slip for the buyer** and write a few words, such as **Picked today**. You can leave it empty, too.', point: '[data-auctions-slip]', act: [{ key: 'Tab' }, { type: 'Picked today' }], done: { text: ['[data-auctions-slip]', 'picked today|\\w{4}.*\\w{4}'] } },
          { say: 'Click **Post auction**.', point: '[data-auctions-post]', act: [{ key: 'Tab' }, { key: 'Enter' }], done: { see: '[data-auctions-mine] [data-class="cherry"]' } },
        ],
      },
      list: [
        'An auction runs for three days. When it sells, a message tells you, and the currants go straight into your purse.',
        'Something is missing from the Sell tab? Bags and a few other things cannot be sold at auction, and a new thing can take a few minutes to be counted.',
      ],
    },
    {
      id: 'cancel',
      h: 'Change your mind',
      p: ['You can cancel an auction for as long as nobody has bought it. Your things come back by delivery in about ten minutes. The listing fee does not come back.'],
      demo: {
        online: true,
        alt: 'Your auctions, with one auction running: ten Apples for 90 currants.',
        setup: [...OPEN, { click: '[data-auctions-tab="mine"]' }],
        steps: [
          { say: 'Click the three dots beside your Apples.', point: '[data-auctions-mine] [data-auction-more]', done: { see: '[data-auction-cancel]' } },
          { say: 'Click **Cancel auction**.', point: '[data-auction-cancel]', done: { see: '#quest-dialogue-next' } },
          { say: 'It asks first. Click **Yes, cancel it**.', point: '#quest-dialogue-next', done: { see: '[data-auctions-deliveries]' } },
        ],
      },
      tip: 'What you bought, what you sold and what came back unsold are all under **Ended**, lower down on the same tab.',
    },
    {
      id: 'trade',
      h: 'Trade with a player on your street',
      p: [
        'Click the player and choose **Offer to Trade**. A window opens for both of you at once: your side on the left, theirs on the right. Nothing changes hands until you have both said yes.',
        'If either of you changes anything, both of you have to say yes again. So nobody can swap something out at the last moment.',
      ],
      demo: {
        online: true,
        q: 'pretendstate=trade-open',
        alt: 'The trade window. The left side is empty, and the other player has put five Planks on the right. Under them is everything in your pack.',
        setup: [{ wait: 4500 }],
        steps: [
          { say: 'The other player has put in 5 Planks. Click your **Cherries** to offer them. You can also drag things in from your pack.', point: '[data-trade-pack-item="cherry"]', done: { see: '[data-trade-mine] [data-trade-slot][data-class="cherry"]' } },
          { say: 'That is all 20. Click the minus once to keep one back.', point: '[data-trade-minus="0"]', done: { text: ['[data-trade-mine] .trade-n', '^19$'] } },
          { say: 'You can add currants, too. Type **10** in the box and press `Enter`.', point: '[data-trade-currants]', act: [{ click: '[data-trade-currants]' }, { key: 'Ctrl+a' }, { type: '10' }, { key: 'Enter' }], done: { canvas: ['tradeMine', '"currants":10\\b'] } },
          { say: 'Click **Looks good. Make offer...** That is your yes, and it locks your side.', point: '[data-trade-offer]', done: { see: '[data-trade-done]' } },
          { say: 'The other player said yes, too. Click **Ok, done!**', point: '[data-trade-done]', done: { gone: '#trade-window' } },
        ],
      },
      list: [
        'If the other player says yes first, your button reads **Confirm the trade**.',
        '**Edit** unlocks your side again while you wait. The × calls the trade off, and everything goes back where it came from.',
        'Nobody to trade with? Menu, **Make a trade offer** tells everyone on your street that you are looking. They get a message with a **Start negotiation!** button.',
        'In chat, `/trade` and a name starts a trade with someone on your street.',
      ],
    },
    {
      id: 'when-it-will-not-go',
      h: 'When a trade will not go through',
      p: ['It is nearly always one of these.'],
      list: [
        'You are not on the same street any more, or one of you is not online.',
        'One of you is already in another trade.',
        'The thing is greyed out in your list. It belongs to you alone, or it cannot be traded.',
        'A bag still has something in it. Empty it first.',
        'You have six stacks in already, which is all the window holds. Add currants, or do a second trade.',
        'Their offer changed as you clicked. Look at it again, then say yes.',
      ],
      tip: 'If a trade stops halfway, nobody loses anything. What you offered comes back to you.',
    },
  ],
  more: [
    ['Buying and selling at a vendor', '/guide/vendors/'],
    ['Mail', '/guide/mail/'],
    ['Fees, limits and what cannot be sold', '/encyclopedia/how/sell-buy-trade/'],
  ],
};
