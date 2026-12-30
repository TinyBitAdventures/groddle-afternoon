const MAP = [{ key: 'm' }, { wait: 900 }];

export default {
  title: 'The Map',
  blurb: 'Open it, read it, move around it, and find any street or thing on it.',
  lead: 'The Map shows every street in the world, where you are, and where the vendors, shrines and subway stations stand. Press `M` anywhere to open it, or click the Map button at the top of the screen.',
  parts: [
    {
      id: 'the-window',
      h: 'What is in the window',
      p: ['`M` or `G` opens the Map and closes it again. `Esc` closes it too, and so does the X. It always opens on the region you are in.'],
      shot: {
        file: 'the-map-window',
        q: '',
        setup: MAP,
        crop: '#map-panel .map-card',
        alt: 'The Map window open on the region of Groddle Forest, with numbered spots on its buttons.',
        marks: [
          { at: '.map-recenter', h: 'Go to my location', p: 'Back to the region you are standing in, after you have looked somewhere else.' },
          { at: '[data-map-view="world"]', h: 'World', p: 'The whole world at once. Click a region there to open its map.' },
          { at: '[data-map-view="subway"]', h: 'Subway', p: 'The subway lines and their twelve stations.' },
          { at: '.rf-head-btn', h: 'Find', p: 'Looks for a thing: a kind of rock, tree, animal, shrine or vendor.', edge: 'left' },
          { at: '.map-hub-picker .combo', h: 'Search a region or street', p: 'Type a name to jump to it, or open the list with the arrow.', edge: 'right' },
          { at: '.map-extras > summary', h: 'Shortcuts', p: 'Your home, your teleport points, projects on this street and special places.', edge: 'left' },
          { at: '.map-route-card .map-route-swatch', h: 'Your route', p: 'Where you are headed, with the buttons for setting a destination.' },
          { at: '.map-places > summary', h: 'Places', p: 'This region\'s special spots, and how many of them you have found.', edge: 'left' },
          { at: '[data-zoom="in"]', h: 'Zoom', p: 'Closer, further out, and the whole region again.', edge: 'left' },
        ],
      },
      keys: [['M', 'Open or close the Map (`G` does the same)'], ['Esc', 'Close it']],
    },
    {
      id: 'lines-and-signs',
      h: 'What the lines and little signs mean',
      p: ['Every line is a street. Rest the pointer on a little sign and it tells you what it is: the kind of vendor, or whose shrine.'],
      shot: {
        file: 'the-map-lines',
        q: '',
        setup: [...MAP, { click: '[data-zoom="in"]' }, { wait: 700 }],
        crop: '#map-canvas',
        pad: 0,
        alt: 'The region map a little closer, with numbered spots on its lines and signs.',
        marks: [
          { at: '.map-you', h: 'The red star', p: 'You. It moves along the street as you do, and your street is yellow.' },
          { at: '.map-street.unvisited[data-label="Northwest Passage"]', h: 'A dotted line', p: 'A street you have not been to yet. It turns solid once you have.' },
          { at: '.map-street.building[data-label="Middle Arbor"]', h: 'A blue line with a sign', p: 'Still being built. It opens once its street project is done.' },
          { at: '.map-icon[data-kind="store"][data-tsid$="CR13KDF9MK1QJK"]', h: 'The coin sign', p: 'A vendor stands on this street.' },
          { at: '.map-icon[data-kind="shrine"][data-tsid$="CR13KDF9MK1QJK"]', h: 'The little shrine', p: 'A Giant\'s shrine stands on this street.' },
          { at: '.map-icon[data-kind="subway"]', h: 'The round red and blue sign', p: 'A subway station.' },
        ],
      },
      list: ['The big round **GO** buttons at the edges open the map of the region next door. You can look at any region without going there.', 'The **dinosaur** button at the top, beside World and Subway, opens the map of the Dino doors: six doors in six regions that all lead to the same place. Each one there names the street outside it.'],
    },
    {
      id: 'zoom-and-move',
      h: 'Zoom in and move around',
      p: ['Turn the mouse wheel to zoom where the pointer is, or use the buttons in the corner. Then hold the mouse button and drag to move the map along.'],
      demo: {
        setup: [...MAP, { click: '[data-zoom="in"]' }, { wait: 600 }, { click: '[data-zoom="in"]' }],
        alt: 'The Map zoomed in close, with the zoom buttons in its corner.',
        steps: [
          { say: 'This is the Map zoomed in. Hold the mouse button on it and drag it along.', point: '#map-canvas', act: { drag: [[60, 60], [40, 50]] }, done: { any: true } },
          { say: 'Click the button with four corners to see the whole region again.', point: '[data-zoom="fit"]', done: { gone: '#map-canvas[data-zoomed]' } },
          { say: 'Click + to zoom in again.', point: '[data-zoom="in"]', done: { see: '#map-canvas[data-zoomed]' } },
        ],
      },
      keys: [['=', 'Zoom in, while the Map is open'], ['-', 'Zoom out'], ['0', 'The whole region']],
    },
    {
      id: 'other-regions',
      h: 'Look at another region, or find a street by name',
      p: ['**World** at the top shows every region at once. You can look at any of them from where you stand. The search box knows every region and every street, so a few letters are enough.'],
      demo: {
        setup: [...MAP, { click: '[data-map-view="world"]' }],
        alt: 'The World map, with all its islands, and a star on the region you are in.',
        steps: [
          { say: 'This is the World map. Click a region to open its map.', point: '.world-region[data-hub="58"]', done: { gone: '.world-region' } },
          { say: 'Now click the search box and type tii.', point: '.map-hub-picker .combo-input', act: [{ click: '.map-hub-picker .combo-input' }, { type: 'tii' }], done: { text: ['.combo-list .combo-name', 'Tii Street'] } },
          { say: 'Pick Tii Street from the list. The Map opens on it.', point: '.combo-list .combo-option', done: { text: ['#map-hub-title', 'Groddle Forest'] } },
        ],
      },
    },
    {
      id: 'find-a-thing',
      h: 'Find a rock, a tree, an animal or a vendor',
      p: [
        '**Find** at the top of the Map answers "where is the nearest one?". It lists the streets that have what you want, nearest first, and marks them on the map.',
        'It shows where things stand in the world. To look for something you already own, search your pack or your home instead.',
      ],
      demo: {
        setup: [...MAP, { click: '.rf-head-btn' }],
        alt: 'The Map with Find open: a search box and a list of rocks, trees and more.',
        steps: [
          { say: 'Type spark in the box.', point: '.rf-search-input', act: [{ click: '.rf-search-input' }, { type: 'spark' }], done: { text: ['.rf-drop-head', 'things to find'] } },
          { say: 'Pick Sparkly Rock.', point: '.rf-drop-row', done: { see: '.rf-list .rf-row' } },
          { say: 'The nearest streets are listed, and marked on the map. Click one.', point: '.rf-list .rf-row', done: { see: '.rf-row.is-picked .rf-row-actions' } },
          { say: 'Now you can set it as your destination, or read about it. Click Exit Find when you are done.', point: '.rf-x', done: { gone: '.rf-search-input' } },
        ],
      },
    },
    {
      id: 'shortcuts-and-places',
      h: 'Shortcuts and Places',
      p: [
        'Two folded lines sit above the map. Click one to open it, and click anywhere else on the Map to fold it away.',
        '**Places** is a list for explorers. A spot you have not found shows only a hint, and its name appears once you have been there.',
      ],
      demo: {
        setup: [...MAP, { click: '.map-extras > summary' }],
        alt: 'The Map with its Shortcuts open.',
        steps: [
          { say: 'Shortcuts is open. Click it again to fold it away.', point: '.map-extras > summary', done: { gone: '.map-extras[open]' } },
          { say: 'Now click Places.', point: '.map-places > summary', done: { see: '.map-places[open]' } },
          { say: 'Click a hint to see its street on the map.', point: '.map-places-row', done: { any: true } },
        ],
      },
    },
    {
      id: 'the-street-map',
      h: 'The street map in the corner',
      p: [
        'The small picture at the top right is the street you are on. The dot is you, and the little posts are signposts to other streets. Rest the pointer on one to read where it leads.',
        'It is also the easiest way to walk: click a spot on it and you go there by yourself. Any movement key stops you.',
      ],
      demo: {
        alt: 'A street, with the small street map at the top right.',
        steps: [
          { say: 'Click near the right end of the street map and watch yourself walk.', point: '#street-minimap .smm-card', act: { at: [89, 10] }, done: { canvas: ['streetMapWalk', '.'] } },
          { say: 'Rest the pointer on the street map and click the small button on its corner to hide it.', point: '#street-minimap .smm-card', act: [{ hover: '#street-minimap .smm-card' }, { click: '#street-minimap .smm-hide' }], done: { see: '.smm-show' } },
          { say: 'Click the button it left behind to bring it back.', point: '.smm-show', done: { gone: '.smm-show' } },
        ],
      },
      list: [
        'On a tall street the map shows only a slice. Click the little tab under it, or rest the pointer on it for two seconds, and it unrolls.',
        'Online, other players are dots too. Click a dot to walk to that player, or right-click it for their menu.',
      ],
      keys: [['Shift M', 'Hide or show the street map']],
    },
  ],
  more: [
    ['How do I get around?', '/encyclopedia/how/get-around/'],
    ['How do I find things?', '/encyclopedia/how/find-things/'],
  ],
};
