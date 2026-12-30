export default {
  title: 'Camera Mode',
  blurb: 'Look round the street without walking, and take a snap of what you see.',
  lead: 'Press one key and the view comes loose from your character, so you can look ahead, look up, or frame a picture. Anybody can look. To take snaps you need the Snapshottery upgrade.',
  parts: [
    {
      id: 'look-around',
      h: 'Look around',
      p: ['Press `C` to start and `C` again, or `Esc`, to stop. Your character stands still while the arrow keys move the view. It reaches a little way in every direction, and the whole street once you know the [Eyeballery](/encyclopedia/skills/eyeballery_1/) skill.'],
      demo: {
        q: 'cameraskill=1&streetdemo=GIF72A3F7J33VAI',
        alt: 'Camera Mode on a street: white corners round the view and a dark label at the top that says Camera Mode.',
        setup: [{ key: 'c' }],
        steps: [
          { say: 'You are in Camera Mode. Hold the `Left` arrow key to look along the street.', act: { hold: 'ArrowLeft', ms: 900 }, done: { canvas: ['cameraLookX', '^-?[1-9]\\d\\d'] } },
          { say: 'Press `-` a few times to step back and fit more in.', act: [{ key: '-' }, { key: '-' }, { key: '-' }], done: { canvas: ['worldZoom', '^0'] } },
          { say: 'Press `C` to go back to your character.', act: { key: 'c' }, done: { canvas: ['cameraMode', '^0$'] } },
        ],
      },
      keys: [
        ['C', 'Start or stop Camera Mode'],
        ['Left / Right / Up / Down', 'Move the view. `W` `A` `S` `D` work too.'],
        ['-', 'Zoom out, to fit more in'],
        ['=', 'Zoom in'],
        ['0', 'Back to the usual zoom'],
        ['Enter', 'Take a snap'],
        ['Shift Enter', 'At home: snap the whole place'],
      ],
    },
    {
      id: 'take-a-snap',
      h: 'Take a snap',
      p: [
        'Get the **Snapshottery** upgrade first: it is one of the cards you buy with imagination ([Snapshottery in the Encyclopedia](/encyclopedia/imagination/snapshotting/)). Then frame your picture between the white corners and press `Enter`.',
        'The picture leaves the screen out: no buttons, no pack, and no names over vendors or garden beds. Other players’ names and what they are saying do stay in.',
      ],
      demo: {
        q: 'snapcard=1&streetdemo=GUV2SSTOU8A30RS',
        alt: 'A snap just taken, on a white card with buttons to crop it and keep it.',
        setup: [{ key: 'c' }, { wait: 700 }, { key: 'Enter' }, { wait: 1800 }],
        steps: [
          { say: 'Snap taken. Click **Crop** to trim it.', point: '[data-snap-crop]', done: { see: '.snap-chip[data-snap-crop-shape="square"]' } },
          { say: 'Pick **Square**. You can also drag the box and its corners.', point: '.snap-chip[data-snap-crop-shape="square"]', done: { see: '.snap-chip[data-snap-crop-shape="square"][aria-checked="true"]' } },
          { say: 'Click **Done** to see it cropped.', point: '[data-snap-crop-done]', done: { gone: '.snap-chip[data-snap-crop-shape="square"]' } },
        ],
      },
      tip: 'Filter packs, more cards from the same shop, add a row of filters under the picture.',
    },
    {
      id: 'whole-place',
      h: 'Snap your whole home at once',
      p: ['Your house is too big for one view. In your own home, Camera Mode has an extra button that draws all of it as one picture: every floor of a house or a Tower, a whole treehouse or apartment, or your whole home street if you are standing outside.'],
      demo: {
        q: 'snapcard=1&homedemo=decorate',
        alt: 'Camera Mode inside a house, with the button Snap the whole house near the bottom.',
        setup: [{ key: 'Esc' }, { wait: 900 }, { key: 'c' }],
        steps: [
          { say: 'Click **Snap the whole house**, or press `Shift Enter`.', point: '[data-camera-whole]', done: { see: '.snap-polaroid' } },
          { say: 'There it is, from wall to wall. Click **Close**.', point: '[data-snap-close]', done: { gone: '.snap-polaroid' } },
        ],
      },
    },
    {
      id: 'on-a-phone',
      h: 'On a phone',
      p: ['Open the Menu and tap **Camera Mode**. Drag the street with one finger to look, and pinch with two to zoom.'],
      demo: {
        phone: true,
        q: 'snapcard=1&streetdemo=GUV2SSTOU8A30RS',
        alt: 'Camera Mode on a phone, with a round Snap button and a Done button.',
        setup: [{ click: '#more-btn' }, { wait: 500 }, { click: '#menu-camera-btn' }],
        steps: [
          { say: 'Tap the round **Snap** button.', point: '[data-camera-snap]', done: { see: '.snap-polaroid' } },
          { say: 'Tap **Close**.', point: '[data-snap-close]', done: { gone: '.snap-polaroid' } },
          { say: 'Tap **Done** to go back to playing.', point: '[data-camera-done]', done: { canvas: ['cameraMode', '^0$'] } },
        ],
      },
    },
    {
      id: 'where-snaps-go',
      h: 'Where your snaps go',
      p: [
        'Playing solo, a snap is saved to your own computer or phone with **Download**.',
        'Playing online, write a caption if you like and click **Save snap**. It goes in your album: open the Menu and choose **Snaps**. Click a snap there to see it large.',
      ],
      list: [
        'A new snap is **private**: only you can see it.',
        '**Make public** puts it on your profile, on the website’s [Snaps page](/snaps/) for signed in players, and on other players’ Cameras. **Make private** takes it back.',
        '**Download all my snaps**, on your own Snaps page on the website, puts every snap you have in one file.',
        '**Hide location**, on the card before you save, shows “Somewhere in Ur” instead of the street.',
        '**Edit** opens the Darkroom, to change the caption, the crop or the filter later, or make the snap public.',
        '**Send to…** gives it to a buddy in a private message. Only a public snap can be sent, so a private one asks you first.',
        'The **Buddies** tab at the top of the Snaps window shows the snaps your buddies made public. You can look at one large, or send its owner a private message about it.',
      ],
    },
  ],
  more: [
    ['Eyeballery in the Encyclopedia', '/encyclopedia/skills/eyeballery_1/'],
    ['Snapshottery in the Encyclopedia', '/encyclopedia/imagination/snapshotting/'],
    ['The Camera, an item', '/encyclopedia/items/camera/'],
  ],
};
