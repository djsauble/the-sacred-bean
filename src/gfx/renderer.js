// Draws the game. One canvas, split into a view for each player.

import { createProgram, QuadBatch } from './gl.js';
import {
  TOON_VS, TOON_FS, ENV_VS, ENV_FS, GROUND_VS, GROUND_FS, SKY_VS, SKY_FS,
  PARTICLE_VS, PARTICLE_FS, DECAL_VS, DECAL_FS,
} from './shaders.js';
import { ident, translate, rotY, rotX, scale, perspective, view as viewMatrix, mul, copy, hexRgb } from './math.js';
import {
  buildAnimal, buildPaws, buildOrc, buildWarg, buildBat, buildUnicorn, buildTower, buildSidekick, buildSuper, buildBaby, buildBean, buildPuff,
  buildFireball, buildBomb, buildArrow, buildYarn, buildBareTree, buildPine, buildTomb, buildRock, buildStump,
  buildMushroom, buildTuft, buildPumpkin, buildSpire, buildBones, buildSnowman, buildCrystal,
  buildKeep, buildWatchtower, buildGate, buildRubble, buildWall, buildWallEnd, buildFence, buildBarricade, buildPalisade, buildTrap,
  buildStone, buildDoorPiece, buildChest, buildKey,
  buildTrebuchet, buildBombard, buildDrumTower, buildSentry, buildKeg, buildCannon, buildCushion, buildPowerup,
  buildToadstool, buildVent, buildSpikes, buildFountain, POWERUP_COLORS,
  buildTorch, buildBanner, buildIcicles, buildOnions, buildBarrel, buildCrate, buildSack, buildCobweb, buildRug, buildCarpet, buildSign, buildWashing, buildThrone,
  RAINBOW, DRAGON_COLORS, KEEP_BEAN_Y,
} from './models.js';
import { PLACE_LOOKS, DAWN, keepLook } from './places.js';
import { keepDecor } from './decor.js';
import { Particles } from './particles.js';
import { makeRng } from '../sim/rng.js';
import {
  ARENA, BARRICADE, CANNON, DELVE, DRAGON_ORDER, FORT, PLAYER, PLAYER_COLORS, POWERUPS, POWERUP_ORDER, SUPER, TERRAIN,
} from '../sim/config.js';
import { yawTo } from '../sim/game.js';

const TAU = Math.PI * 2;
const WHITE3 = [1, 1, 1];
const RAGE_TINT = [1.4, 0.72, 0.66];
// A super dragon is big enough to hide the game behind it. So it is drawn see-through for
// whoever is riding it, and for anybody whose camera is close to it: this faint, from `near`
// dragon-sizes away or closer, and solid again from `far` dragon-sizes away.
const SEE_THROUGH = { faint: 0.3, near: 2.2, far: 4 };
// How wide the models of the keep and the gate are as built. They are drawn bigger or smaller to match FORT.
const FORT_SIZE = { keep: 4.6, gate: 2.7 };
const AIM_RGB = [0.45, 1, 0.3]; // the ring around what a dragon's rider is aiming at: the green of a locked crosshair
// What each kind of special fluff looks like in the air.
const FLUFF_RGB = { ember: [1, 0.5, 0.15], frost: [0.55, 0.85, 1], boom: [0.75, 0.5, 1], cyborg: [1, 0.25, 0.4], mother: [1, 0.85, 0.4] };
const RAINBOW_RGB = RAINBOW.map(hexRgb);
const ORCS_SCALE = { grunt: 1, runner: 0.75 }; // how big the orcs a trebuchet throws are drawn
const lerp = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

function rainbowAt(t) {
  const f = ((t % 1) + 1) % 1 * RAINBOW_RGB.length;
  const i = Math.floor(f);
  return mix3(RAINBOW_RGB[i % 6], RAINBOW_RGB[(i + 1) % 6], f - i);
}

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('This game needs WebGL2, and this browser does not have it.');
    this.gl = gl;
    this.canvas = canvas;
    this.toon = createProgram(gl, TOON_VS, TOON_FS, 'toon');
    this.env = createProgram(gl, ENV_VS, ENV_FS, 'woodland');
    this.ground = createProgram(gl, GROUND_VS, GROUND_FS, 'ground');
    this.sky = createProgram(gl, SKY_VS, SKY_FS, 'sky');
    this.sprite = createProgram(gl, PARTICLE_VS, PARTICLE_FS, 'sprite');
    this.decal = createProgram(gl, DECAL_VS, DECAL_FS, 'decal');

    this.quad = gl.createVertexArray();
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.decals = new QuadBatch(gl, 1500, 8, [4, 4]);
    this.smoke = new Particles(gl, 1400); // drawn with normal blending
    this.sparks = new Particles(gl, 3200); // drawn with additive blending

    this.models = {
      unicorn: buildUnicorn(gl),
      orcs: {
        grunt: buildOrc(gl, 'grunt'), runner: buildOrc(gl, 'runner'), brute: buildOrc(gl, 'brute'), chief: buildOrc(gl, 'chief'),
        warg: buildWarg(gl), archer: buildOrc(gl, 'archer'), mage: buildOrc(gl, 'mage'),
        necro: buildOrc(gl, 'necro'), bat: buildBat(gl),
        captain: buildOrc(gl, 'captain'), engineer: buildOrc(gl, 'engineer'),
        sapper: buildOrc(gl, 'sapper'), giant: buildOrc(gl, 'giant'),
      },
      supers: {}, // built when one is first made, since each has its own three heads
      rider: buildOrc(gl, 'rider'),
      baby: buildBaby(gl),
      yarn: buildYarn(gl),
      towers: Object.fromEntries(DRAGON_ORDER.map((type) => [type, buildTower(gl, type)])),
      sidekicks: Object.fromEntries(DRAGON_ORDER.map((type) => [type, buildSidekick(gl, type)])),
      forts: {
        keep: buildKeep(gl), keepOpen: buildKeep(gl, true), watch: buildWatchtower(gl), gate: buildGate(gl),
        treb: buildTrebuchet(gl), bombard: buildBombard(gl), drum: buildDrumTower(gl), sentry: buildSentry(gl), keg: buildKeg(gl),
      },
      cannon: buildCannon(gl),
      cushion: buildCushion(gl),
      powerups: Object.fromEntries(POWERUP_ORDER.map((kind) => [kind, buildPowerup(gl, kind)])),
      toadstool: buildToadstool(gl),
      vent: buildVent(gl),
      spikes: buildSpikes(gl),
      fountain: buildFountain(gl),
      chest: buildChest(gl),
      key: buildKey(gl),
      rubble: buildRubble(gl),
      trap: buildTrap(gl),
      arrow: buildArrow(gl),
      bean: buildBean(gl),
      puff: buildPuff(gl),
      fireball: buildFireball(gl),
      bomb: buildBomb(gl),
      animals: {},
      paws: {},
    };
    this.envMeshes = {
      bare: [buildBareTree(gl, 11, false), buildBareTree(gl, 23, false)],
      leafy: [buildBareTree(gl, 37, true), buildBareTree(gl, 41, true)],
      pine: [buildPine(gl, 5), buildPine(gl, 6)],
      tomb: buildTomb(gl, false),
      cross: buildTomb(gl, true),
      rock: buildRock(gl, 3),
      stump: buildStump(gl),
      mushroom: buildMushroom(gl),
      tuft: buildTuft(gl),
      pumpkin: buildPumpkin(gl),
      spire: [buildSpire(gl, 4), buildSpire(gl, 9)],
      bones: buildBones(gl),
      snowman: buildSnowman(gl),
      crystal: buildCrystal(gl, 8),
      wall: [buildWall(gl, 2), buildWall(gl, 13)],
      wallEnd: buildWallEnd(gl),
      fence: buildFence(gl),
      barricade: buildBarricade(gl, false),
      spiked: buildBarricade(gl, true),
      palisade: buildPalisade(gl),
      stone: buildStone(gl),
      door: buildDoorPiece(gl),
      // What is in the keep for show: see decor.js.
      torch: buildTorch(gl),
      banner: buildBanner(gl),
      icicles: buildIcicles(gl),
      onions: buildOnions(gl),
      barrel: buildBarrel(gl),
      crate: buildCrate(gl),
      sack: buildSack(gl),
      cobweb: buildCobweb(gl),
      rug: buildRug(gl),
      carpet: buildCarpet(gl),
      sign: buildSign(gl),
      washing: buildWashing(gl),
      throne: buildThrone(gl),
    };
    this.look = PLACE_LOOKS.forest;
    this.envList = [];
    // Walls and barricades can change in the middle of a game, so they are laid out on their own.
    this.wallMeshes = [...this.envMeshes.wall, this.envMeshes.wallEnd, this.envMeshes.fence, this.envMeshes.barricade, this.envMeshes.spiked, this.envMeshes.palisade, this.envMeshes.stone, this.envMeshes.door,
      this.envMeshes.torch, this.envMeshes.banner, this.envMeshes.icicles, this.envMeshes.onions];
    this.wallDecals = new Float32Array(0);
    this.wallsOf = null;
    this.wallsVersion = -1;

    this.bonePool = new Float32Array(16 * 12 * 640);
    this.boneTop = 0;
    this.items = [];
    this.base = new Float32Array(16);
    this.proj = new Float32Array(16);
    this.viewM = new Float32Array(16);
    this.vp = new Float32Array(16);
    this.staticDecals = new Float32Array(0);
    this.wisps = [];
    this.dawn = 0;
    this.zapFlash = 0;
    this.emitClock = 0;
    this.time = 0;
    this.playerLooks = [];
    this.vps = []; // what each view's camera saw last frame, so the HUD can pin words to things in the world
    this.vpRects = [];
    this.beams = []; // laser beams, drawn for a moment each
    this.warns = []; // rings on the ground that say something is coming: a stomp, a shell, an orc out of the sky
    this.lanes = []; // the way a brute is about to charge
    this.arenaR = ARENA.radius; // how big the world of this game is
    this.fortSparkAt = 0;
  }

  // Where a spot in the world was drawn in view number `i`, in CSS pixels from that view's top
  // left corner. `w` is how far in front of the camera it is. Null when it is behind the camera.
  project(i, x, y, z) {
    const m = this.vps[i], r = this.vpRects[i];
    if (!m || !r) return null;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (w < 0.1) return null;
    const cx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w, cy = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
    return { x: (cx * 0.5 + 0.5) * r.w, y: (0.5 - cy * 0.5) * r.h, w };
  }

  resize() {
    const c = this.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.round(c.clientWidth * dpr));
    const h = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.dpr = dpr;
  }

  // Called when a new game starts: lay out the woodland and make the players' models.
  setGame(game, looks) {
    const gl = this.gl;
    this.playerLooks = looks || game.players.map((p, i) => ({ animal: p.animal, color: PLAYER_COLORS[i % 4] }));
    for (const look of this.playerLooks) {
      const key = `${look.animal}:${look.color}`;
      look.key = key;
      look.rgb = hexRgb(look.color);
      if (!this.models.animals[key]) {
        const scarf = parseInt(look.color.replace('#', ''), 16);
        this.models.animals[key] = buildAnimal(gl, look.animal, scarf);
        this.models.paws[key] = buildPaws(gl, look.animal, scarf);
      }
    }
    this.smoke.clear();
    this.sparks.clear();
    this.beams.length = 0;
    this.warns.length = 0;
    this.lanes.length = 0;
    this.arenaR = game.arena.radius;
    this.dawn = 0;
    this.zapFlash = 0;

    const L = this.look = (game.delve ? keepLook(game.place) : PLACE_LOOKS[game.place]) || PLACE_LOOKS.forest;
    const rng = makeRng(7);
    const lists = new Map();
    const decals = [];
    const m = new Float32Array(16);
    const put = (mesh, x, z, rot, s, tint = [1, 1, 1, 1], sy = s) => {
      ident(m); translate(m, 0, x, 0, z); rotY(m, 0, rot); scale(m, 0, s, sy, s);
      if (!lists.has(mesh)) lists.set(mesh, []);
      lists.get(mesh).push(...m, ...tint);
    };
    const shade = (x, z, r, a) => decals.push(x, z, r, 0, 0.02, 0.02, 0.06, a);
    const E = this.envMeshes;
    const one = (mesh) => (Array.isArray(mesh) ? rng.pick(mesh) : mesh);
    const dim = (tint, k) => [tint[0] * k, tint[1] * k, tint[2] * k, tint[3]];
    const crystalTint = L.crystalTint || [1, 1, 1, 1];

    // What stands around the clearing: woods, or rocks and dead trees.
    const trunks = [];
    let tries = 0;
    while (trunks.length < L.woods.count && tries++ < 4000) {
      const ang = rng.range(0, TAU);
      const rad = this.arenaR + 3.5 + Math.pow(rng(), 1.5) * 62;
      const x = Math.sin(ang) * rad, z = Math.cos(ang) * rad;
      if (trunks.some((t) => Math.hypot(t.x - x, t.z - z) < 3.4)) continue;
      trunks.push({ x, z });
      let roll = rng(), kind = L.woods.kinds[0][0];
      for (const [k, share] of L.woods.kinds) { kind = k; if ((roll -= share) < 0) break; }
      const s = rng.range(0.95, 1.9);
      const dark = rng.range(L.woods.dark[0], L.woods.dark[1]);
      const rot = rng.range(0, TAU);
      if (kind === 'pine') put(one(E.pine), x, z, rot, s, [dark, dark, dark, 1], s * rng.range(0.9, 1.25));
      else if (kind === 'bare' || kind === 'leafy') put(one(E[kind]), x, z, rot, s * 1.1, dim(L.treeTint, dark));
      else if (kind === 'spire') put(one(E.spire), x, z, rot, s * 1.2, dim(L.rockTint, dark), s * rng.range(1.0, 1.9));
      else put(E.rock, x, z, rot, s * 1.6, dim(L.rockTint, dark));
      shade(x, z, 3.2 * s, 0.4);
    }
    // Things in the clearing that the game treats as solid.
    for (const o of game.obstacles) {
      const face = yawTo(-o.x, -o.z);
      if (o.kind === 'fountain') continue; // drawn with the things that change: see drawKeepThings
      if (o.kind === 'tomb') {
        put(o.rot > Math.PI ? E.cross : E.tomb, o.x, o.z, face + (o.rot % 0.5) - 0.25, o.size * 1.15);
        if (o.rot % 1 > 0.4) {
          const a = o.rot * 3;
          put(E.pumpkin, o.x + Math.sin(a) * 1.3, o.z + Math.cos(a) * 1.3, yawTo(-o.x, -o.z) + 0.3, 1);
        }
        shade(o.x, o.z, 1.2, 0.4);
      } else if (o.kind === 'rock') {
        put(E.rock, o.x, o.z, o.rot, o.size, L.rockTint);
        shade(o.x, o.z, 1.9, 0.4);
      } else if (o.kind === 'stump') {
        put(E.stump, o.x, o.z, o.rot, o.size);
        shade(o.x, o.z, 1.5, 0.4);
      } else if (o.kind === 'spire') {
        put(E.spire[o.rot > Math.PI ? 1 : 0], o.x, o.z, o.rot, o.size, L.rockTint);
        shade(o.x, o.z, 1.9, 0.45);
      } else if (o.kind === 'bones') {
        put(E.bones, o.x, o.z, o.rot, o.size * 1.15);
        shade(o.x, o.z, 1.5, 0.35);
      } else if (o.kind === 'snowman') {
        put(E.snowman, o.x, o.z, face, o.size);
        shade(o.x, o.z, 1.3, 0.4);
      } else if (o.kind === 'crystal') {
        put(E.crystal, o.x, o.z, o.rot, o.size * 1.7, crystalTint);
        shade(o.x, o.z, 1.3, 0.4);
      } else {
        put(E.bare[0], o.x, o.z, o.rot, 1.35 * o.size, L.treeTint);
        shade(o.x, o.z, 3.4, 0.45);
      }
    }
    // What the ground does: tar is a black pool, and a frozen pond is a pale one.
    for (const t of game.terrain) {
      if (t.kind === 'tar') decals.push(t.x, t.z, t.r, 2, 0.035, 0.03, 0.05, 0.96);
      else if (t.kind === 'ice') decals.push(t.x, t.z, t.r, 2, 0.72, 0.88, 1.0, 0.8);
    }
    // A few odds and ends at the edge of the clearing.
    for (let i = 0; i < (L.edge ? 16 : 0); i++) {
      const ang = rng.range(0, TAU), rad = this.arenaR + rng.range(1.5, 9);
      const x = Math.sin(ang) * rad, z = Math.cos(ang) * rad;
      const size = rng.range(0.9, 1.3), turn = rng.range(-0.3, 0.3);
      if (trunks.some((t) => Math.hypot(t.x - x, t.z - z) < 1.6)) continue;
      const kind = L.edge[i % 3];
      if (kind === 'rock') put(E.rock, x, z, turn * 9, size * 0.7, L.rockTint);
      else if (kind === 'crystal') put(E.crystal, x, z, turn * 9, size, crystalTint);
      else put(E[kind], x, z, yawTo(-x, -z) + turn, size);
      shade(x, z, 1.1, 0.35);
    }
    if (L.glow) {
      for (let i = 0; i < L.glow.count; i++) {
        const ang = rng.range(0, TAU), rad = rng.range(6, 60);
        put(E[L.glow.mesh], Math.sin(ang) * rad, Math.cos(ang) * rad, rng.range(0, TAU), rng.range(L.glow.size[0], L.glow.size[1]), rng.pick(L.glow.tints));
      }
    }
    if (L.tufts) {
      for (let i = 0; i < L.tufts.count; i++) {
        const ang = rng.range(0, TAU), rad = 3 + Math.sqrt(rng()) * 58;
        const g = rng.range(0.7, 1.2), c = L.tufts.tint;
        put(E.tuft, Math.sin(ang) * rad, Math.cos(ang) * rad, rng.range(0, TAU), rng.range(0.45, 1.0), [g * c[0], g * c[1], g * c[2], 1]);
      }
    }
    // Small stones: snowdrifts in the cold, cinders by the volcano.
    for (let i = 0; i < L.pebbles; i++) {
      const ang = rng.range(0, TAU), rad = 5 + Math.sqrt(rng()) * 56;
      const s = rng.range(0.16, 0.5);
      put(E.rock, Math.sin(ang) * rad, Math.cos(ang) * rad, rng.range(0, TAU), s, L.rockTint, s * rng.range(0.5, 0.9));
    }
    // Inside the keep: clutter, cobwebs, rugs, washing, signposts, and the throne. All for show.
    if (game.delve) {
      const D = keepDecor(game);
      for (const p of D.props) {
        if (p.kind === 'tomb') put(p.rot > Math.PI ? E.cross : E.tomb, p.x, p.z, p.rot, p.size);
        else if (p.kind === 'mushroom') for (let k = 0; k < 3; k++) put(E.mushroom, p.x + Math.sin(p.rot + k * 2.1) * 0.45, p.z + Math.cos(p.rot + k * 2.1) * 0.45, p.rot * k, p.size * (0.7 + k * 0.25), [[0.45, 1, 0.95, 1], [1, 0.5, 0.85, 1], [0.65, 1, 0.4, 1]][k]);
        else if (p.kind === 'crystal') put(E.crystal, p.x, p.z, p.rot, p.size * 0.6, game.place === 'volcano' ? [1.0, 0.45, 0.15, 1] : [0.7, 0.95, 1.3, 1]);
        else if (p.kind === 'bones') put(E.bones, p.x, p.z, p.rot, p.size * 0.8);
        else put(E[p.kind], p.x, p.z, p.rot, p.size);
        shade(p.x, p.z, 0.9, 0.35);
      }
      for (const w of D.webs) put(E.cobweb, w.x, w.z, w.yaw, 1);
      for (const r of D.rugs) put(E.rug, r.x, r.z, r.yaw, 1);
      for (const l of D.lines) put(E.washing, l.x, l.z, l.yaw, 1);
      for (const s of D.signs) { put(E.sign, s.x, s.z, s.yaw, 1); shade(s.x, s.z, 0.5, 0.3); }
      for (const c of D.carpet) put(E.carpet, c.x, c.z, 0, 1);
      put(E.throne, D.throne.x, D.throne.z, D.throne.yaw, 1);
      shade(D.throne.x, D.throne.z, 2.6, 0.45);
    }
    this.envList = [];
    for (const [mesh, data] of lists) {
      mesh.setInstances(new Float32Array(data));
      this.envList.push(mesh);
    }
    // Meshes this place does not use keep nothing over from the last one.
    for (const mesh of Object.values(E).flat()) if (!lists.has(mesh)) mesh.instances = 0;
    this.staticDecals = new Float32Array(decals);
    this.layWalls(game);

    this.wisps = [];
    for (let i = 0; i < (L.weather === 'wisps' ? 16 : 0); i++) {
      this.wisps.push({ a: rng.range(0, TAU), r: rng.range(12, 44), y: rng.range(0.8, 2.6), sp: rng.range(-0.05, 0.05) || 0.03, ph: rng.range(0, TAU), hue: rng() });
    }
  }

  // Walls, fences, and barricades, laid down a piece at a time. This runs again whenever one
  // of them is built, hit, or knocked down.
  layWalls(game) {
    const L = this.look, E = this.envMeshes;
    const lists = new Map(this.wallMeshes.map((mesh) => [mesh, []]));
    const decals = [];
    const m = new Float32Array(16);
    const put = (mesh, x, z, rot, sx, tint, sy = 1) => {
      ident(m); translate(m, 0, x, 0, z); rotY(m, 0, rot); scale(m, 0, sx, sy, 1);
      lists.get(mesh).push(...m, ...tint);
    };
    for (const w of game.walls) {
      const len = Math.hypot(w.bx - w.ax, w.bz - w.az) || 1;
      const ux = (w.bx - w.ax) / len, uz = (w.bz - w.az) / len;
      const logs = w.kind === 'palisade'; // a log wall the orcs' engineers have put up
      const fence = w.kind === 'fence', wood = w.kind === 'barricade' || logs;
      if (w.kind === 'stone' || w.kind === 'door') {
        // The walls inside the keep, and the door of the throne room. The pieces run a little
        // past each end, so that the corners where two walls meet are filled in.
        const door = w.kind === 'door';
        const from = door ? 0 : -w.r, to = door ? len : len + w.r;
        const count = Math.max(1, Math.round((to - from) / 1.0));
        const turn = Math.atan2(-uz, ux);
        const st = L.stoneTint || [1, 1, 1, 1];
        for (let i = 0; i < count; i++) {
          const at = from + ((i + 0.5) / count) * (to - from);
          const k = 0.9 + ((i * 7 + Math.floor(w.seed) * 3) % 5) * 0.035; // no two blocks quite the same grey
          put(door ? E.door : E.stone, w.ax + ux * at, w.az + uz * at, turn, (to - from) / count, door ? [1, 1, 1, 1] : [k * st[0], k * st[1], k * st[2], 1]);
        }
        if (!door && game.maze) {
          // A torch on one side of every stretch of wall, a cell apart, and on the other side
          // whatever the orcs of this place hang on their walls. Nothing goes on the outside of the keep.
          const size = game.maze.size, half = game.maze.half;
          const cells = Math.max(1, Math.round(len / size));
          const inside = (x, z) => Math.abs(x) < half && Math.abs(z) < half;
          for (let i = 0; i < cells; i++) {
            const f = (i + 0.5) / cells, side = (i + w.seed) % 2 ? 1 : -1;
            const x = w.ax + ux * len * f, z = w.az + uz * len * f;
            const face = (s) => inside(x - uz * s * 1.5, z + ux * s * 1.5);
            if (face(side)) put(E.torch, x, z, turn + (side > 0 ? 0 : Math.PI), 1, [1, 1, 1, 1]);
            const pick = (i * 5 + Math.floor(w.seed) * 3) % 4;
            const hang = L.hang === 'icicles' ? (pick < 3 ? E.icicles : E.banner) : L.hang === 'onions' ? (pick < 2 ? E.onions : pick === 2 ? E.banner : null) : (pick < 2 ? E.banner : null);
            if (hang && face(-side)) put(hang, x, z, turn + (side > 0 ? Math.PI : 0), 1, [1, 1, 1, 1]);
            // Icicles hang over the torch as well, a little way along.
            if (L.hang === 'icicles' && face(side)) put(E.icicles, x + ux * 1.6, z + uz * 1.6, turn + (side > 0 ? 0 : Math.PI), 1, [1, 1, 1, 1]);
          }
        }
        continue;
      }
      const n = Math.max(1, Math.round(len / (fence || logs ? 1.0 : wood ? 1.1 : 1.15)));
      // A wall that has taken a beating looks darker.
      const worn = w.maxHp ? 0.6 + 0.4 * Math.max(0, w.hp / w.maxHp) : 1;
      const base = fence ? L.treeTint : wood ? [1, 1, 1, 1] : L.rockTint;
      const tint = [base[0] * worn, base[1] * worn, base[2] * worn, base[3]];
      const turn = Math.atan2(-uz, ux);
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n;
        const x = w.ax + ux * len * f, z = w.az + uz * len * f;
        const mesh = fence ? E.fence : logs ? E.palisade : wood ? (w.spiked ? E.spiked : E.barricade) : E.wall[(i + Math.floor(w.seed)) % 2];
        put(mesh, x, z, turn, len / n, tint, fence ? 1.35 : 1); // the fort's fence is taller than it used to be
        decals.push(x, z, fence ? 1.3 : wood ? 0.95 : 1.15, 0, 0.02, 0.02, 0.06, 0.38);
      }
      if (!fence && !wood) {
        // A big stone at each end, so the ends are easy to see from far off.
        put(E.wallEnd, w.ax, w.az, w.seed, 1, tint);
        put(E.wallEnd, w.bx, w.bz, w.seed * 2, 1, tint);
      }
    }
    for (const [mesh, data] of lists) mesh.setInstances(new Float32Array(data));
    this.wallDecals = new Float32Array(decals);
    this.wallsOf = game;
    this.wallsVersion = game.wallsVersion;
  }

  // ------------------------------------------------------------- effects

  burst(pool, n, x, y, z, speed, o) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, e = Math.random() * 2 - 1, r = Math.sqrt(1 - e * e);
      const s = speed * (0.4 + Math.random() * 0.6);
      const col = o.rainbow ? rainbowAt(Math.random()) : o.color;
      pool.add({
        x, y, z, vx: Math.cos(a) * r * s, vy: (o.up || 0) + e * s, vz: Math.sin(a) * r * s,
        life: o.life * (0.6 + Math.random() * 0.6), size: o.size * (0.6 + Math.random() * 0.7), grow: o.grow,
        r: col[0], g: col[1], b: col[2], a: o.a, gravity: o.gravity, drag: o.drag,
      });
    }
  }

  bolt(ax, ay, az, bx, by, bz, hue0, hue1, color = null) {
    const steps = 22;
    for (let strand = 0; strand < 2; strand++) {
      let ox = 0, oy = 0, oz = 0;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const edge = Math.sin(f * Math.PI);
        ox += (Math.random() - 0.5) * 0.5; oy += (Math.random() - 0.5) * 0.5; oz += (Math.random() - 0.5) * 0.5;
        ox *= 0.8; oy *= 0.8; oz *= 0.8;
        const c = strand ? [1, 1, 1] : color || rainbowAt(lerp(hue0, hue1, f));
        this.sparks.add({
          x: lerp(ax, bx, f) + ox * edge, y: lerp(ay, by, f) + oy * edge, z: lerp(az, bz, f) + oz * edge,
          life: 0.18 + Math.random() * 0.22, size: strand ? 0.16 : 0.42, grow: 0.3,
          r: c[0], g: c[1], b: c[2], a: strand ? 0.9 : 0.75,
        });
      }
    }
  }

  handleEvents(game, events) {
    for (const e of events) {
      switch (e.type) {
        case 'chest':
          this.burst(this.sparks, 30, e.x, 1, e.z, 5, { color: [1, 0.85, 0.35], life: 0.9, size: 0.18, a: 1, gravity: 7, up: 5 });
          this.burst(this.sparks, 14, e.x, 1.2, e.z, 3, { rainbow: true, life: 0.8, size: 0.16, a: 1, drag: 2 });
          break;
        case 'keyDrop':
        case 'key':
          this.burst(this.sparks, 24, e.x, 1.2, e.z, 4, { color: [1, 0.9, 0.4], life: 0.8, size: 0.2, a: 1, drag: 2, up: 2 });
          break;
        case 'doorOpen':
        case 'bash':
          this.burst(this.smoke, 22, e.x, 1.5, e.z, 5, { color: e.type === 'bash' ? [0.5, 0.48, 0.56] : [0.62, 0.48, 0.34], life: 1, size: 0.9, grow: 2.2, a: 0.7, drag: 2.5, up: 1 });
          this.burst(this.sparks, 26, e.x, 2, e.z, 8, { color: [1, 0.85, 0.5], life: 0.7, size: 0.16, a: 1, gravity: 9, up: 4 });
          break;
        case 'alarm':
          this.burst(this.sparks, 5, e.x, 2.6, e.z, 2, { color: [1, 0.3, 0.2], life: 0.5, size: 0.2, a: 1, up: 2 });
          break;
        case 'friendFluff':
          // Fluff does a friend good: a soft puff of it, and pink sparkles that float up.
          this.burst(this.smoke, 4, e.x, e.y, e.z, 1.2, { color: [1, 1, 1], life: 0.35, size: 0.22, grow: 2, a: 0.7, drag: 3 });
          this.burst(this.sparks, 6, e.x, e.y + 0.2, e.z, 1.6, { color: [1, 0.56, 0.78], life: 0.7, size: 0.16, a: 1, up: 2.5, drag: 2 });
          break;
        case 'teamFluff':
          // Team fluff: two animals on one orc. Sparks in every color.
          this.burst(this.sparks, 12, e.x, e.y, e.z, 5, { rainbow: true, life: 0.4, size: 0.2, a: 1, drag: 3 });
          break;
        case 'puffHit': {
          const c = this.playerLooks[e.player]?.rgb || WHITE3;
          this.burst(this.smoke, 5, e.x, e.y, e.z, 1.6, { color: [1, 1, 1], life: 0.35, size: 0.22, grow: 2, a: 0.8, drag: 3 });
          this.burst(this.sparks, 5, e.x, e.y, e.z, 4, { color: c, life: 0.3, size: 0.12, a: 0.9, drag: 2 });
          break;
        }
        case 'puffMiss':
          this.burst(this.smoke, 4, e.x, e.y, e.z, 1.2, { color: [1, 1, 1], life: 0.3, size: 0.2, grow: 2, a: 0.6, drag: 3 });
          break;
        case 'orcDied': {
          const s = e.scale;
          if (e.flies) { // a bat goes up in a puff of purple
            this.burst(this.smoke, 6, e.x, 1.9, e.z, 1.8, { color: [0.45, 0.3, 0.6], life: 0.45, size: 0.3, grow: 2, a: 0.6, drag: 3 });
            break;
          }
          this.burst(this.smoke, 7 + s * 3, e.x, s * 0.9, e.z, 2.2 * s, { color: [0.6, 0.85, 0.45], life: 0.5, size: 0.3 * s, grow: 2, a: 0.55, drag: 3 });
          this.burst(this.sparks, 8, e.x, s, e.z, 5, { color: [1, 0.95, 0.5], life: 0.5, size: 0.14, a: 1, gravity: 9, up: 3 });
          break;
        }
        case 'dismount':
          // The wolf bolts, and its rider lands in the dust.
          this.burst(this.smoke, 12, e.x, 0.4, e.z, 3.5, { color: [0.6, 0.57, 0.66], life: 0.6, size: 0.5, grow: 2.2, a: 0.6, drag: 3 });
          break;
        case 'summon':
          for (let i = 0; i < 24; i++) {
            const a = (i / 24) * TAU;
            this.sparks.add({ x: e.x + Math.cos(a) * 0.5, y: 0.3, z: e.z + Math.sin(a) * 0.5, vx: Math.cos(a) * 3, vy: 4.5, vz: Math.sin(a) * 3, life: 0.8, size: 0.2, r: 0.55, g: 1, b: 0.3, a: 0.9, drag: 2 });
          }
          this.burst(this.smoke, 14, e.x, 1.6, e.z, 3, { color: [0.2, 0.14, 0.26], life: 0.9, size: 0.7, grow: 2.2, a: 0.6, up: 1.5, drag: 2 });
          break;
        case 'hatch': {
          const y = e.y ?? 2.1;
          this.burst(this.sparks, 14, e.x, y, e.z, 3.5, { color: [1, 0.85, 0.35], life: 0.7, size: 0.16, a: 1, gravity: 6, up: 3 });
          this.burst(this.smoke, 6, e.x, y, e.z, 1.5, { color: [1, 0.96, 0.86], life: 0.5, size: 0.3, grow: 2, a: 0.7, drag: 3 });
          break;
        }
        case 'petFluff': {
          const c = FLUFF_RGB[e.kind] || WHITE3;
          if (e.kind === 'boom') {
            this.burst(this.sparks, 18, e.x, e.y, e.z, e.radius / 0.3, { color: c, life: 0.35, size: 0.4, a: 0.9, drag: 4 });
            this.burst(this.smoke, 6, e.x, e.y, e.z, 2, { color: [0.3, 0.24, 0.36], life: 0.6, size: 0.5, grow: 2.2, a: 0.5, up: 1, drag: 2 });
          } else if (e.kind === 'frost') {
            this.burst(this.sparks, 16, e.x, e.y, e.z, 3.5, { color: [0.9, 0.98, 1], life: 0.5, size: 0.2, a: 0.9, drag: 3 });
          } else if (e.kind === 'mother') {
            this.burst(this.sparks, 10, e.x, e.y, e.z, 3, { color: [1, 0.96, 0.86], life: 0.5, size: 0.14, a: 1, gravity: 8, up: 2 }); // bits of shell
          } else {
            this.burst(this.sparks, 12, e.x, e.y, e.z, 4, { color: c, life: 0.4, size: 0.28, a: 0.9, drag: 3 });
          }
          break;
        }
        case 'shield':
          for (const pt of e.points) {
            this.bolt(e.fromX, 2.5, e.fromZ, pt.x, pt.y, pt.z, 0, 0, [0.8, 0.55, 1]);
            this.burst(this.sparks, 14, pt.x, pt.y, pt.z, 3, { rainbow: true, life: 0.6, size: 0.16, a: 0.9, drag: 3 });
          }
          break;
        case 'shieldHit':
          this.burst(this.sparks, 3, e.x, e.y, e.z, 3, { rainbow: true, life: 0.3, size: 0.12, a: 0.9, drag: 2 });
          break;
        case 'shieldPop':
          // It bursts like a soap bubble.
          for (let i = 0; i < 22; i++) {
            const a = (i / 22) * TAU, c = rainbowAt(i / 22);
            this.sparks.add({ x: e.x, y: e.y, z: e.z, vx: Math.cos(a) * 5, vy: 1 + Math.sin(i * 2.4) * 2.5, vz: Math.sin(a) * 5, life: 0.5, size: 0.16, r: c[0], g: c[1], b: c[2], a: 1, drag: 3, gravity: 3 });
          }
          break;
        case 'warCry':
          for (let i = 0; i < 28; i++) {
            const a = (i / 28) * TAU;
            this.sparks.add({ x: e.x, y: 2.0, z: e.z, vx: Math.cos(a) * e.radius * 1.6, vy: 0, vz: Math.sin(a) * e.radius * 1.6, life: 0.6, size: 0.45, grow: 0.5, r: 1, g: 0.45, b: 0.15, a: 0.55 });
          }
          break;
        case 'stompStart':
          this.warns.push({ x: e.x, z: e.z, radius: e.radius, time: e.time, t: 0 });
          break;
        case 'stomp': {
          const sp = e.radius / 0.35;
          for (let i = 0; i < 56; i++) {
            const a = (i / 56) * TAU;
            this.smoke.add({ x: e.x, y: 0.3, z: e.z, vx: Math.cos(a) * sp, vy: 0.8, vz: Math.sin(a) * sp, life: 0.5, size: 0.8, grow: 2.4, r: 0.75, g: 0.68, b: 0.6, a: 0.65, drag: 2.5 });
          }
          this.burst(this.sparks, 30, e.x, 0.6, e.z, 9, { color: [1, 0.5, 0.25], life: 0.6, size: 0.24, a: 1, gravity: 9, up: 5 });
          break;
        }
        case 'hammer':
          this.burst(this.sparks, 5, e.x + (Math.random() - 0.5) * 1.6, 0.8 + Math.random() * 1.8, e.z + (Math.random() - 0.5) * 1.6, 3, { color: [1, 0.9, 0.5], life: 0.3, size: 0.11, a: 1, gravity: 8, up: 2 });
          this.burst(this.smoke, 2, e.x, 0.5, e.z, 1.6, { color: [0.62, 0.48, 0.34], life: 0.5, size: 0.3, grow: 2, a: 0.6, drag: 3 });
          break;
        case 'fortStart':
          this.burst(this.smoke, 18, e.x, 0.5, e.z, 4, { color: [0.62, 0.48, 0.34], life: 0.8, size: 0.7, grow: 2.2, a: 0.65, drag: 3 });
          break;
        case 'fortBuilt':
          this.burst(this.smoke, 14, e.x, 2, e.z, 3, { color: [0.75, 0.62, 0.45], life: 0.7, size: 0.6, grow: 2, a: 0.6, drag: 3 });
          this.burst(this.sparks, 20, e.x, 5, e.z, 5, { color: [1, 0.3, 0.2], life: 0.8, size: 0.18, a: 1, gravity: 6, up: 3 });
          break;
        case 'superDragon':
          // Three dragons go in, and one comes out, in every color there is.
          for (let i = 0; i < 4; i++) this.burst(this.sparks, 40, e.x, e.y + i * 0.8, e.z, 6 + i * 2, { rainbow: true, life: 1.4, size: 0.28, a: 1, gravity: 3, up: 4 });
          this.burst(this.smoke, 24, e.x, e.y, e.z, 4, { color: [1, 1, 1], life: 0.9, size: 0.9, grow: 2.2, a: 0.7, drag: 3 });
          for (const kind of e.kinds) this.burst(this.sparks, 24, e.x, e.y + 0.5, e.z, 5, { color: hexRgb(DRAGON_COLORS[kind]), life: 1, size: 0.3, a: 1, drag: 2 });
          break;
        case 'hiccup': {
          // A hiccup, and a few bean-green bubbles. Each hiccup of a fit blows more than the last.
          const u = game.unicorn;
          const hx = u.x - Math.sin(u.yaw) * 1.4, hz = u.z - Math.cos(u.yaw) * 1.4;
          for (let i = 0; i < 5 + (e.n || 0) * 4; i++) {
            this.sparks.add({ x: hx + (Math.random() - 0.5) * 0.3, y: 2.0 + Math.random() * 0.2, z: hz + (Math.random() - 0.5) * 0.3, vx: -Math.sin(u.yaw) * 0.8 + (Math.random() - 0.5) * 0.6, vy: 1 + Math.random() * 0.8, vz: -Math.cos(u.yaw) * 0.8 + (Math.random() - 0.5) * 0.6, life: 1.1, size: 0.1 + Math.random() * 0.08, grow: 0.6, r: 0.6, g: 1, b: 0.35, a: 0.9, drag: 1.5 });
          }
          break;
        }
        case 'waveClear': {
          // Confetti.
          const u = game.unicorn;
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * TAU;
            this.burst(this.sparks, 22, u.x + Math.sin(a) * 3.5, 3.5 + (i % 2), u.z + Math.cos(a) * 3.5, 5, { rainbow: true, life: 1.5, size: 0.18, a: 1, gravity: 3.5, up: 3 });
          }
          break;
        }
        case 'nip':
          this.burst(this.sparks, 3, e.x, e.y, e.z, 2.5, { color: [1, 0.85, 0.35], life: 0.25, size: 0.1, a: 1, drag: 2 });
          break;
        case 'babyHurt':
          this.burst(this.sparks, 4, e.x, 0.5, e.z, 2.5, { color: [1, 0.95, 0.6], life: 0.3, size: 0.1, a: 1, drag: 2 });
          break;
        case 'babyDown':
          this.burst(this.smoke, 8, e.x, 0.5, e.z, 2, { color: [1, 0.9, 0.6], life: 0.6, size: 0.35, grow: 2, a: 0.7, drag: 3 });
          this.burst(this.sparks, 8, e.x, 0.6, e.z, 3, { color: [1, 0.85, 0.35], life: 0.6, size: 0.12, a: 1, gravity: 6, up: 3 });
          break;
        case 'thump': {
          // A ring of dust racing out from where the bunny landed.
          const sp = e.radius / 0.4;
          for (let i = 0; i < 44; i++) {
            const a = (i / 44) * TAU;
            this.smoke.add({ x: e.x, y: e.y + 0.25, z: e.z, vx: Math.cos(a) * sp, vy: 0.6, vz: Math.sin(a) * sp, life: 0.5, size: 0.55, grow: 2.2, r: 0.9, g: 0.86, b: 0.8, a: 0.6, drag: 2.5 });
          }
          this.burst(this.sparks, 24, e.x, e.y + 0.5, e.z, 8, { color: this.playerLooks[e.player]?.rgb || WHITE3, life: 0.6, size: 0.2, a: 1, gravity: 9, up: 4 });
          break;
        }
        case 'swipe': {
          // Claw marks: a fan of sparks across the front.
          const c = this.playerLooks[e.player]?.rgb || WHITE3;
          for (let i = 0; i < 26; i++) {
            const a = e.yaw + (i / 25 - 0.5) * 1.9;
            const sp = 9 + Math.random() * 5;
            this.sparks.add({ x: e.x, y: 0.5 + (i % 3) * 0.35, z: e.z, vx: -Math.sin(a) * sp, vy: 0.8, vz: -Math.cos(a) * sp, life: 0.3, size: 0.26, grow: 0.4, r: lerp(c[0], 1, 0.5), g: lerp(c[1], 1, 0.5), b: lerp(c[2], 1, 0.5), a: 0.9, drag: 3 });
          }
          this.burst(this.smoke, 8, e.x, 0.6, e.z, 3, { color: [0.9, 0.86, 0.8], life: 0.4, size: 0.4, grow: 2, a: 0.5, drag: 3 });
          break;
        }
        case 'tangle':
          this.burst(this.sparks, 10, e.x, e.y, e.z, 3, { color: [1, 0.56, 0.78], life: 0.6, size: 0.16, a: 1, drag: 2 });
          break;
        case 'decoy':
        case 'decoyGone':
          this.burst(this.smoke, 14, e.x, 0.8, e.z, 2.5, { color: [1, 0.75, 0.45], life: 0.6, size: 0.5, grow: 2.2, a: 0.65, drag: 3 });
          this.burst(this.sparks, 10, e.x, 1, e.z, 3, { color: [1, 0.7, 0.3], life: 0.5, size: 0.14, a: 1, up: 2, gravity: 4 });
          break;
        case 'decoyHurt':
          this.burst(this.sparks, 4, e.x, 0.8, e.z, 3, { color: [1, 0.7, 0.3], life: 0.3, size: 0.12, a: 1, drag: 2 });
          break;
        case 'barricadeBuilt':
          this.burst(this.smoke, 14, e.x, 0.5, e.z, 3, { color: [0.85, 0.75, 0.6], life: 0.5, size: 0.5, grow: 2, a: 0.6, drag: 3 });
          break;
        case 'kettle':
          // Steam, straight up, and plenty of it.
          for (let i = 0; i < 14; i++) this.smoke.add({ x: e.x + (Math.random() - 0.5) * 0.3, y: e.y + i * 0.08, z: e.z + (Math.random() - 0.5) * 0.3, vx: (Math.random() - 0.5) * 0.8, vy: 4 + Math.random() * 3, vz: (Math.random() - 0.5) * 0.8, life: 0.8, size: 0.25, grow: 2.4, r: 1, g: 1, b: 1, a: 0.75, drag: 1.5 });
          this.burst(this.sparks, 10, e.x, e.y, e.z, 4, { color: [0.7, 0.9, 1], life: 0.4, size: 0.16, a: 1, drag: 2 });
          this.burst(this.sparks, 10, e.x, e.y, e.z, 4, { color: [1, 0.55, 0.15], life: 0.4, size: 0.16, a: 1, drag: 2 });
          break;
        case 'hicBlast': {
          // A ring of bean-green bubbles, racing out from the unicorn.
          const sp = e.radius / 0.45;
          for (let i = 0; i < 40; i++) {
            const a = (i / 40) * TAU;
            this.sparks.add({ x: e.x, y: 1.2 + (i % 3) * 0.4, z: e.z, vx: Math.cos(a) * sp, vy: 0.6, vz: Math.sin(a) * sp, life: 0.5, size: 0.3, grow: 0.6, r: 0.6, g: 1, b: 0.35, a: 0.7 });
          }
          break;
        }
        case 'bounce': {
          // The fluff, on its way to the next orc.
          const c = this.playerLooks[e.player]?.rgb || WHITE3;
          for (let i = 0; i <= 8; i++) {
            const f = i / 8;
            this.sparks.add({ x: lerp(e.x, e.tx, f), y: lerp(e.y, e.ty, f) + Math.sin(f * Math.PI) * 0.9, z: lerp(e.z, e.tz, f), life: 0.25 + f * 0.15, size: 0.16, r: lerp(c[0], 1, 0.5), g: lerp(c[1], 1, 0.5), b: lerp(c[2], 1, 0.5), a: 0.9 });
          }
          this.burst(this.smoke, 3, e.tx, e.ty, e.tz, 1.4, { color: [1, 1, 1], life: 0.3, size: 0.2, grow: 2, a: 0.7, drag: 3 });
          break;
        }
        case 'whistle':
          // A note or two, floating up.
          for (let i = 0; i < 6; i++) this.sparks.add({ x: e.x + (Math.random() - 0.5) * 0.5, y: 1.4 + i * 0.25, z: e.z + (Math.random() - 0.5) * 0.5, vy: 2.2, life: 0.9, size: 0.14, r: 1, g: 0.9, b: 0.4, a: 1 });
          break;
        case 'mount':
          this.burst(this.sparks, 40, e.x, e.y + 1, e.z, 6, { rainbow: true, life: 1, size: 0.22, a: 1, gravity: 4, up: 3 });
          break;
        case 'blast':
          for (let i = 0; i < 40; i++) {
            const a = (i / 40) * TAU, c = rainbowAt(i / 40);
            this.sparks.add({ x: e.x, y: e.y, z: e.z, vx: Math.cos(a) * 14, vy: 0, vz: Math.sin(a) * 14, life: 0.6, size: 0.5, grow: 0.5, r: c[0], g: c[1], b: c[2], a: 0.7 });
          }
          break;
        case 'hopOff':
          this.burst(this.smoke, 8, e.x, e.y, e.z, 2, { color: [1, 1, 1], life: 0.5, size: 0.35, grow: 2, a: 0.6, drag: 3 });
          break;
        case 'siteStart':
        case 'trapSet':
        case 'palisadeBuilt':
          this.burst(this.smoke, e.type === 'palisadeBuilt' ? 26 : 10, e.x, 0.5, e.z, e.type === 'palisadeBuilt' ? 5 : 2.5, { color: [0.62, 0.48, 0.34], life: 0.7, size: 0.5, grow: 2.2, a: 0.65, drag: 3 });
          break;
        case 'trap':
        case 'trapOrc':
        case 'trapSprung':
          // Snap. Sparks off the teeth, and a few crumbs of cupcake.
          this.burst(this.sparks, 14, e.x, 0.5, e.z, 5, { color: [1, 0.95, 0.7], life: 0.35, size: 0.14, a: 1, gravity: 9, up: 3 });
          this.burst(this.sparks, 6, e.x, 0.5, e.z, 3, { color: [1, 0.56, 0.78], life: 0.6, size: 0.1, a: 1, gravity: 7, up: 3 });
          this.burst(this.smoke, 4, e.x, 0.3, e.z, 1.5, { color: [0.8, 0.76, 0.72], life: 0.4, size: 0.3, grow: 2, a: 0.5, drag: 3 });
          break;
        case 'wallHurt': {
          const wood = e.kind !== 'wall';
          this.burst(this.smoke, 4, e.x, 0.6, e.z, 2, { color: wood ? [0.62, 0.48, 0.34] : [0.6, 0.59, 0.66], life: 0.45, size: 0.3, grow: 2, a: 0.7, drag: 3 });
          this.burst(this.sparks, 5, e.x, 0.8, e.z, 4, { color: [1, 0.85, 0.5], life: 0.35, size: 0.1, a: 1, gravity: 9, up: 2 });
          break;
        }
        case 'wallDown': {
          const wood = e.kind !== 'wall';
          const col = wood ? [0.62, 0.48, 0.34] : [0.6, 0.59, 0.66];
          this.burst(this.smoke, 26, e.x, 0.6, e.z, 5, { color: col, life: 1.1, size: 0.9, grow: 2.2, a: 0.7, drag: 2.5, up: 1 });
          this.burst(this.sparks, 22, e.x, 0.8, e.z, 7, { color: [1, 0.85, 0.5], life: 0.7, size: 0.16, a: 1, gravity: 9, up: 5 });
          break;
        }
        case 'upgrade': {
          // A rainbow fountain over the unicorn, for the whole team to see.
          const u = game.unicorn;
          this.burst(this.sparks, 50, u.x, 3.2, u.z, 7, { rainbow: true, life: 1.2, size: 0.24, a: 1, gravity: 5, up: 6 });
          break;
        }
        case 'zap': {
          const u = game.unicorn;
          let ax = u.x - Math.sin(u.yaw) * 1.45, ay = 2.85, az = u.z - Math.cos(u.yaw) * 1.45;
          this.burst(this.sparks, 14, ax, ay, az, 3, { rainbow: true, life: 0.4, size: 0.3, a: 0.9, drag: 2 });
          e.points.forEach((p, i) => {
            this.bolt(ax, ay, az, p.x, p.y, p.z, i * 0.3, i * 0.3 + 1);
            this.burst(this.sparks, 10, p.x, p.y, p.z, 5, { rainbow: true, life: 0.45, size: 0.2, a: 1, drag: 2 });
            ax = p.x; ay = p.y; az = p.z;
          });
          this.zapFlash = 1;
          break;
        }
        case 'ram':
          for (let i = 0; i < 26; i++) {
            const a = (i / 26) * TAU;
            this.smoke.add({ x: e.x, y: 0.3, z: e.z, vx: Math.cos(a) * 7, vy: 1, vz: Math.sin(a) * 7, life: 0.55, size: 0.5, grow: 2.4, r: 0.75, g: 0.68, b: 0.6, a: 0.6, drag: 4 });
          }
          this.burst(this.sparks, 18, e.x, 1.2, e.z, 7, { rainbow: true, life: 0.6, size: 0.2, a: 1, gravity: 8, up: 3 });
          break;
        case 'unicornHurt':
          this.burst(this.sparks, 6, game.unicorn.x, 1.6, game.unicorn.z, 4, { color: [1, 0.5, 0.75], life: 0.5, size: 0.2, a: 1, gravity: 6, up: 3 });
          break;
        case 'emberHit':
          this.burst(this.sparks, 12, e.x, e.y, e.z, 4, { color: [1, 0.55, 0.15], life: 0.35, size: 0.3, a: 0.9, drag: 3 });
          this.burst(this.smoke, 4, e.x, e.y, e.z, 1.5, { color: [0.25, 0.2, 0.22], life: 0.5, size: 0.3, grow: 2.5, a: 0.5, up: 1.5 });
          break;
        case 'frostPulse':
          for (let i = 0; i < 40; i++) {
            const a = (i / 40) * TAU + Math.random() * 0.1;
            const sp = e.range / 0.55;
            this.sparks.add({ x: e.x, y: 0.5 + Math.random() * 0.8, z: e.z, vx: Math.cos(a) * sp, vy: 0, vz: Math.sin(a) * sp, life: 0.55, size: 0.2, grow: 0.5, r: 0.55, g: 0.85, b: 1, a: 0.45 });
          }
          this.burst(this.sparks, 8, e.x, 2.9, e.z, 2, { color: [0.8, 0.95, 1], life: 0.5, size: 0.2, a: 0.9, gravity: 2 });
          if (e.freeze) this.burst(this.sparks, 40, e.x, 1.2, e.z, e.range / 0.5, { color: [0.9, 0.98, 1], life: 0.6, size: 0.3, a: 0.9, drag: 3 });
          break;
        case 'bombLand':
          if (e.fluff) {
            // A ball of fluff from a cannon bursts into a great many small ones.
            this.burst(this.smoke, 26, e.x, 0.7, e.z, e.radius * 2.2, { color: [1, 1, 1], life: 0.55, size: 0.5, grow: 2, a: 0.85, drag: 3.5 });
            this.burst(this.sparks, 16, e.x, 0.8, e.z, 6, { rainbow: true, life: 0.5, size: 0.18, a: 1, gravity: 6, up: 4 });
            break;
          }
          if (e.mini) {
            this.burst(this.sparks, 12, e.x, 0.5, e.z, 5, { color: [1, 0.6, 0.9], life: 0.35, size: 0.35, a: 0.9, drag: 4 });
            this.burst(this.smoke, 5, e.x, 0.6, e.z, 2, { color: [0.3, 0.24, 0.36], life: 0.6, size: 0.5, grow: 2.2, a: 0.5, up: 1, drag: 2 });
            break;
          }
          this.burst(this.sparks, 30, e.x, 0.6, e.z, 9, { color: [1, 0.6, 0.9], life: 0.45, size: 0.5, a: 0.9, drag: 4 });
          this.burst(this.sparks, 14, e.x, 0.6, e.z, 6, { color: [1, 0.95, 0.6], life: 0.6, size: 0.2, a: 1, gravity: 9, up: 4 });
          this.burst(this.smoke, 14, e.x, 0.8, e.z, 3, { color: [0.3, 0.24, 0.36], life: 0.9, size: 0.8, grow: 2.2, a: 0.6, up: 1.5, drag: 2 });
          break;
        case 'towerBuilt':
        case 'towerUpgraded': {
          const c = hexRgb(DRAGON_COLORS[e.dragon]);
          this.burst(this.smoke, 16, e.x, 1, e.z, 3.5, { color: [1, 1, 1], life: 0.6, size: 0.7, grow: 2, a: 0.7, drag: 3 });
          this.burst(this.sparks, 26, e.x, 2, e.z, 6, { color: c, life: 0.8, size: 0.22, a: 1, gravity: 7, up: 5 });
          this.burst(this.sparks, 12, e.x, 2.5, e.z, 4, { color: [1, 0.9, 0.4], life: 0.9, size: 0.16, a: 1, gravity: 4, up: 4 });
          break;
        }
        case 'sidekick': {
          const c = hexRgb(DRAGON_COLORS[e.dragon]);
          // The roost crumbles in a puff, and the dragon takes off in a shower of sparks.
          this.burst(this.smoke, 22, e.x, 1, e.z, 4, { color: [0.75, 0.73, 0.8], life: 0.8, size: 0.8, grow: 2, a: 0.7, drag: 3 });
          this.burst(this.sparks, 40, e.x, 2.4, e.z, 7, { rainbow: true, life: 1.1, size: 0.22, a: 1, gravity: 5, up: 5 });
          this.burst(this.sparks, 24, e.x, 2.4, e.z, 4, { color: c, life: 0.9, size: 0.3, a: 1, drag: 2 });
          break;
        }
        case 'land':
          for (let i = 0; i < 10; i++) {
            const a = (i / 10) * TAU;
            this.smoke.add({ x: e.x, y: e.y + 0.1, z: e.z, vx: Math.cos(a) * 2.6, vy: 0.4, vz: Math.sin(a) * 2.6, life: 0.4, size: 0.2, grow: 2.2, r: 0.8, g: 0.76, b: 0.72, a: 0.45, drag: 5 });
          }
          break;
        case 'arrowHit':
          this.burst(this.sparks, 7, e.x, e.y, e.z, 4, { color: [1, 0.85, 0.5], life: 0.3, size: 0.13, a: 1, drag: 2 });
          break;
        case 'arrowMiss':
          this.burst(this.smoke, 4, e.x, e.y, e.z, 1.2, { color: [0.8, 0.75, 0.65], life: 0.3, size: 0.16, grow: 2, a: 0.6, drag: 3 });
          break;
        case 'castStart':
          for (let i = 0; i < 20; i++) {
            const a = (i / 20) * TAU;
            this.sparks.add({ x: e.x + Math.cos(a) * 1.1, y: 0.2, z: e.z + Math.sin(a) * 1.1, vx: -Math.sin(a) * 2.5, vy: 2.6, vz: Math.cos(a) * 2.5, life: 0.95, size: 0.16, r: 0.78, g: 0.45, b: 1, a: 0.9 });
          }
          break;
        case 'hex':
          this.bolt(e.fromX, 2.5, e.fromZ, e.x, 2.8, e.z, 0, 0, [0.7, 0.35, 1]);
          this.burst(this.sparks, 26, e.x, 2.6, e.z, 4, { color: [0.75, 0.4, 1], life: 0.8, size: 0.24, a: 1, drag: 2 });
          this.burst(this.smoke, 10, e.x, 2.4, e.z, 2, { color: [0.4, 0.25, 0.55], life: 0.9, size: 0.5, grow: 2, a: 0.6, up: 1 });
          break;
        case 'fog':
          this.bolt(e.fromX, 2.5, e.fromZ, e.x, 1.5, e.z, 0, 0, [0.7, 0.7, 0.9]);
          this.burst(this.smoke, 30, e.x, 1.2, e.z, e.r * 1.4, { color: this.fogTint(), life: 1.4, size: 1.3, grow: 2.2, a: 0.5, drag: 2.5 });
          break;
        case 'dispel':
          this.burst(this.sparks, 30, e.x, 1.6, e.z, 7, { color: [0.8, 0.6, 1], life: 0.7, size: 0.2, a: 1, drag: 3 });
          break;
        case 'dizzy':
        case 'playerHurt':
          this.burst(this.sparks, 6, e.x, 1, e.z, 3, { color: [1, 0.95, 0.5], life: 0.4, size: 0.14, a: 1, drag: 2 });
          break;
        case 'recovered':
          this.burst(this.sparks, 16, e.x, 0.8, e.z, 3, { rainbow: true, life: 0.7, size: 0.16, a: 1, up: 3, gravity: 3 });
          break;
        case 'roar':
          for (let i = 0; i < 36; i++) {
            const a = (i / 36) * TAU;
            this.sparks.add({ x: e.x, y: 2.4, z: e.z, vx: Math.cos(a) * 16, vy: 0, vz: Math.sin(a) * 16, life: 0.7, size: 0.6, grow: 0.5, r: 1, g: 0.3, b: 0.2, a: 0.6 });
          }
          break;
        case 'won':
          for (let i = 0; i < 6; i++) {
            const a = Math.random() * TAU;
            this.burst(this.sparks, 26, game.unicorn.x + Math.sin(a) * 5, 4 + Math.random() * 3, game.unicorn.z + Math.cos(a) * 5, 6, { rainbow: true, life: 1.4, size: 0.25, a: 1, gravity: 4 });
          }
          break;
        case 'laser':
          this.beams.push({ ...e, t: 0 });
          this.burst(this.sparks, 8, e.x, e.y, e.z, 3, { color: [1, 0.3, 0.4], life: 0.25, size: 0.2, a: 1, drag: 3 });
          break;
        case 'fortHurt':
          // Splinters. Dragons hit the fort many times a second, so only some hits show.
          if (this.time - this.fortSparkAt > 0.07) {
            this.fortSparkAt = this.time;
            const a = Math.random() * TAU, h = FORT[e.kind];
            this.burst(this.smoke, 2, e.x + Math.sin(a) * h.radius, 0.6 + Math.random() * h.scale, e.z + Math.cos(a) * h.radius, 1.6, { color: [0.62, 0.48, 0.34], life: 0.45, size: 0.22, grow: 2, a: 0.7, drag: 3 });
            this.burst(this.sparks, 2, e.x + Math.sin(a) * h.radius, 0.8 + Math.random() * h.scale, e.z + Math.cos(a) * h.radius, 3, { color: [1, 0.85, 0.5], life: 0.35, size: 0.1, a: 1, gravity: 9, up: 2 });
          }
          break;
        case 'fortDown': {
          const r = e.radius, tall = e.kind === 'keep' ? 5 : FORT[e.kind].scale * 1.6;
          for (let i = 0; i < 5; i++) {
            this.burst(this.smoke, 12, e.x, 0.6 + (i / 5) * tall, e.z, 3 + r, { color: [0.6, 0.5, 0.4], life: 1.3, size: 0.9 * r, grow: 2.2, a: 0.7, drag: 2, up: 1 });
          }
          this.burst(this.sparks, 40, e.x, 1.5, e.z, 8, { color: [1, 0.8, 0.4], life: 0.9, size: 0.18, a: 1, gravity: 9, up: 6 });
          break;
        }
        case 'powerupDrop': {
          const c = hexRgb(POWERUP_COLORS[e.kind]);
          this.burst(this.sparks, 14, e.x, 1, e.z, 3, { color: c, life: 0.7, size: 0.16, a: 1, up: 2.5, gravity: 4 });
          break;
        }
        case 'powerup': {
          const c = hexRgb(POWERUP_COLORS[e.kind]);
          this.burst(this.sparks, 30, e.x, 1.1, e.z, 5, { color: c, life: 0.8, size: 0.22, a: 1, up: 3, drag: 2 });
          this.burst(this.sparks, 16, e.x, 1.1, e.z, 3, { rainbow: true, life: 1, size: 0.14, a: 1, up: 4, gravity: 4 });
          break;
        }
        case 'bubbleHit':
          this.burst(this.sparks, 6, e.x, e.y, e.z, 3, { rainbow: true, life: 0.3, size: 0.14, a: 0.9, drag: 2 });
          break;
        case 'bubblePop':
          for (let i = 0; i < 22; i++) {
            const a = (i / 22) * TAU, c = rainbowAt(i / 22);
            this.sparks.add({ x: e.x, y: e.y, z: e.z, vx: Math.cos(a) * 4, vy: 1 + Math.sin(i * 2.4) * 2, vz: Math.sin(a) * 4, life: 0.5, size: 0.14, r: c[0], g: c[1], b: c[2], a: 1, drag: 3, gravity: 3 });
          }
          break;
        case 'fuse':
        case 'barrelDrop':
        case 'ventWarn':
          this.warns.push({ x: e.x, z: e.z, radius: e.radius, time: e.time, t: 0 });
          break;
        case 'fling':
          // The orc goes up from the trebuchet in a puff of dust, and a ring shows where it will come down.
          this.warns.push({ x: e.tx, z: e.tz, radius: e.radius, time: e.time, t: 0 });
          this.burst(this.smoke, 10, e.x, 5, e.z, 3, { color: [0.62, 0.48, 0.34], life: 0.7, size: 0.6, grow: 2, a: 0.6, drag: 3 });
          break;
        case 'shellShot':
          this.warns.push({ x: e.tx, z: e.tz, radius: e.radius, time: e.time, t: 0 });
          this.burst(this.smoke, 12, e.x, 4.4, e.z, 3, { color: [0.3, 0.26, 0.3], life: 0.9, size: 0.7, grow: 2.2, a: 0.65, up: 2, drag: 2 });
          this.burst(this.sparks, 10, e.x, 4.6, e.z, 5, { color: [1, 0.6, 0.2], life: 0.4, size: 0.2, a: 1, up: 4, drag: 2 });
          break;
        case 'kaboom':
        case 'shellLand': {
          // A proper bang: a flash, a ring of smoke, and bits.
          const r = e.radius, sp = r / 0.32;
          for (let i = 0; i < 40; i++) {
            const a = (i / 40) * TAU;
            this.smoke.add({ x: e.x, y: 0.4, z: e.z, vx: Math.cos(a) * sp, vy: 0.8, vz: Math.sin(a) * sp, life: 0.55, size: 0.8, grow: 2.4, r: 0.32, g: 0.28, b: 0.3, a: 0.7, drag: 2.6 });
          }
          this.burst(this.sparks, 34, e.x, 0.8, e.z, 10, { color: [1, 0.62, 0.2], life: 0.5, size: 0.5, a: 0.95, drag: 4 });
          this.burst(this.sparks, 18, e.x, 0.8, e.z, 7, { color: [1, 0.95, 0.6], life: 0.7, size: 0.2, a: 1, gravity: 9, up: 5 });
          this.burst(this.smoke, 12, e.x, 1.2, e.z, 2.5, { color: [0.2, 0.18, 0.2], life: 1.2, size: 0.9, grow: 2.2, a: 0.6, up: 2, drag: 2 });
          break;
        }
        case 'spill':
          this.burst(this.smoke, 20, e.x, 1.2, e.z, 4.5, { color: [0.62, 0.48, 0.34], life: 0.9, size: 0.8, grow: 2.2, a: 0.65, drag: 3 });
          this.burst(this.sparks, 16, e.x, 2, e.z, 6, { color: [1, 0.85, 0.5], life: 0.7, size: 0.16, a: 1, gravity: 9, up: 5 });
          break;
        case 'bolt':
          this.burst(this.sparks, 10, e.x, 2.4, e.z, 3, { color: [0.8, 0.5, 1], life: 0.4, size: 0.2, a: 1, drag: 2 });
          break;
        case 'boltHit':
          this.burst(this.sparks, 20, e.x, e.y, e.z, 5, { color: [0.78, 0.45, 1], life: 0.5, size: 0.24, a: 1, drag: 3 });
          this.burst(this.sparks, 8, e.x, e.y, e.z, 3, { color: [1, 1, 1], life: 0.3, size: 0.14, a: 1, drag: 2 });
          break;
        case 'boltFizz':
          this.burst(this.sparks, 8, e.x, e.y, e.z, 2, { color: [0.7, 0.45, 0.9], life: 0.35, size: 0.14, a: 0.8, drag: 2 });
          break;
        case 'chargeStart':
          this.lanes.push({ x: e.x, z: e.z, yaw: e.yaw, reach: e.reach, time: e.time + 0.25, t: 0 });
          this.burst(this.smoke, 8, e.x, 0.3, e.z, 2.5, { color: [0.75, 0.68, 0.6], life: 0.5, size: 0.5, grow: 2.2, a: 0.6, drag: 3 });
          break;
        case 'chargeHit':
          this.burst(this.sparks, 16, e.x, 1, e.z, 7, { color: [1, 0.95, 0.5], life: 0.4, size: 0.2, a: 1, drag: 2 });
          break;
        case 'chargeEnd':
          this.burst(this.smoke, 10, e.x, 0.4, e.z, 3, { color: [0.75, 0.68, 0.6], life: 0.6, size: 0.5, grow: 2.2, a: 0.55, drag: 3 });
          break;
        case 'flungLand': {
          const sp = e.radius / 0.3;
          for (let i = 0; i < 26; i++) {
            const a = (i / 26) * TAU;
            this.smoke.add({ x: e.x, y: 0.3, z: e.z, vx: Math.cos(a) * sp, vy: 0.8, vz: Math.sin(a) * sp, life: 0.5, size: 0.6, grow: 2.4, r: 0.75, g: 0.68, b: 0.6, a: 0.65, drag: 2.5 });
          }
          this.burst(this.sparks, 10, e.x, 1.6, e.z, 3, { color: [1, 0.95, 0.4], life: 0.8, size: 0.14, a: 1, up: 2 }); // stars
          break;
        }
        case 'drumBeat':
          for (let i = 0; i < 30; i++) {
            const a = (i / 30) * TAU;
            this.sparks.add({ x: e.x, y: 4.4, z: e.z, vx: Math.cos(a) * e.radius * 1.5, vy: -1.5, vz: Math.sin(a) * e.radius * 1.5, life: 0.65, size: 0.4, grow: 0.5, r: 1, g: 0.3, b: 0.25, a: 0.4 });
          }
          break;
        case 'tarFire':
          this.burst(this.sparks, 40, e.x, 0.4, e.z, e.radius * 2.2, { color: [1, 0.5, 0.12], life: 0.6, size: 0.5, a: 0.9, up: 2, drag: 3 });
          this.burst(this.smoke, 14, e.x, 0.8, e.z, 2, { color: [0.12, 0.1, 0.12], life: 1.4, size: 1, grow: 2.2, a: 0.7, up: 2.5 });
          break;
        case 'spring':
          this.burst(this.sparks, 18, e.x, 0.9, e.z, 4, { color: [1, 0.45, 0.4], life: 0.5, size: 0.16, a: 1, up: 4, gravity: 6 });
          this.burst(this.smoke, 6, e.x, 0.8, e.z, 2, { color: [1, 1, 1], life: 0.4, size: 0.3, grow: 2, a: 0.6, drag: 3 });
          break;
        case 'vent':
          for (let i = 0; i < 34; i++) {
            this.smoke.add({ x: e.x + (Math.random() - 0.5) * e.radius, y: 0.2 + i * 0.1, z: e.z + (Math.random() - 0.5) * e.radius, vx: (Math.random() - 0.5) * 1.5, vy: 7 + Math.random() * 6, vz: (Math.random() - 0.5) * 1.5, life: 1, size: 0.5, grow: 2.6, r: 1, g: 1, b: 1, a: 0.7, drag: 1.4 });
          }
          this.burst(this.sparks, 14, e.x, 0.5, e.z, 5, { color: [1, 0.6, 0.25], life: 0.5, size: 0.16, a: 1, up: 6, gravity: 8 });
          break;
        case 'spikes':
          this.burst(this.sparks, 8, e.x, 0.3, e.z, 3, { color: [0.9, 0.95, 1], life: 0.25, size: 0.1, a: 1, up: 3, gravity: 9 });
          break;
        case 'spiked':
          this.burst(this.sparks, 10, e.x, 0.6, e.z, 4, { color: [1, 0.95, 0.5], life: 0.4, size: 0.14, a: 1, drag: 2 });
          break;
        case 'fountain':
          this.burst(this.sparks, 50, e.x, 1.2, e.z, 5, { color: [0.55, 0.9, 1], life: 1.1, size: 0.18, a: 1, up: 6, gravity: 8 });
          this.burst(this.sparks, 20, e.x, 1.5, e.z, 3, { rainbow: true, life: 1, size: 0.14, a: 1, up: 4, gravity: 4 });
          break;
        case 'cannonBuilt':
          this.burst(this.smoke, 16, e.x, 1, e.z, 3.5, { color: [1, 1, 1], life: 0.6, size: 0.7, grow: 2, a: 0.7, drag: 3 });
          this.burst(this.sparks, 24, e.x, 1.6, e.z, 6, { color: [1, 0.7, 0.25], life: 0.8, size: 0.2, a: 1, gravity: 7, up: 5 });
          break;
        case 'cannonShot': {
          const c = this.playerLooks[e.player]?.rgb || WHITE3;
          this.burst(this.smoke, 12, e.x, 2.3, e.z, 3, { color: [1, 1, 1], life: 0.5, size: 0.45, grow: 2.2, a: 0.75, drag: 3 });
          this.burst(this.sparks, 10, e.x, 2.3, e.z, 5, { color: c, life: 0.4, size: 0.18, a: 1, drag: 2 });
          break;
        }
        case 'cannonDown':
          this.burst(this.smoke, 24, e.x, 0.8, e.z, 4, { color: [0.62, 0.48, 0.34], life: 1, size: 0.8, grow: 2.2, a: 0.7, drag: 2.5 });
          this.burst(this.smoke, 20, e.x, 1.4, e.z, 5, { color: [1, 1, 1], life: 0.9, size: 0.4, grow: 2, a: 0.8, up: 3, drag: 2 }); // the fluff that was in it
          break;
        case 'cushionSet':
          this.burst(this.smoke, 6, e.x, 0.3, e.z, 1.5, { color: [1, 0.6, 0.8], life: 0.4, size: 0.3, grow: 2, a: 0.6, drag: 3 });
          break;
        case 'cushion': {
          // PFFFRRRT. A ring of pink, and a cloud nobody wants to stand in.
          const sp = e.radius / 0.35;
          for (let i = 0; i < 36; i++) {
            const a = (i / 36) * TAU;
            this.smoke.add({ x: e.x, y: 0.4, z: e.z, vx: Math.cos(a) * sp, vy: 0.6, vz: Math.sin(a) * sp, life: 0.5, size: 0.6, grow: 2.4, r: 1, g: 0.62, b: 0.8, a: 0.6, drag: 2.5 });
          }
          this.burst(this.smoke, 10, e.x, 0.8, e.z, 1.5, { color: [0.75, 0.85, 0.4], life: 1.1, size: 0.7, grow: 2.2, a: 0.5, up: 1.2 });
          break;
        }
        case 'climbIn':
        case 'climbOut':
          this.burst(this.smoke, 8, e.x, 1.4, e.z, 2, { color: [1, 1, 1], life: 0.5, size: 0.3, grow: 2, a: 0.7, drag: 3 });
          break;
        case 'lastStand':
          for (let i = 0; i < 36; i++) {
            const a = (i / 36) * TAU;
            this.sparks.add({ x: e.x, y: 2.4, z: e.z, vx: Math.cos(a) * 16, vy: 0, vz: Math.sin(a) * 16, life: 0.7, size: 0.6, grow: 0.5, r: 1, g: 0.3, b: 0.2, a: 0.6 });
          }
          break;
        default:
      }
    }
  }

  // The color of a mage's fog: paler than the air of the place, so it stands out.
  fogTint() {
    return mix3(this.look.fog, [0.86, 0.84, 0.95], 0.6);
  }

  // Snow, dust, or embers, depending on the place.
  weather() {
    const kind = this.look.weather;
    const spot = () => {
      const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * (this.arenaR + 6);
      return [Math.sin(a) * r, Math.cos(a) * r];
    };
    if (kind === 'snow') {
      for (let i = 0; i < 7; i++) {
        const [x, z] = spot();
        const y = 2 + Math.random() * 7;
        this.sparks.add({ x, y, z, vx: 0.5 + Math.random() * 0.4, vy: -1.5 - Math.random() * 0.5, vz: 0.2, life: Math.min(5, y / 1.7), size: 0.05 + Math.random() * 0.03, r: 0.85, g: 0.92, b: 1, a: 0.75 });
      }
    } else if (kind === 'dust') {
      for (let i = 0; i < 2; i++) {
        const [x, z] = spot();
        this.smoke.add({ x, y: 0.3 + Math.random() * 1.8, z, vx: 2.2 + Math.random() * 1.5, vy: 0.15, vz: 0.6, life: 4.5, size: 0.6, grow: 2.4, r: 0.8, g: 0.6, b: 0.45, a: 0.1 });
      }
    } else if (kind === 'embers') {
      for (let i = 0; i < 3; i++) {
        const [x, z] = spot();
        this.sparks.add({ x, y: 0.1, z, vx: Math.random() - 0.5, vy: 0.8 + Math.random() * 1.2, vz: Math.random() - 0.5, life: 2.5 + Math.random() * 2, size: 0.05 + Math.random() * 0.04, r: 1, g: 0.5, b: 0.12, a: 0.95 });
      }
      const [x, z] = spot();
      this.smoke.add({ x, y: 5 + Math.random() * 3, z, vx: 0.3, vy: -0.9, vz: 0.2, life: 5, size: 0.07, grow: 1, r: 0.5, g: 0.48, b: 0.5, a: 0.6 });
    }
  }

  // Trails, twinkles, and other things that happen all the time.
  ambient(game, dt) {
    this.emitClock += dt;
    const tick = this.emitClock >= 0.05;
    if (tick) this.emitClock = 0;
    const t = this.time;
    if (tick) {
      const u = game.unicorn;
      const hx = u.x - Math.sin(u.yaw) * 1.45, hz = u.z - Math.cos(u.yaw) * 1.45;
      const c = rainbowAt(t * 0.3);
      this.sparks.add({ x: hx + (Math.random() - 0.5) * 0.3, y: 2.85 + Math.random() * 0.3, z: hz + (Math.random() - 0.5) * 0.3, vy: 0.5, life: 0.8, size: 0.09, r: c[0], g: c[1], b: c[2], a: 0.9 });
      for (const f of game.puffs) {
        // Special fluff leaves a fat trail in its own color.
        const pc = FLUFF_RGB[f.kind] || this.playerLooks[f.owner]?.rgb || WHITE3;
        this.sparks.add({ x: f.x, y: f.y, z: f.z, life: f.kind ? 0.35 : 0.22, size: f.kind ? 0.3 : 0.14, grow: 0.3, r: pc[0], g: pc[1], b: pc[2], a: f.kind ? 0.85 : 0.6 });
      }
      for (const s of game.shots) {
        if (s.kind === 'fire') this.sparks.add({ x: s.x, y: s.y, z: s.z, life: 0.3, size: 0.28, grow: 0.2, r: 1, g: 0.5, b: 0.12, a: 0.8 });
        else this.sparks.add({ x: s.x, y: s.y + 0.4, z: s.z, vy: 1, life: 0.3, size: 0.12, r: 1, g: 0.85, b: 0.4, a: 1 });
      }
      for (const p of game.players) {
        if (p.dizzy <= 0) continue;
        const a = t * 5 + p.index;
        this.sparks.add({ x: p.x + Math.cos(a) * 0.4, y: 1.5, z: p.z + Math.sin(a) * 0.4, life: 0.35, size: 0.11, r: 1, g: 0.95, b: 0.4, a: 1 });
      }
      this.weather();
      for (const a of game.arrows) {
        this.sparks.add({ x: a.x, y: a.y, z: a.z, life: 0.25, size: 0.1, grow: 0.3, r: 1, g: 0.85, b: 0.6, a: 0.5 });
      }
      // The yarn ball leaves a pink thread behind it.
      for (const y of game.yarns) {
        this.sparks.add({ x: y.x, y: 0.2, z: y.z, life: 0.6, size: 0.12, grow: 0.4, r: 1, g: 0.56, b: 0.78, a: 0.8 });
      }
      // Orcs that are tangled, or frozen solid, show it.
      for (const o of game.orcs) {
        if (o.frozen > 0 && Math.random() < 0.3) this.sparks.add({ x: o.x + (Math.random() - 0.5) * 0.6, y: Math.random() * 1.6 * o.def.scale, z: o.z + (Math.random() - 0.5) * 0.6, vy: 0.3, life: 0.5, size: 0.09, r: 0.85, g: 0.95, b: 1, a: 0.9 });
        // An orc in a rage has steam coming out of its ears.
        // On Grim they all do, all the time, so each one makes less of it.
        if (o.rage > 0 && Math.random() < (game.diff.rage ? 0.1 : 0.35)) {
          const side = Math.random() < 0.5 ? -1 : 1, hs = o.def.scale;
          this.smoke.add({ x: o.x + Math.cos(o.yaw) * side * 0.4 * hs, y: 1.65 * hs, z: o.z - Math.sin(o.yaw) * side * 0.4 * hs, vx: Math.cos(o.yaw) * side * 1.2, vy: 1.2, vz: -Math.sin(o.yaw) * side * 1.2, life: 0.45, size: 0.16, grow: 2.4, r: 1, g: 0.95, b: 0.95, a: 0.6 });
        }
        if (o.burn > 0 && Math.random() < 0.4) this.smoke.add({ x: o.x, y: 1.4 * o.def.scale, z: o.z, vx: 0.2, vy: 1.4, life: 0.6, size: 0.25, grow: 2.2, r: 0.25, g: 0.2, b: 0.22, a: 0.45 });
      }
      // The fuse of a demolition orc spits sparks, and so does a keg that is about to go.
      for (const o of game.orcs) {
        if (!o.def.bombs) continue;
        const hs = o.def.scale;
        this.sparks.add({ x: o.x + Math.cos(o.yaw) * 0.29 * hs + Math.sin(o.yaw) * 0.4 * hs, y: 1.95 * hs, z: o.z - Math.sin(o.yaw) * 0.29 * hs + Math.cos(o.yaw) * 0.4 * hs, vx: (Math.random() - 0.5) * 2, vy: 1.5 + Math.random() * 2, vz: (Math.random() - 0.5) * 2, life: 0.3, size: o.fuse > 0 ? 0.16 : 0.09, r: 1, g: 0.75, b: 0.25, a: 1, gravity: 6 });
      }
      for (const f of game.forts) {
        if (f.kind === 'keg' && f.fuse != null) this.sparks.add({ x: f.x + 0.08, y: 1.3, z: f.z + 0.08, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 2, vz: (Math.random() - 0.5) * 3, life: 0.3, size: 0.16, r: 1, g: 0.75, b: 0.25, a: 1, gravity: 6 });
      }
      // A bolt of magic leaves a purple trail, and an orc in the air leaves a dusty one.
      for (const b of game.bolts) this.sparks.add({ x: b.x, y: b.y, z: b.z, life: 0.4, size: 0.3, grow: 0.2, r: 0.7, g: 0.4, b: 1, a: 0.75 });
      for (const f of game.flung) this.smoke.add({ x: f.x, y: f.y + 0.6, z: f.z, life: 0.6, size: 0.3, grow: 2, r: 0.8, g: 0.76, b: 0.7, a: 0.4 });
      for (const sh of game.shells) this.smoke.add({ x: sh.x, y: sh.y, z: sh.z, life: 0.7, size: 0.3, grow: 2.2, r: 0.25, g: 0.22, b: 0.25, a: 0.55 });
      // What the ground is doing.
      for (const tr of game.terrain) {
        const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * tr.r * 0.85;
        const x = tr.x + Math.cos(a) * r, z = tr.z + Math.sin(a) * r;
        if (tr.kind === 'tar' && tr.fire > 0) {
          for (let i = 0; i < 3; i++) {
            const a2 = Math.random() * TAU, r2 = Math.sqrt(Math.random()) * tr.r * 0.9;
            this.sparks.add({ x: tr.x + Math.cos(a2) * r2, y: 0.15, z: tr.z + Math.sin(a2) * r2, vy: 2 + Math.random() * 2.5, life: 0.5, size: 0.55, grow: 0.3, r: 1, g: 0.45 + Math.random() * 0.3, b: 0.1, a: 0.8 });
          }
          this.smoke.add({ x, y: 1.2, z, vx: 0.3, vy: 2.5, life: 1.3, size: 0.6, grow: 2.4, r: 0.1, g: 0.09, b: 0.1, a: 0.55 });
        } else if (tr.kind === 'tar' && Math.random() < 0.25) {
          // A slow bubble, now and then.
          this.sparks.add({ x, y: 0.1, z, vy: 0.25, life: 0.8, size: 0.14, grow: 1.8, r: 0.45, g: 0.35, b: 0.6, a: 0.7 });
        } else if (tr.kind === 'vent') {
          const hot = tr.warn > 0;
          if (hot || Math.random() < 0.3) this.smoke.add({ x: tr.x + (Math.random() - 0.5) * 0.6, y: 0.2, z: tr.z + (Math.random() - 0.5) * 0.6, vx: (Math.random() - 0.5) * 0.5, vy: hot ? 3.5 : 1.3, life: hot ? 0.7 : 1.1, size: hot ? 0.4 : 0.25, grow: 2.4, r: 1, g: 1, b: 1, a: hot ? 0.6 : 0.3 });
        } else if (tr.kind === 'ice' && Math.random() < 0.2) {
          this.sparks.add({ x, y: 0.08, z, life: 0.5, size: 0.08, r: 0.9, g: 0.97, b: 1, a: 0.9 });
        }
      }
      // A powerup twinkles in its own color, and so does an animal that has picked one up.
      for (const u of game.powerups) {
        if (Math.random() > 0.4) continue;
        const c2 = hexRgb(POWERUP_COLORS[u.kind]);
        this.sparks.add({ x: u.x + (Math.random() - 0.5) * 0.7, y: 0.3 + Math.random() * 0.9, z: u.z + (Math.random() - 0.5) * 0.7, vy: 0.7, life: 0.7, size: 0.08, r: c2[0], g: c2[1], b: c2[2], a: 1 });
      }
      for (const p of game.players) {
        for (const kind of POWERUP_ORDER) {
          if (!(p.boost[kind] > 0) || Math.random() > 0.5) continue;
          const c2 = hexRgb(POWERUP_COLORS[kind]);
          this.sparks.add({ x: p.x + (Math.random() - 0.5) * 0.7, y: p.y + 0.2 + Math.random() * 1.1, z: p.z + (Math.random() - 0.5) * 0.7, vy: 0.9, life: 0.5, size: 0.1, r: c2[0], g: c2[1], b: c2[2], a: 1 });
        }
        // Sticky black footprints, for anyone wading through tar.
        if (p.inTar && p.speedNow > 0.4 && Math.random() < 0.4) this.smoke.add({ x: p.x, y: 0.15, z: p.z, life: 0.6, size: 0.25, grow: 1.6, r: 0.05, g: 0.04, b: 0.07, a: 0.7 });
      }
      for (const sk of game.sidekicks) {
        if (Math.random() > 0.5) continue;
        const c2 = hexRgb(DRAGON_COLORS[sk.type]);
        this.sparks.add({ x: sk.x + (Math.random() - 0.5) * 0.3, y: sk.y + 0.3 + Math.random() * 0.3, z: sk.z + (Math.random() - 0.5) * 0.3, vy: -0.3, life: 0.6, size: 0.08, r: lerp(c2[0], 1, 0.4), g: lerp(c2[1], 1, 0.4), b: lerp(c2[2], 1, 0.4), a: 0.9 });
      }
      // A super dragon sheds sparkles in every color as it goes.
      for (const sd of game.supers) {
        const c2 = rainbowAt(t * 0.4 + Math.random() * 0.2);
        this.sparks.add({ x: sd.x + Math.sin(sd.yaw) * 2.2 + (Math.random() - 0.5) * 2.5, y: sd.y - 0.6 + Math.random() * 0.8, z: sd.z + Math.cos(sd.yaw) * 2.2 + (Math.random() - 0.5) * 2.5, vy: -0.6, life: 1.4, size: 0.16, r: c2[0], g: c2[1], b: c2[2], a: 0.9 });
      }
      for (const tw of game.towers) {
        if (tw.hexed > 0) {
          // A sleeping dragon blows slow purple bubbles.
          if (Math.random() < 0.3) this.sparks.add({ x: tw.x + (Math.random() - 0.5) * 0.5, y: 2.9, z: tw.z + (Math.random() - 0.5) * 0.5, vx: 0.3, vy: 0.9, life: 1.1, size: 0.12, grow: 2.2, r: 0.75, g: 0.45, b: 1, a: 0.8 });
          continue;
        }
        // A fully grown dragon glints with gold.
        if (tw.level >= 2 && Math.random() < 0.2) this.sparks.add({ x: tw.x + (Math.random() - 0.5) * 2, y: 2.3 + Math.random() * 1.6, z: tw.z + (Math.random() - 0.5) * 2, vy: 0.5, life: 0.7, size: 0.1, r: 1, g: 0.85, b: 0.35, a: 0.9 });
        if (Math.random() > 0.12) continue;
        const c2 = hexRgb(DRAGON_COLORS[tw.type]);
        const pool = tw.type === 'frost' ? this.sparks : this.smoke;
        pool.add({ x: tw.x - Math.sin(tw.aimYaw) * 0.8, y: 2.6 + tw.level * 0.28, z: tw.z - Math.cos(tw.aimYaw) * 0.8, vy: 0.7, life: 0.9, size: 0.14, grow: 2.2, r: lerp(c2[0], 1, 0.5), g: lerp(c2[1], 1, 0.5), b: lerp(c2[2], 1, 0.5), a: 0.45 });
      }
    }
    if (tick) {
      // A part of the fort that is nearly down smokes.
      for (const f of game.forts) {
        if (f.hp <= 0 || f.hp > f.maxHp * 0.5 || Math.random() > 0.35) continue;
        const a = Math.random() * TAU, r = f.def.radius * 0.7;
        this.smoke.add({ x: f.x + Math.sin(a) * r, y: f.def.scale * 1.2, z: f.z + Math.cos(a) * r, vx: 0.3, vy: 1.6, vz: 0.1, life: 1.6, size: 0.5, grow: 2.6, r: 0.2, g: 0.18, b: 0.2, a: 0.5 });
      }
    }
    for (const w of this.warns) w.t += dt;
    if (this.warns.some((w) => w.t > w.time)) this.warns = this.warns.filter((w) => w.t <= w.time);
    for (const l of this.lanes) l.t += dt;
    if (this.lanes.some((l) => l.t > l.time)) this.lanes = this.lanes.filter((l) => l.t <= l.time);
    for (const b of this.beams) b.t += dt;
    if (this.beams.some((b) => b.t > 0.22)) this.beams = this.beams.filter((b) => b.t <= 0.22);
    this.zapFlash = Math.max(0, this.zapFlash - dt * 4);
    const want = game.phase === 'won' ? 1 : 0;
    this.dawn += (want - this.dawn) * Math.min(1, dt * 0.6);
    this.smoke.update(dt);
    this.sparks.update(dt);
  }

  // ------------------------------------------------------ building a frame

  add(model, state, o = {}) {
    const off = this.boneTop;
    if (off + model.bones * 16 > this.bonePool.length) return;
    this.boneTop += model.bones * 16;
    if (model.pose) model.pose(this.bonePool, off, this.base, state);
    else copy(this.bonePool, off, this.base);
    this.items.push({
      mesh: model.mesh, off, n: model.bones, tint: o.tint || WHITE3, flash: o.flash || 0,
      alpha: o.alpha ?? 1, hide: o.hide ?? -2, x: this.base[12], y: this.base[13], z: this.base[14],
      fade: o.fade || null, // see SEE_THROUGH
    });
  }

  // What is inside the keep besides orcs: chests, the key, and torches on the walls.
  drawKeepThings(game, t) {
    const M = this.models;
    for (const c of game.chests) {
      this.place(c.x, 0, c.z, c.id * 1.3);
      this.add(M.chest, { open: c.open });
      this.shadow(c.x, c.z, 1, 0.35);
      if (!c.open) {
        this.ring(c.x, c.z, 1.3, [1, 0.85, 0.3], 0.45 + Math.sin(t * 4 + c.id) * 0.2);
        this.sparks.sprite(c.x, 1.1, c.z, 2.2, 1, 0.8, 0.3, 0.22);
      }
    }
    // Spikes across the passages. They rattle before they come up.
    for (const k of game.spikes) {
      const rattle = k.state === 'warn' ? Math.sin(t * 60) * 0.05 : 0;
      this.place(k.x, 0, k.z, Math.atan2(-(k.bz - k.az), k.bx - k.ax));
      this.add(M.spikes, { lift: k.lift + rattle });
      if (k.state !== 'down') for (let i = -2; i <= 2; i++) this.ring(k.x + ((k.bx - k.ax) * i) / 5, k.z + ((k.bz - k.az) * i) / 5, 0.8, [1, 0.3, 0.2], k.state === 'up' ? 0.75 : 0.45);
    }
    for (const f of game.fountains) {
      this.place(f.x, 0, f.z, 0);
      this.add(M.fountain, { dry: f.used });
      this.shadow(f.x, f.z, 1.6, 0.4);
      if (!f.used) {
        this.ring(f.x, f.z, DELVE.fountains.reach, [0.5, 0.9, 1], 0.4 + Math.sin(t * 3 + f.id) * 0.15);
        this.sparks.sprite(f.x, 1.6, f.z, 1.5 + Math.sin(t * 2) * 0.1, 0.45, 0.85, 1, 0.35);
      }
    }
    const key = game.key;
    if (key && !key.held) {
      this.place(key.x, 1.3 + Math.sin(t * 2.5) * 0.15, key.z, t * 2);
      this.add(M.key, null);
      this.ring(key.x, key.z, 1.1, [1, 0.85, 0.3], 0.7 + Math.sin(t * 6) * 0.25);
      this.sparks.sprite(key.x, 1.3, key.z, 2.6, 1, 0.85, 0.3, 0.35);
    }
    // The captain who has the key wears it where everybody can see it.
    const holder = key ? null : game.orcs.find((o) => o.hasKey);
    if (holder) {
      this.place(holder.x, holder.def.scale * 2.3 + Math.sin(t * 2.5) * 0.1, holder.z, t * 2, 0.6);
      this.add(M.key, null);
    }
    // Torches: one on each side of every stretch of wall, a cell apart. They flicker.
    const size = game.maze.size;
    for (const w of game.walls) {
      if (w.kind !== 'stone') continue;
      const len = Math.hypot(w.bx - w.ax, w.bz - w.az) || 1;
      const ux = (w.bx - w.ax) / len, uz = (w.bz - w.az) / len;
      const n = Math.max(1, Math.round(len / size));
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n, side = (i + w.seed) % 2 ? 1 : -1;
        const x = w.ax + ux * len * f - uz * side * 1.02, z = w.az + uz * len * f + ux * side * 1.02;
        if (Math.abs(x) > game.maze.half || Math.abs(z) > game.maze.half) continue; // nothing burns on the outside of the keep
        const flick = 0.75 + Math.sin(t * 9 + w.seed * 3.1 + i * 1.7) * 0.12 + Math.sin(t * 23 + i) * 0.06;
        this.sparks.sprite(x, 3.55, z, 1.6 * flick, 1, 0.62, 0.22, 0.5);
        this.sparks.sprite(x, 3.5, z, 0.55, 1, 0.9, 0.6, 0.9);
      }
    }
    // The bean glows green under the throne.
    const throne = keepDecor(game).throne;
    this.sparks.sprite(throne.x, 0.7, throne.z, 2.6 + Math.sin(t * 2.5) * 0.3, 0.5, 1, 0.3, 0.35);
    // The door of the throne room glows when the team has the key to it.
    if (key && key.held && !game.maze.door.open) {
      const d = game.doorSpot();
      this.ring(d.x, d.z + 1.2, DELVE.doorReach * 0.6, [1, 0.85, 0.3], 0.6 + Math.sin(t * 5) * 0.25);
    }
  }

  place(x, y, z, yaw = 0, s = 1) {
    const b = this.base;
    ident(b); translate(b, 0, x, y, z); rotY(b, 0, yaw);
    if (s !== 1) scale(b, 0, s, s, s);
  }

  shadow(x, z, r, a = 0.45) {
    const d = this.decals;
    if (d.count >= d.max) return;
    d.data.set([x, z, r, 0, 0.02, 0.02, 0.06, a], d.count * 8);
    d.count++;
  }

  ring(x, z, r, color, a) {
    const d = this.decals;
    if (d.count >= d.max) return;
    d.data.set([x, z, r / 0.95, 1, color[0], color[1], color[2], a], d.count * 8);
    d.count++;
  }

  buildFrame(game) {
    const t = this.time;
    this.items.length = 0;
    this.boneTop = 0;
    if (this.wallsOf !== game || this.wallsVersion !== game.wallsVersion) this.layWalls(game);
    const d = this.decals;
    d.data.set(this.staticDecals);
    d.data.set(this.wallDecals, this.staticDecals.length);
    d.count = (this.staticDecals.length + this.wallDecals.length) / 8;
    const M = this.models;

    const u = game.unicorn;
    if (!u.away) {
      this.place(u.x, Math.sin((u.hic || 0) * Math.PI) * 0.22, u.z, u.yaw); // a hiccup lifts it clean off the ground
      this.add(M.unicorn, { t, ram: !!u.ram, zap: u.zapAnim }, { flash: u.hurtFlash * 0.55 });
      this.shadow(u.x, u.z, 1.7);
    }

    game.players.forEach((p, i) => {
      const look = this.playerLooks[i];
      if (!look) return;
      // An animal on a super dragon bobs up and down with it.
      const bob = p.riding != null ? Math.sin(t * 1.6 + p.riding) * 0.25 : 0;
      // An animal in a tar pit is in it up to the knees.
      this.place(p.x, p.y + bob - (p.inTar ? TERRAIN.tar.sink : 0), p.z, p.yaw);
      const blink = p.invuln > 0 && Math.sin(t * 30) > 0 ? 0.35 : 0;
      this.add(M.animals[look.key], { t, walk: p.walk, speed: p.speedNow, throwing: p.throwAnim, dizzy: p.dizzy > 0, air: p.vy !== 0 },
        { hide: i, flash: Math.max(p.hurtFlash * 0.5, blink) });
      this.shadow(p.x, p.z, 0.6 / (1 + p.y * 0.4), 0.45 / (1 + p.y * 0.5));
      // A ring around an animal that a friend can help, by coming to stand inside it: one that
      // is dizzy, or one that a bear trap has hold of.
      const stuck = p.trapped > 0 && game.players.length > 1;
      if (p.dizzy > 0 || stuck) this.ring(p.x, p.z, PLAYER.helpRadius, look.rgb, 0.5 + Math.sin(t * 6) * 0.2);
      if (p.riding != null && !game.delve) {
        // What a rider is aiming at. A ring in the rider's color marks the spot on the ground.
        // When the aim help has hold of an orc, the orc gets a bright double ring, and the spot fades.
        const spot = game.rideSpot(p), mark = p.aimTarget;
        this.ring(spot.x, spot.z, mark ? 0.45 : 1.1 + Math.sin(t * 5) * 0.08, look.rgb, mark ? 0.4 : 0.85);
        if (mark) {
          const r = mark.def.radius + 0.6 + Math.sin(t * 9) * 0.1;
          this.ring(mark.x, mark.z, r, AIM_RGB, 0.95);
          this.ring(mark.x, mark.z, r + 0.42, look.rgb, 0.85);
        }
      }
    });

    for (const o of game.orcs) {
      const s = o.def.scale;
      const slow = o.slowT > 0;
      const look = { flash: o.flash > 0 ? 0.75 : 0, tint: o.frozen > 0 ? [0.7, 1.05, 1.6] : slow ? [0.65, 0.85, 1.25] : o.rage > 0 ? RAGE_TINT : WHITE3 };
      if (o.def.flies) {
        // Bats flutter at head height, and dip as they come in to bite.
        const y = 1.9 + Math.sin(t * 2.3 + o.id) * 0.3 - o.attackAnim * 0.5;
        this.place(o.x, y, o.z, o.yaw, 1);
        this.add(M.orcs.bat, { t, phase: o.id, stun: o.stun > 0 }, look);
        this.shadow(o.x, o.z, 0.3, 0.25);
        continue;
      }
      const big = o.def.rider ? 1.15 : 1; // a wolf big enough to ride
      // An orc whose fuse is lit flashes. So does a brute that is about to charge.
      if ((o.fuse > 0 || o.rev > 0) && Math.sin(t * 34) > 0) look.flash = 0.6;
      this.place(o.x, 0, o.z, o.yaw, s * big);
      this.add(M.orcs[o.type], { t, walk: o.walk / s, attack: o.attackAnim, stun: o.stun > 0 }, look);
      if (o.crew > 0) {
        // The archers in a giant's carriage, side by side.
        const rx = Math.cos(o.yaw), rz = -Math.sin(o.yaw), bx = Math.sin(o.yaw), bz = Math.cos(o.yaw);
        for (let i = 0; i < o.crew; i++) {
          const side = (i - (o.crew - 1) / 2) * 0.44 * s, back = (0.42 + (i % 2) * 0.16) * s;
          this.place(o.x + rx * side + bx * back, 2.07 * s + Math.abs(Math.cos((o.walk / s) * 4.2)) * 0.06 * s, o.z + rz * side + bz * back, o.yaw, 0.9);
          this.add(M.orcs.archer, { t, walk: 0, attack: i === 0 ? o.crewAnim : 0, stun: o.stun > 0 }, look);
        }
      }
      if (o.def.rider) {
        // The rider, bouncing along on the wolf's back.
        const bounce = Math.abs(Math.sin((o.walk / s) * 3.4)) * 0.09;
        this.place(o.x + Math.sin(o.yaw) * 0.12 * s, (0.56 + bounce) * s * big, o.z + Math.cos(o.yaw) * 0.12 * s, o.yaw, s * 0.7);
        this.add(M.rider, { t, walk: 0, attack: o.attackAnim, stun: o.stun > 0 }, look);
      }
      this.shadow(o.x, o.z, o.def.radius * 1.25);
    }

    for (const b of game.babies) {
      this.place(b.x, b.y, b.z, b.yaw);
      this.add(M.baby, { t, walk: b.walk, speed: b.speedNow, nip: b.nipAnim, phase: b.id }, { flash: b.flash > 0 ? 0.75 : 0 });
      this.shadow(b.x, b.z, 0.35, 0.35);
    }
    // Orcs in the air, on their way from a trebuchet, turning head over heels.
    for (const f of game.flung) {
      this.place(f.x, f.y + 0.9, f.z, yawTo(f.tx - f.sx, f.tz - f.sz), ORCS_SCALE[f.type] || 1);
      rotX(this.base, 0, t * 9 + f.id);
      translate(this.base, 0, 0, -0.9, 0);
      this.add(M.orcs[f.type], { t, walk: t * 2, attack: 0.5, stun: false });
      this.shadow(f.tx, f.tz, 0.7 * Math.min(1, f.t / f.dur + 0.3), 0.4);
    }
    // Shells from the bombard towers.
    for (const sh of game.shells) {
      this.place(sh.x, sh.y, sh.z, t * 5, 1.5);
      this.add(M.bomb, null);
    }
    // The team's cannons. The horn tips up for a long throw.
    for (const c of game.cannons) {
      const pop = Math.min(1, c.age / 0.3);
      this.place(c.x, 0, c.z, c.yaw, pop * (1 + (1 - pop) * 0.6));
      const far = (c.dist - CANNON.range[0]) / (CANNON.range[1] - CANNON.range[0]);
      const hurt = 1 - c.hp / c.maxHp;
      this.add(M.cannon, { tilt: -0.15 + far * 0.55, fire: c.fireAnim }, { flash: c.flash > 0 ? 0.6 : 0, tint: [1 - hurt * 0.4, 1 - hurt * 0.4, 1 - hurt * 0.4] });
      this.shadow(c.x, c.z, 1.4);
      if (c.gunner != null) {
        // Where the fluff will land, in the gunner's color.
        const spot = game.cannonSpot(c), rgb = this.playerLooks[c.gunner]?.rgb || WHITE3;
        this.ring(spot.x, spot.z, CANNON.splash, rgb, 0.75 + Math.sin(t * 6) * 0.15);
        this.ring(spot.x, spot.z, 0.5, rgb, 0.9);
      }
    }
    for (const c of game.cushions) {
      const pop = Math.min(1, c.age / 0.2);
      this.place(c.x, 0, c.z, c.id * 2.3, pop);
      scale(this.base, 0, 1, 1 + Math.sin(t * 2.5 + c.id) * 0.12, 1); // it breathes, a little
      this.add(M.cushion, null);
      this.shadow(c.x, c.z, 0.75, 0.3);
    }
    // Powerups float and turn. One that is about to fade away blinks.
    for (const u of game.powerups) {
      const left = u.keep ? 99 : POWERUPS.life - u.age;
      const rgb = hexRgb(POWERUP_COLORS[u.kind]);
      this.ring(u.x, u.z, 0.7 + Math.sin(t * 4 + u.id) * 0.07, rgb, left < 5 ? 0.35 : 0.7);
      if (left < 5 && Math.sin(t * 16) > 0.2) continue;
      const pop = Math.min(1, u.age / 0.25);
      this.place(u.x, 0.72 + Math.sin(t * 2.6 + u.id) * 0.1, u.z, t * 2.2 + u.id, 0.8 * pop);
      this.add(M.powerups[u.kind], null, u.kind === 'bubble' ? { alpha: 0.7 } : {});
      this.shadow(u.x, u.z, 0.4, 0.3);
    }
    // What the ground does.
    for (const tr of game.terrain) {
      if (tr.kind === 'spring') {
        this.place(tr.x, 0, tr.z, tr.rot);
        scale(this.base, 0, 1 + (tr.squash || 0) * 0.15, 1 - (tr.squash || 0) * 0.45, 1 + (tr.squash || 0) * 0.15);
        this.add(M.toadstool, null);
        this.shadow(tr.x, tr.z, 1.6, 0.4);
      } else if (tr.kind === 'vent') {
        this.place(tr.x, 0, tr.z, tr.rot, tr.r / 1.15);
        this.add(M.vent, null);
      } else if (tr.kind === 'tar') {
        this.ring(tr.x, tr.z, tr.r, tr.fire > 0 ? [1, 0.5, 0.15] : [0.5, 0.4, 0.65], tr.fire > 0 ? 0.9 : 0.5);
      } else {
        this.ring(tr.x, tr.z, tr.r, [0.9, 0.97, 1], 0.55);
      }
    }
    // Bear traps lie open with a faint red ring around them, and snap shut on whoever treads there.
    for (const tr of game.traps) {
      const pop = Math.min(1, tr.age / 0.25);
      this.place(tr.x, 0, tr.z, tr.id * 1.7, pop * (1 + (1 - pop) * 0.6));
      this.add(M.trap, { shut: tr.held != null ? 1 : 0 });
      this.shadow(tr.x, tr.z, 0.85, 0.3);
      if (tr.held == null) this.ring(tr.x, tr.z, 0.95, [1, 0.3, 0.2], 0.4 + Math.sin(t * 4 + tr.id) * 0.15);
    }
    for (const y of game.yarns) {
      this.place(y.x, 0.5, y.z, yawTo(y.vx, y.vz));
      rotX(this.base, 0, -t * 14); // rolling
      this.add(M.yarn, null);
      this.shadow(y.x, y.z, 0.55, 0.4);
    }
    // A fox's decoy: the fox itself, standing very still, and a little see-through.
    for (const dc of game.decoys) {
      const look = this.playerLooks[dc.owner];
      if (!look) continue;
      this.place(dc.x, 0, dc.z, dc.yaw + Math.sin(t * 2 + dc.id) * 0.25);
      this.add(M.animals[look.key], { t, walk: 0, speed: 0, throwing: 0, dizzy: false, air: false },
        { alpha: Math.min(0.8, 0.35 + dc.life * 0.25), flash: dc.flash > 0 ? 0.6 : 0, tint: [1.15, 1.05, 0.8] });
      this.shadow(dc.x, dc.z, 0.6, 0.3);
      this.ring(dc.x, dc.z, 0.9, [1, 0.6, 0.2], 0.35 + Math.sin(t * 5) * 0.15);
    }

    for (const tw of game.towers) {
      const pop = Math.min(1, tw.age / 0.3);
      const s = pop < 1 ? pop * (1 + (1 - pop) * 0.6) : 1;
      this.place(tw.x, 0, tw.z, 0, s);
      const asleep = tw.hexed > 0;
      this.add(M.towers[tw.type], { t, aim: tw.aimYaw, level: tw.level, fire: tw.fireAnim, scared: tw.scared > 0, phase: tw.id, asleep },
        { tint: asleep ? [0.72, 0.6, 1.0] : WHITE3 });
      this.shadow(tw.x, tw.z, 1.5);
    }

    // The fort: what still stands, and heaps where the rest was.
    for (const f of game.forts) {
      // The keep and the gate are drawn as big as the rules say they are.
      const big = FORT_SIZE[f.kind] ? f.def.radius / FORT_SIZE[f.kind] : f.kind === 'sentry' ? 1.35 : 1;
      if (f.hp <= 0 && f.kind === 'keep') {
        // The keep does not fall. Its door does, and then the doorway stands open.
        this.place(f.x, 0, f.z, Math.PI, big);
        this.add(M.forts.keepOpen, null);
        this.shadow(f.x, f.z, f.def.radius * 1.5);
        // A ring in the doorway, to say: in here.
        this.ring(f.x, f.z + f.def.radius - 0.4, FORT.keep.door, [0.6, 1, 0.35], 0.6 + Math.sin(t * 5) * 0.3);
        continue;
      }
      if (f.hp <= 0) {
        this.place(f.x, 0, f.z, f.id, f.def.radius / 1.3);
        this.add(M.rubble, null);
        continue;
      }
      const hurt = 1 - f.hp / f.maxHp;
      const dim = f.rising ? 1 : 1 - hurt * 0.35;
      // The keep and the gate face the unicorn. A watchtower is the same all round. The rest turn to aim.
      const turn = f.kind === 'watch' ? 0 : f.kind === 'keep' || f.kind === 'gate' ? Math.PI : f.kind === 'keg' ? f.id * 1.9 : f.yaw;
      this.place(f.x, 0, f.z, turn, big);
      // A tower the engineers are still hammering together is only as tall as they have got.
      if (f.rising) scale(this.base, 0, 1, 0.2 + 0.8 * (f.hp / f.maxHp), 1);
      // A keg with its fuse lit flashes, faster and faster.
      const lit = f.kind === 'keg' && f.fuse != null && Math.sin(t * (20 + 30 / (0.3 + f.fuse))) > 0;
      this.add(M.forts[f.kind], f.kind === 'treb' ? { throw: f.aimAnim } : null, { flash: lit ? 0.7 : f.flash > 0 ? 0.3 : 0, tint: [dim, dim, dim] });
      this.shadow(f.x, f.z, f.def.radius * 1.5);
      if (f.kind === 'drum' && !f.rising) {
        // The drummer, behind the drum, giving it everything.
        this.place(f.x + Math.sin(f.yaw) * 0.45, 3.35, f.z + Math.cos(f.yaw) * 0.45, f.yaw, 0.9);
        this.add(M.orcs.grunt, { t, walk: 0, attack: f.aimAnim, stun: false });
      }
      if (f.kind === 'watch' && !f.rising) {
        this.place(f.x, 3.35, f.z, f.yaw, 0.95);
        this.add(M.orcs.archer, { t, walk: 0, attack: f.aimAnim, stun: false });
      }
    }

    for (const sk of game.sidekicks) {
      const pop = Math.min(1, sk.age / 0.3);
      this.place(sk.x, sk.y + Math.sin(t * 3 + sk.id) * 0.07, sk.z, 0, pop);
      this.add(M.sidekicks[sk.type], { t, aim: sk.aimYaw, fire: sk.fireAnim, scared: sk.scared > 0, phase: sk.id, speed: sk.speedNow });
      this.shadow(sk.x, sk.z, 0.45, 0.3);
    }
    for (const sd of game.supers) {
      const key = sd.heads.map((h) => h.type).join(',');
      if (!M.supers[key]) M.supers[key] = buildSuper(this.gl, sd.heads.map((h) => h.type));
      const pop = Math.min(1, sd.age / 0.6);
      let aim = sd.aimYaw - sd.yaw;
      aim = Math.atan2(Math.sin(aim), Math.cos(aim));
      const small = game.delve ? DELVE.super.size : 1; // inside the keep it has to fit down a passage
      this.place(sd.x, sd.y + Math.sin(t * 1.6 + sd.id) * 0.25 * small, sd.z, sd.yaw);
      this.add(M.supers[key], {
        t, size: SUPER.size * small * pop * (1 + (1 - pop) * 0.5), aim: Math.max(-0.7, Math.min(0.7, aim)),
        // On its circle it leans into the turn. With a rider, it leans the way the rider steers.
        fire: sd.heads.map((h) => h.fireAnim), bank: sd.rider != null ? Math.max(-0.4, Math.min(0.4, game.players[sd.rider].turnVel * 0.14)) : sd.dir * -0.22 * pop, phase: sd.id,
      }, { fade: { rider: sd.rider ?? -9, near: SEE_THROUGH.near * SUPER.size * small, far: SEE_THROUGH.far * SUPER.size * small } });
      this.shadow(sd.x, sd.z, 3.2 * small, 0.3);
    }
    for (const a of game.arrows) {
      this.place(a.x, a.y, a.z, yawTo(a.vx, a.vz), 1.25);
      this.add(M.arrow, null);
    }

    for (const b of game.beans) {
      const s = 0.9 + Math.min(1.2, b.value * 0.12);
      this.place(b.x, 0.38 + Math.sin(t * 3 + b.id) * 0.1, b.z, t * 2.5 + b.id, s);
      this.add(M.bean, null);
      this.shadow(b.x, b.z, 0.3, 0.35);
    }
    for (const f of game.puffs) {
      const c = this.playerLooks[f.owner]?.rgb || WHITE3;
      this.place(f.x, f.y, f.z, t * 12 + f.id, (f.kind ? 1.5 : 1) * (f.mega ? 1.7 : 1));
      this.add(M.puff, null, { tint: f.kind ? mix3(FLUFF_RGB[f.kind], WHITE3, 0.25) : mix3(c, WHITE3, 0.55) });
    }
    for (const s of game.shots) {
      if (s.fluff) {
        // A ball of fluff from a cannon: like a fluff, and three times the size.
        const c = this.playerLooks[s.by]?.rgb || WHITE3;
        this.place(s.x, s.y, s.z, t * 7 + s.id, 3.2);
        this.add(M.puff, null, { tint: mix3(c, WHITE3, 0.6) });
        this.shadow(s.x, s.z, 0.5, 0.3);
        continue;
      }
      this.place(s.x, s.y, s.z, t * 9, s.mini ? 0.55 : 1 + s.level * 0.25);
      this.add(s.kind === 'fire' ? M.fireball : M.bomb, null);
      if (s.kind === 'bomb') this.ring(s.tx, s.tz, s.splash, [1, 0.5, 0.85], 0.45);
    }

    // Build previews. Everyone can see them, so a team can plan together.
    for (const p of game.players) {
      const pv = p.preview;
      if (!pv || !p.buildHeld) continue;
      const color = pv.ok ? [0.3, 1, 0.3] : [1, 0.3, 0.3];
      if (pv.type === 'barricade' && pv.mode === 'place') {
        // A row of rings shows where the barricade will lie.
        const n = Math.ceil(BARRICADE.length / 0.8);
        for (let i = 0; i <= n; i++) this.ring(lerp(pv.ax, pv.bx, i / n), lerp(pv.az, pv.bz, i / n), 0.5, color, 0.75);
        continue;
      }
      if (pv.mode === 'bash') {
        // Where the hole in the wall will be.
        for (let i = -1; i <= 1; i++) this.ring(pv.x + pv.dj * i * 1.2, pv.z + pv.di * i * 1.2, 0.7, color, 0.8);
        continue;
      }
      if (pv.mode === 'man') {
        // The cannon this player is about to climb into.
        this.ring(pv.x, pv.z, 1.5 + Math.sin(t * 6) * 0.08, color, 0.85);
        continue;
      }
      if (pv.mode === 'merge') {
        // A ring under each sidekick that is about to become part of something bigger.
        for (const sk of game.sidekicks) if (sk.owner === p.index) this.ring(sk.x, sk.z, 0.9 + Math.sin(t * 6 + sk.slot) * 0.15, pv.ok ? rainbowAt(t * 0.5 + sk.slot * 0.33) : color, 0.85);
        continue;
      }
      this.ring(pv.x, pv.z, pv.range || 1.2, color, 0.7);
      if (pv.mode === 'place') {
        const ghost = { alpha: 0.6, tint: pv.ok ? [0.75, 1.25, 0.75] : [1.3, 0.55, 0.55] };
        this.place(pv.x, 0, pv.z, pv.type === 'cannon' ? yawTo(pv.x - game.home.x, pv.z - game.home.z) : 0);
        if (pv.type === 'cannon') this.add(M.cannon, { tilt: 0, fire: 0 }, ghost);
        else if (pv.type === 'cushion') this.add(M.cushion, null, ghost);
        else this.add(M.towers[pv.type], { t, aim: yawTo(pv.x, pv.z), level: 0, fire: 0, scared: false, phase: 0 }, ghost);
      }
    }

    // Where the orcs are coming from: a red glow at the tree line.
    this.sparks.fill();
    this.smoke.fill();
    if (game.delve) this.drawKeepThings(game, t);
    if (game.phase === 'wave') {
      for (const g of game.spawnMarks()) {
        const pulse = 0.35 + Math.sin(t * 4) * 0.1;
        const busy = game.spawnQueue.length ? 1 : game.storm ? 0 : 0.35;
        this.sparks.sprite(g.x, 2.5, g.z, game.storm ? 4 : 5, 1, 0.2, 0.15, pulse * busy);
      }
    }
    // The orcs' spare bean glows on top of the keep, where everyone can see what they came for.
    const keep = game.keep;
    if (keep) this.sparks.sprite(keep.x, KEEP_BEAN_Y * (keep.def.radius / FORT_SIZE.keep), keep.z, 4.6 + Math.sin(t * 2.5) * 0.5, 0.5, 1, 0.3, 0.3);
    // Laser beams: a bright core in a red glow, fading fast.
    for (const b of this.beams) {
      const k = 1 - b.t / 0.22;
      const len = Math.hypot(b.tx - b.x, b.tz - b.z);
      const n = Math.ceil(len / 0.16);
      for (let i = 0; i <= n; i++) {
        const f = i / n;
        const x = lerp(b.x, b.tx, f), y = lerp(b.y, b.ty, f), z = lerp(b.z, b.tz, f);
        const fat = b.wide ? 1.9 : 1; // an overcharged beam
        if (i % 2 === 0) this.sparks.sprite(x, y, z, (0.42 + b.level * 0.08) * fat, 1, 0.15, 0.3, 0.5 * k);
        this.sparks.sprite(x, y, z, 0.15 * fat, 1, 0.85, 0.85, 0.8 * k);
      }
    }
    // A bolt of magic: a purple glow with a white heart.
    for (const b of game.bolts) {
      this.sparks.sprite(b.x, b.y, b.z, 1.3 + Math.sin(t * 30 + b.id) * 0.15, 0.7, 0.35, 1, 0.6);
      this.sparks.sprite(b.x, b.y, b.z, 0.45, 1, 0.9, 1, 0.95);
    }
    // A bubble round an animal that has one, a glow under each powerup, and firelight on burning tar.
    for (const p of game.players) {
      if (!(p.bubble > 0)) continue;
      const wob = 1 + Math.sin(t * 5 + p.index) * 0.05;
      this.sparks.sprite(p.x, p.y + 0.95, p.z, 1.15 * wob, 0.6, 0.72, 1, 0.3 + 0.08 * p.bubble);
      for (let j = 0; j < 10; j++) {
        const a = (j / 10) * TAU + t * 1.4, c = rainbowAt(j / 10 + t * 0.2);
        this.sparks.sprite(p.x + Math.cos(a) * 0.95 * wob, p.y + 0.75 + Math.sin(a * 2 + t) * 0.5, p.z + Math.sin(a) * 0.95 * wob, 0.16, c[0], c[1], c[2], 0.8);
      }
    }
    for (const u of game.powerups) {
      const c = hexRgb(POWERUP_COLORS[u.kind]);
      this.sparks.sprite(u.x, 0.72, u.z, 0.7 + Math.sin(t * 3 + u.id) * 0.04, c[0], c[1], c[2], 0.4);
    }
    for (const tr of game.terrain) {
      if (tr.kind === 'tar' && tr.fire > 0) this.sparks.sprite(tr.x, 1.7, tr.z, 1.7 + Math.sin(t * 17) * 0.1, 1, 0.5, 0.12, 0.45);
    }
    // A drum tower's beat shows on every orc that can hear it: a dull red ring at its feet.
    for (const o of game.orcs) if (o.drum > 0) this.ring(o.x, o.z, o.def.radius + 0.3, [1, 0.3, 0.25], 0.5);
    // The way a brute is about to charge: a row of rings, getting brighter.
    for (const l of this.lanes) {
      const k = Math.min(1, l.t / l.time);
      for (let i = 1; i <= 5; i++) {
        const d = (i / 5) * l.reach;
        this.ring(l.x - Math.sin(l.yaw) * d, l.z - Math.cos(l.yaw) * d, 0.9, [1, 0.35, 0.15], 0.3 + k * 0.6);
      }
    }
    // The chief is about to stomp: a red ring closes in on him. Jump when it gets there.
    for (const w of this.warns) {
      const f = w.t / w.time;
      this.ring(w.x, w.z, w.radius, [1, 0.25, 0.15], 0.5 + f * 0.4);
      this.ring(w.x, w.z, Math.max(0.6, w.radius * (1 - f)), [1, 0.7, 0.2], 0.9);
    }
    // A staff glows, and flares as it casts: purple for a mage, green for a necromancer.
    for (const o of game.orcs) {
      if (o.shield > 0) {
        // A magic shield: a wobbly soap bubble, in all the colors a soap bubble has.
        const hs = o.def.scale, full = o.shield / (o.shieldMax || 1);
        const c = rainbowAt(t * 0.25 + o.id * 0.17);
        const wob = 1 + Math.sin(t * 5 + o.id) * 0.06;
        this.sparks.sprite(o.x, hs * 0.95, o.z, 2.5 * hs * wob, lerp(c[0], 0.75, 0.4), lerp(c[1], 0.6, 0.4), lerp(c[2], 1, 0.4), 0.3 + 0.25 * full);
        // Its skin: three hoops of light that turn, each a different color.
        for (let k = 0; k < 3; k++) {
          const lat = (k - 1) * 0.62, rr = Math.cos(lat) * 1.05 * hs * wob, yy = hs * 0.95 + Math.sin(lat) * 1.05 * hs * wob;
          const hc = rainbowAt(t * 0.25 + o.id * 0.17 + k * 0.33);
          for (let j = 0; j < 9; j++) {
            const a = (j / 9) * TAU + t * (k % 2 ? 1.3 : -1.3) + o.id;
            this.sparks.sprite(o.x + Math.cos(a) * rr, yy, o.z + Math.sin(a) * rr, 0.2 * hs, lerp(hc[0], 1, 0.3), lerp(hc[1], 1, 0.3), lerp(hc[2], 1, 0.3), 0.5 + 0.35 * full);
          }
        }
        this.sparks.sprite(o.x - 0.35 * hs, hs * 1.5, o.z, 0.45 * hs, 1, 1, 1, 0.6); // the shine on it
        this.ring(o.x, o.z, o.def.radius + 0.45, [0.8, 0.55, 1], 0.5 + 0.3 * full);
      }
      if (o.burn > 0) this.sparks.sprite(o.x, o.def.scale * 1.1 + Math.sin(t * 20 + o.id) * 0.1, o.z, 0.7 * o.def.scale, 1, 0.5, 0.1, 0.55);
      if (!o.def.casts && !o.def.summons) continue;
      const s = o.def.scale, cast = o.casting > 0 ? 1 : 0;
      const c = o.def.summons ? [0.55, 1, 0.3] : [0.78, 0.45, 1];
      this.sparks.sprite(o.x + Math.cos(o.yaw) * 0.52 * s, 2.3 * s + cast * 0.4, o.z - Math.sin(o.yaw) * 0.52 * s, 0.45 + cast * 0.9, c[0], c[1], c[2], 0.4 + cast * 0.4);
    }
    // Fog clouds: slow heaps of mist, thick enough to hide whatever walks inside.
    const fogColor = this.fogTint();
    for (const f of game.fogs) {
      const strength = Math.min(1, f.t / 1.2, (f.life - f.t) / 1.0);
      for (let i = 0; i < 60; i++) {
        const h1 = Math.sin(i * 12.9898 + f.id * 3.1) * 43758.5453, h2 = Math.sin(i * 78.233 + f.id * 1.7) * 12345.678;
        const u1 = h1 - Math.floor(h1), u2 = h2 - Math.floor(h2);
        const a = u1 * TAU + t * 0.07 * (i % 2 ? 1 : -1);
        const r = Math.sqrt(u2) * f.r * 0.95;
        const y = 0.7 + ((i * 7) % 10) * 0.3 + Math.sin(t * 0.6 + i) * 0.2;
        this.smoke.sprite(f.x + Math.cos(a) * r, y, f.z + Math.sin(a) * r, 2.0 + u1 * 0.9, fogColor[0], fogColor[1], fogColor[2], 0.6 * strength);
      }
    }
    for (const w of this.wisps) {
      const a = w.a + t * w.sp;
      const c = rainbowAt(w.hue + t * 0.02);
      const x = Math.sin(a) * w.r, z = Math.cos(a) * w.r, y = w.y + Math.sin(t * 0.7 + w.ph) * 0.5;
      const flicker = 0.5 + Math.sin(t * 2.3 + w.ph) * 0.2;
      this.sparks.sprite(x, y, z, 0.9, lerp(c[0], 0.7, 0.6), lerp(c[1], 1, 0.6), lerp(c[2], 0.9, 0.6), 0.22 * flicker);
      this.sparks.sprite(x, y, z, 0.25, 0.9, 1, 0.95, flicker);
    }
    const hx = u.x - Math.sin(u.yaw) * 1.45, hz = u.z - Math.cos(u.yaw) * 1.45;
    this.sparks.sprite(hx, 2.9, hz, 0.5 + u.zapAnim * 1.5, 1, 0.9, 0.6, 0.35 + u.zapAnim * 0.6);
    this.decals.upload();
    this.sparks.batch.upload();
    this.smoke.batch.upload();
  }

  // ----------------------------------------------------------- drawing

  // views: [{ x, y, w, h, cam: { x, y, z, yaw, pitch, roll }, player, behind, steady }], in CSS pixels.
  // `behind` means the camera follows the player from behind, so their animal is drawn and their paws are not.
  // `steady` keeps the paws from bobbing.
  render(game, views, time, dt) {
    const gl = this.gl;
    this.time = time;
    this.resize();
    this.ambient(game, dt);
    this.buildFrame(game);

    const dawn = game.delve ? 0 : this.dawn; // no sunrise indoors
    const L = this.look, S = L.sky, G = L.ground;
    const fogColor = mix3(L.fog, DAWN.fog, dawn);
    const fogDensity = lerp(L.fogDensity, DAWN.fogDensity, dawn);
    const moonColor = mix3(L.lightColor, DAWN.lightColor, dawn);
    const ambSky = mix3(L.ambSky, DAWN.ambSky, dawn);
    const ambGround = mix3(L.ambGround, DAWN.ambGround, dawn);
    const glow = 1.1 + this.zapFlash * 3;
    // Out of doors, the unicorn glows pink. Inside the keep the glow is a lamp, and whoever is looking carries it.
    const glowColor = game.delve ? [1.25, 0.86, 0.5] : [1.0 * glow, 0.5 * glow, 0.82 * glow];
    const shade = mix3(L.shade, DAWN.shade, dawn);
    const lightDir = L.light;
    const zenith = mix3(S.zenith, DAWN.zenith, dawn);
    const middle = mix3(S.middle, DAWN.middle, dawn);
    const horizon = mix3(S.horizon, DAWN.horizon, dawn);

    gl.enable(gl.SCISSOR_TEST);
    gl.depthFunc(gl.LEQUAL);

    this.vps.length = this.vpRects.length = views.length;
    for (let vi = 0; vi < views.length; vi++) {
      const v = views[vi];
      const dpr = this.dpr;
      const px = Math.round(v.x * dpr), pw = Math.round(v.w * dpr), ph = Math.round(v.h * dpr);
      const py = this.canvas.height - Math.round(v.y * dpr) - ph;
      gl.viewport(px, py, pw, ph);
      gl.scissor(px, py, pw, ph);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);

      const aspect = pw / ph;
      const fovy = Math.min(1.22, Math.max(0.72, 2 * Math.atan(Math.tan(0.83) / aspect)));
      const cam = v.cam;
      perspective(this.proj, fovy, aspect, 0.08, 400);
      viewMatrix(this.viewM, cam.x, cam.y, cam.z, cam.yaw, cam.pitch || 0, cam.roll || 0);
      mul(this.vp, this.proj, this.viewM);
      (this.vps[vi] || (this.vps[vi] = new Float32Array(16))).set(this.vp);
      this.vpRects[vi] = v;
      const camPos = [cam.x, cam.y, cam.z];
      const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch || 0), sp = Math.sin(cam.pitch || 0);
      const fwd = [-sy * cp, sp, -cy * cp];
      const r0 = [cy, 0, -sy], u0 = [sy * sp, cp, cy * sp];
      const cr = Math.cos(cam.roll || 0), sr = Math.sin(cam.roll || 0);
      const right = [r0[0] * cr + u0[0] * sr, r0[1] * cr + u0[1] * sr, r0[2] * cr + u0[2] * sr];
      const up = [-r0[0] * sr + u0[0] * cr, -r0[1] * sr + u0[1] * cr, -r0[2] * sr + u0[2] * cr];

      // Sky.
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.depthMask(false);
      let P = this.sky;
      gl.useProgram(P.prog);
      gl.uniform3fv(P.u.uRight, right);
      gl.uniform3fv(P.u.uUp, up);
      gl.uniform3fv(P.u.uFwd, fwd);
      gl.uniform1f(P.u.uTanHalf, Math.tan(fovy / 2));
      gl.uniform1f(P.u.uAspect, aspect);
      gl.uniform1f(P.u.uTime, time);
      gl.uniform1f(P.u.uDawn, dawn);
      gl.uniform3fv(P.u.uMoonDir, lightDir);
      gl.uniform3fv(P.u.uFogColor, fogColor);
      gl.uniform3fv(P.u.uZenith, zenith);
      gl.uniform3fv(P.u.uMiddle, middle);
      gl.uniform3fv(P.u.uHorizon, horizon);
      gl.uniform1f(P.u.uStars, S.stars);
      gl.uniform3fv(P.u.uOrbColor, S.orb);
      gl.uniform1f(P.u.uOrbSize, S.orbSize);
      gl.uniform3fv(P.u.uOrbGlow, S.orbGlow);
      gl.uniform1f(P.u.uOrbSeas, S.orbSeas);
      gl.uniform3fv(P.u.uCloudDark, S.cloudDark);
      gl.uniform3fv(P.u.uCloudLit, S.cloudLit);
      gl.uniform1f(P.u.uCloudCover, S.cloudCover);
      gl.uniform1f(P.u.uRainbow, S.rainbow);
      gl.uniform1f(P.u.uAurora, S.aurora);
      gl.uniform1f(P.u.uRidge, S.ridge);
      gl.uniform3fv(P.u.uRidgeColor, S.ridgeColor);
      gl.bindVertexArray(this.quad);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Ground.
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      P = this.ground;
      gl.useProgram(P.prog);
      gl.uniformMatrix4fv(P.u.uVP, false, this.vp);
      gl.uniform3fv(P.u.uCam, camPos);
      gl.uniform3fv(P.u.uLightDir, lightDir);
      gl.uniform3fv(P.u.uMoonColor, moonColor);
      gl.uniform3fv(P.u.uAmbSky, ambSky);
      gl.uniform3fv(P.u.uGlowColor, glowColor);
      gl.uniform3fv(P.u.uFogColor, fogColor);
      gl.uniform1f(P.u.uFogDensity, fogDensity);
      gl.uniform1f(P.u.uArena, this.arenaR);
      gl.uniform2f(P.u.uHome, game.delve ? camPos[0] : game.home.x, game.delve ? camPos[2] : game.home.z);
      gl.uniform1f(P.u.uTime, time);
      gl.uniform3fv(P.u.uSoil, G.soil);
      gl.uniform3fv(P.u.uMoss, G.moss);
      gl.uniform3fv(P.u.uGrass, G.grass);
      gl.uniform3fv(P.u.uLeaf, G.leaf);
      gl.uniform1f(P.u.uLitter, G.litter);
      gl.uniform1f(P.u.uCrack, G.crack);
      gl.uniform3fv(P.u.uCrackColor, G.crackColor);
      gl.uniform1f(P.u.uCrackGlow, G.crackGlow);
      gl.uniform1f(P.u.uSparkle, G.sparkle);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Woodland.
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      P = this.env;
      gl.useProgram(P.prog);
      gl.uniformMatrix4fv(P.u.uVP, false, this.vp);
      gl.uniform1f(P.u.uTime, time);
      gl.uniform3fv(P.u.uCam, camPos);
      gl.uniform3fv(P.u.uLightDir, lightDir);
      gl.uniform3fv(P.u.uMoonColor, moonColor);
      gl.uniform3fv(P.u.uAmbSky, ambSky);
      gl.uniform3fv(P.u.uAmbGround, ambGround);
      gl.uniform3fv(P.u.uGlowColor, glowColor);
      gl.uniform3fv(P.u.uFogColor, fogColor);
      gl.uniform1f(P.u.uFogDensity, fogDensity);
      gl.uniform2f(P.u.uHome, game.delve ? camPos[0] : game.home.x, game.delve ? camPos[2] : game.home.z);
      gl.uniform3fv(P.u.uTopColor, L.top.color);
      gl.uniform1f(P.u.uTopAmount, L.top.amount);
      gl.uniform1f(P.u.uTopAll, L.top.all);
      for (const mesh of this.envList) mesh.drawInstanced();
      for (const mesh of this.wallMeshes) if (mesh.instances) mesh.drawInstanced();

      // Shadows and rings on the ground.
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      P = this.decal;
      gl.useProgram(P.prog);
      gl.uniformMatrix4fv(P.u.uVP, false, this.vp);
      gl.uniform3fv(P.u.uCam, camPos);
      gl.uniform1f(P.u.uFogDensity, fogDensity);
      this.decals.draw();
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);

      // Characters: color first, then ink outlines.
      P = this.toon;
      gl.useProgram(P.prog);
      gl.uniformMatrix4fv(P.u.uVP, false, this.vp);
      gl.uniform3fv(P.u.uCam, camPos);
      gl.uniform3fv(P.u.uLightDir, lightDir);
      gl.uniform3fv(P.u.uFogColor, fogColor);
      gl.uniform1f(P.u.uFogDensity, fogDensity);
      gl.uniform3fv(P.u.uShade, shade);
      const visible = [];
      for (const it of this.items) {
        if (it.hide === v.player && !v.behind) continue;
        const dx = it.x - cam.x, dz = it.z - cam.z;
        if (dx * fwd[0] + dz * fwd[2] < -6) continue;
        // How solid it is in this view. Most things are the same in every view.
        it.a = it.alpha;
        if (it.fade) {
          const F = it.fade, d = Math.hypot(dx, it.y - cam.y, dz);
          const k = F.rider === v.player ? 0 : Math.max(0, Math.min(1, (d - F.near) / (F.far - F.near)));
          it.a = Math.min(it.a, SEE_THROUGH.faint + (1 - SEE_THROUGH.faint) * k);
        }
        visible.push(it);
      }
      const drawItems = (outline, ghosts) => {
        gl.uniform1f(P.u.uOutline, outline);
        for (const it of visible) {
          if ((it.a < 1) !== ghosts) continue;
          gl.uniformMatrix4fv(P.u.uBones, false, this.bonePool, it.off, it.n * 16);
          gl.uniform3fv(P.u.uTint, it.tint);
          gl.uniform1f(P.u.uFlash, it.flash);
          gl.uniform1f(P.u.uAlpha, it.a);
          it.mesh.draw();
        }
      };
      gl.cullFace(gl.BACK);
      drawItems(0, false);
      gl.cullFace(gl.FRONT);
      drawItems(0.03, false);
      gl.cullFace(gl.BACK);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      drawItems(0, true);

      // Smoke, then sparks.
      gl.disable(gl.CULL_FACE);
      P = this.sprite;
      gl.useProgram(P.prog);
      gl.uniformMatrix4fv(P.u.uVP, false, this.vp);
      gl.uniform3fv(P.u.uRight, right);
      gl.uniform3fv(P.u.uUp, up);
      gl.uniform3fv(P.u.uCam, camPos);
      this.smoke.batch.draw();
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      this.sparks.batch.draw();
      gl.disable(gl.BLEND);
      gl.depthMask(true);

      // The player's own paws, drawn over everything else.
      const p = v.player >= 0 ? game.players[v.player] : null;
      const look = p && this.playerLooks[v.player];
      if (p && look && !v.behind) {
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.CULL_FACE);
        const pawFov = 0.95;
        perspective(this.proj, pawFov, aspect, 0.05, 10);
        // Keep the paws near the middle on very wide views.
        ident(this.base);
        translate(this.base, 0, 0, -0.1, -0.06);
        scale(this.base, 0, 0.8, 0.8, 0.8);
        const model = this.models.paws[look.key];
        const off = this.bonePool.length - 32;
        const lift = Math.max(-1, Math.min(1, p.vy / 6));
        model.pose(this.bonePool, off, this.base, { walk: p.walk, speed: v.steady ? 0 : p.speedNow, throwing: p.throwAnim, dizzy: p.dizzy > 0, lift: v.steady ? 0 : lift });
        P = this.toon;
        gl.useProgram(P.prog);
        gl.uniformMatrix4fv(P.u.uVP, false, this.proj);
        gl.uniform3fv(P.u.uCam, [0, 0, 0]);
        // The light, turned into the camera's point of view.
        const m = this.viewM;
        gl.uniform3fv(P.u.uLightDir, [
          m[0] * lightDir[0] + m[4] * lightDir[1] + m[8] * lightDir[2],
          m[1] * lightDir[0] + m[5] * lightDir[1] + m[9] * lightDir[2],
          m[2] * lightDir[0] + m[6] * lightDir[1] + m[10] * lightDir[2],
        ]);
        gl.uniform1f(P.u.uFogDensity, 0);
        gl.uniformMatrix4fv(P.u.uBones, false, this.bonePool, off, 32);
        gl.uniform3fv(P.u.uTint, WHITE3);
        gl.uniform1f(P.u.uFlash, p.hurtFlash * 0.4);
        gl.uniform1f(P.u.uAlpha, 1);
        gl.cullFace(gl.BACK);
        gl.uniform1f(P.u.uOutline, 0);
        model.mesh.draw();
        gl.cullFace(gl.FRONT);
        gl.uniform1f(P.u.uOutline, 0.012);
        model.mesh.draw();
        gl.cullFace(gl.BACK);
      }
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.bindVertexArray(null);
  }
}

// Splits the window into views. Two players are stacked, because wide views suit first person.
export function layoutViews(count, w, h) {
  if (count <= 1) return [{ x: 0, y: 0, w, h }];
  if (count === 2) {
    if (w / h > 2.6) return [{ x: 0, y: 0, w: w / 2, h }, { x: w / 2, y: 0, w: w / 2, h }];
    return [{ x: 0, y: 0, w, h: h / 2 }, { x: 0, y: h / 2, w, h: h / 2 }];
  }
  const hw = w / 2, hh = h / 2;
  return [
    { x: 0, y: 0, w: hw, h: hh }, { x: hw, y: 0, w: hw, h: hh },
    { x: 0, y: hh, w: hw, h: hh }, { x: hw, y: hh, w: hw, h: hh },
  ].slice(0, Math.max(count, 4));
}

