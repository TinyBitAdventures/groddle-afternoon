export default {
  title: 'Homes and doors',
  blurb: 'Get home from anywhere, look around a home before you buy it, and choose who may come in.',
  lead: 'You can have a house on your own street, an apartment, a treehouse, a lot in a quarter and a Tower. One small window lists the places you own and takes you to each of them.',
  parts: [
    {
      id: 'the-home-window',
      h: 'The Home window',
      p: [
        'Press `X` and then `H`. With only a house, that takes you straight home. Once you own another place, it opens a list of your places, with a picture of each. Click one to go there, or press its number.',
        'To open the window without going anywhere, press `X` and then `Shift H`. When you are at home it also has buttons to go in or out, to open your mailbox, and **Back to Ur**, which takes you back to the street you came from.',
      ],
      demo: {
        q: 'homedemo=home&homeapt=1',
        setup: [{ wait: 1500 }, { click: '#award-screen [data-award-ok]' }, { wait: 900 }, { key: 'x' }, { wait: 500 }, { key: 'h' }],
        alt: 'The Home window, listing a house and an apartment, each with a picture.',
        steps: [
          { say: 'You are home, so the house is marked. Click **Abode slots** to see how many homes you may own.', point: '#home-panel summary', done: { see: '[data-abode-slots][open] [data-abode-kind="lot"]' } },
          { say: 'Now go to your apartment. Click it, or press `2`.', point: '#home-panel button[data-home-place="apartment"]', done: { gone: '#home-panel' } },
        ],
      },
      list: [
        'You can own one lot, one apartment and one treehouse. **Abode slots** shows the two deeds that make room for more, and what each still needs.',
        'With two apartments or two treehouses, each has its own row, with **Teleport** and **Sell**.',
      ],
    },
    {
      id: 'look-inside',
      h: 'Look inside before you buy',
      p: [
        'Every home for sale has a **For Sale** sign. Click its door and choose **Look inside** to walk round a model of it first. The model opens in a new tab, and nothing you do there is saved, so try the wallpapers and floors on it.',
        'Close the tab when you are done. You are still standing at the door in the first one.',
      ],
      demo: {
        q: 'showroom=apartment&look=GDOBRNDMU2V2Q34&lot=240&timedemo=day&season=none',
        alt: 'Inside a model apartment, with a bar at the top that names the home it is a model of.',
        steps: [
          { say: 'This is a model. Walk about with the arrow keys, then click **Decorate**.', point: '#homes-decorate-btn', done: { see: '#homes-bar' } },
          { say: 'Try anything you like: none of it is kept. Press `Esc` to stop.', point: '#homes-bar .hb-close', done: { gone: '#homes-bar' } },
        ],
      },
    },
    {
      id: 'who-can-come-in',
      h: 'Choose who can come in',
      p: [
        'When you play online, each of your homes has its own door setting. Click your own door and choose **Who can come in**, or set it in the Home window, on the row of that home. It changes at once.',
      ],
      list: [
        '**Open**: anyone you have not blocked can walk in, even while you are away.',
        '**Knock**: players with a key come straight in. Others knock, and you choose. This is how every door starts.',
        '**Locked**: only players with a key.',
      ],
      tip: 'This is about the inside only. Your home street is open to visitors, and so is everything you grow on it. What you grow in the back yard is private.',
    },
    {
      id: 'doors-and-floors',
      h: 'Go upstairs',
      p: [
        'A house can have three floors. A Door with stairs and an arrow on it leads to the next one: click it and you go straight up. A matching Door upstairs brings you back down.',
        'To give a Door another look, open **Decorate**, click the Door and choose **Upgrade** (or **Change style**, once it has another). A right-click on the Door, or a long press on some phones, has it too.',
      ],
      demo: {
        q: 'homedemo=interior&homefloordemo=built',
        alt: 'A room with a wooden door in the middle of the back wall. The door has stairs and an arrow pointing up on it.',
        steps: [
          { say: 'Click the Door with the stairs on it.', point: [48, 48], done: { canvas: ['homeFloor', '^1$'] } },
        ],
      },
    },
    {
      id: 'the-elevator',
      h: 'Ride the elevator in your Tower',
      p: [
        'The elevator stands at the left end of every floor of a Tower. Click it, or stand by it and press `Enter`, for the list of floors. The buttons marked **Go** take you there.',
        'You can name the floor you are on, too: type a name at the bottom and press **Rename floor**.',
      ],
      demo: {
        q: 'homedemo=home&towerdemo=inside&towerfloors=4&homex=100',
        setup: [{ wait: 1800 }, { key: 'Enter' }],
        alt: 'The Elevator window, with a row for each floor of a Tower and a Go button on each.',
        steps: [
          { say: 'Click **Go** beside Floor 2.', point: '[data-ht-stop="2"] [data-ht-act="go"]', done: { canvas: ['towerMark', '^2$'] } },
        ],
      },
    },
    {
      id: 'lights',
      h: 'Lights, and a switch for all of them',
      p: [
        'Click a lamp and choose **Turn On** or **Turn Off**. **Brightness** in the same menu has five steps, and can turn off every light in the room, or every light except this one.',
        'A **Light Switch** is in your furniture tray, free, as many as you like. Hang it on the wall in Decorate, choose **Wire lights** on it and click the lamps it should work. After that, one click on the switch does them all.',
      ],
      demo: {
        q: 'homedemo=decorate&homelampdemo=1&switchdemo=1',
        setup: [{ click: '#homes-bar .hb-close' }, { wait: 800 }],
        alt: 'A room lit by several lamps, with a light switch on the wall at the left.',
        steps: [
          { say: 'Click the light switch on the wall, at the left.', point: [14, 34], done: { any: true } },
          { say: 'Now click the red lamp with the fringe.', point: [59.5, 39], done: { see: '#verb-menu [data-verb="home_light"]' } },
          { say: 'Choose **Brightness**.', point: '#verb-menu [data-verb="home_light"]', done: { see: '#home-piece-menu' } },
        ],
      },
    },
  ],
  more: [
    ['How do I get a home?', '/encyclopedia/how/get-a-home/'],
    ['How do I get a treehouse?', '/encyclopedia/how/get-a-treehouse/'],
    ['How do I add a floor to my house?', '/encyclopedia/how/house-floors/'],
    ['What homes cost', '/encyclopedia/how/home-costs/'],
  ],
};
