export default {
  title: 'The Calendar and street projects',
  blurb: 'What is on and when, what day it is on Ur, and the streets players build and clean together.',
  lead: 'Two windows tell you what everyone is up to. The Calendar shows the holidays and events. Projects shows the streets being built, improved and cleaned, and how you can help.',
  parts: [
    {
      id: 'the-calendar',
      h: 'The Calendar',
      p: [
        'Click the clock at the top of the screen. When you play online, the clock opens the hi sign board first, and its Calendar button opens this window. The Menu at the top right has a Calendar button too.',
        'What is on now comes first, then what is coming. Every date and time is in your own time zone.',
      ],
      demo: {
        q: 'calendaropen=1',
        alt: 'The Calendar window, with what is on now, what is coming up, and the months below.',
        steps: [
          { say: 'Scroll down to the months, and click the arrow on the right to look further ahead.', point: '.cal-monthbar button:last-child', act: [{ key: 'Tab' }, { key: 'Tab' }, { key: 'Tab' }, { key: 'Tab' }, { key: 'Tab' }, { wait: 500 }, { click: '.cal-monthbar button:last-child' }], done: { any: true } },
          { say: 'Click any day to read what is on. Coloured days belong to a holiday or an event.', point: '.cal-month .cal-day:not(.blank)', done: { see: '.cal-day.picked' } },
        ],
      },
    },
    {
      id: 'dates-on-ur',
      h: 'What day is it on Ur?',
      p: [
        'Ur has its own months, and its year goes by about seven times as fast as ours. The second tab shows it, with the old holidays, the day you were imagined, and how long until the New Year there.',
        'The converter works both ways: from a real date to a date on Ur, or from Ur\'s date to a real one.',
      ],
      demo: {
        q: 'calendaropen=1',
        alt: 'The Calendar window with its two tabs, Real calendar and Ur\'s calendar.',
        steps: [
          { say: 'Click Ur\'s calendar.', point: '[data-cal-tab="ur"]', done: { see: '[data-cal-tab="ur"][aria-selected="true"]' } },
          { say: 'Change the date on the left. The date on Ur is under it at once.', point: '.cal-convert input[type="date"]', done: { any: true } },
          { say: 'Click Show on the calendar to jump to that day.', point: '.cal-convert button', done: { see: '.cal-day.found' } },
        ],
      },
    },
    {
      id: 'help-on-a-street',
      h: 'Help with a street project',
      p: [
        'Players build new streets and improve old ones together. A bubble that says **Project available** shows where. Click it, and this window opens.',
        'Give what you can. One plank helps, and you share in the reward.',
        'You can also drag a stack from your pack onto the window, a project board or a worn out garden. The amount it needs is filled in, and nothing is given until you press Contribute.',
      ],
      shot: {
        file: 'calendar-and-projects-window',
        q: 'jobdemo=1&jobopen=1',
        settle: 4000,
        crop: '#street-job-panel .sj-card',
        alt: 'A street project window with a list of the things it needs.',
        marks: [
          { at: '[data-sj-title]', h: 'The project', p: 'What is being made, and where.', edge: 'right' },
          { at: '.sj-bar', h: 'How far along', p: 'Big projects have several phases, one after the other. This bar is the one going on now.' },
          { at: '.sj-reqs li', h: 'One thing it needs', p: 'How many are in already, and how many you have with you. Where to get it helps you find more.', edge: 'left' },
          { at: '.sj-reqs li .sj-acts', h: 'Contribute', p: 'Choose how many to give, then press the button. It is pale when you have none.', edge: 'right' },
        ],
      },
    },
    {
      id: 'your-projects',
      h: 'Your projects in one place',
      p: ['Press `P` for the Projects window. Every project you have put something into is here, wherever it is, with your part in it.'],
      demo: {
        q: 'projectsdemo=1',
        setup: [{ wait: 2500 }],
        alt: 'The Projects window at the left with two projects under way.',
        steps: [
          { say: 'Click Still needed to see the list. A tick marks what you can do now.', point: '[data-pj-needs] > summary', done: { see: '[data-pj-needs][open]' } },
          { say: 'Click Done for the finished ones.', point: '[data-pj-filter="done"]', done: { see: '[data-pj-filter="done"][aria-selected="true"]' } },
          { say: 'Click Show on Map to see where one is.', point: '[data-pj-act="map"]', done: { see: '#map-panel' } },
        ],
      },
      list: [
        '**Set as Destination** leads you to the project, one signpost at a time.',
        '**Roads to a region**, at the bottom, says which projects open the way to a place nobody can walk to yet.',
      ],
      keys: [['P', 'Open or close Projects']],
    },
    {
      id: 'tell-me',
      h: 'Tell me when it opens',
      p: [
        'When a phase is finished, the next one often opens a while later. You don\'t have to wait around for it. Turn on the switch, and the game tells you.',
        '**Next stage needs** lets you gather things ahead of time.',
      ],
      demo: {
        q: 'projectsdemo=stages',
        setup: [{ wait: 2500 }],
        alt: 'The Projects window. Each project has a switch that says Tell me when it opens.',
        steps: [
          { say: 'Turn on the switch.', point: '.pj-bell-switch', done: { see: '.pj-bell-switch:checked' } },
          { say: 'Click Next stage needs to see what to bring.', point: '[data-pj-next] > summary', done: { see: '[data-pj-next][open]' } },
        ],
      },
    },
    {
      id: 'cleanups',
      h: 'Cleanups',
      p: [
        'Finished streets need care too. Every so often one has gone a bit messy, with leaves, moss and old papers about. That is a cleanup, a small project with work for everybody, new players too.',
        'You work on it at the street\'s project bubble, like any other project. As people help, the mess goes away before your eyes.',
      ],
      demo: {
        q: 'projectsdemo=stages&upkeepdemo=clean-s03&streetdemo=GLI32HBOUTD1GQV',
        setup: [{ wait: 3000 }],
        alt: 'A street with leaves and old papers lying on the grass.',
        steps: [
          { say: 'This is Marylpole Mount, and its cleanup is in the list. Click Still needed on its card.', point: '[data-project="clean-s03"] [data-pj-needs] > summary', done: { see: '[data-project="clean-s03"] [data-pj-needs][open]' } },
          { say: 'Close Projects and look at the mess on the street.', point: '#projects-close', done: { gone: '#projects-panel' } },
        ],
      },
    },
    {
      id: 'the-featured-project',
      h: 'The line under the street name',
      p: [
        'Online, one project at a time is the featured one, so that everybody can help in the same place. Often it is a cleanup.',
        'Its line sits under the street name at the top of the screen, and fills up as people help.',
      ],
      shot: {
        file: 'calendar-and-projects-featured',
        q: 'projectsdemo=featured',
        settle: 5000,
        crop: '#street-nameplate',
        pad: 44,
        narrow: true,
        alt: 'The street name at the top of the screen, with a purple line and a star under it.',
        marks: [
          { at: '.featured-line', h: 'How far along it is', p: 'Click the line to open Projects, where the featured project comes first, with what it needs and the way there.', edge: 'left' },
        ],
      },
    },
  ],
  more: [
    ['How do street projects work?', '/encyclopedia/how/street-projects/'],
    ['Where is the calendar of events and holidays?', '/encyclopedia/how/calendar/'],
  ],
};
