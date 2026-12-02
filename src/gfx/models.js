// Every model in the game, built from balls, tubes, and boxes.
// All characters face -z. Each build function returns { mesh, bones, pose }.
// pose(out, offset, base, state) writes the bone matrices for one frame.

import { MeshBuilder } from './shapes.js';
import { bone, ident, translate, rotY, rotZ, rotX, scale, copy, xf } from './math.js';
import { makeRng } from '../sim/rng.js';

const TAU = Math.PI * 2;
const INK = 0x1c1420;
const WHITE = 0xffffff;
export const RAINBOW = [0xff4d5e, 0xff9a3d, 0xffe14d, 0x4dd964, 0x4db8ff, 0xa070ff];

// Adds something on both sides of the body. fn gets +1 or -1.
const both = (fn) => { fn(-1); fn(1); };

// ------------------------------------------------------------ fluffy animals

const FUR = {
  bunny: { fur: 0xf6f1ea, light: 0xffffff, inner: 0xffb3c7, nose: 0xff8fab },
  kitten: { fur: 0xb9b4c4, light: 0xf1eef6, inner: 0xffc2d1, nose: 0xff8fab },
  bear: { fur: 0xc98f5a, light: 0xf0d2a8, inner: 0xe8b98a, nose: 0x4a2f22 },
  fox: { fur: 0xf08a3c, light: 0xfff3e2, inner: 0x4a2f22, nose: 0x2a1c18 },
};

export function buildAnimal(gl, kind, scarf) {
  const F = FUR[kind];
  const b = new MeshBuilder();

  b.bone = 0; // body
  b.ball(F.fur, [0, 0.45, 0], [0.33, 0.35, 0.31]);
  b.fluff(F.fur, [0, 0.45, 0.02], [0.33, 0.33, 0.31], 16, 0.12, 1);
  b.ball(F.light, [0, 0.42, -0.2], [0.21, 0.24, 0.16]);
  b.ball(scarf, [0, 0.76, 0], [0.27, 0.09, 0.26]);
  b.ball(scarf, [0.15, 0.62, -0.23], [0.07, 0.15, 0.05], [0, 0, 0.3]);

  b.bone = 1; // head
  b.ball(F.fur, [0, 1.02, 0], 0.31);
  b.fluff(F.fur, [0, 1.0, 0.06], [0.3, 0.28, 0.28], 9, 0.11, 2);
  both((s) => {
    b.ball(F.light, [s * 0.19, 0.93, -0.14], 0.14);
    b.ball(INK, [s * 0.12, 1.06, -0.265], 0.068);
    b.glow = 1;
    b.ball(WHITE, [s * 0.1, 1.085, -0.32], 0.024, [0, 0, 0], 6, 4);
    b.glow = 0;
    b.ball(0xff9db5, [s * 0.21, 0.97, -0.235], [0.05, 0.035, 0.03]);
  });
  b.ball(F.nose, [0, 0.985, -0.315], [0.04, 0.03, 0.03]);
  if (kind === 'bunny') {
    both((s) => {
      b.ball(F.fur, [s * 0.13, 1.5, 0.02], [0.075, 0.27, 0.05], [-0.1, 0, -s * 0.14]);
      b.ball(F.inner, [s * 0.13, 1.5, -0.015], [0.04, 0.2, 0.03], [-0.1, 0, -s * 0.14]);
    });
  } else if (kind === 'kitten') {
    both((s) => {
      b.tube(F.fur, [s * 0.19, 1.2, 0], 0.26, 0.13, 0, [0, 0, -s * 0.25]);
      b.tube(F.inner, [s * 0.19, 1.22, -0.04], 0.18, 0.08, 0, [0, 0, -s * 0.25]);
    });
    both((s) => b.tube(WHITE, [s * 0.2, 0.96, -0.2], 0.22, 0.008, 0.004, [0, 0, -s * 1.5], 4));
  } else if (kind === 'bear') {
    both((s) => {
      b.ball(F.fur, [s * 0.24, 1.28, 0], 0.115);
      b.ball(F.inner, [s * 0.24, 1.28, -0.05], 0.07);
    });
    b.ball(F.light, [0, 0.96, -0.24], [0.12, 0.09, 0.1]);
  } else {
    both((s) => {
      b.tube(F.fur, [s * 0.2, 1.18, 0], 0.36, 0.14, 0, [0, 0, -s * 0.3]);
      b.tube(F.inner, [s * 0.235, 1.33, 0], 0.2, 0.075, 0, [0, 0, -s * 0.3]);
    });
    b.ball(F.light, [0, 0.95, -0.22], [0.14, 0.1, 0.12]);
  }

  both((s) => { // arms, then feet
    b.bone = s < 0 ? 2 : 3;
    b.ball(F.fur, [s * 0.36, 0.5, -0.04], [0.1, 0.16, 0.1]);
    b.bone = s < 0 ? 4 : 5;
    b.ball(F.light, [s * 0.16, 0.09, -0.06], [0.12, 0.09, 0.17]);
  });

  b.bone = 6; // tail
  if (kind === 'bunny') {
    b.ball(F.light, [0, 0.38, 0.33], 0.13);
    b.fluff(F.light, [0, 0.38, 0.33], [0.12, 0.12, 0.12], 6, 0.06, 3);
  } else if (kind === 'kitten') {
    b.tube(F.fur, [0, 0.3, 0.28], 0.5, 0.05, 0.045, [0.9, 0, 0]);
    b.ball(F.light, [0, 0.62, 0.68], 0.07);
  } else if (kind === 'bear') {
    b.ball(F.fur, [0, 0.36, 0.31], 0.09);
  } else {
    b.ball(F.fur, [0, 0.42, 0.45], [0.15, 0.15, 0.26], [-0.5, 0, 0]);
    b.ball(F.light, [0, 0.56, 0.66], [0.11, 0.11, 0.14], [-0.5, 0, 0]);
  }

  return {
    mesh: b.build(gl),
    bones: 7,
    pose(out, off, base, s) {
      const run = Math.min(1, s.speed / 3);
      const sw = Math.sin(s.walk * 5) * run;
      const hop = Math.abs(Math.sin(s.walk * 5)) * 0.07 * run + Math.sin(s.t * 2.2) * 0.008;
      const wob = s.dizzy ? Math.sin(s.t * 5) * 0.22 : 0;
      const droop = s.dizzy ? 0.35 : 0;
      bone(out, off, base, 0, 0.2, 0, droop * 0.4, 0, wob, 0, hop, 0);
      bone(out, off + 16, base, 0, 0.75, 0, droop + sw * 0.03, s.dizzy ? Math.sin(s.t * 3) * 0.4 : 0, wob * 1.6, 0, hop, 0);
      bone(out, off + 32, base, -0.34, 0.62, 0, s.air ? 2.6 : sw * 0.9, 0, 0, 0, hop, 0);
      bone(out, off + 48, base, 0.34, 0.62, 0, (s.air ? 2.6 : -sw * 0.9) + s.throwing * 2.4, 0, 0, 0, hop, 0);
      const air = s.air ? 1 : 0; // feet tuck back and ears fly in a jump
      bone(out, off + 64, base, -0.16, 0.2, 0, -sw * 0.8 * (1 - air) - air * 0.9, 0, 0);
      bone(out, off + 80, base, 0.16, 0.2, 0, sw * 0.8 * (1 - air) - air * 0.9, 0, 0);
      bone(out, off + 96, base, 0, 0.4, 0.3, 0, Math.sin(s.t * 6) * 0.25, 0, 0, hop, 0);
    },
  };
}

// First-person paws, seen at the bottom of each player's own view.
export function buildPaws(gl, kind, scarf) {
  const F = FUR[kind];
  const b = new MeshBuilder();
  both((s) => {
    b.bone = s < 0 ? 0 : 1;
    b.ball(F.fur, [s * 0.3, -0.3, -0.62], [0.085, 0.085, 0.17]);
    b.fluff(F.fur, [s * 0.3, -0.3, -0.56], [0.08, 0.08, 0.15], 8, 0.04, s);
    b.ball(F.light, [s * 0.3, -0.29, -0.78], 0.07);
    b.ball(F.inner, [s * 0.3, -0.315, -0.8], [0.035, 0.025, 0.03]);
    b.ball(scarf, [s * 0.3, -0.3, -0.45], [0.095, 0.095, 0.04]);
  });
  return {
    mesh: b.build(gl),
    bones: 2,
    pose(out, off, base, s) {
      const run = Math.min(1, s.speed / 3);
      const bobX = Math.sin(s.walk * 5) * 0.012 * run;
      const bobY = Math.abs(Math.cos(s.walk * 5)) * 0.018 * run;
      const droop = (s.dizzy ? -0.2 : 0) + (s.lift || 0) * 0.07; // paws float up in a jump
      bone(out, off, base, -0.3, -0.3, -0.4, 0, 0, 0, bobX, bobY + droop, 0);
      const th = s.throwing;
      bone(out, off + 16, base, 0.3, -0.3, -0.4, th * 0.5, th * 0.25, 0, bobX - th * 0.06, bobY + droop + th * 0.1, -th * 0.16);
    },
  };
}

// ---------------------------------------------------------------------- orcs

const ORC_LOOKS = {
  grunt: { skin: 0x74b83e, dark: 0x4f8f2c, cloth: 0x8a5a34, pants: 0x4a3a52, hat: 'none', club: 0x8a6034 },
  runner: { skin: 0xb5cf3f, dark: 0x8aa82c, cloth: 0x7a3d5c, pants: 0x35304a, hat: 'bandana', club: 0x8a6034 },
  brute: { skin: 0x3f8a46, dark: 0x2c6a36, cloth: 0x5a5f6e, pants: 0x3a3442, hat: 'helmet', club: 0x5e4630 },
  chief: { skin: 0x3b8f7f, dark: 0x286b60, cloth: 0xb3262e, pants: 0x30283c, hat: 'crown', club: 0x4a3a30 },
  archer: { skin: 0x8fbf4a, dark: 0x6a983a, cloth: 0x3f6a4a, pants: 0x4a3f34, hat: 'hood', club: 0x8a6034, weapon: 'bow' },
  mage: { skin: 0x7fb5a0, dark: 0x5a8f7c, cloth: 0x5a2d82, pants: 0x3a2452, hat: 'wizard', club: 0x6a4a34, weapon: 'staff', trim: 0xc77dff },
  // A necromancer: pale, in a black robe, with a skull on its staff.
  necro: { skin: 0xb9c7ae, dark: 0x8a9a84, cloth: 0x26202e, pants: 0x1c1822, hat: 'cowl', club: 0x9a8f86, weapon: 'staff', trim: 0x8dff4a, skull: true },
  // A captain: a big orc in a red coat, with a very tall feather in his helmet and a flag on his back.
  captain: { skin: 0x4f9a52, dark: 0x35733c, cloth: 0xb3262e, pants: 0x2f2a3c, hat: 'plume', club: 0x5e4630, flag: true },
  // An engineer: blue overalls, a yellow hard hat, a hammer, and a pencil behind one ear.
  engineer: { skin: 0xa5c84a, dark: 0x7fa23a, cloth: 0x3f6ab0, pants: 0x34558c, hat: 'hardhat', club: 0x8a6034, weapon: 'hammer' },
  // A demolition orc: a red waistcoat, goggles, a lit match, and a barrel of powder on its back.
  sapper: { skin: 0x9ac84a, dark: 0x74a23a, cloth: 0x9a2f26, pants: 0x3a3442, hat: 'goggles', club: 0x8a6034, weapon: 'match', barrel: true },
  // A giant: grey and slow, in animal hides, with a carriage strapped to its back for the archers.
  giant: { skin: 0x7f9d8c, dark: 0x5b786a, cloth: 0x6a4a2a, pants: 0x3a302f, hat: 'none', club: 0x4a3a30, howdah: true },
  // The orc on a warg's back. It is built like a grunt, with a spiked cap, and sits down.
  rider: { skin: 0x86b83e, dark: 0x5f8f2c, cloth: 0x5c3f2a, pants: 0x3a302f, hat: 'cap', club: 0x8a6034, rides: true },
};

export function buildOrc(gl, type) {
  const L = ORC_LOOKS[type];
  const b = new MeshBuilder();

  b.bone = 0; // torso
  b.ball(L.cloth, [0, 0.92, 0], [0.44, 0.42, 0.34]);
  b.ball(L.skin, [0, 1.18, 0], [0.47, 0.27, 0.33]);
  b.ball(0x35251a, [0, 0.72, 0], [0.45, 0.07, 0.355]);
  b.ball(0xffd24a, [0, 0.72, -0.345], [0.07, 0.07, 0.03]);
  if (type === 'brute' || type === 'chief') {
    both((s) => b.ball(0x8d8a96, [s * 0.5, 1.3, 0], [0.2, 0.15, 0.22]));
    both((s) => b.tube(0xe9e2cf, [s * 0.52, 1.4, 0], 0.2, 0.05, 0, [0, 0, -s * 0.6], 6));
  }
  if (type === 'chief') {
    b.ball(L.cloth, [0, 0.95, 0.3], [0.5, 0.62, 0.1], [0.12, 0, 0]);
  }
  if (type === 'archer') { // a quiver of arrows on the back
    b.tube(0x6a4a2a, [0.18, 0.75, 0.36], 0.7, 0.1, 0.11, [0, 0, -0.35], 7);
    for (let i = 0; i < 3; i++) b.tube(0xd6402f, [0.36 + i * 0.05, 1.38, 0.33 + (i % 2) * 0.06], 0.16, 0.035, 0.01, [0, 0, -0.35], 4);
  }
  if (L.trim) { // a long robe with a glowing trim
    b.tube(L.cloth, [0, 0.12, 0], 0.75, 0.56, 0.4, [0, 0, 0], 10);
    b.glow = 0.5;
    b.tube(L.trim, [0, 0.1, 0], 0.07, 0.58, 0.57, [0, 0, 0], 10);
    b.glow = 0;
  }
  if (L.flag) {
    // Gold buttons, and a flag on a pole. The flag has a bean on it, so nobody forgets what this is about.
    for (let i = 0; i < 3; i++) b.ball(0xffd24a, [0, 1.12 - i * 0.13, -0.335], 0.035, [0, 0, 0], 6, 4);
    b.tube(0x5e4630, [-0.2, 0.7, 0.36], 2.3, 0.035, 0.03, [0, 0, 0], 5);
    b.box(0xb3262e, [0.12, 2.72, 0.36], [0.62, 0.46, 0.04]);
    b.glow = 0.6;
    b.ball(0x8dff4a, [0.07, 2.72, 0.335], [0.1, 0.085, 0.03], [0, 0, 0.5], 8, 4);
    b.ball(0x8dff4a, [0.17, 2.72, 0.335], [0.1, 0.085, 0.03], [0, 0, -0.5], 8, 4);
    b.glow = 0;
    b.ball(0xffd24a, [-0.2, 3.02, 0.36], 0.06, [0, 0, 0], 6, 4);
  }
  if (L.hat === 'hardhat') { // a tool belt, with a spanner in it
    b.ball(0x6a4a2a, [0, 0.74, 0], [0.47, 0.09, 0.37]);
    b.box(0x8d8a96, [-0.3, 0.68, -0.33], [0.06, 0.26, 0.04], [0, 0, 0.3]);
    b.box(0x5e4630, [0.28, 0.66, -0.33], [0.14, 0.16, 0.06]);
  }
  if (L.barrel) {
    // The barrel, strapped on behind, with the fuse sticking up over one shoulder. The end of it glows.
    b.tube(0x7a3a2a, [0, 0.62, 0.52], 0.42, 0.3, 0.36, [0, 0, 0], 9);
    b.tube(0x7a3a2a, [0, 1.04, 0.52], 0.42, 0.36, 0.3, [0, 0, 0], 9);
    for (const y of [0.7, 1.04, 1.38]) b.tube(IRON, [0, y - 0.03, 0.52], 0.07, 0.375, 0.375, [0, 0, 0], 9);
    b.box(0x35251a, [0, 1.15, 0.3], [0.9, 0.08, 0.1]);
    b.tube(0xd9c9a0, [0.12, 1.44, 0.5], 0.5, 0.025, 0.02, [0.2, 0, -0.35], 4);
    b.glow = 1;
    b.ball(0xffb03a, [0.29, 1.92, 0.4], 0.09, [0, 0, 0], 6, 4);
    b.glow = 0;
  }
  if (L.howdah) {
    // The carriage: a platform on its shoulders, with rails, a red awning post, and straps to hold it on.
    b.box(PLANK, [0, 2.02, 0.42], [1.5, 0.1, 1.05]);
    both((s) => {
      b.box(LOG2, [s * 0.72, 2.24, 0.42], [0.07, 0.4, 1.05]);
      b.box(LOG, [s * 0.72, 2.42, 0.42], [0.1, 0.07, 1.1]);
      b.tube(LOG2, [s * 0.66, 1.2, 0.42], 0.85, 0.06, 0.06, [0, 0, s * 0.12], 5);
      b.box(0x35251a, [s * 0.36, 1.3, 0], [0.09, 0.9, 0.72], [0, 0, s * 0.2]);
    });
    b.box(LOG, [0, 2.42, 0.94], [1.5, 0.07, 0.1]);
    b.box(LOG2, [0, 2.24, 0.94], [1.5, 0.4, 0.06]);
    b.box(BANNER, [0, 2.2, 0.99], [0.5, 0.36, 0.04]);
    addSkull(b, 0, 2.2, 1.04, 0.22);
  }
  if (L.skull) { // a string of little bones across the chest
    for (let i = 0; i < 4; i++) b.ball(0xe9e2cf, [-0.24 + i * 0.16, 1.02 - Math.abs(i - 1.5) * 0.05, -0.34], [0.05, 0.08, 0.04], [0, 0, 0], 6, 4);
  }

  b.bone = 1; // head
  b.ball(L.skin, [0, 1.58, -0.04], [0.36, 0.33, 0.34]);
  b.ball(L.dark, [0, 1.44, -0.12], [0.33, 0.2, 0.3]);
  b.ball(L.dark, [0, 1.56, -0.38], [0.075, 0.065, 0.06]);
  b.box(0x2a1014, [0, 1.42, -0.405], [0.27, 0.045, 0.04]);
  both((s) => {
    b.tube(0xfff6dc, [s * 0.17, 1.44, -0.36], 0.2, 0.055, 0, [-0.15, 0, 0], 6);
    b.tube(L.skin, [s * 0.32, 1.6, 0], 0.32, 0.1, 0, [0, 0, -s * 1.2], 6);
    b.glow = 0.55;
    b.ball(0xfff27a, [s * 0.14, 1.64, -0.3], 0.095);
    b.glow = 0;
    b.ball(0x1a1010, [s * 0.13, 1.63, -0.378], 0.045, [0, 0, 0], 8, 6);
    b.box(0x2a1a12, [s * 0.15, 1.755, -0.335], [0.25, 0.065, 0.08], [0, 0, s * 0.5]);
  });
  if (L.hat === 'bandana') {
    b.ball(0xd6402f, [0, 1.76, -0.02], [0.37, 0.14, 0.35]);
    b.ball(0xd6402f, [0.1, 1.72, 0.36], [0.06, 0.05, 0.14], [0.5, 0, 0]);
  } else if (L.hat === 'helmet') {
    b.ball(0x8d8a96, [0, 1.76, 0], [0.38, 0.2, 0.36]);
    b.tube(0xe9e2cf, [0, 1.9, 0], 0.22, 0.07, 0, [0, 0, 0], 6);
  } else if (L.hat === 'hood') {
    b.ball(L.cloth, [0, 1.7, 0.06], [0.4, 0.3, 0.38]);
    b.tube(L.cloth, [0, 1.86, 0.1], 0.3, 0.2, 0, [0.9, 0, 0], 7);
  } else if (L.hat === 'wizard') {
    b.ball(L.cloth, [0, 1.8, 0], [0.5, 0.06, 0.5]);
    b.tube(L.cloth, [0, 1.8, 0], 0.5, 0.3, 0.16, [0.12, 0, 0], 9);
    b.tube(L.cloth, [0, 2.28, 0.06], 0.4, 0.16, 0, [0.7, 0, 0], 8);
    b.glow = 0.8;
    b.ball(0xffd24a, [0, 1.98, -0.26], 0.06);
    b.glow = 0;
    b.fluff(0xe9e2cf, [0, 1.3, -0.3], [0.16, 0.2, 0.08], 6, 0.09, 2); // a wispy beard
  } else if (L.hat === 'cowl') {
    // A deep black hood, with a pair of bat ears.
    b.ball(L.cloth, [0, 1.7, 0.08], [0.43, 0.34, 0.42]);
    b.tube(L.cloth, [0, 1.84, 0.14], 0.42, 0.24, 0, [1.1, 0, 0], 7);
    both((s) => b.tube(L.cloth, [s * 0.26, 1.9, 0.02], 0.3, 0.1, 0, [0, 0, -s * 0.35], 5));
  } else if (L.hat === 'plume') {
    // A helmet with a feather that is far too tall. He thinks it looks splendid.
    b.ball(0x8d8a96, [0, 1.76, 0], [0.38, 0.2, 0.36]);
    b.ball(0xffd24a, [0, 1.74, -0.02], [0.395, 0.05, 0.375]);
    for (let i = 0; i < 6; i++) {
      b.ball(i % 2 ? 0xff8fc8 : 0xff4d8a, [0, 1.98 + i * 0.16, 0.02 + i * i * 0.022], [0.09 - i * 0.008, 0.13, 0.13 - i * 0.012], [0.25 + i * 0.12, 0, 0], 8, 5);
    }
  } else if (L.hat === 'hardhat') {
    b.ball(0xffd24a, [0, 1.76, 0], [0.39, 0.22, 0.38]);
    b.ball(0xffd24a, [0, 1.72, -0.2], [0.34, 0.035, 0.3]);
    b.box(0xe8a92a, [0, 1.93, 0], [0.07, 0.1, 0.6]);
    b.tube(0xffe14d, [0.37, 1.6, 0.12], 0.34, 0.022, 0.022, [-1.35, 0, 0], 5); // the pencil
    b.tube(0x35251a, [0.37, 1.675, -0.21], 0.06, 0.022, 0, [-1.35, 0, 0], 5);
  } else if (L.hat === 'goggles') {
    // A leather cap, and goggles pushed up on the forehead.
    b.ball(0x5c3f2a, [0, 1.76, 0.02], [0.38, 0.19, 0.36]);
    b.box(0x35251a, [0, 1.8, -0.2], [0.7, 0.07, 0.3]);
    both((s) => {
      b.tube(0x8d8a96, [s * 0.13, 1.8, -0.3], 0.08, 0.1, 0.1, [-Math.PI / 2, 0, 0], 8);
      b.glow = 0.7;
      b.ball(0x8fe6ff, [s * 0.13, 1.8, -0.38], [0.075, 0.075, 0.02], [0, 0, 0], 8, 4);
      b.glow = 0;
    });
  } else if (L.hat === 'cap') {
    b.ball(0x5c3f2a, [0, 1.78, 0], [0.37, 0.16, 0.35]);
    b.tube(0xe9e2cf, [0, 1.88, 0], 0.2, 0.06, 0, [0, 0, 0], 5);
  } else if (L.hat === 'crown') {
    b.tube(0xffd24a, [0, 1.8, -0.02], 0.14, 0.3, 0.33, [0, 0, 0], 10);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      b.tube(0xffd24a, [Math.sin(a) * 0.3, 1.93, Math.cos(a) * 0.3 - 0.02], 0.16, 0.06, 0, [0, 0, 0], 5);
    }
    both((s) => b.tube(0xe9e2cf, [s * 0.36, 1.72, 0], 0.4, 0.09, 0, [-0.3, 0, -s * 0.9], 6));
    b.glow = 0.6;
    b.ball(0xff5a4d, [0, 1.87, -0.33], 0.05);
    b.glow = 0;
  }

  b.bone = 2; // left arm
  b.tube(L.skin, [-0.52, 1.2, 0], 0.6, 0.13, 0.11, [Math.PI, 0, 0], 8);
  b.ball(L.skin, [-0.52, 0.56, 0], 0.15);
  if (L.weapon === 'bow') {
    // The bow lies along the arm here, so that it stands upright when the arm is raised to shoot.
    b.tube(L.club, [-0.52, 0.5, 0], 0.62, 0.04, 0.02, [1.25, 0, 0], 6);
    b.tube(L.club, [-0.52, 0.5, 0], 0.62, 0.04, 0.02, [-1.25, 0, 0], 6);
    b.tube(0xe9e2cf, [-0.52, 0.7, -0.58], 1.16, 0.008, 0.008, [Math.PI / 2, 0, 0], 4);
  }
  b.bone = 3; // right arm and weapon
  b.tube(L.skin, [0.52, 1.2, 0], 0.6, 0.13, 0.11, [Math.PI, 0, 0], 8);
  b.ball(L.skin, [0.52, 0.56, 0], 0.15);
  if (L.weapon === 'staff' && L.skull) {
    // A crooked staff with a skull on top. Its eyes glow.
    b.tube(L.club, [0.52, 0.02, -0.12], 2.0, 0.05, 0.04, [0, 0, 0], 6);
    b.ball(0xe9e2cf, [0.52, 2.2, -0.12], [0.17, 0.16, 0.17]);
    b.ball(0xe9e2cf, [0.52, 2.06, -0.17], [0.11, 0.08, 0.1]);
    b.glow = 1;
    both((s) => b.ball(L.trim, [0.52 + s * 0.07, 2.21, -0.27], 0.045, [0, 0, 0], 6, 4));
    b.glow = 0;
  } else if (L.weapon === 'staff') {
    b.tube(L.club, [0.52, 0.02, -0.12], 2.0, 0.05, 0.04, [0, 0, 0], 6);
    b.tube(L.club, [0.52, 1.95, -0.12], 0.2, 0.04, 0.12, [0, 0, 0], 6);
    b.glow = 1;
    b.ball(L.trim, [0.52, 2.27, -0.12], 0.16);
    b.glow = 0;
  } else if (L.weapon === 'match') {
    // A match as long as its arm, already lit.
    b.tube(L.club, [0.52, 0.5, 0.06], 0.7, 0.035, 0.03, [-1.2, 0, 0], 5);
    b.glow = 1;
    b.ball(0xffb03a, [0.52, 0.5 + 0.26, 0.06 - 0.66], 0.1, [0, 0, 0], 6, 4);
    b.glow = 0;
  } else if (L.weapon === 'hammer') {
    b.tube(L.club, [0.52, 0.5, 0.06], 0.9, 0.05, 0.05, [-1.2, 0, 0], 6);
    b.box(0x8d8a96, [0.52, 0.5 + 0.31, 0.06 - 0.8], [0.2, 0.2, 0.48], [-1.2 + Math.PI / 2, 0, 0]);
  } else if (!L.weapon) {
    b.tube(L.club, [0.52, 0.5, 0.06], 1.0, 0.06, 0.17, [-1.2, 0, 0], 8);
    b.ball(L.club, [0.52, 0.5 + 0.36, 0.06 - 0.93], 0.19);
  }
  if (type === 'brute' || type === 'chief' || type === 'giant') {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      b.tube(0xe9e2cf, [0.52 + Math.cos(a) * 0.15, 0.86 + Math.sin(a) * 0.15, -0.87], 0.16, 0.05, 0, [-1.2 + Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2], 5);
    }
  }

  both((s) => { // legs
    b.bone = s < 0 ? 4 : 5;
    b.tube(L.pants, [s * 0.2, 0.08, 0], 0.56, 0.15, 0.18, [0, 0, 0], 8);
    b.ball(0x35251a, [s * 0.2, 0.09, -0.06], [0.17, 0.1, 0.25]);
  });

  return {
    mesh: b.build(gl),
    bones: 6,
    pose(out, off, base, s) {
      const sw = Math.sin(s.walk * 4.2);
      const bob = Math.abs(Math.cos(s.walk * 4.2)) * 0.06;
      const wob = s.stun ? Math.sin(s.t * 14) * 0.2 : 0;
      const hit = Math.sin(s.attack * Math.PI);
      if (L.weapon === 'bow') {
        // Raise the bow, draw, and loose.
        const aim = Math.min(1, s.attack * 2.2);
        bone(out, off, base, 0, 0.6, 0, -0.08, aim * 0.5, wob + sw * 0.05, 0, bob, 0);
        bone(out, off + 16, base, 0, 1.3, 0, -0.04, wob, wob * 1.5, 0, bob, 0);
        bone(out, off + 32, base, -0.52, 1.2, 0, sw * 0.7 * (1 - aim) + aim * 1.55, aim * 0.5, 0, 0, bob, 0);
        bone(out, off + 48, base, 0.52, 1.2, 0, -sw * 0.5 * (1 - aim) + aim * 1.2, aim * 0.5, 0, 0, bob, aim * 0.25);
      } else if (L.weapon === 'staff') {
        // Lift the staff high to cast.
        bone(out, off, base, 0, 0.6, 0, -0.1 + hit * 0.12, 0, wob + sw * 0.04, 0, bob, 0);
        bone(out, off + 16, base, 0, 1.3, 0, -0.06 + hit * 0.3, wob, wob * 1.5, 0, bob, 0);
        bone(out, off + 32, base, -0.52, 1.2, 0, sw * 0.5 + hit * 2.4, 0, 0, 0, bob, 0);
        bone(out, off + 48, base, 0.52, 1.2, 0, 0.25 + hit * 0.5, 0, 0, 0, bob + hit * 0.45, 0);
      } else {
        bone(out, off, base, 0, 0.6, 0, -0.12 - hit * 0.15, 0, wob + sw * 0.05, 0, bob, 0);
        bone(out, off + 16, base, 0, 1.3, 0, -0.06 - hit * 0.2 + Math.sin(s.walk * 8.4) * 0.03, wob, wob * 1.5, 0, bob, 0);
        bone(out, off + 32, base, -0.52, 1.2, 0, sw * 0.7, 0, 0, 0, bob, 0);
        bone(out, off + 48, base, 0.52, 1.2, 0, -sw * 0.35 + hit * 1.7 - 0.2, 0, 0, 0, bob, 0);
      }
      if (L.rides) {
        // Sitting astride: knees up and out, to grip the wolf.
        bone(out, off + 64, base, -0.2, 0.62, 0, 1.25, 0, 0.5);
        bone(out, off + 80, base, 0.2, 0.62, 0, 1.25, 0, -0.5);
        return;
      }
      bone(out, off + 64, base, -0.2, 0.62, 0, -sw * 0.65, 0, 0);
      bone(out, off + 80, base, 0.2, 0.62, 0, sw * 0.65, 0, 0);
    },
  };
}

// A bat. It is built around its own middle, and the renderer holds it up in the air.
// Bones: body, left wing, right wing.
export function buildBat(gl) {
  const FUR = 0x3a2c4a, WING = 0x57406e, EAR = 0x2a2036;
  const b = new MeshBuilder();
  b.bone = 0;
  b.ball(FUR, [0, 0, 0], [0.17, 0.19, 0.2]);
  b.fluff(FUR, [0, 0, 0.02], [0.16, 0.17, 0.18], 7, 0.07, 4);
  both((s) => {
    b.tube(EAR, [s * 0.09, 0.12, -0.06], 0.2, 0.06, 0, [0, 0, -s * 0.3], 5);
    b.glow = 1;
    b.ball(0xff5a3a, [s * 0.07, 0.04, -0.18], 0.035, [0, 0, 0], 6, 4);
    b.glow = 0;
    b.tube(0xfff6dc, [s * 0.04, -0.07, -0.17], 0.07, 0.018, 0, [Math.PI, 0, 0], 4);
  });
  both((s) => {
    b.bone = s < 0 ? 1 : 2;
    b.ball(WING, [s * 0.42, 0.02, 0.02], [0.3, 0.025, 0.2], [0, 0, 0], 8, 5);
    b.ball(WING, [s * 0.78, 0.02, 0.06], [0.2, 0.02, 0.14], [0, s * 0.3, 0], 8, 5);
    b.tube(EAR, [s * 0.12, 0.03, -0.08], 0.8, 0.03, 0.01, [0, 0, -s * Math.PI / 2], 4);
  });
  return {
    mesh: b.build(gl),
    bones: 3,
    pose(out, off, base, s) {
      const flap = Math.sin(s.t * 19 + s.phase) * 0.75;
      const bob = Math.sin(s.t * 19 + s.phase + 1.6) * 0.06;
      const wob = s.stun ? Math.sin(s.t * 14) * 0.5 : 0;
      bone(out, off, base, 0, 0, 0, -0.25, 0, wob, 0, bob, 0);
      bone(out, off + 16, base, -0.12, 0, 0, 0, 0, flap, 0, bob, 0);
      bone(out, off + 32, base, 0.12, 0, 0, 0, 0, -flap, 0, bob, 0);
    },
  };
}

// A warg: a big, shaggy wolf with burning eyes. Bones: body, head, four legs, tail.
export function buildWarg(gl) {
  const FUR = 0x5f5a6a, DARK = 0x3c3846, PALE = 0x9a94a6;
  const b = new MeshBuilder();

  b.bone = 0; // body
  b.ball(FUR, [0, 0.74, 0.12], [0.33, 0.32, 0.62]);
  b.ball(DARK, [0, 0.9, -0.28], [0.31, 0.29, 0.32]);
  b.ball(PALE, [0, 0.6, 0.05], [0.24, 0.2, 0.5]);
  for (let i = 0; i < 5; i++) b.tube(DARK, [0, 1.02 - i * 0.02, -0.42 + i * 0.2], 0.24, 0.09, 0, [0.5, 0, 0], 5); // hackles

  b.bone = 1; // head
  b.ball(FUR, [0, 0.98, -0.72], [0.25, 0.23, 0.27]);
  b.ball(PALE, [0, 0.9, -1.0], [0.13, 0.11, 0.21]);
  b.ball(INK, [0, 0.94, -1.2], 0.05, [0, 0, 0], 6, 4);
  b.box(0x2a1014, [0, 0.83, -1.0], [0.2, 0.035, 0.3]);
  both((s) => {
    b.tube(DARK, [s * 0.15, 1.12, -0.64], 0.26, 0.085, 0, [0.25, 0, -s * 0.3], 5);
    b.tube(0xfff6dc, [s * 0.08, 0.84, -1.12], 0.11, 0.03, 0, [Math.PI, 0, 0], 5);
    b.glow = 0.95;
    b.ball(0xff5a3a, [s * 0.13, 1.04, -0.91], 0.05, [0, 0, 0], 6, 4);
    b.glow = 0;
    b.box(DARK, [s * 0.13, 1.1, -0.9], [0.14, 0.035, 0.07], [0, 0, s * 0.45]);
  });

  [[-0.2, -0.3], [0.2, -0.3], [-0.2, 0.52], [0.2, 0.52]].forEach(([x, z], i) => { // legs
    b.bone = 2 + i;
    b.tube(FUR, [x, 0.04, z], 0.66, 0.075, 0.12, [0, 0, 0], 7);
    b.ball(DARK, [x, 0.06, z - 0.05], [0.1, 0.07, 0.14]);
  });

  b.bone = 6; // tail
  b.tube(DARK, [0, 0.82, 0.66], 0.55, 0.1, 0.03, [1.25, 0, 0], 6);
  b.fluff(DARK, [0, 0.95, 1.0], [0.07, 0.07, 0.12], 4, 0.07, 5);

  return {
    mesh: b.build(gl),
    bones: 7,
    pose(out, off, base, s) {
      const ph = s.walk * 3.4;
      const wob = s.stun ? Math.sin(s.t * 14) * 0.2 : 0;
      const bite = Math.sin(s.attack * Math.PI);
      const bob = Math.abs(Math.sin(ph)) * 0.09;
      bone(out, off, base, 0, 0.74, 0, Math.sin(ph * 2) * 0.07 - bite * 0.2, 0, wob, 0, bob + bite * 0.25, -bite * 0.3);
      bone(out, off + 16, base, 0, 0.95, -0.5, -bite * 0.5 + Math.sin(ph * 2 + 1) * 0.06, wob, wob, 0, bob + bite * 0.3, -bite * 0.45);
      for (let i = 0; i < 4; i++) {
        const x = i % 2 ? 0.2 : -0.2, z = i > 1 ? 0.52 : -0.3;
        const sw = Math.sin(ph * 2 + (i > 1 ? 2.2 : 0) + (i % 2) * 0.5) * 0.85;
        bone(out, off + 32 + i * 16, base, x, 0.7, z, sw, 0, 0, 0, bite * 0.2, 0);
      }
      bone(out, off + 96, base, 0, 0.82, 0.66, Math.sin(ph * 2) * 0.2 - 0.2, Math.sin(s.t * 5) * 0.3, 0, 0, bob, 0);
    },
  };
}

// ------------------------------------------------------------------- unicorn

export function buildUnicorn(gl) {
  const PINK = 0xff8fc8, LIGHT = 0xffc9e6, GOLD = 0xffd24a, HOOF = 0xb06ad9;
  const b = new MeshBuilder();

  b.bone = 0; // body
  b.ball(PINK, [0, 1.2, 0.1], [0.52, 0.5, 0.85]);
  b.fluff(LIGHT, [0, 1.22, -0.52], [0.36, 0.34, 0.26], 9, 0.17, 4);
  b.fluff(PINK, [0, 1.25, 0.2], [0.5, 0.46, 0.7], 14, 0.16, 5);
  b.glow = 0.7; // the sacred bean, glowing in its belly
  both((s) => b.ball(0x9dff5a, [s * 0.5, 1.08, 0.2], [0.07, 0.13, 0.19]));
  b.glow = 0;

  b.bone = 1; // neck and head
  b.tube(PINK, [0, 1.3, -0.5], 0.85, 0.27, 0.2, [-0.6, 0, 0]);
  b.ball(PINK, [0, 2.08, -1.12], [0.25, 0.25, 0.4], [-0.3, 0, 0]);
  b.ball(LIGHT, [0, 1.97, -1.42], [0.17, 0.15, 0.16]);
  both((s) => {
    b.ball(0x8a3a6a, [s * 0.07, 1.98, -1.57], 0.025, [0, 0, 0], 6, 4);
    b.ball(WHITE, [s * 0.2, 2.17, -1.2], 0.1);
    b.ball(0x5a2a8a, [s * 0.235, 2.17, -1.255], 0.066);
    b.glow = 1;
    b.ball(WHITE, [s * 0.25, 2.2, -1.3], 0.022, [0, 0, 0], 6, 4);
    b.glow = 0;
    b.box(INK, [s * 0.245, 2.265, -1.2], [0.025, 0.03, 0.16], [0, 0, s * 0.2]);
    b.tube(PINK, [s * 0.14, 2.26, -0.95], 0.26, 0.085, 0, [0, 0, -s * 0.3], 6);
    b.ball(0xff9db5, [s * 0.2, 2.02, -1.34], [0.04, 0.04, 0.05]);
  });
  b.glow = 0.45;
  b.tube(GOLD, [0, 2.28, -1.15], 0.66, 0.085, 0, [-0.45, 0, 0], 8);
  b.glow = 0.2;
  for (let i = 1; i <= 3; i++) {
    const f = i * 0.2;
    b.ball(0xe8a92a, [0, 2.28 + Math.cos(0.45) * 0.66 * f, -1.15 - Math.sin(0.45) * 0.66 * f], [0.09 * (1 - f * 0.8), 0.025, 0.09 * (1 - f * 0.8)], [-0.45, 0, 0], 8, 4);
  }
  b.glow = 0;
  RAINBOW.forEach((c, i) => { // mane
    const f = i / 5;
    b.ball(c, [0, 2.38 - f * 0.85, -0.92 + f * 0.62], 0.21 - f * 0.03);
    b.ball(c, [0.12, 2.3 - f * 0.85, -0.85 + f * 0.62], 0.13);
  });
  RAINBOW.forEach((c, i) => b.ball(c, [(i - 2.5) * 0.045, 2.34, -1.08 - (i % 2) * 0.05], 0.09)); // forelock

  const legs = [[-0.28, -0.45], [0.28, -0.45], [-0.28, 0.65], [0.28, 0.65]];
  legs.forEach(([x, z], i) => {
    b.bone = 2 + i;
    b.tube(PINK, [x, 0.12, z], 0.9, 0.125, 0.16, [0, 0, 0], 8);
    b.tube(HOOF, [x, 0, z], 0.17, 0.165, 0.15, [0, 0, 0], 8);
    b.fluff(LIGHT, [x, 0.22, z], [0.13, 0.05, 0.13], 5, 0.07, i);
  });

  b.bone = 6; // tail
  const tail = [[1.4, 1.0], [1.32, 1.2], [1.14, 1.36], [0.92, 1.43], [0.7, 1.41], [0.5, 1.33]];
  tail.forEach(([y, z], i) => b.ball(RAINBOW[i], [0, y, z], 0.21 - i * 0.015));

  return {
    mesh: b.build(gl),
    bones: 7,
    pose(out, off, base, s) {
      const ram = s.ram;
      const breathe = Math.sin(s.t * 2) * 0.025;
      bone(out, off, base, 0, 1.2, 0, ram ? -0.14 : 0, 0, 0, 0, breathe, 0);
      const headPitch = ram ? -0.75 : Math.sin(s.t * 1.3) * 0.05 + s.zap * 0.35;
      bone(out, off + 16, base, 0, 1.4, -0.5, headPitch, ram ? 0 : Math.sin(s.t * 0.7) * 0.18, 0, 0, breathe, 0);
      for (let i = 0; i < 4; i++) {
        const gallop = ram ? Math.sin(s.t * 34 + (i % 2) * Math.PI + (i > 1 ? 1.2 : 0)) * 0.75 : 0;
        const paw = !ram && i === 1 ? Math.max(0, Math.sin(s.t * 0.9)) * Math.max(0, Math.sin(s.t * 7)) * 0.5 : 0;
        const x = i % 2 ? 0.28 : -0.28, z = i > 1 ? 0.65 : -0.45;
        bone(out, off + 32 + i * 16, base, x, 1.0, z, gallop + paw, 0, 0);
      }
      bone(out, off + 96, base, 0, 1.35, 0.9, Math.sin(s.t * 1.7) * 0.1 - (ram ? 0.6 : 0), Math.sin(s.t * 2.3) * 0.4, 0, 0, breathe, 0);
    },
  };
}

// ------------------------------------------------------------- dragon towers

// No dragon is red. Red is the orcs' color, on the radar and off it.
const DRAGON_LOOKS = {
  ember: { body: 0xffdc3c, belly: 0xfff6cf, wing: 0xff9d2e, mane: 0xffffff }, // the yellow of a candle flame
  frost: { body: 0x62c8ff, belly: 0xe9fbff, wing: 0x3a8fe0, mane: 0xffffff },
  boom: { body: 0xa070ff, belly: 0xffd3f4, wing: 0x7040d0, mane: 0xffe6fb },
  cyborg: { body: 0x35c9a8, belly: 0xd5fff2, wing: 0x56627a, mane: 0xf2fffb, cyborg: true },
  mother: { body: 0xf2b632, belly: 0xfff3c9, wing: 0xe07f2a, mane: 0xffffff, mother: true },
};
export const DRAGON_COLORS = { ember: 0xffdc3c, frost: 0x62c8ff, boom: 0xa070ff, cyborg: 0x2ee6c0, mother: 0xf2b632 };
const BABY_LOOK = { body: 0xffd766, belly: 0xfff8dc, wing: 0xf09a3e, mane: 0xffffff };
const EGG = 0xfff3dc;
const STEEL = 0x6b7686, IRON = 0x2a3038, NEON = 0x2ee6c0, LASER = 0xff3b5c;

const scratch = new Float32Array(16);

// The dragon itself, sitting 1.78 above the ground as it does on a roost. It is made in parts,
// so that a super dragon can have three heads.
function dragonBody(b, L, bone) {
  b.bone = bone;
  b.ball(L.body, [0, 2.15, 0.05], [0.4, 0.42, 0.48]);
  b.ball(L.belly, [0, 2.08, -0.2], [0.3, 0.33, 0.3]);
  both((s) => b.ball(L.body, [s * 0.22, 1.83, -0.3], [0.13, 0.09, 0.19]));
  const tail = [[0, 1.98, 0.52, 0.2], [0.2, 1.9, 0.74, 0.16], [0.44, 1.87, 0.76, 0.13], [0.62, 1.87, 0.62, 0.1]];
  for (const [x, y, z, r] of tail) b.ball(L.body, [x, y, z], r);
  b.fluff(L.mane, [0.7, 1.9, 0.5], [0.08, 0.08, 0.08], 5, 0.07, 6);
  for (let i = 0; i < 3; i++) b.tube(L.spines ? L.spines[i] : L.wing, [0, 2.48 - i * 0.16, 0.3 + i * 0.1], 0.18, 0.07, 0, [0.9 + i * 0.25, 0, 0], 5);
  if (L.mother) { // a pink ribbon at her neck
    b.ball(0xff8fc8, [0, 2.44, -0.14], [0.27, 0.07, 0.27]);
    both((s) => b.ball(0xff8fc8, [s * 0.14, 2.4, -0.42], [0.12, 0.08, 0.05], [0, 0, s * 0.5]));
  }
  if (!L.cyborg) return;
  // The machine half: a chest panel with lights, pipes, and a jet at the back.
  b.box(IRON, [0, 2.12, -0.4], [0.34, 0.26, 0.1]);
  b.glow = 1;
  for (let i = 0; i < 3; i++) b.ball(i === 1 ? LASER : NEON, [(i - 1) * 0.1, 2.13, -0.46], 0.036, [0, 0, 0], 6, 4);
  b.glow = 0;
  both((s) => {
    b.tube(STEEL, [s * 0.3, 2.28, 0.05], 0.24, 0.06, 0.06, [0, 0, -s * 1.3], 6);
    b.ball(IRON, [s * 0.33, 2.02, -0.12], 0.05, [0, 0, 0], 6, 4);
    b.ball(IRON, [s * 0.36, 2.2, 0.22], 0.05, [0, 0, 0], 6, 4);
  });
  // One steel shoulder and one steel foot.
  b.ball(STEEL, [0.3, 2.34, -0.12], [0.2, 0.19, 0.22]);
  b.ball(STEEL, [0.22, 1.83, -0.3], [0.15, 0.11, 0.21]);
  b.tube(STEEL, [0, 2.3, 0.4], 0.3, 0.1, 0.14, [1.25, 0, 0], 8);
  b.glow = 1;
  b.ball(NEON, [0, 2.38, 0.66], 0.09, [0, 0, 0], 6, 4);
  b.glow = 0;
}

function dragonHead(b, L, bone) {
  b.bone = bone;
  b.ball(L.body, [0, 2.55, -0.2], [0.22, 0.3, 0.22]);
  b.ball(L.body, [0, 2.86, -0.35], [0.31, 0.28, 0.36]);
  b.ball(L.body, [0, 2.79, -0.68], [0.21, 0.16, 0.2]);
  b.fluff(L.mane, [0, 3.03, -0.12], [0.2, 0.13, 0.24], 7, 0.1, 7);
  both((s) => {
    b.ball(INK, [s * 0.08, 2.83, -0.865], 0.025, [0, 0, 0], 6, 4);
    b.ball(WHITE, [s * 0.17, 2.96, -0.56], 0.105);
    b.ball(INK, [s * 0.18, 2.96, -0.635], 0.058);
    b.glow = 1;
    b.ball(WHITE, [s * 0.2, 2.99, -0.685], 0.02, [0, 0, 0], 6, 4);
    b.glow = 0;
    b.tube(L.belly, [s * 0.16, 3.06, -0.2], 0.3, 0.07, 0, [0.55, 0, -s * 0.25], 6);
    b.ball(0xff9db5, [s * 0.25, 2.82, -0.55], [0.05, 0.04, 0.05]);
  });
  if (!L.cyborg) return;
  // A steel plate over half the face, a red lens for an eye, and an aerial.
  b.ball(STEEL, [0.14, 2.93, -0.42], [0.2, 0.22, 0.3]);
  b.tube(IRON, [0.19, 2.96, -0.6], 0.13, 0.09, 0.085, [-Math.PI / 2, 0, 0], 8);
  b.glow = 1;
  b.ball(LASER, [0.19, 2.96, -0.735], 0.062, [0, 0, 0], 8, 6);
  b.glow = 0;
  b.ball(IRON, [0.3, 3.05, -0.3], 0.04, [0, 0, 0], 6, 4);
  b.ball(IRON, [0.31, 2.84, -0.34], 0.04, [0, 0, 0], 6, 4);
  b.box(STEEL, [0, 2.7, -0.72], [0.3, 0.07, 0.2]);
  b.tube(IRON, [-0.12, 3.1, -0.1], 0.42, 0.018, 0.012, [0.2, 0, 0.15], 4);
  b.glow = 1;
  b.ball(NEON, [-0.183, 3.51, -0.02], 0.05, [0, 0, 0], 6, 4);
  b.glow = 0;
}

function dragonWings(b, L, left, right) {
  both((s) => {
    b.bone = s < 0 ? left : right;
    b.ball(L.wing, [s * 0.72, 2.52, 0.18], [0.46, 0.3, 0.05], [0, 0, s * 0.35]);
    b.tube(L.body, [s * 0.3, 2.36, 0.14], 0.85, 0.05, 0.025, [0, 0, -s * 1.15], 5);
    b.ball(L.wingTip || L.wing, [s * 1.02, 2.4, 0.2], [0.24, 0.2, 0.04], [0, 0, s * 0.7]);
    if (L.cyborg) { // a strip of light along each wing
      b.glow = 1;
      b.tube(NEON, [s * 0.34, 2.4, 0.09], 0.8, 0.022, 0.012, [0, 0, -s * 1.15], 4);
      b.glow = 0;
    }
  });
}

// A whole dragon. It uses four bones starting at `first`: body, head, left wing, right wing.
function addDragon(b, L, first) {
  dragonBody(b, L, first);
  dragonHead(b, L, first + 1);
  dragonWings(b, L, first + 2, first + 3);
}

// How a dragon looks at each stage of its growth: see STAGES in the config. The stages have
// to be told apart from across the clearing, so each has a shape of its own, not just a size.
// `size` is the whole dragon, and `head` and `wing` are those parts next to the rest of it.
// A hatchling is small, with the big head and stubby wings of a baby, and it has not yet
// climbed out of its eggshell. A grown dragon is big, with wide wings, horns, and a collar.
const STAGE_LOOKS = [
  { size: 0.74, head: 1.2, wing: 0.55 },
  { size: 1.0, head: 1, wing: 1 },
  { size: 1.3, head: 1, wing: 1.45 },
];
const GOLD = 0xffd24a, SHELL = 0xfff3dc;

// What a hatchling still has on: most of its egg, which moves with its body, so that only its
// head and the tips of its wings stick out, and a bit of shell for a hat, which moves with its head.
function dragonShell(b, bodyBone, headBone) {
  b.bone = bodyBone;
  b.ball(SHELL, [0, 2.06, 0], [0.57, 0.43, 0.57], [0, 0, 0], 14, 10);
  // The broken edge, all points.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    b.tube(SHELL, [Math.sin(a) * 0.4, 2.32, Math.cos(a) * 0.4], 0.2 + (i % 3) * 0.06, 0.13, 0, [0, a, 0.35], 5);
  }
  [[0.5, 0.2, 0xff8fc8], [1.7, -0.05, GOLD], [2.9, 0.16, 0xff8fc8], [4.1, -0.1, GOLD], [5.3, 0.12, 0xff8fc8]].forEach(([a, up, color]) => {
    const r = 0.57 * Math.sqrt(1 - (up / 0.43) ** 2);
    b.ball(color, [Math.sin(a) * r, 2.06 + up, Math.cos(a) * r], 0.07, [0, 0, 0], 6, 4);
  });
  b.bone = headBone;
  b.ball(SHELL, [0, 3.2, -0.3], [0.27, 0.15, 0.27], [0.25, 0, 0.12], 10, 6);
  b.ball(0xff8fc8, [0.1, 3.3, -0.4], 0.05, [0, 0, 0], 6, 4);
}

// What only a grown dragon has: a gold collar with a gem, long gold spines down its back and
// a gold tip to its tail, which move with its body, and a pair of gold horns on its head.
function dragonGrown(b, L, bodyBone, headBone) {
  b.bone = bodyBone;
  b.ball(GOLD, [0, 2.5, -0.15], [0.3, 0.06, 0.3]);
  b.glow = 0.8;
  b.ball(L.body, [0, 2.47, -0.45], 0.075, [0, 0, 0], 8, 6);
  b.glow = 0;
  for (let i = 0; i < 3; i++) b.tube(GOLD, [0, 2.5 - i * 0.16, 0.3 + i * 0.1], 0.36, 0.085, 0, [0.9 + i * 0.25, 0, 0], 5);
  b.tube(GOLD, [0.66, 1.87, 0.58], 0.3, 0.13, 0, [-1.2, 0.9, 0], 5);
  b.bone = headBone;
  both((s) => {
    b.tube(GOLD, [s * 0.22, 3.0, -0.24], 0.36, 0.095, 0.06, [0.7, 0, -s * 0.75], 6);
    b.tube(GOLD, [s * 0.455, 3.2, -0.07], 0.3, 0.06, 0, [0.25, 0, -s * 0.15], 6);
  });
}

export function buildTower(gl, type) {
  const L = DRAGON_LOOKS[type];
  const STONE = 0x9a96a6, STONE2 = 0x7f7b8c;
  const b = new MeshBuilder();

  b.bone = 0; // the roost
  b.tube(STONE2, [0, 0, 0], 0.36, 1.02, 0.9, [0, 0, 0], 12);
  b.tube(STONE, [0, 0.36, 0], 1.14, 0.8, 0.7, [0, 0, 0], 12);
  b.tube(STONE2, [0, 1.5, 0], 0.22, 0.88, 0.88, [0, 0, 0], 12);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    b.box(STONE, [Math.sin(a) * 0.76, 1.82, Math.cos(a) * 0.76], [0.34, 0.24, 0.2], [0, a, 0]);
  }
  b.box(0x3a2c3a, [0, 0.72, -0.76], [0.36, 0.7, 0.1]);
  b.ball(0x3a2c3a, [0, 1.07, -0.745], [0.18, 0.14, 0.05]);
  b.ball(0x9a7a44, [0, 1.74, 0], [0.7, 0.13, 0.7]);
  b.ball(L.body, [0, 0.95, 0.7], [0.1, 0.32, 0.03]); // a little banner in the dragon's color
  b.ball(L.body, [0.62, 0.95, -0.3], [0.03, 0.32, 0.1], [0, -0.45, 0]);
  b.ball(L.body, [-0.62, 0.95, -0.3], [0.03, 0.32, 0.1], [0, 0.45, 0]);
  if (L.mother) {
    // A mother dragon's roost is a nest, with eggs waiting their turn.
    b.fluff(0xb08a4a, [0, 1.8, 0], [0.74, 0.06, 0.74], 14, 0.13, 3);
    [[0.52, -0.22, 0.2], [-0.5, -0.3, -0.25], [0.3, 0.52, 0.1], [-0.38, 0.5, -0.15]].forEach(([x, z, tilt], i) => {
      b.ball(EGG, [x, 1.97, z], [0.12, 0.16, 0.12], [0, 0, tilt], 8, 6);
      b.ball(i % 2 ? 0xff8fc8 : 0xf2b632, [x + 0.03, 2.03, z - 0.09], 0.035, [0, 0, 0], 6, 4);
    });
  }

  addDragon(b, L, 1);
  // The parts that come and go as the dragon grows, each on a bone of its own: the hatchling's
  // shell (bones 5 and 6), and the grown dragon's gold (7 and 8). The roost shows the stage
  // too, for anyone looking at it from the side the dragon faces away from: a gold band once
  // the dragon has grown once (bone 9), and another, with gold battlements, when it is fully grown (10).
  dragonShell(b, 5, 6);
  dragonGrown(b, L, 7, 8);
  b.bone = 9;
  b.tube(GOLD, [0, 1.22, 0], 0.13, 0.775, 0.765, [0, 0, 0], 14);
  b.bone = 10;
  b.tube(GOLD, [0, 0.62, 0], 0.13, 0.83, 0.82, [0, 0, 0], 14);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    b.box(GOLD, [Math.sin(a) * 0.76, 1.97, Math.cos(a) * 0.76], [0.38, 0.07, 0.24], [0, a, 0]);
  }

  return {
    mesh: b.build(gl),
    bones: 11,
    pose(out, off, base, s) {
      copy(out, off, base);
      const stage = STAGE_LOOKS[s.level] || STAGE_LOOKS[0];
      const size = stage.size;
      // A part that this stage does not have is put away, deep under the ground.
      const show = (i, on, like) => {
        if (on) copy(out, off + i * 16, out, off + like * 16);
        else { copy(out, off + i * 16, base); translate(out, off + i * 16, 0, -1e4, 0); }
      };
      copy(scratch, 0, base);
      translate(scratch, 0, 0, 1.78, 0);
      rotY(scratch, 0, s.aim);
      scale(scratch, 0, size, size, size);
      translate(scratch, 0, 0, -1.78, 0);
      const fire = Math.sin(s.fire * Math.PI);
      const bob = Math.sin(s.t * 2 + s.phase) * 0.03;
      const shake = s.scared ? Math.sin(s.t * 30) * 0.3 : 0;
      if (s.asleep) {
        // Hexed: curled up and snoring.
        const snore = Math.sin(s.t * 1.6 + s.phase) * 0.03;
        bone(out, off + 16, scratch, 0, 1.9, 0, 0.15, 0, 0, 0, snore - 0.06, 0);
        bone(out, off + 32, scratch, 0, 2.45, -0.15, 0.95, 0.5, 0, 0, snore - 0.08, 0, stage.head);
        bone(out, off + 48, scratch, -0.3, 2.36, 0.14, 0, 0, -0.75, 0, snore - 0.06, 0, stage.wing);
        bone(out, off + 64, scratch, 0.3, 2.36, 0.14, 0, 0, 0.75, 0, snore - 0.06, 0, stage.wing);
      } else {
        bone(out, off + 16, scratch, 0, 1.9, 0, fire * 0.12, 0, 0, 0, bob, 0);
        bone(out, off + 32, scratch, 0, 2.45, -0.15, s.scared ? 0.45 : Math.sin(s.t * 1.5 + s.phase) * 0.06 - fire * 0.45, shake, 0, 0, bob, 0, stage.head);
        const flap = 0.15 + Math.sin(s.t * 3 + s.phase) * 0.14 + fire * 0.7 + (s.scared ? 0.5 : 0);
        bone(out, off + 48, scratch, -0.3, 2.36, 0.14, 0, 0, flap, 0, bob, 0, stage.wing);
        bone(out, off + 64, scratch, 0.3, 2.36, 0.14, 0, 0, -flap, 0, bob, 0, stage.wing);
      }
      show(5, s.level === 0, 1);
      show(6, s.level === 0, 2);
      show(7, s.level >= 2, 1);
      show(8, s.level >= 2, 2);
      show(9, s.level >= 1, 0);
      show(10, s.level >= 2, 0);
    },
  };
}

// A dragon that has left its roost to fly beside a player.
export function buildSidekick(gl, type) {
  const b = new MeshBuilder();
  addDragon(b, DRAGON_LOOKS[type], 0);
  dragonGrown(b, DRAGON_LOOKS[type], 0, 1); // only a fully grown dragon leaves its roost, and it looks it
  const wing = STAGE_LOOKS[2].wing;
  return {
    mesh: b.build(gl),
    bones: 4,
    pose(out, off, base, s) {
      const size = 0.5;
      copy(scratch, 0, base);
      rotY(scratch, 0, s.aim);
      rotX(scratch, 0, -Math.min(0.35, s.speed * 0.04)); // lean into the wind
      scale(scratch, 0, size, size, size);
      translate(scratch, 0, 0, -1.78, 0);
      const fire = Math.sin(s.fire * Math.PI);
      const shake = s.scared ? Math.sin(s.t * 30) * 0.3 : 0;
      bone(out, off, scratch, 0, 1.9, 0, fire * 0.12 - 0.1, 0, 0);
      bone(out, off + 16, scratch, 0, 2.45, -0.15, s.scared ? 0.45 : Math.sin(s.t * 1.5 + s.phase) * 0.06 - fire * 0.45, shake, 0);
      const flap = 0.1 + Math.sin(s.t * 13 + s.phase) * 0.5 + fire * 0.3;
      bone(out, off + 32, scratch, -0.3, 2.36, 0.14, 0, 0, flap, 0, 0, 0, wing);
      bone(out, off + 48, scratch, 0.3, 2.36, 0.14, 0, 0, -flap, 0, 0, 0, wing);
    },
  };
}

// A super dragon: three sidekicks merged into one. It has a head for each of them, in their
// colors, rainbow spines, and a crown on the middle head, because it has earned one.
// Bones: body, three heads, left wing, right wing.
const SUPER_LOOK = { body: 0x8a5cf0, belly: 0xffe9a8, wing: 0x4db8ff, wingTip: 0xff8fc8, mane: 0xffffff, spines: [0xff4d5e, 0xffe14d, 0x4dd964] };
const SUPER_NECKS = [[0, 0.08, -0.08, 0], [-0.56, -0.1, 0.08, 0.55], [0.56, -0.1, 0.08, -0.55]]; // x, y, z, and how far it turns out

export function buildSuper(gl, kinds) {
  const b = new MeshBuilder();
  dragonBody(b, SUPER_LOOK, 0);
  b.ball(SUPER_LOOK.body, [0, 2.3, -0.05], [0.62, 0.34, 0.4]); // broad shoulders, to carry three necks
  RAINBOW.forEach((c, i) => b.ball(c, [0.66 + (i % 2) * 0.07, 1.98 - (i % 3) * 0.06, 0.5 + i * 0.035], 0.085, [0, 0, 0], 8, 6)); // a rainbow tuft on the tail
  SUPER_NECKS.forEach(([x, y, z, turn], i) => {
    b.frame = xf([x, y, z], [0, turn, 0]);
    dragonHead(b, DRAGON_LOOKS[kinds[i]] || DRAGON_LOOKS.ember, 1 + i);
    if (i === 0) {
      b.tube(0xffd24a, [0, 3.12, -0.3], 0.1, 0.2, 0.22, [0, 0, 0], 10);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * TAU;
        b.tube(0xffd24a, [Math.sin(a) * 0.2, 3.2, -0.3 + Math.cos(a) * 0.2], 0.13, 0.045, 0, [0, 0, 0], 5);
      }
      b.glow = 0.7;
      b.ball(0xff5a8a, [0, 3.18, -0.52], 0.04, [0, 0, 0], 6, 4);
      b.glow = 0;
    }
    b.frame = null;
  });
  // A saddle, with a pink blanket under it and a gold knob to hold on to. Nobody knows who fitted it.
  b.bone = 0;
  b.ball(0xff8fc8, [0, 2.58, 0.14], [0.4, 0.07, 0.36]);
  b.ball(0x8a5a34, [0, 2.65, 0.14], [0.27, 0.09, 0.3]);
  b.ball(0x6a4a2a, [0, 2.72, 0.38], [0.2, 0.12, 0.08]);
  b.ball(0xffd24a, [0, 2.76, -0.12], 0.06, [0, 0, 0], 6, 4);
  dragonWings(b, SUPER_LOOK, 4, 5);
  return {
    mesh: b.build(gl),
    bones: 6,
    // s: { t, size, aim (which way the heads look, next to the way it flies), fire: [one for each head], bank, phase }
    pose(out, off, base, s) {
      copy(scratch, 0, base);
      rotZ(scratch, 0, s.bank);
      rotX(scratch, 0, -0.18); // nose down a little, the way big things fly
      scale(scratch, 0, s.size, s.size, s.size);
      translate(scratch, 0, 0, -2.15, 0);
      const beat = Math.sin(s.t * 3.2 + s.phase);
      bone(out, off, scratch, 0, 1.9, 0, 0, 0, 0, 0, beat * -0.05, 0);
      SUPER_NECKS.forEach(([x, y, z], i) => {
        const fire = Math.sin((s.fire[i] || 0) * Math.PI);
        const nod = Math.sin(s.t * 1.4 + s.phase + i * 2.1) * 0.09;
        bone(out, off + 16 * (1 + i), scratch, x, 2.45 + y, -0.15 + z, nod - fire * 0.5 + 0.12, s.aim + Math.sin(s.t * 0.9 + i * 1.7) * 0.12, 0, 0, beat * -0.05, 0);
      });
      // Long, slow wingbeats.
      const flap = 0.05 + beat * 0.5;
      bone(out, off + 64, scratch, -0.3, 2.36, 0.14, 0, 0, flap, 0, 0, 0, 1.7);
      bone(out, off + 80, scratch, 0.3, 2.36, 0.14, 0, 0, -flap, 0, 0, 0, 1.7);
    },
  };
}

// A baby dragon, hatched by a mother dragon. It runs along the ground and nips at ankles.
export function buildBaby(gl) {
  const b = new MeshBuilder();
  addDragon(b, BABY_LOOK, 0);
  return {
    mesh: b.build(gl),
    bones: 4,
    pose(out, off, base, s) {
      const size = 0.36;
      const hop = Math.abs(Math.sin(s.walk * 5)) * 0.16 * Math.min(1, s.speed / 2);
      copy(scratch, 0, base);
      translate(scratch, 0, 0, hop, 0);
      rotX(scratch, 0, -Math.min(0.3, s.speed * 0.05));
      scale(scratch, 0, size, size, size);
      translate(scratch, 0, 0, -1.78, 0);
      const nip = Math.sin(s.nip * Math.PI);
      bone(out, off, scratch, 0, 1.9, 0, 0, 0, 0);
      // The head is big for the body, as it is on any baby, and it lunges to nip.
      bone(out, off + 16, scratch, 0, 2.45, -0.15, Math.sin(s.t * 3 + s.phase) * 0.08 - nip * 0.5, 0, 0, 0, 0, -nip * 0.35, 1.25);
      const flap = 0.3 + Math.sin(s.t * 16 + s.phase) * 0.55;
      bone(out, off + 32, scratch, -0.3, 2.36, 0.14, 0, 0, flap, 0, 0, 0, 0.8);
      bone(out, off + 48, scratch, 0.3, 2.36, 0.14, 0, 0, -flap, 0, 0, 0, 0.8);
    },
  };
}

// ------------------------------------------------------------ small things

// The kitten's ball of yarn.
export function buildYarn(gl) {
  const b = new MeshBuilder();
  b.glow = 0.3;
  b.ball(0xff8fc8, [0, 0, 0], 0.5, [0, 0, 0], 12, 8);
  // Windings, each a flat hoop at its own angle.
  [[0, 0, 0], [0.9, 0.4, 0], [-0.7, 1.2, 0.3], [0.3, 2.2, 1.2]].forEach((rot, i) => {
    b.ball(i % 2 ? 0xffc9e6 : 0xe0609f, [0, 0, 0], [0.57, 0.1, 0.57], rot, 12, 5);
  });
  b.tube(0xffc9e6, [0.2, 0.3, 0.3], 0.5, 0.03, 0.02, [0.9, 0.5, 0.4], 4); // the loose end
  return { mesh: b.build(gl), bones: 1 };
}

export function buildArrow(gl) {
  const b = new MeshBuilder();
  b.tube(0x9a7040, [0, 0, 0.45], 0.9, 0.022, 0.022, [-Math.PI / 2, 0, 0], 5);
  b.tube(0xdfe3ea, [0, 0, -0.45], 0.2, 0.06, 0, [-Math.PI / 2, 0, 0], 5);
  b.glow = 0.4;
  b.box(0xd6402f, [0, 0, 0.36], [0.02, 0.16, 0.2]);
  b.box(0xd6402f, [0, 0, 0.36], [0.16, 0.02, 0.2]);
  return { mesh: b.build(gl), bones: 1 };
}

export function buildBean(gl) {
  const b = new MeshBuilder();
  b.glow = 0.55;
  b.ball(0x8dff4a, [-0.05, 0, 0], [0.13, 0.11, 0.1], [0, 0, 0.5]);
  b.ball(0x8dff4a, [0.05, 0, 0], [0.13, 0.11, 0.1], [0, 0, -0.5]);
  b.glow = 1;
  b.ball(0xe9ffd0, [-0.04, 0.06, -0.07], 0.03, [0, 0, 0], 6, 4);
  return { mesh: b.build(gl), bones: 1 };
}

export function buildPuff(gl) {
  const b = new MeshBuilder();
  b.glow = 0.35;
  b.ball(WHITE, [0, 0, 0], 0.16, [0, 0, 0], 8, 6);
  b.fluff(WHITE, [0, 0, 0], [0.15, 0.15, 0.15], 9, 0.08, 8);
  return { mesh: b.build(gl), bones: 1 };
}

export function buildFireball(gl) {
  const b = new MeshBuilder();
  b.glow = 1;
  b.ball(0xffe9a0, [0, 0, 0], 0.16, [0, 0, 0], 8, 6);
  b.glow = 0.8;
  b.fluff(0xff8a3d, [0, 0, 0], [0.16, 0.16, 0.16], 7, 0.09, 9);
  return { mesh: b.build(gl), bones: 1 };
}

export function buildBomb(gl) {
  const b = new MeshBuilder();
  b.ball(0x3a2f4a, [0, 0, 0], 0.26);
  b.ball(0x6a5a7a, [-0.08, 0.1, -0.1], 0.07, [0, 0, 0], 6, 4);
  b.tube(0xd9c9a0, [0, 0.22, 0], 0.14, 0.03, 0.03, [0.3, 0, 0.2], 5);
  b.glow = 1;
  b.ball(0xffd24a, [0.03, 0.38, 0.04], 0.06, [0, 0, 0], 6, 4);
  return { mesh: b.build(gl), bones: 1 };
}

// ------------------------------------------------------------------ woodland
// In these meshes the "bone" slot holds a material: 0 bark, 1 leaves, 2 stone.

const BARK = 0x4a3c3a, BARK2 = 0x3a302f;

export function buildBareTree(gl, seed, leafy) {
  const rng = makeRng(seed);
  const b = new MeshBuilder();
  const grow = (m, len, rad, depth) => {
    b.bone = 0;
    b.limb(depth > 2 ? BARK : BARK2, m, len, rad, rad * 0.66, depth > 2 ? 9 : 6);
    const tip = new Float32Array(m);
    translate(tip, 0, 0, len * 0.97, 0);
    if (depth === 0 || (leafy && depth === 1)) {
      if (leafy) {
        b.bone = 1;
        const r = rng.range(0.7, 1.25);
        const c = rng() < 0.5 ? 0x2c4436 : 0x3a3f52;
        const s = new Float32Array(tip);
        scale(s, 0, r, r * 0.7, r);
        b.sphereM(c, s, 8, 6);
      }
      if (depth === 0) return;
    }
    const kids = depth >= 3 ? 3 : 2;
    for (let k = 0; k < kids; k++) {
      const c = new Float32Array(tip);
      rotY(c, 0, (k / kids) * TAU + rng.range(-0.6, 0.6));
      rotZ(c, 0, rng.range(0.4, 0.95));
      grow(c, len * rng.range(0.62, 0.8), rad * 0.62, depth - 1);
    }
  };
  b.bone = 0;
  b.tube(BARK, [0, -0.1, 0], 0.7, 0.72, 0.42, [0, 0, 0], 9);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + rng.range(-0.3, 0.3);
    b.tube(BARK2, [Math.sin(a) * 0.35, 0.25, Math.cos(a) * 0.35], 0.9, 0.16, 0.05, [1.9, a, 0], 5);
  }
  const root = ident(new Float32Array(16));
  rotZ(root, 0, rng.range(-0.12, 0.12));
  rotX(root, 0, rng.range(-0.12, 0.12));
  grow(root, 3.4, 0.42, 4);
  return b.build(gl);
}

export function buildPine(gl, seed) {
  const rng = makeRng(seed);
  const b = new MeshBuilder();
  b.bone = 0;
  b.tube(BARK, [0, -0.1, 0], 2.6, 0.34, 0.2, [0, 0, 0], 8);
  b.bone = 1;
  const layers = 6;
  for (let i = 0; i < layers; i++) {
    const f = i / (layers - 1);
    const r = 2.3 - f * 1.7;
    const lean = [rng.range(-0.06, 0.06), rng.range(0, TAU), rng.range(-0.06, 0.06)];
    b.tube(i % 2 ? 0x1f3d35 : 0x25463a, [0, 1.5 + i * 1.25, 0], 2.3 - f * 0.4, r, 0, lean, 11);
  }
  return b.build(gl);
}

export function buildTomb(gl, cross) {
  const b = new MeshBuilder();
  b.bone = 2;
  const STONE = 0x9a97a6;
  b.box(0x7c7a88, [0, 0.09, 0], [1.1, 0.18, 0.5]);
  if (cross) {
    b.box(STONE, [0, 0.8, 0], [0.26, 1.3, 0.2]);
    b.box(STONE, [0, 1.02, 0], [0.82, 0.24, 0.2]);
  } else {
    b.box(STONE, [0, 0.62, 0], [0.86, 0.9, 0.22]);
    b.ball(STONE, [0, 1.05, 0], [0.43, 0.32, 0.11], [0, 0, 0], 12, 6);
  }
  return b.build(gl);
}

export function buildRock(gl, seed) {
  const rng = makeRng(seed);
  const b = new MeshBuilder();
  b.bone = 2;
  b.ball(0x7b7885, [0, 0.45, 0], [1.1, 0.75, 0.95], [0.1, 0.4, 0.1], 7, 5);
  b.ball(0x6d6a78, [0.6, 0.3, 0.4], [0.6, 0.45, 0.55], [0, rng.range(0, 3), 0.2], 6, 4);
  b.ball(0x858290, [-0.5, 0.28, -0.45], [0.55, 0.4, 0.5], [0.2, rng.range(0, 3), 0], 6, 4);
  return b.build(gl);
}

export function buildStump(gl) {
  const b = new MeshBuilder();
  b.bone = 0;
  b.tube(BARK, [0, 0, 0], 0.75, 0.82, 0.66, [0, 0, 0], 11);
  b.tube(0xb89a6a, [0, 0.75, 0], 0.03, 0.62, 0.6, [0, 0, 0], 11);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3;
    b.tube(BARK2, [Math.sin(a) * 0.5, 0.3, Math.cos(a) * 0.5], 0.8, 0.2, 0.05, [1.85, a, 0], 5);
  }
  return b.build(gl);
}

export function buildMushroom(gl) {
  const b = new MeshBuilder();
  b.bone = 2;
  b.tube(0xe8e0d0, [0, 0, 0], 0.26, 0.05, 0.04, [0, 0, 0.1], 6);
  b.glow = 0.85;
  b.ball(WHITE, [-0.02, 0.28, 0], [0.17, 0.09, 0.17], [0, 0, 0.1], 8, 5);
  b.tube(0xe8e0d0, [0.2, 0, 0.1], 0.16, 0.035, 0.03, [0, 0, -0.15], 6);
  b.ball(WHITE, [0.225, 0.18, 0.1], [0.1, 0.06, 0.1], [0, 0, -0.15], 8, 5);
  return b.build(gl);
}

export function buildTuft(gl) {
  const b = new MeshBuilder();
  b.bone = 1;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    b.tube(i % 2 ? 0x35602c : 0x2a4f2a, [Math.sin(a) * 0.08, 0, Math.cos(a) * 0.08], 0.38 + (i % 3) * 0.12, 0.045, 0, [0.35, a, 0], 4);
  }
  return b.build(gl);
}

export function buildPumpkin(gl) {
  const b = new MeshBuilder();
  b.bone = 2;
  b.glow = 0.3;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    b.ball(i % 2 ? 0xe9822a : 0xd9701c, [Math.sin(a) * 0.12, 0.26, Math.cos(a) * 0.12], [0.26, 0.26, 0.26], [0, 0, 0], 8, 6);
  }
  b.glow = 0.95;
  both((s) => b.tube(0xffe27a, [s * 0.11, 0.26, -0.33], 0.12, 0.06, 0, [0, 0, 0], 3));
  b.box(0xffe27a, [0, 0.17, -0.345], [0.22, 0.04, 0.04]);
  b.glow = 0;
  b.bone = 0;
  b.tube(0x4a5a2a, [0, 0.5, 0], 0.14, 0.04, 0.03, [0.2, 0, 0.2], 5);
  return b.build(gl);
}

// ---------------------------------------------------- scenery for other places

// A tall finger of rock.
export function buildSpire(gl, seed) {
  const rng = makeRng(seed);
  const b = new MeshBuilder();
  b.bone = 2;
  b.tube(0x7b7885, [0, -0.1, 0], 2.3, 1.0, 0.72, [0.04, 0, 0.03], 8);
  b.tube(0x6d6a78, [0.05, 2.1, 0], 1.9, 0.74, 0.5, [-0.06, rng.range(0, 3), 0.08], 7);
  b.tube(0x858290, [0.16, 3.85, -0.08], 1.3, 0.5, 0.26, [0.1, rng.range(0, 3), -0.1], 6);
  b.ball(0x7b7885, [0.1, 5.05, 0], [0.34, 0.26, 0.3], [0.2, 0.4, 0.1], 6, 4);
  b.ball(0x6d6a78, [0.75, 0.3, 0.45], [0.55, 0.42, 0.5], [0, rng.range(0, 3), 0.2], 6, 4);
  b.ball(0x858290, [-0.7, 0.25, -0.4], [0.45, 0.34, 0.42], [0.2, rng.range(0, 3), 0], 6, 4);
  return b.build(gl);
}

// The ribs and skull of something large.
export function buildBones(gl) {
  const BONE = 0xe9e2cf, OLD = 0xcfc6ae;
  const b = new MeshBuilder();
  b.bone = 2;
  b.tube(OLD, [0, 0.14, -0.75], 1.5, 0.08, 0.06, [Math.PI / 2, 0, 0], 6);
  for (let i = 0; i < 4; i++) {
    const z = -0.6 + i * 0.4, h = 0.95 - i * 0.1;
    both((s) => {
      b.tube(BONE, [s * 0.08, 0.12, z], h * 0.62, 0.055, 0.045, [0, 0, -s * 1.0], 5);
      b.tube(BONE, [s * (0.08 + h * 0.52), 0.12 + h * 0.33, z], h * 0.5, 0.045, 0.02, [0, 0, s * 0.25], 5);
    });
  }
  b.ball(BONE, [0, 0.3, -1.05], [0.26, 0.24, 0.3]);
  b.ball(OLD, [0, 0.2, -1.36], [0.15, 0.12, 0.17]);
  both((s) => {
    b.ball(INK, [s * 0.11, 0.36, -1.28], 0.07, [0, 0, 0], 6, 4);
    b.tube(BONE, [s * 0.2, 0.42, -0.98], 0.42, 0.06, 0, [0.3, 0, -s * 0.9], 5);
  });
  return b.build(gl);
}

export function buildSnowman(gl) {
  const SNOW = 0xf2f5fb;
  const b = new MeshBuilder();
  b.bone = 2;
  b.ball(SNOW, [0, 0.55, 0], [0.72, 0.62, 0.72]);
  b.ball(SNOW, [0, 1.38, 0], [0.52, 0.46, 0.52]);
  b.ball(SNOW, [0, 2.02, 0], 0.36);
  b.ball(0xd6402f, [0, 1.74, 0], [0.4, 0.09, 0.4]); // scarf
  b.ball(0xd6402f, [0.2, 1.52, -0.36], [0.08, 0.2, 0.05], [0, 0, 0.25]);
  b.tube(0xff8a3d, [0, 2.0, -0.33], 0.3, 0.06, 0, [-Math.PI / 2, 0, 0], 6);
  both((s) => b.ball(INK, [s * 0.13, 2.12, -0.31], 0.045, [0, 0, 0], 6, 4));
  for (let i = 0; i < 3; i++) b.ball(INK, [0, 1.2 + i * 0.2, -0.5 + Math.abs(i - 1) * 0.04], 0.045, [0, 0, 0], 6, 4);
  b.tube(0x2a2630, [0, 2.3, 0], 0.05, 0.42, 0.42, [0, 0, 0], 10);
  b.tube(0x2a2630, [0, 2.33, 0], 0.4, 0.27, 0.25, [0.06, 0, 0.05], 10);
  b.bone = 0;
  both((s) => {
    b.tube(BARK, [s * 0.45, 1.45, 0], 0.75, 0.04, 0.02, [0, 0, -s * 1.1], 5);
    b.tube(BARK, [s * 0.95, 1.7, 0], 0.22, 0.02, 0.01, [0, 0, -s * 0.3], 4);
  });
  return b.build(gl);
}

// A cluster of glowing shards. Tinted blue for ice and orange for fire.
export function buildCrystal(gl, seed) {
  const rng = makeRng(seed);
  const b = new MeshBuilder();
  b.bone = 2;
  b.ball(0x6d6a78, [0, 0.08, 0], [0.5, 0.16, 0.5], [0, 0, 0], 7, 4);
  b.glow = 0.75;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + rng.range(-0.3, 0.3);
    const lean = i === 0 ? 0.05 : rng.range(0.3, 0.75);
    const h = i === 0 ? 1.5 : rng.range(0.55, 1.1);
    const r = i === 0 ? 0.2 : rng.range(0.1, 0.16);
    const x = i === 0 ? 0 : Math.sin(a) * 0.2, z = i === 0 ? 0 : Math.cos(a) * 0.2;
    b.tube(i % 2 ? 0xffffff : 0xdfe6f0, [x, 0.05, z], h, r, r * 0.12, [lean * Math.cos(a), 0, -lean * Math.sin(a)], 5);
  }
  return b.build(gl);
}

// ------------------------------------------------------------- the orc fort
// These are drawn like characters, with one bone each. Their fronts face -z.

const LOG = 0x7a5638, LOG2 = 0x5c3f2a, PLANK = 0x8d6a45, FORT_STONE = 0x7f7b8c, BANNER = 0xb3262e, TUSK = 0xe9e2cf;

// A horned skull, nailed up wherever orcs live.
function addSkull(b, x, y, z, size) {
  b.ball(TUSK, [x, y, z], [0.5 * size, 0.45 * size, 0.32 * size]);
  b.ball(TUSK, [x, y - 0.32 * size, z - 0.08 * size], [0.3 * size, 0.22 * size, 0.24 * size]);
  both((s) => {
    b.tube(TUSK, [x + s * 0.42 * size, y + 0.1 * size, z], 0.7 * size, 0.13 * size, 0, [0, 0, -s * 0.9], 6);
    b.ball(INK, [x + s * 0.19 * size, y + 0.04 * size, z - 0.27 * size], 0.12 * size, [0, 0, 0], 6, 4);
  });
}

// How high the orcs' spare bean sits in its cage on top of the keep.
export const KEEP_BEAN_Y = 12.6;

// The keep: a great fat tower of logs on a stone foot, with a second tower on top of it, a
// turret at each corner, and the orcs' spare bean in a cage on the very top. The orcs have hung
// their washing out between the front turrets.
// The keep. With `open`, its door has been broken down: the doorway is a dark hole with
// firelight inside, and what is left of the door lies in front of it.
export function buildKeep(gl, open = false) {
  const b = new MeshBuilder();
  const ROOF = 0x8a2a22;
  b.tube(FORT_STONE, [0, 0, 0], 2.0, 4.75, 4.4, [0, 0, 0], 16);
  b.tube(LOG, [0, 2.0, 0], 5.0, 4.2, 3.8, [0, 0, 0], 16);
  b.tube(LOG2, [0, 3.6, 0], 0.35, 4.12, 4.1, [0, 0, 0], 16);
  b.tube(LOG2, [0, 5.4, 0], 0.35, 3.98, 3.96, [0, 0, 0], 16);
  b.tube(LOG2, [0, 7.0, 0], 0.7, 3.85, 4.6, [0, 0, 0], 16);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    b.tube(i % 2 ? LOG : PLANK, [Math.sin(a) * 4.3, 7.5, Math.cos(a) * 4.3], 1.4, 0.3, 0, [0, 0, 0], 6);
  }
  // The upper tower.
  b.tube(LOG, [0, 7.6, 0], 2.8, 2.6, 2.3, [0, 0, 0], 12);
  b.tube(LOG2, [0, 9.0, 0], 0.3, 2.5, 2.48, [0, 0, 0], 12);
  b.tube(LOG2, [0, 10.3, 0], 0.5, 2.35, 2.9, [0, 0, 0], 12);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    b.tube(i % 2 ? LOG : PLANK, [Math.sin(a) * 2.7, 10.7, Math.cos(a) * 2.7], 1.0, 0.22, 0, [0, 0, 0], 6);
  }
  // The door, with a skull over it and a banner on each side.
  if (open) {
    b.box(0x0c0808, [0, 1.8, -4.38], [2.4, 3.6, 0.5]);
    b.glow = 0.9;
    b.box(0xff9a3d, [0, 0.9, -4.5], [1.7, 1.5, 0.3]); // firelight, low down, from somewhere inside
    b.glow = 0;
    b.box(0x2a1a14, [-0.9, 0.12, -5.9], [1.1, 0.14, 3.2], [0, 0.5, 0]);
    b.box(0x2a1a14, [1.0, 0.1, -5.5], [1.1, 0.14, 2.6], [0, -0.7, 0]);
    b.box(LOG2, [0.3, 0.2, -6.9], [0.3, 0.3, 2.2], [0, 1.2, 0]);
  } else {
    b.box(0x2a1a14, [0, 1.8, -4.4], [2.4, 3.6, 0.5]);
    for (const y of [0.9, 2.7]) b.box(IRON, [0, y, -4.62], [2.4, 0.22, 0.1]);
  }
  b.box(LOG2, [0, 3.75, -4.45], [3.0, 0.4, 0.5]);
  addSkull(b, 0, 5.1, -4.2, 1.5);
  both((s) => {
    b.box(BANNER, [s * 2.35, 4.7, -3.5], [1.0, 2.6, 0.08], [0, -s * 0.55, 0]);
    b.ball(0xffd24a, [s * 2.35, 5.2, -3.6], [0.2, 0.2, 0.06], [0, -s * 0.55, 0], 8, 4);
  });
  // A turret at each corner, with a pointed roof and a lit window.
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x = sx * 3.0, z = sz * 3.0;
    b.tube(LOG2, [x, 0, z], 8.9, 0.85, 0.75, [0, 0, 0], 8);
    b.tube(ROOF, [x, 8.9, z], 2.0, 1.15, 0, [0, 0, 0], 8);
    b.ball(0xffd24a, [x, 10.95, z], 0.13, [0, 0, 0], 6, 4);
    b.glow = 0.85;
    b.ball(0xffc04a, [x + sx * 0.56, 6.7, z + sz * 0.56], [0.17, 0.26, 0.17], [0, 0, 0], 6, 4);
    b.glow = 0;
  }
  // The washing line: socks, a vest, and a very large pair of pants.
  b.tube(0xe9e2cf, [-3.0, 9.35, -3.05], 6.0, 0.025, 0.025, [0, 0, -Math.PI / 2], 4);
  [[-2.1, 0.26, 0.5, 0xff8fc8], [-1.6, 0.26, 0.5, 0xffe14d], [-0.6, 0.7, 0.62, 0x4db8ff], [0.6, 0.55, 0.7, 0xfaf9f6], [1.6, 0.26, 0.5, 0x4dd964], [2.1, 0.26, 0.5, 0xff8fc8]]
    .forEach(([x, w, h, color]) => b.box(color, [x, 9.33 - h / 2, -3.05], [w, h, 0.05], [0, 0, x * 0.03]));
  // The cage, and the bean in it.
  b.tube(LOG2, [0, 10.9, 0], 0.6, 1.0, 0.8, [0, 0, 0], 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    b.tube(IRON, [Math.sin(a) * 1.2, 11.5, Math.cos(a) * 1.2], 2.15, 0.06, 0.06, [0, 0, 0], 4);
  }
  b.ball(IRON, [0, 13.7, 0], [1.32, 0.15, 1.32], [0, 0, 0], 10, 4);
  b.ball(IRON, [0, 11.5, 0], [1.32, 0.12, 1.32], [0, 0, 0], 10, 4);
  b.glow = 0.9;
  b.ball(0x9dff5a, [-0.26, KEEP_BEAN_Y, 0], [0.68, 0.58, 0.52], [0, 0, 0.5]);
  b.ball(0x9dff5a, [0.26, KEEP_BEAN_Y, 0], [0.68, 0.58, 0.52], [0, 0, -0.5]);
  b.glow = 0;
  return { mesh: b.build(gl), bones: 1 };
}

// A watchtower on four legs. The archer who stands in it is drawn separately.
export function buildWatchtower(gl) {
  const b = new MeshBuilder();
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    b.tube(LOG, [x * 0.95, 0, z * 0.95], 3.4, 0.17, 0.13, [z * 0.05, 0, -x * 0.05], 7);
    b.tube(LOG2, [x * 0.82, 3.3, z * 0.82], 2.5, 0.09, 0.07, [0, 0, 0], 5);
  }
  for (const [x, z, turn] of [[0, -0.86, 0], [0, 0.86, 0], [-0.86, 0, Math.PI / 2], [0.86, 0, Math.PI / 2]]) {
    b.box(LOG2, [x, 1.6, z], [2.3, 0.14, 0.1], [0, turn, 0.75]);
    b.box(PLANK, [x, 3.95, z], [1.8, 0.5, 0.08], [0, turn, 0]);
  }
  b.box(PLANK, [0, 3.25, 0], [2.3, 0.2, 2.3]);
  b.tube(0x6a3a2a, [0, 5.7, 0], 1.2, 1.75, 0, [0, Math.PI / 4, 0], 4);
  b.box(BANNER, [0, 4.0, -0.93], [0.6, 0.8, 0.05]);
  addSkull(b, 0, 5.55, -1.0, 0.5);
  return { mesh: b.build(gl), bones: 1 };
}

// The gate: two great posts, a beam across the top, and a pair of doors tall enough for the
// chief to walk through with his crown on. The sign over the doors shows a unicorn's horn with a
// red line through it.
export function buildGate(gl) {
  const b = new MeshBuilder();
  both((s) => {
    b.tube(LOG, [s * 2.6, 0, 0], 6.2, 0.55, 0.46, [0, 0, 0], 9);
    b.tube(LOG2, [s * 2.6, 6.2, 0], 0.9, 0.46, 0, [0, 0, 0], 9);
    b.box(PLANK, [s * 1.1, 2.4, 0], [2.15, 4.8, 0.28]);
    for (const y of [0.9, 3.5]) b.box(IRON, [s * 1.1, y, -0.04], [2.1, 0.26, 0.34]);
    b.ball(IRON, [s * 0.3, 2.3, -0.2], 0.16, [0, 0, 0], 6, 4);
  });
  b.box(LOG2, [0, 5.25, 0], [6.0, 0.65, 0.7]);
  addSkull(b, 0, 6.3, -0.25, 1.05);
  b.box(PLANK, [0, 4.25, -0.34], [1.5, 1.25, 0.1]);
  b.tube(WHITE, [0, 3.85, -0.44], 0.8, 0.17, 0, [0, 0, 0], 6);
  b.box(0xd6402f, [0, 4.25, -0.47], [1.45, 0.16, 0.05], [0, 0, 0.7]);
  return { mesh: b.build(gl), bones: 1 };
}

// What is left when part of the fort comes down.
export function buildRubble(gl) {
  const rng = makeRng(77);
  const b = new MeshBuilder();
  for (let i = 0; i < 9; i++) {
    const a = rng.range(0, TAU), r = rng.range(0.1, 1.2);
    b.tube(i % 2 ? LOG : LOG2, [Math.sin(a) * r, 0.14 + rng.range(0, 0.25), Math.cos(a) * r], rng.range(0.9, 1.7), 0.14, 0.12, [Math.PI / 2 + rng.range(-0.35, 0.35), rng.range(0, TAU), 0], 6);
  }
  for (let i = 0; i < 5; i++) {
    const a = rng.range(0, TAU), r = rng.range(0.3, 1.3);
    b.ball(FORT_STONE, [Math.sin(a) * r, 0.15, Math.cos(a) * r], [rng.range(0.2, 0.4), rng.range(0.15, 0.26), rng.range(0.2, 0.4)], [0, rng.range(0, 3), 0], 6, 4);
  }
  b.box(PLANK, [0.2, 0.3, -0.1], [1.2, 0.08, 0.5], [0.3, 0.7, 0.2]);
  return { mesh: b.build(gl), bones: 1 };
}

// ------------------------------------------------------------ walls and fences
// Scenery meshes again: the "bone" slot holds a material. Each piece is one unit long,
// along x, and the renderer lays them end to end.

// A piece of low, rough wall. It is as wide and as tall as the game's rules say a wall is.
export function buildWall(gl, seed) {
  const rng = makeRng(seed);
  const b = new MeshBuilder();
  b.bone = 2;
  b.box(0x6d6a78, [0, 0.27, 0], [1.02, 0.54, 0.92]);
  // Lumpy stones along the top and down both faces.
  for (let i = 0; i < 3; i++) {
    const x = -0.34 + i * 0.34 + rng.range(-0.04, 0.04);
    b.ball(i % 2 ? 0x858290 : 0x7b7885, [x, 0.6 + rng.range(-0.03, 0.03), rng.range(-0.1, 0.1)], [0.22, 0.2, 0.44], [0, rng.range(-0.3, 0.3), 0], 7, 5);
  }
  both((s) => {
    for (let i = 0; i < 2; i++) {
      b.ball(i ? 0x7b7885 : 0x858290, [-0.25 + i * 0.5 + rng.range(-0.06, 0.06), 0.24, s * 0.42], [0.27, 0.2, 0.14], [0, rng.range(-0.2, 0.2), 0], 7, 5);
    }
  });
  return b.build(gl);
}

// The big round stone at each end of a wall.
export function buildWallEnd(gl) {
  const b = new MeshBuilder();
  b.bone = 2;
  b.ball(0x7b7885, [0, 0.4, 0], [0.68, 0.56, 0.68], [0, 0, 0], 9, 6);
  b.ball(0x858290, [0.1, 0.78, -0.05], [0.4, 0.26, 0.42], [0, 0.5, 0], 8, 5);
  return b.build(gl);
}

// A piece of a barricade: rails on crossed stakes. With the upgrade, it bristles with spikes.
export function buildBarricade(gl, spiked) {
  const b = new MeshBuilder();
  b.bone = 0;
  b.box(0x8d6a45, [0, 0.42, 0], [1.03, 0.17, 0.16]);
  b.box(0x7a5638, [0, 0.8, 0], [1.03, 0.17, 0.16]);
  // Crossed stakes hold it up.
  b.tube(0x5c3f2a, [0.02, 0, 0.42], 1.22, 0.075, 0.06, [-0.62, 0, 0], 6);
  b.tube(0x6a4a2e, [-0.02, 0, -0.42], 1.22, 0.075, 0.06, [0.62, 0, 0], 6);
  both((s) => b.tube(0x5c3f2a, [s * 0.44, 0, 0], 1.02, 0.07, 0.06, [0, 0, 0], 6));
  if (spiked) {
    for (let i = 0; i < 3; i++) {
      both((s) => b.tube(0xe9e2cf, [-0.32 + i * 0.32, 0.62, s * 0.06], 0.62, 0.07, 0, [s * 1.2, 0, 0], 5));
    }
  }
  return b.build(gl);
}

// A piece of a log wall that the orcs' engineers put up: sharpened logs with the points painted
// red, so nobody can say they were not warned.
export function buildPalisade(gl) {
  const b = new MeshBuilder();
  b.bone = 0;
  for (let i = 0; i < 3; i++) {
    const x = -0.34 + i * 0.34, h = 2.55 + (i % 2) * 0.25;
    b.tube(i % 2 ? 0x7a5638 : 0x8d6a45, [x, -0.1, (i % 2) * 0.05], h, 0.17, 0.15, [0, 0, 0], 7);
    b.tube(0xb3262e, [x, h - 0.1, (i % 2) * 0.05], 0.5, 0.15, 0, [0, 0, 0], 7);
  }
  both((s) => b.box(0x5c3f2a, [0, 1.7, s * 0.19], [1.02, 0.14, 0.07]));
  b.box(0x5c3f2a, [0, 0.6, -0.19], [1.02, 0.14, 0.07]);
  return b.build(gl);
}

// The inside of the keep. A piece of stone wall, one long and as tall as the passages are high:
// big blocks, with a course that sticks out every so often, and a dark foot.
export function buildStone(gl) {
  const b = new MeshBuilder();
  const BLOCK = 0x7a756c, DARK = 0x4c4741, PALE = 0x918b80;
  b.box(BLOCK, [0, 3, 0], [1.02, 6, 1.0]);
  b.box(DARK, [0, 0.3, 0], [1.03, 0.6, 1.08]);
  for (const y of [2.0, 3.9]) b.box(PALE, [0, y, 0], [1.03, 0.16, 1.07]);
  b.box(DARK, [0, 5.85, 0], [1.03, 0.3, 1.1]);
  // The joints between blocks: one each side, low down, and another higher up, out of step.
  both((s) => {
    b.box(DARK, [-0.25, 1.25, s * 0.5], [0.05, 1.3, 0.03]);
    b.box(DARK, [0.25, 2.95, s * 0.5], [0.05, 1.7, 0.03]);
    b.box(DARK, [-0.1, 4.85, s * 0.5], [0.05, 1.7, 0.03]);
  });
  return b.build(gl);
}

// A piece of the throne room's door, one long: thick planks, iron bands, and studs.
export function buildDoorPiece(gl) {
  const b = new MeshBuilder();
  b.box(0x5c3f2a, [0, 2.6, 0], [1.02, 5.2, 0.5]);
  both((s) => b.box(0x7a5638, [s * 0.25, 2.6, 0], [0.42, 5.1, 0.56]));
  for (const y of [0.9, 2.6, 4.3]) {
    b.box(IRON, [0, y, 0], [1.03, 0.3, 0.62]);
    both((s) => b.ball(0xffd24a, [0, y, s * 0.32], 0.07, [0, 0, 0], 6, 4));
  }
  b.box(0x4c4741, [0, 5.6, 0], [1.03, 0.8, 1.0]); // the stone over the door
  return b.build(gl);
}

// A chest. Bones: the box, and the lid, which swings up when the chest is opened.
export function buildChest(gl) {
  const b = new MeshBuilder();
  b.bone = 0;
  b.box(0x8a5a34, [0, 0.4, 0], [1.3, 0.8, 0.85]);
  for (const x of [-0.5, 0.5]) b.box(0xffd24a, [x, 0.4, 0], [0.12, 0.84, 0.9]);
  b.glow = 0.9;
  b.box(0xffe98a, [0, 0.78, 0], [1.1, 0.1, 0.66]); // what is inside shines
  b.glow = 0;
  b.bone = 1;
  b.box(0x9a6a3c, [0, 0.95, 0], [1.34, 0.32, 0.9]);
  for (const x of [-0.5, 0.5]) b.box(0xffd24a, [x, 0.95, 0], [0.12, 0.36, 0.94]);
  b.ball(0xffd24a, [0, 0.82, -0.47], [0.12, 0.14, 0.06], [0, 0, 0], 8, 6);
  return {
    mesh: b.build(gl),
    bones: 2,
    pose(out, off, base, s) {
      copy(out, off, base);
      bone(out, off + 16, base, 0, 0.8, 0.43, s.open ? -1.9 : 0, 0, 0);
    },
  };
}

// The key to the throne room. It is as long as a fox, so nobody can miss it.
export function buildKey(gl) {
  const b = new MeshBuilder();
  b.glow = 0.75;
  const GOLD_KEY = 0xffd24a;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    b.ball(GOLD_KEY, [Math.sin(a) * 0.28, 0.75 + Math.cos(a) * 0.28, 0], 0.1, [0, 0, 0], 6, 4);
  }
  b.tube(GOLD_KEY, [0, -0.45, 0], 0.95, 0.07, 0.07, [0, 0, 0], 6);
  b.box(GOLD_KEY, [0.14, -0.35, 0], [0.26, 0.1, 0.1]);
  b.box(GOLD_KEY, [0.11, -0.15, 0], [0.2, 0.1, 0.1]);
  return { mesh: b.build(gl), bones: 1 };
}

// ---------------------------------------------------- what is in the keep, for show
//
// None of these is solid, and none of them changes the game. They are there so that the
// inside of the keep looks as if orcs live in it. For meshes like these, `bone` picks how the
// surface is grained: 0 for wood, 1 for cloth and leaves, 2 for stone.

// A torch in an iron bracket, on the side of a wall that faces +z. The glow around it is drawn separately.
export function buildTorch(gl) {
  const b = new MeshBuilder();
  b.bone = 2;
  b.box(IRON, [0, 2.75, 0.56], [0.16, 0.5, 0.16]);
  b.box(IRON, [0, 2.6, 0.7], [0.1, 0.1, 0.34]);
  b.bone = 0;
  b.tube(LOG2, [0, 2.6, 0.86], 0.75, 0.06, 0.09, [0.25, 0, 0], 6);
  b.glow = 1;
  b.tube(0xff9a3d, [0, 3.3, 1.04], 0.5, 0.15, 0, [0.12, 0, 0], 6);
  b.tube(0xffe98a, [0, 3.3, 1.04], 0.3, 0.08, 0, [0.12, 0, 0], 5);
  b.glow = 0;
  return b.build(gl);
}

// An orc banner, hanging flat against a wall: red, with a gold blob that is meant to be a bean,
// and a ragged bottom edge.
export function buildBanner(gl) {
  const b = new MeshBuilder();
  b.bone = 0;
  b.tube(LOG2, [-0.75, 4.75, 0.58], 1.5, 0.05, 0.05, [0, 0, -Math.PI / 2], 5);
  b.bone = 1;
  b.box(BANNER, [0, 3.55, 0.57], [1.2, 2.3, 0.06]);
  for (let i = 0; i < 3; i++) b.box(BANNER, [(i - 1) * 0.4, 2.2, 0.57], [0.3, 0.5, 0.06], [0, 0, 0.78]);
  b.glow = 0.35;
  b.ball(0xffd24a, [-0.1, 3.75, 0.61], [0.26, 0.2, 0.03], [0, 0, 0.5], 8, 4);
  b.ball(0xffd24a, [0.12, 3.75, 0.61], [0.26, 0.2, 0.03], [0, 0, -0.5], 8, 4);
  b.glow = 0;
  return b.build(gl);
}

// A row of icicles under the top of a wall, for the keep in the Frozen Tundra.
export function buildIcicles(gl) {
  const b = new MeshBuilder();
  b.bone = 2;
  b.glow = 0.35;
  [[-0.38, 0.9], [-0.15, 0.5], [0.08, 1.2], [0.3, 0.65], [0.44, 0.4]].forEach(([x, len], i) => {
    b.tube(i % 2 ? 0xcfeeff : 0xa6dcff, [x, 5.6, 0.6], len, 0.085, 0, [Math.PI, 0, 0], 5);
  });
  b.glow = 0;
  return b.build(gl);
}

// A string of onions and a ham, hung on a wall: the keep in the Barren Wasteland is a larder.
export function buildOnions(gl) {
  const b = new MeshBuilder();
  b.bone = 0;
  b.tube(0xc9b48a, [0, 2.6, 0.56], 1.7, 0.025, 0.025, [0, 0, 0], 4);
  b.box(IRON, [0, 4.32, 0.56], [0.14, 0.08, 0.14]);
  b.bone = 1;
  [[-0.1, 4.0], [0.11, 3.75], [-0.09, 3.5], [0.1, 3.25], [-0.07, 3.0], [0.08, 2.76]].forEach(([x, y], i) => {
    b.ball(i % 2 ? 0xe9d9a8 : 0xd9a55a, [x, y, 0.64], [0.17, 0.15, 0.17], [0, 0, 0], 7, 5);
    b.tube(0x9bbf5a, [x, y + 0.13, 0.64], 0.12, 0.03, 0, [0, 0, x * 3], 4);
  });
  b.ball(0xc96a5a, [0.62, 3.45, 0.62], [0.24, 0.42, 0.2], [0, 0, 0.2], 8, 6);
  b.tube(TUSK, [0.69, 3.82, 0.62], 0.3, 0.05, 0.07, [0, 0, 0.2], 5);
  b.tube(0xc9b48a, [0.75, 4.1, 0.6], 0.3, 0.02, 0.02, [0, 0, 0.2], 4);
  return b.build(gl);
}

export function buildBarrel(gl) {
  const b = new MeshBuilder();
  b.bone = 0;
  b.tube(PLANK, [0, 0, 0], 0.55, 0.36, 0.45, [0, 0, 0], 10);
  b.tube(PLANK, [0, 0.55, 0], 0.55, 0.45, 0.36, [0, 0, 0], 10);
  b.bone = 2;
  for (const y of [0.16, 0.5, 0.86]) b.tube(IRON, [0, y, 0], 0.07, 0.455, 0.455, [0, 0, 0], 10);
  b.bone = 0;
  b.ball(LOG2, [0, 1.09, 0], [0.33, 0.03, 0.33], [0, 0, 0], 10, 3);
  return b.build(gl);
}

export function buildCrate(gl) {
  const b = new MeshBuilder();
  b.bone = 0;
  b.box(PLANK, [0, 0.42, 0], [0.84, 0.84, 0.84]);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(LOG2, [x * 0.4, 0.42, z * 0.4], [0.1, 0.9, 0.1]);
  both((s) => {
    b.box(LOG2, [0, 0.42, s * 0.43], [0.9, 0.09, 0.04], [0, 0, 0.78]);
    b.box(LOG2, [s * 0.43, 0.42, 0], [0.04, 0.09, 0.9], [0.78, 0, 0]);
  });
  // A smaller one on top, askew.
  b.box(0x9a7650, [0.08, 1.1, -0.05], [0.52, 0.52, 0.52], [0, 0.5, 0]);
  return b.build(gl);
}

// A sack of beans. Not that kind of bean. One has spilled.
export function buildSack(gl) {
  const b = new MeshBuilder();
  b.bone = 1;
  b.ball(0xb89a6a, [0, 0.42, 0], [0.42, 0.46, 0.38], [0, 0, 0.1], 9, 7);
  b.ball(0xb89a6a, [0.06, 0.88, 0], [0.16, 0.14, 0.15], [0, 0, 0.3], 7, 5);
  b.tube(0x6a4a2a, [0.02, 0.78, 0], 0.06, 0.15, 0.13, [0, 0, 0.3], 7);
  b.ball(0xa88a5a, [0.55, 0.2, 0.3], [0.36, 0.2, 0.3], [0, 0.6, 0], 8, 6);
  for (const [x, z] of [[0.95, 0.55], [1.05, 0.3], [0.85, 0.75], [1.15, 0.6]]) b.ball(0x6f8f3a, [x, 0.05, z], [0.07, 0.05, 0.05], [0, x * 4, 0], 5, 4);
  return b.build(gl);
}

// A cobweb for the top corner of a room: a fan of threads, with rings across them, and a spider
// minding its own business. It spreads out along +x and +z from the corner it is put in.
export function buildCobweb(gl) {
  const b = new MeshBuilder();
  b.bone = 1;
  b.glow = 0.55;
  const WEB = 0xe9e6f2;
  const top = 5.6, spokes = 5;
  const dir = (k) => { const a = (k / (spokes - 1)) * (Math.PI / 2); return [Math.cos(a), Math.sin(a)]; };
  for (let k = 0; k < spokes; k++) {
    const [dx, dz] = dir(k);
    const len = 1.9 - Math.abs(k - 2) * 0.2;
    // Each thread runs out from the corner and droops.
    b.limb(WEB, xf([0.1, top, 0.1], [Math.PI / 2 + 0.35, Math.atan2(dx, dz), 0]), len, 0.014, 0.01, 3);
  }
  for (const r of [0.55, 1.0, 1.45]) {
    for (let k = 0; k < spokes - 1; k++) {
      const [ax, az] = dir(k), [bx, bz] = dir(k + 1);
      const y = top - r * 0.36;
      const x0 = 0.1 + ax * r * 0.94, z0 = 0.1 + az * r * 0.94, x1 = 0.1 + bx * r * 0.94, z1 = 0.1 + bz * r * 0.94;
      const len = Math.hypot(x1 - x0, z1 - z0);
      b.limb(WEB, xf([x0, y - 0.03, z0], [Math.PI / 2, Math.atan2(x1 - x0, z1 - z0), 0]), len, 0.01, 0.01, 3);
    }
  }
  b.glow = 0;
  b.ball(0x2a2430, [0.72, top - 0.75, 0.6], [0.09, 0.07, 0.09], [0, 0, 0], 6, 4);
  b.tube(WEB, [0.72, top - 0.7, 0.6], 0.42, 0.006, 0.006, [0, 0, 0], 3);
  return b.build(gl);
}

// A rug, for the middle of a room. It is striped, and somebody has spilled something on it.
export function buildRug(gl) {
  const b = new MeshBuilder();
  b.bone = 1;
  b.box(0x8a2a22, [0, 0.03, 0], [5.2, 0.05, 3.4]);
  for (const x of [-2.1, -1.4, 1.4, 2.1]) b.box(0xffd24a, [x, 0.04, 0], [0.22, 0.055, 3.4]);
  b.box(0x5c3f2a, [0, 0.04, 0], [1.8, 0.055, 2.2]);
  b.box(0xb3262e, [0, 0.045, 0], [1.3, 0.06, 1.7]);
  for (let i = 0; i < 9; i++) both((s) => b.box(0xe9e2cf, [s * 2.72, 0.03, -1.5 + i * 0.375], [0.26, 0.04, 0.07]));
  b.ball(0x4a6a2a, [1.0, 0.05, 0.9], [0.4, 0.02, 0.3], [0, 0.4, 0], 8, 3);
  return b.build(gl);
}

// A length of red carpet, for the way to the throne.
export function buildCarpet(gl) {
  const b = new MeshBuilder();
  b.bone = 1;
  b.box(0xb3262e, [0, 0.03, 0], [2.2, 0.05, 1.02]);
  both((s) => b.box(0xffd24a, [s * 0.98, 0.04, 0], [0.16, 0.055, 1.02]));
  return b.build(gl);
}

// A signpost. What it says is drawn over it as words: see the HUD.
export function buildSign(gl) {
  const b = new MeshBuilder();
  b.bone = 0;
  b.tube(LOG2, [0, 0, 0], 2.1, 0.09, 0.07, [0, 0, 0.04], 6);
  b.box(PLANK, [0.1, 1.75, 0], [1.5, 0.5, 0.08], [0, 0, 0.05]);
  b.box(PLANK, [0.85, 1.79, 0], [0.36, 0.36, 0.08], [0, 0, 0.83]); // the point of the arrow
  b.box(0x9a7650, [-0.12, 1.2, 0], [1.2, 0.36, 0.07], [0, 0, -0.07]);
  return b.build(gl);
}

// The washing line, strung across a passage from wall to wall: socks, a vest, and the same very
// large pair of pants that hangs on the roof outside. It runs along x, six long.
export function buildWashing(gl) {
  const b = new MeshBuilder();
  b.bone = 1;
  b.tube(0xe9e2cf, [-3.0, 3.9, 0], 6.0, 0.022, 0.022, [0, 0, -Math.PI / 2], 4);
  [[-2.2, 0.26, 0.5, 0xff8fc8], [-1.7, 0.26, 0.5, 0xffe14d], [-0.7, 0.75, 0.66, 0x4db8ff], [0.6, 0.6, 0.75, 0xfaf9f6], [1.6, 0.26, 0.5, 0x4dd964], [2.1, 0.26, 0.5, 0xff8fc8]]
    .forEach(([x, w, h, color]) => b.box(color, [x, 3.88 - h / 2, 0], [w, h, 0.05], [0, 0, x * 0.03]));
  // The pants have two legs.
  both((s) => b.box(0xfaf9f6, [0.6 + s * 0.17, 2.95, 0], [0.24, 0.4, 0.05]));
  return b.build(gl);
}

// The chief's throne: logs, tusks, a skull on the back, and a cushion. It stands on four legs,
// because the bean is kept underneath, where the chief can sit on it without squashing it.
export function buildThrone(gl) {
  const b = new MeshBuilder();
  b.bone = 0;
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.tube(LOG, [x * 1.25, 0, z * 0.95], 1.5, 0.2, 0.17, [0, 0, 0], 7);
  b.box(LOG2, [0, 1.55, 0], [3.0, 0.3, 2.4]);
  b.bone = 1;
  b.ball(0xb3262e, [0, 1.8, -0.1], [1.15, 0.2, 0.9], [0, 0, 0], 10, 5);
  b.bone = 0;
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.62, h = 3.6 - Math.abs(i - 2) * 0.55;
    b.tube(i % 2 ? LOG : PLANK, [x, 1.6, 1.05], h, 0.26, 0.2, [0, 0, 0], 7);
    b.tube(LOG2, [x, 1.6 + h, 1.05], 0.5, 0.2, 0, [0, 0, 0], 7);
  }
  both((s) => {
    b.box(LOG, [s * 1.4, 2.25, 0], [0.3, 0.3, 2.3]);
    b.tube(LOG, [s * 1.4, 1.6, -1.0], 0.65, 0.14, 0.14, [0, 0, 0], 6);
    b.bone = 2;
    b.tube(TUSK, [s * 1.4, 2.35, -1.1], 0.9, 0.13, 0, [-0.5, 0, s * 0.25], 6);
    b.bone = 0;
    b.box(BANNER, [s * 2.3, 2.9, 1.2], [0.9, 2.6, 0.07]);
  });
  b.bone = 2;
  addSkull(b, 0, 5.75, 0.9, 1.5);
  // The bean, on a cushion of its own, under the seat.
  b.bone = 1;
  b.ball(0xffd24a, [0, 0.14, 0], [0.9, 0.14, 0.7], [0, 0, 0], 10, 4);
  b.glow = 0.9;
  b.ball(0x9dff5a, [-0.2, 0.62, 0], [0.5, 0.42, 0.38], [0, 0, 0.5]);
  b.ball(0x9dff5a, [0.2, 0.62, 0], [0.5, 0.42, 0.38], [0, 0, -0.5]);
  b.glow = 0;
  return b.build(gl);
}

// A bear trap: a plate, two jaws full of teeth, and a cupcake for bait. It is not a real cupcake.
// Bones: the plate, and one for each jaw.
export function buildTrap(gl) {
  const b = new MeshBuilder();
  b.bone = 0;
  b.tube(IRON, [0, 0, 0], 0.06, 0.74, 0.74, [0, 0, 0], 12);
  b.ball(STEEL, [0, 0.07, 0], [0.4, 0.04, 0.4], [0, 0, 0], 10, 4);
  b.tube(0xc98f5a, [0, 0.09, 0], 0.16, 0.11, 0.15, [0, 0, 0], 8);
  b.ball(0xff8fc8, [0, 0.29, 0], [0.17, 0.11, 0.17], [0, 0, 0], 8, 6);
  b.glow = 0.5;
  b.ball(0xff4d5e, [0, 0.41, 0], 0.05, [0, 0, 0], 6, 4);
  b.glow = 0;
  both((s) => {
    b.bone = s < 0 ? 1 : 2;
    b.box(STEEL, [0, 0.07, s * 0.62], [1.3, 0.07, 0.1]);
    both((e) => b.box(STEEL, [e * 0.62, 0.06, s * 0.31], [0.07, 0.06, 0.62]));
    for (let i = 0; i < 6; i++) b.tube(0xe9e2cf, [-0.5 + i * 0.2, 0.08, s * 0.62], 0.26, 0.055, 0, [0, 0, 0], 4);
  });
  return {
    mesh: b.build(gl),
    bones: 3,
    // s.shut goes from 0, lying open, to 1, snapped shut.
    pose(out, off, base, s) {
      copy(out, off, base);
      const a = (s.shut || 0) * 1.3;
      bone(out, off + 16, base, 0, 0.05, 0, a, 0, 0);
      bone(out, off + 32, base, 0, 0.05, 0, -a, 0, 0);
    },
  };
}

// A piece of the fort's fence: sharpened logs, far too tall to jump.
export function buildFence(gl) {
  const b = new MeshBuilder();
  b.bone = 0;
  for (let i = 0; i < 3; i++) {
    const x = -0.34 + i * 0.34, h = 3.3 + (i % 2) * 0.3;
    b.tube(i % 2 ? 0x4a3c3a : 0x57443c, [x, -0.1, (i % 2) * 0.06], h, 0.19, 0.17, [0, 0, 0], 7);
    b.tube(0x6a5446, [x, h - 0.1, (i % 2) * 0.06], 0.55, 0.17, 0, [0, 0, 0], 7);
  }
  both((s) => b.box(0x3a302f, [0, 2.3, s * 0.2], [1.02, 0.16, 0.08]));
  return b.build(gl);
}

// ------------------------------------------------- the orcs' machines and towers
// Like the parts of the fort, these are drawn like characters, and their fronts face -z.

// A trebuchet. Bones: the frame, and the arm, which swings over the top to throw and is then
// wound slowly back down. `throw` is 1 just after it has thrown, and falls to 0 as it is wound back.
export function buildTrebuchet(gl) {
  const b = new MeshBuilder();
  b.bone = 0;
  both((s) => {
    b.box(LOG2, [s * 1.05, 0.14, 0.2], [0.3, 0.28, 4.6]);
    b.tube(LOG, [s * 1.05, 0.2, 1.5], 3.5, 0.15, 0.12, [0.42, 0, 0], 7);
    b.tube(LOG, [s * 1.05, 0.2, -1.2], 3.4, 0.15, 0.12, [-0.38, 0, 0], 7);
    for (const z of [-1.7, 2.0]) {
      b.tube(LOG2, [s * 1.28, 0.45, z], 0.16, 0.45, 0.45, [0, 0, -s * Math.PI / 2], 10);
      b.ball(IRON, [s * 1.42, 0.45, z], 0.12, [0, 0, 0], 6, 4);
    }
  });
  b.box(LOG2, [0, 0.2, -2.0], [2.4, 0.26, 0.3]);
  b.box(LOG2, [0, 0.2, 2.3], [2.4, 0.26, 0.3]);
  b.tube(IRON, [-1.25, 3.3, 0.05], 2.5, 0.1, 0.1, [0, 0, -Math.PI / 2], 6);
  b.box(BANNER, [1.12, 2.3, 0.1], [0.05, 0.9, 0.6]);
  addSkull(b, 0, 0.75, -2.2, 0.42);
  b.bone = 1; // the arm, built pointing up and forward, as it is at the end of a throw
  b.tube(PLANK, [0, 3.3, 0.05], 4.6, 0.16, 0.09, [-0.9, 0, 0], 7);
  b.tube(PLANK, [0, 3.3, 0.05], 1.5, 0.16, 0.18, [-0.9 + Math.PI, 0, 0], 7);
  b.box(FORT_STONE, [0, 2.2, 1.1], [1.1, 1.0, 1.0], [-0.9, 0, 0]);
  b.box(IRON, [0, 2.2, 1.1], [1.16, 0.2, 1.06], [-0.9, 0, 0]);
  b.ball(0x6a4a2a, [0, 6.25, -3.7], [0.5, 0.24, 0.5], [0, 0, 0], 8, 5); // the sling, where the orc sits
  return {
    mesh: b.build(gl),
    bones: 2,
    pose(out, off, base, s) {
      copy(out, off, base);
      const f = Math.max(0, Math.min(1, s.throw || 0));
      // It whips over fast, and comes back slowly.
      bone(out, off + 16, base, 0, 3.3, 0.05, 2.75 * (1 - f * f), 0, 0);
    },
  };
}

// A bombard tower: squat and thick, with a fat iron mortar on top that points at the sky.
export function buildBombard(gl) {
  const b = new MeshBuilder();
  b.tube(FORT_STONE, [0, 0, 0], 1.3, 1.5, 1.3, [0, 0, 0], 12);
  b.tube(LOG, [0, 1.3, 0], 1.7, 1.25, 1.2, [0, 0, 0], 12);
  b.tube(LOG2, [0, 2.0, 0], 0.22, 1.27, 1.27, [0, 0, 0], 12);
  b.tube(LOG2, [0, 3.0, 0], 0.35, 1.2, 1.5, [0, 0, 0], 12);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    b.box(i % 2 ? LOG : PLANK, [Math.sin(a) * 1.38, 3.55, Math.cos(a) * 1.38], [0.42, 0.5, 0.2], [0, a, 0]);
  }
  // The mortar, and a pile of shells beside it.
  b.tube(IRON, [0, 3.3, 0.25], 1.5, 0.52, 0.62, [-0.55, 0, 0], 10);
  b.tube(STEEL, [0, 3.3, 0.25], 0.2, 0.6, 0.6, [-0.55, 0, 0], 10);
  b.tube(STEEL, [0, 3.3 + Math.cos(0.55) * 1.3, 0.25 - Math.sin(0.55) * 1.3], 0.2, 0.66, 0.66, [-0.55, 0, 0], 10);
  b.glow = 0.9;
  b.ball(0xff7a2a, [0, 3.3 + Math.cos(0.55) * 1.42, 0.25 - Math.sin(0.55) * 1.42], [0.42, 0.1, 0.42], [-0.55, 0, 0], 8, 4);
  b.glow = 0;
  for (const [x, z] of [[0.75, 0.5], [0.95, 0.15], [0.8, 0.85]]) b.ball(0x2a2430, [x, 3.5, z], 0.2, [0, 0, 0], 7, 5);
  b.box(BANNER, [0, 2.3, -1.26], [0.7, 0.9, 0.05]);
  addSkull(b, 0, 2.95, -1.36, 0.42);
  b.box(0x2a1a14, [0, 0.75, -1.44], [0.7, 1.4, 0.12]);
  return { mesh: b.build(gl), bones: 1 };
}

// A drum tower: a platform on four legs, like a watchtower with no roof, and a drum on it as
// big as a cartwheel. The orc who beats it is drawn separately.
export function buildDrumTower(gl) {
  const b = new MeshBuilder();
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    b.tube(LOG, [x * 0.95, 0, z * 0.95], 3.4, 0.17, 0.13, [z * 0.05, 0, -x * 0.05], 7);
    b.tube(LOG2, [x * 0.84, 3.3, z * 0.84], 0.75, 0.08, 0.07, [0, 0, 0], 5);
  }
  for (const [x, z, turn] of [[0, -0.86, 0], [0, 0.86, 0], [-0.86, 0, Math.PI / 2], [0.86, 0, Math.PI / 2]]) {
    b.box(LOG2, [x, 1.6, z], [2.3, 0.14, 0.1], [0, turn, 0.75]);
    b.box(PLANK, [x, 3.9, z], [1.8, 0.14, 0.08], [0, turn, 0]);
  }
  b.box(PLANK, [0, 3.25, 0], [2.3, 0.2, 2.3]);
  // The drum stands at the front, tipped back a little, where the whole clearing can see it.
  b.tube(0xb3262e, [0, 3.4, -0.5], 0.75, 0.78, 0.78, [0.25, 0, 0], 14);
  b.tube(0xffd24a, [0, 3.4, -0.5], 0.09, 0.81, 0.81, [0.25, 0, 0], 14);
  b.tube(0xffd24a, [0, 3.4 + Math.cos(0.25) * 0.68, -0.5 + Math.sin(0.25) * 0.68], 0.09, 0.81, 0.81, [0.25, 0, 0], 14);
  b.ball(0xf1e6c8, [0, 3.4 + Math.cos(0.25) * 0.76, -0.5 + Math.sin(0.25) * 0.76], [0.74, 0.04, 0.74], [0.25, 0, 0], 12, 4);
  both((s) => b.box(BANNER, [s * 1.0, 2.55, -0.96], [0.4, 1.3, 0.05]));
  return { mesh: b.build(gl), bones: 1 };
}

// A crossbow on a stand, for the passages of the keep. The whole thing turns to aim.
export function buildSentry(gl) {
  const b = new MeshBuilder();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    b.tube(LOG2, [Math.sin(a) * 0.55, 0, Math.cos(a) * 0.55], 1.25, 0.07, 0.05, [-Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45], 5);
  }
  b.ball(IRON, [0, 1.1, 0], 0.17, [0, 0, 0], 6, 4);
  b.box(PLANK, [0, 1.24, -0.05], [0.22, 0.18, 1.4]);
  both((s) => b.tube(LOG, [0, 1.27, -0.6], 0.9, 0.08, 0.04, [0, -s * 0.35, -s * Math.PI / 2], 5)); // the bow
  b.tube(TUSK, [0, 1.37, 0.35], 1.1, 0.03, 0.03, [-Math.PI / 2, 0, 0], 4); // the bolt, ready
  b.tube(0xdfe3ea, [0, 1.37, -0.75], 0.24, 0.07, 0, [-Math.PI / 2, 0, 0], 5);
  // A banner hangs under it, and a red lamp sits on top, so that it can be seen in the dark.
  b.box(BANNER, [0, 0.86, -0.3], [0.34, 0.5, 0.04]);
  b.glow = 0.95;
  b.ball(0xff5a3a, [0, 1.5, -0.1], 0.1, [0, 0, 0], 6, 4);
  b.glow = 0;
  return { mesh: b.build(gl), bones: 1 };
}

// A powder keg: red, banded with iron, with a skull painted on and a fuse out of the top.
export function buildKeg(gl) {
  const b = new MeshBuilder();
  b.tube(0x9a2f26, [0, 0, 0], 0.5, 0.42, 0.52, [0, 0, 0], 10);
  b.tube(0x9a2f26, [0, 0.5, 0], 0.5, 0.52, 0.42, [0, 0, 0], 10);
  for (const y of [0.08, 0.46, 0.86]) b.tube(IRON, [0, y, 0], 0.08, 0.53, 0.53, [0, 0, 0], 10);
  addSkull(b, 0, 0.56, -0.5, 0.2);
  b.tube(0xd9c9a0, [0, 1.0, 0], 0.3, 0.025, 0.02, [0.3, 0, 0.3], 4);
  b.glow = 1;
  b.ball(0xffb03a, [0.08, 1.28, 0.08], 0.07, [0, 0, 0], 6, 4);
  b.glow = 0;
  return { mesh: b.build(gl), bones: 1 };
}

// ------------------------------------------------------ what the team can build

// A fluff cannon: a wooden tub on wheels, and a great brass horn that points where its gunner
// aims. Bones: the tub, and the horn. `tilt` raises the horn for a long throw, and `fire` kicks it back.
export function buildCannon(gl) {
  const b = new MeshBuilder();
  const BRASS = 0xf0b23c, PINK = 0xff8fc8;
  b.bone = 0;
  b.tube(PLANK, [0, 0.25, 0], 0.9, 0.78, 0.86, [0, 0, 0], 12);
  b.tube(LOG2, [0, 0.3, 0], 0.14, 0.82, 0.82, [0, 0, 0], 12);
  b.tube(LOG2, [0, 0.95, 0], 0.14, 0.88, 0.88, [0, 0, 0], 12);
  both((s) => {
    b.tube(LOG, [s * 0.86, 0.42, 0], 0.16, 0.42, 0.42, [0, 0, -s * Math.PI / 2], 10);
    b.ball(BRASS, [s * 1.0, 0.42, 0], 0.11, [0, 0, 0], 6, 4);
  });
  b.fluff(WHITE, [0, 1.12, 0.1], [0.5, 0.12, 0.5], 9, 0.17, 3); // it is full of fluff
  b.bone = 1;
  b.tube(BRASS, [0, 1.25, 0.2], 1.0, 0.24, 0.3, [-1.1, 0, 0], 10);
  b.tube(BRASS, [0, 1.25 + Math.cos(1.1) * 1.0, 0.2 - Math.sin(1.1) * 1.0], 0.55, 0.3, 0.62, [-1.1, 0, 0], 12);
  b.tube(PINK, [0, 1.25 + Math.cos(1.1) * 1.5, 0.2 - Math.sin(1.1) * 1.5], 0.09, 0.64, 0.66, [-1.1, 0, 0], 12);
  b.tube(PINK, [0, 1.25 + Math.cos(1.1) * 0.5, 0.2 - Math.sin(1.1) * 0.5], 0.09, 0.3, 0.3, [-1.1, 0, 0], 10);
  b.ball(BRASS, [0, 1.25, 0.2], 0.3, [0, 0, 0], 8, 6);
  return {
    mesh: b.build(gl),
    bones: 2,
    pose(out, off, base, s) {
      copy(out, off, base);
      const kick = Math.sin((s.fire || 0) * Math.PI);
      bone(out, off + 16, base, 0, 1.25, 0.2, (s.tilt || 0) - kick * 0.25, 0, 0, 0, -kick * 0.08, kick * 0.22);
    },
  };
}

// A whoopee cushion: pink, round, and not as flat as it ought to be.
export function buildCushion(gl) {
  const b = new MeshBuilder();
  b.ball(0xff6fa8, [0, 0.14, 0], [0.62, 0.15, 0.62], [0, 0, 0], 12, 6);
  b.ball(0xff9cc4, [-0.12, 0.2, -0.1], [0.3, 0.08, 0.26], [0, 0.4, 0], 8, 4);
  b.tube(0xe0558c, [0, 0.12, 0.55], 0.3, 0.1, 0.06, [1.35, 0, 0], 6);
  b.ball(0xe0558c, [0, 0.19, 0.86], [0.1, 0.07, 0.05], [0, 0, 0], 6, 4);
  return { mesh: b.build(gl), bones: 1 };
}

// Powerups. Each floats and turns, and glows in a color of its own: see POWERUP_COLORS.
export const POWERUP_COLORS = { zoom: 0xffe14d, storm: 0x8fe6ff, mega: 0xff9a3d, bubble: 0x9db8ff, cake: 0xff8fc8 };
export function buildPowerup(gl, kind) {
  const b = new MeshBuilder();
  const C = POWERUP_COLORS[kind];
  b.glow = 0.75;
  if (kind === 'zoom') {
    // A lightning bolt.
    b.box(C, [0.09, 0.3, 0], [0.2, 0.42, 0.1], [0, 0, -0.5]);
    b.box(C, [0, 0, 0], [0.42, 0.13, 0.1], [0, 0, 0.15]);
    b.box(C, [-0.09, -0.3, 0], [0.2, 0.42, 0.1], [0, 0, -0.5]);
    b.tube(C, [-0.21, -0.48, 0], 0.2, 0.09, 0, [0, 0, Math.PI - 0.5], 4);
  } else if (kind === 'storm') {
    // Three fluffs, in a huddle.
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      b.ball(WHITE, [Math.sin(a) * 0.24, Math.cos(a) * 0.24, 0], 0.17, [0, 0, 0], 8, 6);
      b.fluff(i ? WHITE : C, [Math.sin(a) * 0.24, Math.cos(a) * 0.24, 0], [0.16, 0.16, 0.16], 6, 0.085, i);
    }
    b.ball(C, [0, 0, 0], 0.1, [0, 0, 0], 6, 4);
  } else if (kind === 'mega') {
    // One very big fluff, with a star's points.
    b.ball(WHITE, [0, 0, 0], 0.3, [0, 0, 0], 10, 7);
    b.fluff(WHITE, [0, 0, 0], [0.29, 0.29, 0.29], 12, 0.13, 5);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      b.tube(C, [Math.sin(a) * 0.3, Math.cos(a) * 0.3, 0], 0.3, 0.1, 0, [0, 0, -a], 5);
    }
  } else if (kind === 'bubble') {
    b.glow = 0.5;
    b.ball(C, [0, 0, 0], 0.4, [0, 0, 0], 14, 9);
    b.glow = 1;
    b.ball(WHITE, [-0.14, 0.18, -0.26], [0.1, 0.14, 0.05], [0, 0, 0.5], 6, 4);
  } else {
    // A slice of carrot cake, with icing, and a carrot on top that is made of icing too.
    b.glow = 0.35;
    b.tube(0xc98f5a, [0, -0.3, 0], 0.42, 0.4, 0.4, [0, 0, 0], 12);
    b.tube(0xfff6dc, [0, -0.1, 0], 0.07, 0.42, 0.42, [0, 0, 0], 12);
    b.tube(0xfff6dc, [0, 0.12, 0], 0.1, 0.42, 0.38, [0, 0, 0], 12);
    b.glow = 0.8;
    b.tube(0xff8a3d, [0.1, 0.22, 0], 0.3, 0.09, 0, [0, 0, 1.2], 6);
    b.ball(0x4dd964, [0.12, 0.25, 0], [0.07, 0.05, 0.05], [0, 0, 0], 5, 4);
  }
  return { mesh: b.build(gl), bones: 1 };
}

// ---------------------------------------------------- what the ground does

// A bouncy toadstool: a fat white stalk, and a red cap with white spots, as wide as an animal is long.
export function buildToadstool(gl) {
  const b = new MeshBuilder();
  b.tube(0xf4ecd8, [0, 0, 0], 0.5, 0.5, 0.36, [0, 0, 0], 10);
  b.ball(0xe8402f, [0, 0.52, 0], [1.25, 0.34, 1.25], [0, 0, 0], 14, 7);
  b.ball(0xf4ecd8, [0, 0.46, 0], [1.1, 0.1, 1.1], [0, 0, 0], 12, 4);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, r = 0.3 + (i % 3) * 0.3;
    b.ball(WHITE, [Math.sin(a) * r, 0.52 + Math.sqrt(Math.max(0, 1 - (r / 1.25) ** 2)) * 0.33, Math.cos(a) * r], [0.16, 0.04, 0.16], [0, 0, 0], 7, 4);
  }
  return { mesh: b.build(gl), bones: 1 };
}

// A steam vent: a ring of dark rocks round a hole that glows, a little, from a long way down.
export function buildVent(gl) {
  const rng = makeRng(41);
  const b = new MeshBuilder();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + rng.range(-0.1, 0.1);
    b.ball(i % 2 ? 0x4a4650 : 0x3a363f, [Math.sin(a) * 0.86, 0.12, Math.cos(a) * 0.86], [rng.range(0.24, 0.36), rng.range(0.18, 0.3), rng.range(0.22, 0.32)], [0, a, 0], 7, 5);
  }
  b.ball(0x15121a, [0, 0.03, 0], [0.8, 0.04, 0.8], [0, 0, 0], 10, 4);
  b.glow = 0.8;
  b.ball(0xff7a2a, [0, 0.05, 0], [0.42, 0.03, 0.42], [0, 0, 0], 8, 4);
  b.glow = 0;
  return { mesh: b.build(gl), bones: 1 };
}

// ------------------------------------------------- more things inside the keep

// Spikes, across a passage: a plate six long, and two rows of spikes that come up through it.
// Bones: the plate, and the spikes. `lift` is how far up they are, from 0 to 1.
export function buildSpikes(gl) {
  const b = new MeshBuilder();
  b.bone = 0;
  b.box(IRON, [0, 0.03, 0], [6.0, 0.06, 1.7]);
  b.box(STEEL, [0, 0.05, 0.8], [6.0, 0.06, 0.1]);
  b.box(STEEL, [0, 0.05, -0.8], [6.0, 0.06, 0.1]);
  for (let i = 0; i < 9; i++) both((s) => b.ball(0x0c0a10, [-2.64 + i * 0.66, 0.065, s * 0.38], [0.13, 0.01, 0.13], [0, 0, 0], 6, 3));
  b.bone = 1;
  for (let i = 0; i < 9; i++) both((s) => b.tube(0xdfe3ea, [-2.64 + i * 0.66, 0, s * 0.38], 1.0, 0.1, 0, [0, 0, 0], 5));
  return {
    mesh: b.build(gl),
    bones: 2,
    pose(out, off, base, s) {
      copy(out, off, base);
      bone(out, off + 16, base, 0, 0, 0, 0, 0, 0, 0, -1.02 + (s.lift || 0) * 1.02, 0);
    },
  };
}

// A fountain: a stone basin with a spout in the middle. Bones: the stone, and the water,
// which is gone once somebody has drunk it.
export function buildFountain(gl) {
  const b = new MeshBuilder();
  b.bone = 0;
  b.tube(0x8d887e, [0, 0, 0], 0.7, 1.05, 1.15, [0, 0, 0], 14);
  b.tube(0x6c675f, [0, 0.62, 0], 0.14, 1.2, 1.2, [0, 0, 0], 14);
  b.tube(0x8d887e, [0, 0, 0], 1.25, 0.2, 0.14, [0, 0, 0], 8);
  b.ball(0x8d887e, [0, 1.3, 0], [0.34, 0.12, 0.34], [0, 0, 0], 8, 4);
  b.bone = 1;
  b.glow = 0.8;
  b.ball(0x7fe0ff, [0, 0.66, 0], [1.0, 0.06, 1.0], [0, 0, 0], 12, 4);
  b.ball(0xbff2ff, [0, 1.4, 0], [0.2, 0.16, 0.2], [0, 0, 0], 8, 5);
  b.glow = 0;
  return {
    mesh: b.build(gl),
    bones: 2,
    pose(out, off, base, s) {
      copy(out, off, base);
      bone(out, off + 16, base, 0, 0.66, 0, 0, 0, 0, 0, s.dry ? -0.6 : 0, 0, s.dry ? 0.02 : 1);
    },
  };
}
