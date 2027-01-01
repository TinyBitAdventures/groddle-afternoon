export default {
  title: 'Your yard and street',
  blurb: 'Plant gardens and rocks, make room, change the view, and rebuild your house from the outside.',
  lead: 'Outside your house there are two pieces of land to fill. Your home street is in front, where visitors can come. Your back yard is through the open end of the house, and what grows there is private.',
  parts: [
    {
      id: 'cultivate',
      h: 'Plant something with Cultivate',
      p: [
        'Out on your street or in your yard, click **Cultivate** at the top, or press `Shift C`. The tray shows everything you can add, with its price in iMG under it.',
        'Choose something and it goes where you go: walk to a clear spot, or point with the mouse. The outlines along the ground are what is there already. When yours turns red, it does not fit there.',
      ],
      demo: {
        q: 'homedemo=interior&homex=-400',
        setup: [{ click: '#homes-cultivate-btn' }],
        park: [30, 62],
        alt: 'A back yard in Cultivation Mode, with a tray of things to plant and their prices along the bottom.',
        steps: [
          { say: 'Click **Patch** in the tray.', point: '[data-cultivate="proto_patch"]', done: { see: '#homes-place' } },
          { say: 'It fits here, so **Place** is lit. Click it.', point: '#homes-place', done: { canvas: ['homeBackCultivations', 'patch'] } },
          { say: 'Click × at the top when you are done. Everything is saved.', point: '#homes-bar .hb-close', done: { gone: '#homes-bar' } },
        ],
      },
      list: [
        'Each thing costs a little more than the last, so start with the ones you will use most.',
        'A grey tile needs a higher level. Its price is swapped for the level it asks for.',
        'To move a planted thing later, learn Nudgery I in the Skills window. Then click it and choose **Nudge**.',
        'The tag over each thing says how much of its life is left, and turns red at 20% or less. Something worn out? Click it and choose **Restore**.',
      ],
    },
    {
      id: 'expand',
      h: 'Make more room',
      p: [
        'The right end of the tray makes the land longer. A street grows to the **Left** or the **Right**, and a yard grows away from the house. The price is on the button, and the line under it says how many times it can still grow.',
      ],
      demo: {
        q: 'homedemo=cultivate',
        alt: 'A home street in Cultivation Mode, with the buttons Left and Right under Expand your street.',
        steps: [
          { say: 'Click **Right** to make the street longer.', point: '[data-home-expand="right"]', done: { any: true } },
        ],
      },
    },
    {
      id: 'change-style',
      h: 'Change the view',
      p: [
        '**Change Style** swaps the hills, trees and sky behind your home. On your street it changes the street, and in your yard it changes the yard. Your house and everything you planted stay as they are.',
        'Click a picture to see it behind the window. It costs iMG only when you press **Change** and say yes, and a style you have paid for is yours to go back to for free.',
        'Want to see more before you choose? **See the whole street** shows it from end to end in one picture.',
      ],
      demo: {
        q: 'homedemo=home',
        setup: [{ click: '#homes-style-btn' }, { wait: 700 }],
        alt: 'The window Change your street style, with small pictures of streets to choose from.',
        steps: [
          { say: 'Click any other picture, and look behind the window.', point: '#homes-styles .hs-tile:nth-child(4)', done: { text: ['#homes-styles .hs-sel', 'Shown behind this window'] } },
          { say: 'Click **Cancel** to keep the street you have.', point: '#homes-style-cancel', done: { gone: '#homes-styles' } },
        ],
      },
    },
    {
      id: 'your-house',
      h: 'Change the house itself',
      p: [
        'Click your house and choose **Customize**, or click the Magic Rock on your street and choose **Change house**. Pick a style, then step through its parts one at a time: roof, door, windows and more. The house on the street changes as you click.',
        'Every house and every part is free. **Save changes** keeps the house, and **Cancel** puts it back as it was. Closing the window or pressing `Esc` keeps your changes too.',
      ],
      demo: {
        q: 'homedemo=home&housepanel=customize',
        setup: [{ wait: 1500 }],
        alt: 'The window Customize your house at the side of the street, with pictures of house styles and rows of parts.',
        steps: [
          { say: 'Click the right arrow beside **Roof** for the next roof.', point: '#house-picker [data-hp-step="roof:1"]', done: { see: '#house-picker [data-hp-save]:not([disabled])' } },
          { say: 'Click **Randomize** a few times and see what comes up.', point: '#house-picker [data-hp-random]', done: { any: true } },
          { say: 'Click **Save changes**.', point: '#house-picker [data-hp-save]', done: { gone: '#house-picker' } },
        ],
      },
    },
    {
      id: 'mailbox-and-rock',
      h: 'Move the mailbox and the Magic Rock',
      p: [
        'If your door feels crowded, move what stands in front of it. In Cultivate, the bar at the top has **Move Mailbox**, **Move Magic Rock** and **Move Mail Dispatcher**. You can also press on any of them and drag. It is free.',
      ],
      demo: {
        q: 'homedemo=home',
        alt: 'The mailbox on a home street is picked, with the buttons Move and Back to its usual spot.',
        setup: [{ click: '#homes-cultivate-btn' }, { wait: 500 }, { click: '[data-home-fixture="mailbox"]' }],
        steps: [
          { say: 'The mailbox is picked. Click **Move**.', point: '[data-home-action="mailbox-move"]', done: { canvas: ['homePlacing', 'mailbox'] } },
          { say: 'Point at the grass between the house and the Magic Rock, and click.', point: [80, 66], done: { canvas: ['homeMailboxSpot', '^-?\\d+:(?!usual)'] } },
        ],
      },
      list: [
        '**Back to its usual spot** puts it back where it started.',
        '**Put away** takes the Mail Dispatcher off your street altogether. The same bar puts it out again.',
      ],
    },
    {
      id: 'water-all',
      h: 'Water a whole garden at once',
      p: [
        'Clicking a plot does the next thing it needs: clear, plant, water or pick. A growing plot that is still wet opens its menu instead, where you can top it up, use Guano or check on it. For the whole bed, click the front edge of the bed, below the plots, or the bed’s name when it shows, and choose **Water all**. It waters every dry plot with one Watering Can.',
        'On a phone, a round **Water all** button comes up beside Act when you stand by a bed with dry plots. The number on it is how many are dry.',
      ],
      demo: {
        q: 'homedemo=cultivate&gardenstates=1',
        setup: [{ click: '#homes-bar .hb-close' }, { wait: 600 }],
        alt: 'A garden bed on a home street with plots at different stages, some of them dry.',
        steps: [
          { say: 'Click the front edge of the garden bed.', point: [56, 63], done: { see: '#verb-menu [data-verb="water_all"]' } },
          { say: 'Choose **Water all**.', point: '#verb-menu [data-verb="water_all"]', done: { gone: '#verb-menu' } },
        ],
      },
    },
  ],
  more: [
    ['How to get visitors to your home street', '/encyclopedia/how/get-visitors/'],
    ['How do I furnish and decorate my home?', '/encyclopedia/how/furnish-and-decorate/'],
    ['The Nudgery skill', '/encyclopedia/skills/nudgery_1/'],
  ],
};
