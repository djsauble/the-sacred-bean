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
    { type: 'runner', count: 8, at: 4, every: 1.0, gate: 1 },
  ] },
  { gates: 2, groups: [
    { type: 'grunt', count: 14, at: 0, every: 1.3, gate: 0 },
    { type: 'brute', count: 2, at: 8, every: 7, gate: 1 },
    { type: 'runner', count: 8, at: 10, every: 0.9, gate: 1 },
  ] },
  { gates: 2, groups: [
    { type: 'runner', count: 18, at: 0, every: 0.7, gate: 0 },
    { type: 'grunt', count: 14, at: 3, every: 1.3, gate: 1 },
    { type: 'brute', count: 3, at: 10, every: 6, gate: 0 },
  ] },
  { gates: 3, groups: [
    { type: 'grunt', count: 20, at: 0, every: 1.0, gate: 0 },
    { type: 'brute', count: 4, at: 5, every: 6, gate: 1 },
    { type: 'runner', count: 12, at: 9, every: 0.8, gate: 2 },
  ] },
  { gates: 3, groups: [
    { type: 'grunt', count: 24, at: 0, every: 0.85, gate: 0 },
    { type: 'runner', count: 18, at: 4, every: 0.65, gate: 1 },
    { type: 'brute', count: 6, at: 6, every: 5, gate: 2 },
  ] },
  { gates: 4, groups: [
    { type: 'grunt', count: 24, at: 0, every: 0.9, gate: 0 },
    { type: 'chief', count: 1, at: 10, every: 1, gate: 1 },
    { type: 'runner', count: 16, at: 6, every: 0.75, gate: 2 },
    { type: 'brute', count: 5, at: 14, every: 6, gate: 3 },
  ] },
];

export const DIFFICULTY = {
  easy: { label: 'Gentle', count: 0.75, hp: 0.75, damage: 0.6, speed: 0.95, startBeans: 70 },
  normal: { label: 'Normal', count: 1.0, hp: 1.0, damage: 1.0, speed: 1.0, startBeans: 40 },
  hard: { label: 'Grim', count: 1.1, hp: 1.12, damage: 1.15, speed: 1.0, startBeans: 35 },
};

export const ANIMALS = ['bunny', 'kitten', 'bear', 'fox'];
export const ANIMAL_NAMES = { bunny: 'Bunny', kitten: 'Kitten', bear: 'Bear Cub', fox: 'Fox Kit' };

// Scarf colors, one per player seat. The first is the lime accent.
export const PLAYER_COLORS = ['#32CD32', '#3FA9F5', '#FFC83D', '#C77DFF'];
