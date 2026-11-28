// The words of the story. Every place has its own tale, told in two parts:
// first you guard the unicorn, then you storm the orcs' fortress.
// The numbers for both live in src/sim/config.js.

export const STORY = {
  forest: {
    chief: 'Chief Grumblegut',
    guard: {
      title: 'The Midnight Snack',
      intro: [
        'The orcs of the Haunted Forest kept a sacred bean on a mossy altar. Last night the unicorn ate it.',
        'The orcs want their bean back, and it is still inside the unicorn.',
      ],
      beats: [
        'Torches flicker between the tombstones.',
        'The orcs have checked the altar again. Still no bean.',
        'Something howls in the graveyard.',
        'The orcs stop asking nicely. They never started.',
        'A cold fog creeps out of the crypts.',
        'Bats pour out of the crypts. Somebody has been reading the wrong sort of book.',
        'The unicorn hiccups. The bean glows.',
        'The whole forest is awake now, and cross.',
        'The orcs have run out of patience. They did not bring much.',
        'The trees shake. Chief Grumblegut has come for his bean.',
      ],
      win: 'The orcs trudge home through the graveyard. The bean is gone for good. The unicorn burps, unrepentant.',
      lose: 'The orcs carry their bean back to its altar. It is a little chewed.',
    },
    storm: {
      title: 'Seconds',
      intro: [
        'The orcs had a spare bean all along. They keep it in a fort at the edge of the forest.',
        'The unicorn found out. It has been staring at the fort since breakfast.',
      ],
      win: 'The fort is a heap of logs. The unicorn eats the spare bean in one bite and looks around for a third.',
      lose: 'While you were busy at the fort, the orcs fetched the first bean back. Now they have two.',
    },
  },

  wasteland: {
    chief: 'Warlord Dustbelly',
    guard: {
      title: 'The Last Bean',
      intro: [
        'Nothing grows in the Barren Wasteland. The Dustbelly orcs had one bean left, and they were saving it for a feast.',
        'The unicorn found it first. Now the feast is inside the unicorn, and the orcs are coming to dinner.',
      ],
      beats: [
        'Dust rises on the horizon.',
        'The Dustbellies have brought forks.',
        'Wargs lope out of the dunes.',
        'The low sun glints on arrowheads.',
        'A dust devil walks in, carrying a staff.',
        'A thin orc in black whistles, and the red sky fills with bats.',
        'The orcs have not eaten since Tuesday.',
        'Bones rattle. The whole clan is here.',
        'The Dustbellies bang their empty pots. It is nearly dinner time.',
        'Warlord Dustbelly has tucked in his napkin.',
      ],
      win: 'The Dustbellies go home hungry. The unicorn feels a little bad about it, and then it does not.',
      lose: 'The Dustbellies have their feast after all. One bean, shared forty ways.',
    },
    storm: {
      title: 'The Pantry',
      intro: [
        'It turns out the Dustbellies have a pantry. It is a fort of logs and bones, and there is a bean in it.',
        'The unicorn would like a word with the pantry.',
      ],
      win: 'The pantry is open. The unicorn eats the bean, three onions, and a boot.',
      lose: 'The pantry stays shut, and the orcs have added the first bean to it.',
    },
  },

  tundra: {
    chief: 'Jarl Frostbottom',
    guard: {
      title: 'The Thousand-Year Mint',
      intro: [
        'The orcs of the Frozen Tundra kept their sacred bean on ice for a thousand years. The unicorn thought it was a mint.',
        'Now the orcs are marching across the snow, and they are not coming to offer another.',
      ],
      beats: [
        'Footprints appear in the snow. Large ones.',
        'The northern lights flicker. The orcs do not stop to look.',
        'Wargs love the snow. It is the only thing they love.',
        'Arrows whistle out of the white.',
        'The snow starts falling sideways. That is not weather.',
        'Something flaps down out of the northern lights. A lot of somethings.',
        'The unicorn breathes out a little cloud. It smells of bean.',
        'The ice groans under a great many boots.',
        'The wind drops. Every orc on the ice is looking at the unicorn.',
        'Jarl Frostbottom has waited a thousand years for that bean.',
      ],
      win: 'The orcs march home across the snow. A thousand years of careful freezing, gone in one gulp.',
      lose: 'The orcs put their bean back on ice. They will guard it better for the next thousand years.',
    },
    storm: {
      title: 'The Icehouse',
      intro: [
        'The orcs have a second bean in their icehouse, frozen even longer than the first.',
        'The unicorn has heard that the old ones are the best.',
      ],
      win: 'The icehouse falls. The unicorn licks the frozen bean like a lolly, and makes it last.',
      lose: 'The icehouse stands, and the first bean is back inside it, next to the second.',
    },
  },

  volcano: {
    chief: 'Chief Cinderbelch',
    guard: {
      title: "The Volcano's Dinner",
      intro: [
        'Once a year the orcs feed a sacred bean to the Smoking Volcano, to keep it quiet. This year the unicorn ate the bean first.',
        'The volcano is grumbling, and so are the orcs.',
      ],
      beats: [
        'The ground rumbles. The volcano has noticed.',
        'Ash drifts down. The orcs climb up.',
        'Wargs run across the hot rock without a yelp.',
        'Arrows hiss through the falling ash.',
        'Smoke gathers where no fire burns.',
        'Bats rise out of the smoke, though there is no cave for miles.',
        'The volcano rumbles again. It sounds hungry.',
        'The cracks in the ground glow brighter.',
        'The ash falls thick. The orcs come on through it anyway.',
        'Chief Cinderbelch has to feed the volcano something. He would like it to be the bean.',
      ],
      win: 'The orcs slink off. The volcano grumbles, rolls over, and goes back to sleep. It was never that hungry.',
      lose: 'The orcs toss the bean into the volcano. The volcano says thank you, in its way.',
    },
    storm: {
      title: 'The Roasting House',
      intro: [
        "The orcs keep next year's bean in a fort on the slope, toasting gently.",
        'The unicorn has never tried a toasted one.',
      ],
      win: 'The fort tumbles into the ash. The bean is warm, crisp, and gone.',
      lose: "The orcs have both beans now. The volcano will eat well this year, and the unicorn will not.",
    },
  },
};

// What each new wave brings, in Guard the Unicorn. These are hints, and are the same in every place.
export const WAVE_HINTS = [
  'The orcs form up at the trees, then march in together.',
  'Sneaks are quick, and they come around the side.',
  'Warg Riders! They hunt fluffy animals. Jump clear of the teeth.',
  'Archers, and Brutes. A Brute smashes walls. It does not go around.',
  'A Mage. It hides orcs in fog and puts dragons to sleep.',
  'A Necromancer. It hangs back and sends bats. Fluff it, and the bats drop.',
  'Three sides. Brutes, Archers, and a pack of Warg Riders.',
  'Two Mages. The orcs are apoplectic.',
  'Everything at once. The orcs are beside themselves.',
  'The chief is here. He is incandescent.',
];

// What each new war party brings, in Storm the Fortress. After the last line, it is all of the above.
export const PARTY_HINTS = [
  'A war party heads for the unicorn. Do not leave it alone.',
  'Sneaks are quick, and they come around the side.',
  'Warg Riders! Jump clear of the teeth.',
  'Archers. Sidestep their arrows.',
  'A Brute. It takes a lot of fluff, and it smashes walls.',
  'A Mage. It hides orcs in fog and puts dragons to sleep.',
  'A big party. The orcs are getting worried.',
  'A Necromancer. Fluff it, and its bats drop too.',
  'The orcs are throwing everything they have.',
  'And then some.',
];

// The headline on the ending card. One is picked at random.
export const HEADLINES = {
  guard: {
    won: ['The unicorn is safe', 'Not one bean returned', 'The orcs went home', 'Unicorn 1, orcs 0', 'A very fluffy victory', 'The bean stays eaten'],
    lost: ['The bean is lost', 'The orcs got their bean', 'So close'],
  },
  storm: {
    won: ['The fortress has fallen', 'Seconds are served', 'Fluff beats logs', 'The keep is down', 'Bean number two'],
    lost: ['The raid has failed', 'The unicorn was left alone', 'Back to camp'],
  },
};

// What the ending card says under the headline. The story's own ending for the place is always
// one of the choices. The rest are picked from here. `when` narrows a line to games that fit it.
const ENDINGS = {
  guard: {
    won: [
      { text: 'Ten waves, and not one orc got its bean. The unicorn would like a nap now.' },
      { text: 'The orcs have filed a complaint. Nobody is going to read it.' },
      { text: 'The orcs retreat to think of a new plan. The new plan will also involve shouting.' },
      { text: 'Peace returns. The dragons curl up, the dust settles, and the unicorn looks for something else to eat.' },
      { text: 'The fluffiest army in the land holds the field. The orcs will not be telling this story at home.' },
      { text: 'Not a scratch on the unicorn. The orcs never laid a club on it.', when: (g) => g.unicorn.hp >= g.unicorn.maxHp * 0.98 },
      { text: 'That was close. The unicorn is leaning on a dragon and pretending it is fine.', when: (g) => g.unicorn.hp < g.unicorn.maxHp * 0.3 },
      { text: 'The orcs counted the dragons, counted them again, and went home.', when: (g) => g.towers.length + g.sidekicks.length >= 10 },
      { text: 'The baby dragons chased the last orc all the way to the trees. Their mother is very proud.', when: (g) => g.babies.length >= 3 },
      { text: 'Nobody got dizzy, not even once. The orcs are going to need bigger clubs.', when: (g) => g.players.every((p) => p.stats.dizzies === 0) },
      { text: 'Everyone got bonked at least once, and everyone got back up. That is what friends are for.', when: (g) => g.players.length > 1 && g.players.every((p) => p.stats.dizzies > 0) },
    ],
    lost: [
      { text: 'The orcs got their bean back on wave {wave}. It was a little chewed.' },
      { text: 'The orcs carry their bean home, singing. They are terrible singers.' },
      { text: 'The unicorn is fine. It is only sulking. The bean, though, is gone.' },
      { text: 'Wave {wave} was one wave too many. The orcs are very pleased with themselves.' },
      { text: 'So close. The chief himself had to come and fetch it.', when: (g) => g.wave >= g.waveCount - 1 },
    ],
  },
  storm: {
    won: [
      { text: 'The keep is down and the bean is out. The unicorn swallows it before anyone can object.' },
      { text: 'The orcs watch their fort fall over. One of them starts a slow clap, and is stopped.' },
      { text: 'Fluff beats logs. The orcs will build the next fort out of something sturdier.' },
      { text: 'The fortress is a campfire now. The unicorn toasts its bean and shares none of it.' },
      { text: 'The orcs are homeless and beanless. They blame each other, loudly.' },
      { text: 'Not a scratch on the unicorn. It watched the whole raid like a show.', when: (g) => g.unicorn.hp >= g.unicorn.maxHp * 0.98 },
      { text: 'The unicorn was nearly done for back at camp. It says you took your time.', when: (g) => g.unicorn.hp < g.unicorn.maxHp * 0.3 },
      { text: 'You left the watchtowers standing and went straight for the keep. The archers are still up there, feeling silly.', when: (g) => g.forts.some((f) => f.kind === 'watch' && f.hp > 0) },
    ],
    lost: [
      { text: 'The orcs fetched their first bean back while you were busy with the second.' },
      { text: 'A raid needs someone to stay home. The unicorn would like to remind you of that.' },
      { text: 'The keep still stands, and the orcs have two beans again.' },
      { text: 'So close. The keep was about to go when the unicorn did.', when: (g) => g.keep && g.keep.hp < g.keep.maxHp * 0.3 },
    ],
  },
};

const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

// The headline and the line under it for a game that has just ended.
export function ending(game) {
  const result = game.phase === 'won' ? 'won' : 'lost';
  const tale = STORY[game.place][game.mode];
  const lines = ENDINGS[game.mode][result].filter((e) => !e.when || e.when(game)).map((e) => e.text);
  // Lines that fit this game in particular come up more often than the ones that fit any game.
  const special = ENDINGS[game.mode][result].filter((e) => e.when && e.when(game)).map((e) => e.text);
  const text = pickOne([tale[result === 'won' ? 'win' : 'lose'], ...lines, ...special]);
  return {
    title: pickOne(HEADLINES[game.mode][result]),
    text: text.replace('{wave}', String(game.wave + 1)),
  };
}

// The parts of the story, in order: every place, guard and then storm.
export function chapters(placeOrder, modeOrder) {
  return placeOrder.flatMap((place) => modeOrder.map((mode) => ({ place, mode })));
}
