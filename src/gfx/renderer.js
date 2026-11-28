// Draws the game. One canvas, split into a view for each player.

import { createProgram, QuadBatch } from './gl.js';
import {
  TOON_VS, TOON_FS, ENV_VS, ENV_FS, GROUND_VS, GROUND_FS, SKY_VS, SKY_FS,
  PARTICLE_VS, PARTICLE_FS, DECAL_VS, DECAL_FS,
} from './shaders.js';
import { ident, translate, rotY, scale, perspective, view as viewMatrix, mul, copy, hexRgb } from './math.js';
import {
  buildAnimal, buildPaws, buildOrc, buildUnicorn, buildTower, buildBean, buildPuff, buildFireball,
  buildBomb, buildBareTree, buildPine, buildTomb, buildRock, buildStump, buildMushroom, buildTuft,
  buildPumpkin, RAINBOW, DRAGON_COLORS,
} from './models.js';
import { Particles } from './particles.js';
import { makeRng } from '../sim/rng.js';
import { ARENA, PLAYER, PLAYER_COLORS } from '../sim/config.js';
import { yawTo } from '../sim/game.js';

const TAU = Math.PI * 2;
const norm = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
const MOON = norm([-0.45, 0.62, -0.64]);
const WHITE3 = [1, 1, 1];
const RAINBOW_RGB = RAINBOW.map(hexRgb);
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
      orcs: { grunt: buildOrc(gl, 'grunt'), runner: buildOrc(gl, 'runner'), brute: buildOrc(gl, 'brute'), chief: buildOrc(gl, 'chief') },
      towers: { ember: buildTower(gl, 'ember'), frost: buildTower(gl, 'frost'), boom: buildTower(gl, 'boom') },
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
    };
    this.envList = [];

    this.bonePool = new Float32Array(16 * 12 * 420);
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
    this.dawn = 0;
    this.zapFlash = 0;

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

    // The woods around the clearing.
    const trunks = [];
    let tries = 0;
    while (trunks.length < 190 && tries++ < 4000) {
      const ang = rng.range(0, TAU);
      const rad = ARENA.radius + 3.5 + Math.pow(rng(), 1.5) * 62;
      const x = Math.sin(ang) * rad, z = Math.cos(ang) * rad;
      if (trunks.some((t) => Math.hypot(t.x - x, t.z - z) < 3.4)) continue;
      trunks.push({ x, z });
      const kind = rng();
      const s = rng.range(0.95, 1.9);
      const dark = rng.range(0.75, 1.05);
      const tint = [dark, dark, dark, 1];
      if (kind < 0.5) put(rng.pick(E.pine), x, z, rng.range(0, TAU), s, tint, s * rng.range(0.9, 1.25));
      else if (kind < 0.78) put(rng.pick(E.bare), x, z, rng.range(0, TAU), s * 1.1, tint);
      else put(rng.pick(E.leafy), x, z, rng.range(0, TAU), s * 1.1, tint);
      shade(x, z, 3.2 * s, 0.4);
    }
    // Things in the clearing that the game treats as solid.
    for (const o of game.obstacles) {
      const face = yawTo(-o.x, -o.z);
      if (o.kind === 'tomb') {
        put(o.rot > Math.PI ? E.cross : E.tomb, o.x, o.z, face + (o.rot % 0.5) - 0.25, o.size * 1.15);
        if (o.rot % 1 > 0.4) {
          const a = o.rot * 3;
          put(E.pumpkin, o.x + Math.sin(a) * 1.3, o.z + Math.cos(a) * 1.3, yawTo(-o.x, -o.z) + 0.3, 1);
        }
        shade(o.x, o.z, 1.2, 0.4);
      } else if (o.kind === 'rock') {
        put(E.rock, o.x, o.z, o.rot, o.size);
        shade(o.x, o.z, 1.9, 0.4);
      } else if (o.kind === 'stump') {
        put(E.stump, o.x, o.z, o.rot, o.size);
        shade(o.x, o.z, 1.5, 0.4);
      } else {
        put(E.bare[0], o.x, o.z, o.rot, 1.35 * o.size);
        shade(o.x, o.z, 3.4, 0.45);
      }
    }
    // A few old graves and pumpkins among the trees.
    for (let i = 0; i < 16; i++) {
      const ang = rng.range(0, TAU), rad = ARENA.radius + rng.range(1.5, 9);
      const x = Math.sin(ang) * rad, z = Math.cos(ang) * rad;
      if (trunks.some((t) => Math.hypot(t.x - x, t.z - z) < 1.6)) continue;
      if (i % 3 === 0) put(E.pumpkin, x, z, yawTo(-x, -z), rng.range(0.8, 1.4));
      else put(i % 2 ? E.tomb : E.cross, x, z, yawTo(-x, -z) + rng.range(-0.3, 0.3), rng.range(0.9, 1.3));
      shade(x, z, 1.1, 0.35);
    }
    const glowTints = [[0.45, 1, 0.95, 1], [1, 0.5, 0.85, 1], [0.65, 1, 0.4, 1], [0.7, 0.6, 1, 1]];
    for (let i = 0; i < 90; i++) {
      const ang = rng.range(0, TAU), rad = rng.range(6, 60);
      put(E.mushroom, Math.sin(ang) * rad, Math.cos(ang) * rad, rng.range(0, TAU), rng.range(0.7, 1.35), rng.pick(glowTints));
    }
    for (let i = 0; i < 620; i++) {
      const ang = rng.range(0, TAU), rad = 3 + Math.sqrt(rng()) * 58;
      const g = rng.range(0.7, 1.2);
      put(E.tuft, Math.sin(ang) * rad, Math.cos(ang) * rad, rng.range(0, TAU), rng.range(0.45, 1.0), [g, g, g * 0.9, 1]);
    }
    this.envList = [];
    for (const [mesh, data] of lists) {
      mesh.setInstances(new Float32Array(data));
      this.envList.push(mesh);
    }
    for (const list of [E.bare, E.leafy, E.pine]) for (const mesh of list) if (!lists.has(mesh)) mesh.instances = 0;
    for (const mesh of [E.tomb, E.cross, E.rock, E.stump, E.pumpkin]) if (!lists.has(mesh)) mesh.instances = 0;
    this.staticDecals = new Float32Array(decals);

    this.wisps = [];
    for (let i = 0; i < 16; i++) {
      this.wisps.push({ a: rng.range(0, TAU), r: rng.range(12, 44), y: rng.range(0.8, 2.6), sp: rng.range(-0.05, 0.05) || 0.03, ph: rng.range(0, TAU), hue: rng() });
    }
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

  bolt(ax, ay, az, bx, by, bz, hue0, hue1) {
    const steps = 22;
    for (let strand = 0; strand < 2; strand++) {
      let ox = 0, oy = 0, oz = 0;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const edge = Math.sin(f * Math.PI);
        ox += (Math.random() - 0.5) * 0.5; oy += (Math.random() - 0.5) * 0.5; oz += (Math.random() - 0.5) * 0.5;
        ox *= 0.8; oy *= 0.8; oz *= 0.8;
        const c = strand ? [1, 1, 1] : rainbowAt(lerp(hue0, hue1, f));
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
          this.burst(this.smoke, 7 + s * 3, e.x, s * 0.9, e.z, 2.2 * s, { color: [0.6, 0.85, 0.45], life: 0.5, size: 0.3 * s, grow: 2, a: 0.55, drag: 3 });
          this.burst(this.sparks, 8, e.x, s, e.z, 5, { color: [1, 0.95, 0.5], life: 0.5, size: 0.14, a: 1, gravity: 9, up: 3 });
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
          break;
        case 'bombLand':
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
            this.burst(this.sparks, 26, Math.sin(a) * 5, 4 + Math.random() * 3, Math.cos(a) * 5, 6, { rainbow: true, life: 1.4, size: 0.25, a: 1, gravity: 4 });
          }
          break;
        default:
      }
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
        const pc = this.playerLooks[f.owner]?.rgb || WHITE3;
        this.sparks.add({ x: f.x, y: f.y, z: f.z, life: 0.22, size: 0.14, grow: 0.3, r: pc[0], g: pc[1], b: pc[2], a: 0.6 });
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
      for (const tw of game.towers) {
        if (Math.random() > 0.12) continue;
        const c2 = hexRgb(DRAGON_COLORS[tw.type]);
        const pool = tw.type === 'frost' ? this.sparks : this.smoke;
        pool.add({ x: tw.x - Math.sin(tw.aimYaw) * 0.8, y: 2.85 + tw.level * 0.2, z: tw.z - Math.cos(tw.aimYaw) * 0.8, vy: 0.7, life: 0.9, size: 0.14, grow: 2.2, r: lerp(c2[0], 1, 0.5), g: lerp(c2[1], 1, 0.5), b: lerp(c2[2], 1, 0.5), a: 0.45 });
      }
    }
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
      alpha: o.alpha ?? 1, hide: o.hide ?? -2, x: this.base[12], z: this.base[14],
    });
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
    const d = this.decals;
    d.data.set(this.staticDecals);
    d.count = this.staticDecals.length / 8;
    const M = this.models;

    const u = game.unicorn;
    this.place(u.x, 0, u.z, u.yaw);
    this.add(M.unicorn, { t, ram: !!u.ram, zap: u.zapAnim }, { flash: u.hurtFlash * 0.55 });
    this.shadow(u.x, u.z, 1.7);

    game.players.forEach((p, i) => {
      const look = this.playerLooks[i];
      if (!look) return;
      this.place(p.x, 0, p.z, p.yaw);
      const blink = p.invuln > 0 && Math.sin(t * 30) > 0 ? 0.35 : 0;
      this.add(M.animals[look.key], { t, walk: p.walk, speed: p.speedNow, throwing: p.throwAnim, dizzy: p.dizzy > 0 },
        { hide: i, flash: Math.max(p.hurtFlash * 0.5, blink) });
      this.shadow(p.x, p.z, 0.6);
      if (p.dizzy > 0) this.ring(p.x, p.z, PLAYER.helpRadius, look.rgb, 0.5 + Math.sin(t * 6) * 0.2);
    });

    for (const o of game.orcs) {
      const s = o.def.scale;
      this.place(o.x, 0, o.z, o.yaw, s);
      const slow = o.slowT > 0;
      this.add(M.orcs[o.type], { t, walk: o.walk / s, attack: o.attackAnim, stun: o.stun > 0 },
        { flash: o.flash > 0 ? 0.75 : 0, tint: slow ? [0.65, 0.85, 1.25] : WHITE3 });
      this.shadow(o.x, o.z, o.def.radius * 1.25);
    }

    for (const tw of game.towers) {
      const pop = Math.min(1, tw.age / 0.3);
      const s = pop < 1 ? pop * (1 + (1 - pop) * 0.6) : 1;
      this.place(tw.x, 0, tw.z, 0, s);
      this.add(M.towers[tw.type], { t, aim: tw.aimYaw, level: tw.level, fire: tw.fireAnim, scared: tw.scared > 0, phase: tw.id });
      this.shadow(tw.x, tw.z, 1.5);
    }

    for (const b of game.beans) {
      const s = 0.9 + Math.min(1.2, b.value * 0.12);
      this.place(b.x, 0.38 + Math.sin(t * 3 + b.id) * 0.1, b.z, t * 2.5 + b.id, s);
      this.add(M.bean, null);
      this.shadow(b.x, b.z, 0.3, 0.35);
    }
    for (const f of game.puffs) {
      const c = this.playerLooks[f.owner]?.rgb || WHITE3;
      this.place(f.x, f.y, f.z, t * 12 + f.id);
      this.add(M.puff, null, { tint: mix3(c, WHITE3, 0.55) });
    }
    for (const s of game.shots) {
      this.place(s.x, s.y, s.z, t * 9, 1 + s.level * 0.25);
      this.add(s.kind === 'fire' ? M.fireball : M.bomb, null);
      if (s.kind === 'bomb') this.ring(s.tx, s.tz, s.splash, [1, 0.5, 0.85], 0.45);
    }

    // Build previews. Everyone can see them, so a team can plan together.
    for (const p of game.players) {
      const pv = p.preview;
      if (!pv || !p.buildHeld) continue;
      const color = pv.ok ? [0.3, 1, 0.3] : [1, 0.3, 0.3];
      this.ring(pv.x, pv.z, pv.range, color, 0.7);
      if (pv.mode === 'place') {
        this.place(pv.x, 0, pv.z, 0);
        this.add(M.towers[pv.type], { t, aim: yawTo(pv.x, pv.z), level: 0, fire: 0, scared: false, phase: 0 },
          { alpha: 0.6, tint: pv.ok ? [0.75, 1.25, 0.75] : [1.3, 0.55, 0.55] });
      }
    }

    // Where the orcs are coming from: a red glow at the tree line.
    this.sparks.fill();
    this.smoke.fill();
    if (game.phase === 'wave') {
      for (const g of game.gates) {
        const x = Math.sin(g) * (ARENA.radius + 2), z = Math.cos(g) * (ARENA.radius + 2);
        const pulse = 0.35 + Math.sin(t * 4) * 0.1;
        this.sparks.sprite(x, 2.5, z, 5, 1, 0.2, 0.15, pulse * (game.spawnQueue.length ? 1 : 0.35));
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

  // views: [{ x, y, w, h, cam: { x, y, z, yaw, pitch, roll }, player }], in CSS pixels.
  render(game, views, time, dt) {
    const gl = this.gl;
    this.time = time;
    this.resize();
    this.ambient(game, dt);
    this.buildFrame(game);

    const dawn = this.dawn;
    const fogColor = mix3([0.33, 0.29, 0.47], [0.98, 0.8, 0.68], dawn);
    const fogDensity = lerp(0.0165, 0.008, dawn);
    const moonColor = mix3([0.62, 0.66, 0.95], [1.25, 1.05, 0.85], dawn);
    const ambSky = mix3([0.36, 0.35, 0.56], [0.6, 0.6, 0.7], dawn);
    const ambGround = mix3([0.2, 0.17, 0.25], [0.35, 0.3, 0.28], dawn);
    const glow = 1.1 + this.zapFlash * 3;
    const glowColor = [1.0 * glow, 0.5 * glow, 0.82 * glow];
    const shade = mix3([0.66, 0.62, 0.86], [0.74, 0.66, 0.68], dawn);
    const lightDir = MOON;

    gl.enable(gl.SCISSOR_TEST);
    gl.depthFunc(gl.LEQUAL);

    for (const v of views) {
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
      gl.uniform3fv(P.u.uMoonDir, MOON);
      gl.uniform3fv(P.u.uFogColor, fogColor);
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
      gl.uniform1f(P.u.uArena, ARENA.radius);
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
      for (const mesh of this.envList) mesh.drawInstanced();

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
        if (it.hide === v.player) continue;
        const dx = it.x - cam.x, dz = it.z - cam.z;
        if (dx * fwd[0] + dz * fwd[2] < -6) continue;
        visible.push(it);
      }
      const drawItems = (outline, ghosts) => {
        gl.uniform1f(P.u.uOutline, outline);
        for (const it of visible) {
          if ((it.alpha < 1) !== ghosts) continue;
          gl.uniformMatrix4fv(P.u.uBones, false, this.bonePool, it.off, it.n * 16);
          gl.uniform3fv(P.u.uTint, it.tint);
          gl.uniform1f(P.u.uFlash, it.flash);
          gl.uniform1f(P.u.uAlpha, it.alpha);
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
      if (p && look) {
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
        model.pose(this.bonePool, off, this.base, { walk: p.walk, speed: p.speedNow, throwing: p.throwAnim, dizzy: p.dizzy > 0 });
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

