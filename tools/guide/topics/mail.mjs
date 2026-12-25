const OPEN = [{ click: '#mail-btn' }, { wait: 700 }];
const AT_MAILBOX = 'streetdemo=GLI32G3NUTD100I&streetx=5200';
const LETTER = (n) => `#mail-list [data-mail-id="pm-b00000000000000${n}"]`;
const FORM = '#mail-compose-form';
const ATTACH = `${FORM} [data-mail-pick="attachment"]`;
const SEND = `${FORM} button[type="submit"]`;

export default {
  title: 'Mail',
  blurb: 'Read your letters, collect a parcel, and send a friend a letter with something in it.',
  lead: 'A letter can carry more than words: a stack of things from your pack, some currants, or both. It reaches a player wherever they are, and waits if they are not online. The players in these demos are pretend.',
  parts: [
    {
      id: 'open-your-mail',
      h: 'Open your mail',
      p: ['Click the envelope at the top of the screen. It works wherever you are. Every mailbox you pass on a street opens the same mail: yours.'],
      shot: {
        online: true,
        file: 'mail-window',
        q: '',
        setup: [...OPEN, { click: LETTER(1) }],
        crop: '#mail-panel .mail-card',
        alt: 'The mail window. A list of letters is on the left, and one open letter with twelve Cherries in it is on the right.',
        marks: [
          { at: `${LETTER(2)} .mail-row-dot`, h: 'A dot', p: 'You have not read this one yet.', edge: 'left' },
          { at: '[data-mail-folder="archived"]', h: 'Archived', p: 'Letters you have put away to keep.', edge: 'top' },
          { at: '[data-mail-folder="sent"]', h: 'Sent', p: 'What you wrote, with what you put in it.', edge: 'top' },
          { at: '#mail-compose-btn', h: 'Write mail', p: 'Starts a new letter.', edge: 'top' },
          { at: '#mail-reader .mail-attachment', h: 'Something for you', p: 'This letter has things in it. You collect them at a mailbox.', edge: 'left' },
          { at: '#mail-reader [data-mail-reply]', h: 'Reply', p: 'Answers the letter that is open.', edge: 'bottom' },
        ],
      },
    },
    {
      id: 'reply',
      h: 'Read a letter and answer it',
      p: ['Your answer goes back with the other player\'s words above it, so they know what you are talking about. A letter with only words arrives at once.'],
      demo: {
        online: true,
        alt: 'The mail window with five letters in the list, and none of them open.',
        setup: OPEN,
        steps: [
          { say: 'Click the letter from Nettie Thimble, a pretend player.', point: LETTER(3), done: { see: '#mail-reader [data-mail-reply]' } },
          { say: 'Click **Reply**.', point: '#mail-reader [data-mail-reply]', done: { see: `${FORM} textarea` } },
          { say: 'Type a few words. Then click **Send mail**, at the bottom. Scroll down if you cannot see it.', point: `${FORM} textarea`, act: [{ click: `${FORM} textarea` }, { type: 'You are welcome!' }, { key: 'Tab' }, { key: 'Tab' }, { key: 'Tab' }, { key: 'Tab' }, { key: 'Enter' }], done: { see: '[data-mail-folder="sent"].active' } },
          { say: 'Your letter is under **Sent**. Click **Inbox** and wait a few seconds for the answer.', point: '[data-mail-folder="inbox"]', done: { text: ['#mail-list', 'Got your letter'] } },
        ],
      },
    },
    {
      id: 'take-a-parcel',
      h: 'Collect a parcel',
      p: [
        'You can read a letter anywhere, but the things and currants inside it are handed over at a mailbox. Any mailbox will do: the one on your home street, or one you find on a street.',
        'Away from a mailbox the **Receive** button is pale, and a small brown box on the envelope at the top reminds you that something is waiting.',
      ],
      demo: {
        online: true,
        q: AT_MAILBOX,
        alt: 'A street with a grey mailbox on a post beside the player.',
        setup: [{ wait: 2500 }],
        steps: [
          { say: 'Click the mailbox beside you.', point: [56, 72], done: { see: '#mail-panel .mail-card' } },
          { say: 'Click the letter from Tansy Pibble, a pretend player.', point: LETTER(1), done: { see: '#mail-reader [data-mail-receive]' } },
          { say: 'You are at a mailbox, so the button works. Click **Receive**.', point: '#mail-reader [data-mail-receive]', act: [{ wait: 900 }, { click: '#mail-reader [data-mail-receive]' }], done: { text: ['#mail-reader .mail-attachment', 'Collected'] } },
        ],
      },
      list: [
        'If your pack has no room, the letter keeps everything until you come back.',
        'You can also collect a parcel on the website. Your letters are on the [Mail page](/chat/mail/), and **Receive** works there wherever your character is.',
      ],
    },
    {
      id: 'send-something',
      h: 'Send something',
      p: ['One letter can carry one stack of things, some currants, or both. It costs the same however far away the other player is.'],
      demo: {
        online: true,
        alt: 'A new letter. The names of five buddies are listed under To.',
        setup: [...OPEN, { click: '#mail-compose-btn' }],
        steps: [
          { say: 'Your buddies are listed under **To**. Choose one. You can also type any player\'s name.', point: `${FORM} .combo-list li`, done: { text: [`${FORM} input[name="recipient"]`, '\\w'] } },
          { say: 'Under **Attach one stack**, choose your Cherries.', point: ATTACH, act: [{ click: ATTACH }, { wait: 400 }, { click: '.combo-list [data-value="cherry"]' }], done: { text: [ATTACH, 'Cherry'] } },
          { say: '**Qty** starts at 1. Make it **5**.', point: `${FORM} [name="quantity"]`, act: [{ click: `${FORM} [name="quantity"]` }, { key: 'Ctrl+a' }, { type: '5' }], done: { text: [`${FORM} [name="quantity"]`, '^5$'] } },
          { say: 'The postage is shown under that. Click **Send mail**. Scroll down if you cannot see it.', point: SEND, act: [{ key: 'Tab' }, { key: 'Tab' }, { key: 'Enter' }], done: { see: '[data-mail-folder="sent"].active' } },
        ],
      },
      list: [
        'Postage goes up with the worth of what you send. The number you see includes any currants you put in.',
        'Things and currants take about seven minutes to arrive.',
        'Something missing from the list? A few things cannot be sent by mail. A bag has to be empty.',
        'If a parcel cannot be delivered, it comes back to you with everything still in it.',
      ],
    },
    {
      id: 'tidy-up',
      h: 'Keep a letter, or throw it away',
      p: ['**Archive** puts a letter away without losing it. **Delete** is for good, and it does not ask twice.'],
      demo: {
        online: true,
        alt: 'A letter open in the mail window, with Reply, Archive and Delete under it.',
        setup: [...OPEN, { click: LETTER(2) }],
        steps: [
          { say: 'Click **Archive** under this letter.', point: '#mail-reader [data-mail-archive]', done: { gone: LETTER(2) } },
          { say: 'It has left your Inbox. Click **Archived** to see where it went.', point: '[data-mail-folder="archived"]', done: { see: LETTER(2) } },
          { say: 'Click the letter. **Move to inbox** would bring it back.', point: LETTER(2), done: { see: '#mail-reader [data-mail-delete]' } },
          { say: 'Click **Delete**.', point: '#mail-reader [data-mail-delete]', done: { gone: LETTER(2) } },
        ],
      },
      tip: 'A letter with something still in it cannot be deleted. Collect that first.',
    },
    {
      id: 'when-mail-comes',
      h: 'How you know there is mail',
      p: ['A message appears at the top of the screen, with a sound. If a player sent you a parcel, it says so.'],
      shot: {
        online: true,
        file: 'mail-notices',
        q: 'pretendstate=mail-now',
        setup: [{ wait: 3600 }],
        settle: 300,
        notices: true,
        alt: 'The street, with a message at the top saying a parcel has come and can be collected at any mailbox.',
        marks: [
          { at: '#mail-btn', h: 'The envelope', p: 'The red number counts letters you have not read. The brown box means something is waiting for you at a mailbox.', edge: 'bottom' },
          { at: '.notify-notices > *', h: 'The message', p: 'It goes away by itself. The letter stays in your mail.', edge: 'left' },
          { at: '[data-social-rail-tab="activity"]', h: 'Activity', p: 'If you missed the message, it is written down here.', edge: 'left' },
        ],
      },
      list: ['If you have a [Butler](/encyclopedia/items/bag_butler/), it can send you an IM that says **You have mail.** You can also open your mail from its menu.'],
    },
    {
      id: 'letter-or-im',
      h: 'A letter or an IM?',
      p: ['Both are private, between you and one other player.'],
      list: [
        'An [IM](/guide/chat/#one-to-one) is for talking back and forth. It is free, and it carries words only.',
        'A letter can carry things and currants. It costs a little postage, and each one stands by itself until you archive or delete it.',
        'Is the player standing beside you? Click them and choose **Give**, and there is no postage at all.',
      ],
    },
  ],
  more: [
    ['Auctions and trades', '/guide/auctions-and-trades/'],
    ['Chat', '/guide/chat/'],
    ['What postage costs', '/encyclopedia/how/sell-buy-trade/'],
  ],
};
