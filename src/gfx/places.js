// How each place looks: its sky, its light, its ground, and what stands in it.
// The rules for each place (its name, and what is solid) live in src/sim/config.js.

const norm = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };

export const PLACE_LOOKS = {
  forest: {
    light: norm([-0.45, 0.62, -0.64]),
    lightColor: [0.62, 0.66, 0.95],
    ambSky: [0.36, 0.35, 0.56],
    ambGround: [0.2, 0.17, 0.25],
    shade: [0.66, 0.62, 0.86], // the color of a cartoon character's shaded side
    fog: [0.33, 0.29, 0.47],
    fogDensity: 0.0165,
    sky: {
      zenith: [0.035, 0.05, 0.17], middle: [0.16, 0.13, 0.36], horizon: [0.44, 0.36, 0.56], stars: 1,
      orb: [1.0, 0.97, 0.9], orbSize: 0.05, orbGlow: [0.5, 0.56, 0.75], orbSeas: 1,
      cloudDark: [0.11, 0.10, 0.23], cloudLit: [0.8, 0.8, 0.95], cloudCover: 1,
      rainbow: 1, aurora: 0, ridge: 0, ridgeColor: [0.05, 0.05, 0.11],
    },
    ground: {
      soil: [0.20, 0.15, 0.12], moss: [0.16, 0.27, 0.13], grass: [0.22, 0.38, 0.17], leaf: [0.34, 0.22, 0.11],
      litter: 1, crack: 0, crackColor: [0, 0, 0], crackGlow: 0, sparkle: 0,
    },
    top: { color: [0.16, 0.26, 0.13], amount: 0.7, all: 0 },
    woods: { count: 190, kinds: [['pine', 0.5], ['bare', 0.28], ['leafy', 0.22]], dark: [0.75, 1.05] },
    rockTint: [1, 1, 1, 1],
    treeTint: [1, 1, 1, 1],
    edge: ['pumpkin', 'tomb', 'cross'],
    glow: { mesh: 'mushroom', count: 90, size: [0.7, 1.35], tints: [[0.45, 1, 0.95, 1], [1, 0.5, 0.85, 1], [0.65, 1, 0.4, 1], [0.7, 0.6, 1, 1]] },
    tufts: { count: 620, tint: [1, 1, 0.9] },
    pebbles: 0,
    weather: 'wisps',
  },

  wasteland: {
    light: norm([-0.62, 0.3, -0.72]),
    lightColor: [1.15, 0.78, 0.5],
    ambSky: [0.5, 0.4, 0.4],
    ambGround: [0.3, 0.2, 0.16],
    shade: [0.78, 0.62, 0.6],
    fog: [0.6, 0.4, 0.32],
    fogDensity: 0.014,
    sky: {
      zenith: [0.2, 0.17, 0.3], middle: [0.62, 0.36, 0.3], horizon: [0.98, 0.6, 0.32], stars: 0.15,
      orb: [1.0, 0.62, 0.3], orbSize: 0.085, orbGlow: [1.3, 0.6, 0.25], orbSeas: 0,
      cloudDark: [0.36, 0.2, 0.2], cloudLit: [1.0, 0.7, 0.45], cloudCover: 0.75,
      rainbow: 0.45, aurora: 0, ridge: 1, ridgeColor: [0.24, 0.1, 0.08],
    },
    ground: {
      soil: [0.42, 0.27, 0.17], moss: [0.5, 0.34, 0.2], grass: [0.56, 0.4, 0.22], leaf: [0.36, 0.22, 0.14],
      litter: 0.5, crack: 1, crackColor: [0.14, 0.08, 0.06], crackGlow: 0, sparkle: 0,
    },
    top: { color: [0.6, 0.42, 0.28], amount: 0.35, all: 0 },
    woods: { count: 70, kinds: [['spire', 0.45], ['bare', 0.35], ['rock', 0.2]], dark: [0.85, 1.15] },
    rockTint: [1.35, 0.95, 0.75, 1],
    treeTint: [1.3, 1.1, 0.95, 1],
    edge: ['bones', 'rock', 'bones'],
    glow: null,
    tufts: { count: 240, tint: [2.0, 1.25, 0.6] },
    pebbles: 70,
    weather: 'dust',
  },

  tundra: {
    light: norm([0.4, 0.66, -0.64]),
    lightColor: [0.7, 0.82, 1.1],
    ambSky: [0.42, 0.5, 0.68],
    ambGround: [0.36, 0.4, 0.52],
    shade: [0.66, 0.72, 0.92],
    fog: [0.4, 0.5, 0.66],
    fogDensity: 0.013,
    sky: {
      zenith: [0.02, 0.06, 0.16], middle: [0.08, 0.2, 0.36], horizon: [0.38, 0.52, 0.68], stars: 1,
      orb: [0.92, 0.97, 1.0], orbSize: 0.04, orbGlow: [0.4, 0.55, 0.8], orbSeas: 1,
      cloudDark: [0.1, 0.14, 0.26], cloudLit: [0.75, 0.88, 1.0], cloudCover: 0.55,
      rainbow: 0.3, aurora: 1, ridge: 2, ridgeColor: [0.1, 0.14, 0.26],
    },
    ground: {
      soil: [0.62, 0.68, 0.8], moss: [0.74, 0.8, 0.9], grass: [0.82, 0.87, 0.95], leaf: [0.56, 0.64, 0.8],
      litter: 0, crack: 0, crackColor: [0, 0, 0], crackGlow: 0, sparkle: 1,
    },
    top: { color: [0.9, 0.94, 1.0], amount: 0.95, all: 1 },
    woods: { count: 170, kinds: [['pine', 0.75], ['bare', 0.25]], dark: [0.8, 1.1] },
    rockTint: [0.85, 1.0, 1.25, 1],
    treeTint: [1, 1, 1.05, 1],
    edge: ['snowman', 'rock', 'rock'],
    glow: { mesh: 'crystal', count: 46, size: [0.3, 0.75], tints: [[0.45, 0.85, 1.0, 1], [0.6, 0.75, 1.0, 1], [0.5, 1.0, 0.95, 1]] },
    crystalTint: [0.5, 0.85, 1.0, 1],
    tufts: null,
    pebbles: 50,
    weather: 'snow',
  },

  volcano: {
    light: norm([0.5, 0.42, 0.76]),
    lightColor: [0.95, 0.5, 0.36],
    ambSky: [0.4, 0.28, 0.3],
    ambGround: [0.42, 0.18, 0.1],
    shade: [0.74, 0.56, 0.6],
    fog: [0.27, 0.13, 0.13],
    fogDensity: 0.0175,
    sky: {
      zenith: [0.05, 0.03, 0.06], middle: [0.2, 0.07, 0.08], horizon: [0.62, 0.2, 0.1], stars: 0.25,
      orb: [1.0, 0.42, 0.25], orbSize: 0.045, orbGlow: [0.9, 0.3, 0.15], orbSeas: 0.6,
      cloudDark: [0.07, 0.05, 0.07], cloudLit: [0.7, 0.26, 0.14], cloudCover: 1.35,
      rainbow: 0.3, aurora: 0, ridge: 3, ridgeColor: [0.06, 0.03, 0.04],
    },
    ground: {
      soil: [0.13, 0.11, 0.13], moss: [0.17, 0.14, 0.16], grass: [0.21, 0.17, 0.18], leaf: [0.26, 0.13, 0.1],
      litter: 0.3, crack: 1, crackColor: [1.5, 0.5, 0.1], crackGlow: 1, sparkle: 0,
    },
    top: { color: [0.2, 0.18, 0.2], amount: 0.5, all: 0 },
    woods: { count: 80, kinds: [['spire', 0.4], ['bare', 0.4], ['rock', 0.2]], dark: [0.45, 0.7] },
    rockTint: [0.5, 0.45, 0.5, 1],
    treeTint: [0.55, 0.5, 0.5, 1],
    edge: ['crystal', 'rock', 'bones'],
    glow: { mesh: 'crystal', count: 54, size: [0.25, 0.6], tints: [[1.0, 0.5, 0.15, 1], [1.0, 0.3, 0.12, 1], [1.0, 0.75, 0.25, 1]] },
    crystalTint: [1.0, 0.45, 0.15, 1],
    tufts: null,
    pebbles: 80,
    weather: 'embers',
  },
};

// Inside the keep. Whatever place the keep stands in, it looks the same inside: stone, and
// dark, with torchlight. There is no sky in here. What stands in for it is the dark under the roof.
PLACE_LOOKS.keep = {
  light: norm([-0.3, 0.8, -0.5]),
  lightColor: [0.95, 0.74, 0.5],
  ambSky: [0.4, 0.36, 0.33],
  ambGround: [0.27, 0.22, 0.19],
  shade: [0.52, 0.46, 0.44],
  fog: [0.05, 0.035, 0.03],
  fogDensity: 0.026,
  sky: {
    zenith: [0.02, 0.015, 0.02], middle: [0.035, 0.025, 0.03], horizon: [0.07, 0.045, 0.045], stars: 0,
    orb: [0, 0, 0], orbSize: 0.0001, orbGlow: [0, 0, 0], orbSeas: 0,
    cloudDark: [0.03, 0.02, 0.03], cloudLit: [0.04, 0.03, 0.03], cloudCover: 0,
    rainbow: 0, aurora: 0, ridge: 0, ridgeColor: [0, 0, 0],
  },
  ground: {
    soil: [0.2, 0.185, 0.17], moss: [0.24, 0.22, 0.2], grass: [0.27, 0.25, 0.225], leaf: [0.16, 0.15, 0.14],
    litter: 0, crack: 1, crackColor: [0.06, 0.05, 0.045], crackGlow: 0, sparkle: 0,
  },
  top: { color: [0.3, 0.3, 0.34], amount: 0, all: 0 },
  woods: { count: 0, kinds: [['rock', 1]], dark: [1, 1] },
  rockTint: [1, 1, 1, 1],
  treeTint: [1, 1, 1, 1],
  edge: null,
  glow: null,
  tufts: null,
  pebbles: 0,
  weather: 'none',
};

// Every keep is stone inside, but each has something of the place it stands in: the color of the
// stone, of the dark, and of the cracks in the floor. `hang` is what the orcs have on the walls.
const KEEP_PLACES = {
  forest: { stone: [0.92, 1.0, 0.94, 1], hang: 'banner' },
  wasteland: { stone: [1.06, 0.98, 0.86, 1], hang: 'onions' },
  tundra: { stone: [0.82, 0.98, 1.22, 1], fog: [0.035, 0.05, 0.075], ambSky: [0.36, 0.4, 0.48], crackColor: [0.5, 0.7, 0.9], hang: 'icicles' },
  volcano: { stone: [1.12, 0.86, 0.78, 1], fog: [0.085, 0.03, 0.015], crackColor: [1.5, 0.5, 0.1], crackGlow: 1, hang: 'banner' },
};

export function keepLook(place) {
  const K = KEEP_PLACES[place] || KEEP_PLACES.forest, base = PLACE_LOOKS.keep;
  return {
    ...base,
    fog: K.fog || base.fog,
    ambSky: K.ambSky || base.ambSky,
    ground: { ...base.ground, crackColor: K.crackColor || base.ground.crackColor, crackGlow: K.crackGlow || 0 },
    stoneTint: K.stone,
    hang: K.hang,
  };
}

// What every place turns into when the game is won: a warm sunrise.
export const DAWN = {
  fog: [0.98, 0.8, 0.68],
  fogDensity: 0.008,
  lightColor: [1.25, 1.05, 0.85],
  ambSky: [0.6, 0.6, 0.7],
  ambGround: [0.35, 0.3, 0.28],
  shade: [0.74, 0.66, 0.68],
  zenith: [0.22, 0.42, 0.78],
  middle: [0.62, 0.62, 0.86],
  horizon: [1.0, 0.72, 0.52],
};
