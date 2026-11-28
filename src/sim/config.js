// Every number that shapes how the game plays lives here.

export const TAU = Math.PI * 2;

export const ARENA = { radius: 36, spawnRadius: 41 };

export const TIMING = { firstBuild: 14, intermission: 10, hurry: 4 };

export const UNICORN = {
  radius: 1.3,
  maxHp: 100,
  regen: 2, // per second, between waves only
  zapRange: 13,
  zapCooldown: 3.2,
  zapDamage: [6, 4, 3], // chain lightning: first, second, and third orc
  zapChainRange: 5.5,
  ramRange: 4.8,
  ramCooldown: 6,
  ramReach: 3.4,
  ramRadius: 2.8,
  ramDamage: 8,
  ramKnock: 11,
  ramStun: 1.2,
  ramTime: 0.55,
};

export const PLAYER = {
  radius: 0.5,
  eye: 1.0,
  speed: 6.4,
  backSpeed: 4.6,
  strafeSpeed: 5.4,
  turnSpeed: 2.7,
  turnAccel: 16,
  maxHp: 60,
  regen: 5,
  regenDelay: 4,
  dizzyTime: 8,
  helpTime: 2,
  helpRadius: 2.4,
  recoverHp: 30,
  invuln: 2,
  magnet: 3.6,
  grab: 1.1,
  jumpSpeed: 7.6,
  gravity: 22,
  jumpDodge: 0.55, // higher than this, arrows and warg bites pass underneath
};

export const PUFF = {
  speed: 34,
  life: 1.0,
  radius: 0.25,
  damage: 1,
  interval: 0.24,
  aimCone: 0.17,
  aimRange: 32,
};

export const ORCS = {
  grunt: { name: 'Grunt', hp: 8, speed: 2.3, radius: 0.55, hit: 4, hitEvery: 1.2, bonk: 8, beans: 2, score: 10, scale: 1.0 },
  runner: { name: 'Sneak', hp: 4, speed: 4.5, radius: 0.42, hit: 2, hitEvery: 0.8, bonk: 5, beans: 1, score: 15, scale: 0.75 },
  brute: { name: 'Brute', hp: 46, speed: 1.45, radius: 1.0, hit: 10, hitEvery: 1.6, bonk: 18, beans: 8, score: 60, scale: 1.6 },
  chief: { name: 'Chief Grumblegut', hp: 460, speed: 1.05, radius: 1.5, hit: 12, hitEvery: 1.8, bonk: 25, beans: 0, score: 500, scale: 2.2, boss: true },
  // Wargs hunt any player they can smell. Archers stop and shoot from far off. Mages cast spells.
  warg: { name: 'Warg', hp: 7, speed: 5.0, radius: 0.6, hit: 3, hitEvery: 1.0, bonk: 9, beans: 2, score: 20, scale: 1.0, sniff: 13, patience: 9, rest: 7, low: true },
  archer: { name: 'Archer', hp: 6, speed: 2.1, radius: 0.5, hit: 2, hitEvery: 2.4, bonk: 5, beans: 2, score: 20, scale: 0.95, shoots: true },
  mage: { name: 'Mage', hp: 16, speed: 1.6, radius: 0.55, hit: 3, hitEvery: 1.6, bonk: 6, beans: 6, score: 80, scale: 1.1, casts: true },
};

export const ARROW = {
  range: 12, // how far an archer stands from what it shoots
  playerRange: 13, // archers shoot at players this close, and at the unicorn otherwise
  speed: 15,
  life: 1.6,
  height: 0.95,
  playerDamage: 6,
  aimTime: 0.7, // the draw before each shot
};

export const MAGE = {
  firstCast: 4,
  castEvery: 7,
  castTime: 1.0, // stands still to cast
  hexRange: 18,
  hexTime: 6, // how long a hexed dragon sleeps
  fogRadius: 7.5,
  fogTime: 10,
  fogAhead: 5, // the cloud lands this far in front of the mage
  fogSight: 4, // players can still see orcs this close inside a cloud
  maxFogs: 4,
};

export const DRAGON_ORDER = ['ember', 'frost', 'boom'];

// Each list is indexed by tower level: 0, 1, 2.
export const DRAGONS = {
  ember: {
    name: 'Ember Dragon',
    blurb: 'Spits fire at one orc.',
    cost: [20, 25, 40],
    range: [11, 12.5, 14],
    damage: [2, 3.5, 5.5],
    cooldown: [1.0, 0.9, 0.75],
  },
  frost: {
    name: 'Frost Dragon',
    blurb: 'Chills and slows every orc nearby.',
    cost: [25, 30, 45],
    range: [7, 8, 9.5],
    damage: [0.5, 0.9, 1.4],
    cooldown: [1.0, 1.0, 0.9],
    slow: [0.5, 0.42, 0.34],
    slowTime: 1.6,
  },
  boom: {
    name: 'Boom Dragon',
    blurb: 'Lobs a bomb that blasts a crowd.',
    cost: [35, 40, 60],
    range: [14, 15.5, 17],
    damage: [4, 6.5, 10],
    cooldown: [2.6, 2.4, 2.1],
    splash: [2.6, 2.9, 3.3],
    minRange: 3,
    flight: 0.9,
  },
};

export const TOWER = { radius: 0.9, spacing: 4.5, max: 16, reach: 4.2, keepOut: 5.5, snap: 2.1 };

// A dragon that is grown all the way leaves its roost and follows the player who grew it.
// It fights like a fully grown tower. Each player can lead a few; after that, dragons stay put.
export const SIDEKICK = {
  perPlayer: 3,
  level: 2, // fights with the numbers for this tower level
  speed: 11,
  hover: 1.55,
  // Where each one flies, as [right, forward, up] from its player: out in front, where the
  // player can see them, but off to the sides or overhead so they do not hide the orcs.
  slots: [[2.7, 3.3, 0], [-2.7, 3.3, 0], [0, 4.8, 1.0]],
};

// A wave is a list of groups. Each group sends `count` orcs of one `type`,
// starting `at` seconds into the wave, one `every` seconds, from gate number `gate`.
export const WAVES = [
  { gates: 1, groups: [{ type: 'grunt', count: 7, at: 0, every: 2.0, gate: 0 }] },
  { gates: 1, groups: [
    { type: 'grunt', count: 10, at: 0, every: 1.6, gate: 0 },
    { type: 'runner', count: 5, at: 6, every: 1.2, gate: 0 },
  ] },
  { gates: 2, groups: [
    { type: 'grunt', count: 12, at: 0, every: 1.4, gate: 0 },
    { type: 'runner', count: 6, at: 4, every: 1.0, gate: 1 },
    { type: 'warg', count: 3, at: 9, every: 2.5, gate: 1 },
  ] },
  { gates: 2, groups: [
    { type: 'grunt', count: 13, at: 0, every: 1.3, gate: 0 },
    { type: 'archer', count: 4, at: 5, every: 2.2, gate: 0 },
    { type: 'brute', count: 2, at: 8, every: 7, gate: 1 },
    { type: 'runner', count: 6, at: 10, every: 0.9, gate: 1 },
  ] },
  { gates: 2, groups: [
    { type: 'runner', count: 14, at: 0, every: 0.7, gate: 0 },
    { type: 'grunt', count: 12, at: 3, every: 1.3, gate: 1 },
    { type: 'mage', count: 1, at: 4, every: 1, gate: 1 },
    { type: 'warg', count: 4, at: 8, every: 2.0, gate: 0 },
    { type: 'brute', count: 2, at: 12, every: 6, gate: 0 },
  ] },
  { gates: 3, groups: [
    { type: 'grunt', count: 17, at: 0, every: 1.05, gate: 0 },
    { type: 'brute', count: 4, at: 5, every: 6, gate: 1 },
    { type: 'archer', count: 5, at: 7, every: 1.8, gate: 1 },
    { type: 'runner', count: 8, at: 9, every: 0.8, gate: 2 },
    { type: 'warg', count: 5, at: 12, every: 1.6, gate: 2 },
  ] },
  { gates: 3, groups: [
    { type: 'grunt', count: 20, at: 0, every: 0.9, gate: 0 },
    { type: 'mage', count: 2, at: 2, every: 9, gate: 0 },
    { type: 'runner', count: 14, at: 4, every: 0.65, gate: 1 },
    { type: 'brute', count: 5, at: 6, every: 5, gate: 2 },
    { type: 'archer', count: 6, at: 9, every: 1.6, gate: 2 },
  ] },
  { gates: 4, groups: [
    { type: 'grunt', count: 20, at: 0, every: 0.95, gate: 0 },
    { type: 'chief', count: 1, at: 10, every: 1, gate: 1 },
    { type: 'mage', count: 2, at: 3, every: 10, gate: 1 },
    { type: 'runner', count: 12, at: 6, every: 0.75, gate: 2 },
    { type: 'warg', count: 6, at: 9, every: 1.5, gate: 2 },
    { type: 'brute', count: 5, at: 14, every: 6, gate: 3 },
    { type: 'archer', count: 6, at: 16, every: 1.5, gate: 3 },
  ] },
];

export const DIFFICULTY = {
  easy: { label: 'Gentle', count: 0.75, hp: 0.75, damage: 0.6, speed: 0.95, startBeans: 70 },
  normal: { label: 'Normal', count: 1.0, hp: 1.0, damage: 1.0, speed: 1.0, startBeans: 40 },
  hard: { label: 'Grim', count: 1.1, hp: 1.12, damage: 1.15, speed: 1.0, startBeans: 35 },
};

// Where the game is played. `obstacles` are the solid things in the clearing: `r` is how wide
// each one is and `h` is how tall. A player can jump over anything shorter than their jump.
// The look of each place lives in src/gfx/places.js.
export const PLACE_ORDER = ['forest', 'wasteland', 'tundra', 'volcano'];
export const PLACES = {
  forest: {
    name: 'Haunted Forest',
    blurb: 'Moonlight, tombstones, and rainbows.',
    obstacles: [
      { kind: 'tomb', r: 0.7, h: 1.15 }, { kind: 'tomb', r: 0.7, h: 1.15 }, { kind: 'rock', r: 1.2, h: 1.0 },
      { kind: 'stump', r: 0.85, h: 0.75 }, { kind: 'tree', r: 0.8, h: 99 },
    ],
  },
  wasteland: {
    name: 'Barren Wasteland',
    blurb: 'Dust, bones, and a low red sun.',
    obstacles: [
      { kind: 'rock', r: 1.2, h: 1.0 }, { kind: 'bones', r: 0.9, h: 0.9 }, { kind: 'spire', r: 1.0, h: 99 },
      { kind: 'rock', r: 1.2, h: 1.0 }, { kind: 'tree', r: 0.8, h: 99 },
    ],
  },
  tundra: {
    name: 'Frozen Tundra',
    blurb: 'Snow, ice, and northern lights.',
    obstacles: [
      { kind: 'snowman', r: 0.8, h: 99 }, { kind: 'rock', r: 1.2, h: 1.0 }, { kind: 'stump', r: 0.85, h: 0.75 },
      { kind: 'crystal', r: 0.8, h: 99 }, { kind: 'tree', r: 0.8, h: 99 },
    ],
  },
  volcano: {
    name: 'Smoking Volcano',
    blurb: 'Black rock, glowing cracks, and ash.',
    obstacles: [
      { kind: 'rock', r: 1.2, h: 1.0 }, { kind: 'spire', r: 1.0, h: 99 }, { kind: 'bones', r: 0.9, h: 0.9 },
      { kind: 'crystal', r: 0.8, h: 99 }, { kind: 'tree', r: 0.8, h: 99 },
    ],
  },
};

export const ANIMALS = ['bunny', 'kitten', 'bear', 'fox'];
export const ANIMAL_NAMES = { bunny: 'Bunny', kitten: 'Kitten', bear: 'Bear Cub', fox: 'Fox Kit' };

// Scarf colors, one per player seat. The first is the lime accent.
export const PLAYER_COLORS = ['#32CD32', '#3FA9F5', '#FFC83D', '#C77DFF'];
