// The whole game, with no graphics or sound. It runs the same in a browser and in Node,
// which lets tests and bots play it.
//
// Coordinates: the ground is the x/z plane and the unicorn's home is the origin.
// A yaw of 0 faces -z. Turning left raises yaw. forward = (-sin yaw, -cos yaw).

import { makeRng } from './rng.js';
import {
  TAU, ARENA, TIMING, UNICORN, PLAYER, PUFF, ORCS, ARROW, MAGE, DRAGONS, DRAGON_ORDER, TOWER,
  SIDEKICK, WAVES, DIFFICULTY, ANIMALS, PLACES, WALL, MODES, FORT,
} from './config.js';

export function wrapAngle(a) {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}

export function yawTo(dx, dz) {
  return Math.atan2(-dx, -dz);
}

function turnToward(yaw, target, maxStep) {
  const e = wrapAngle(target - yaw);
  if (Math.abs(e) <= maxStep) return target;
  return wrapAngle(yaw + Math.sign(e) * maxStep);
}

function approach(v, target, step) {
  if (v < target) return Math.min(target, v + step);
  return Math.max(target, v - step);
}

const clamp1 = (v) => (v > 1 ? 1 : v < -1 ? -1 : v || 0);

// Moves `e` out of a circle if it is inside. Returns true when it moved.
function pushOut(e, cx, cz, minDist) {
  const dx = e.x - cx;
  const dz = e.z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= minDist * minDist) return false;
  const d = Math.sqrt(d2);
  if (d < 1e-4) {
    e.x += minDist;
    return true;
  }
  const k = (minDist - d) / d;
  e.x += dx * k;
  e.z += dz * k;
  return true;
}

// How far the point (x, z) is from the line between a and b.
function pointSeg(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  let t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}

// How close the line from p to q comes to the line from a to b. Zero if they cross.
function segSeg(px, pz, qx, qz, ax, az, bx, bz) {
  const side = (ox, oz, ex, ez, x, z) => (ex - ox) * (z - oz) - (ez - oz) * (x - ox);
  const d1 = side(ax, az, bx, bz, px, pz), d2 = side(ax, az, bx, bz, qx, qz);
  const d3 = side(px, pz, qx, qz, ax, az), d4 = side(px, pz, qx, qz, bx, bz);
  if (d1 * d2 < 0 && d3 * d4 < 0) return 0;
  return Math.min(
    pointSeg(px, pz, ax, az, bx, bz), pointSeg(qx, qz, ax, az, bx, bz),
    pointSeg(ax, az, px, pz, qx, qz), pointSeg(bx, bz, px, pz, qx, qz),
  );
}

// A wall is a line from a to b that is `r` thick on each side and `h` tall.
export function wallDist(w, x, z) {
  return pointSeg(x, z, w.ax, w.az, w.bx, w.bz);
}

function pushOutWall(e, w, minDist) {
  const dx = w.bx - w.ax, dz = w.bz - w.az;
  let t = ((e.x - w.ax) * dx + (e.z - w.az) * dz) / (dx * dx + dz * dz || 1e-9);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return pushOut(e, w.ax + dx * t, w.az + dz * t, minDist);
}

// Where the fort's gate stands: in the fence, on the side of the keep that faces the unicorn.
export function gateSpot() {
  return { x: FORT.keep.x, z: FORT.keep.z + FORT.fence.ring };
}

// The low walls of the clearing. Each one lies across the way to the middle, give or take.
function makeWalls(rng, storm) {
  const list = [];
  const gate = gateSpot();
  let tries = 0;
  while (list.length < WALL.count && tries++ < 800) {
    const ang = rng.range(0, TAU);
    const rad = rng.range(WALL.ring[0], WALL.ring[1]);
    const half = rng.range(WALL.length[0], WALL.length[1]) / 2;
    const turn = ang + Math.PI / 2 + rng.range(-0.45, 0.45);
    const cx = Math.sin(ang) * rad, cz = Math.cos(ang) * rad;
    const ux = Math.sin(turn), uz = Math.cos(turn);
    const w = {
      kind: 'wall', r: WALL.radius, h: WALL.height, seed: rng.range(0, 100),
      ax: cx - ux * half, az: cz - uz * half, bx: cx + ux * half, bz: cz + uz * half,
    };
    if (Math.max(Math.hypot(w.ax, w.az), Math.hypot(w.bx, w.bz)) > ARENA.radius - 5) continue;
    if (storm && wallDist(w, gate.x, gate.z) < FORT.keepOut) continue;
    if (storm && FORT.watch.spots.some(([x, z]) => wallDist(w, x, z) < 6)) continue;
    if (list.some((o) => segSeg(w.ax, w.az, w.bx, w.bz, o.ax, o.az, o.bx, o.bz) < WALL.apart)) continue;
    list.push(w);
  }
  return list;
}

// The tall fence of logs around the keep, in short straight pieces.
function makeFence() {
  const F = FORT.fence, K = FORT.keep;
  const list = [];
  const step = (F.to - F.from) / F.steps;
  for (const side of [-1, 1]) {
    for (let i = 0; i < F.steps; i++) {
      const a0 = F.from + i * step, a1 = a0 + step;
      list.push({
        kind: 'fence', r: F.radius, h: F.height, seed: i,
        ax: K.x + side * Math.sin(a0) * F.ring, az: K.z + Math.cos(a0) * F.ring,
        bx: K.x + side * Math.sin(a1) * F.ring, bz: K.z + Math.cos(a1) * F.ring,
      });
    }
  }
  return list;
}

// The parts of the fort that can be knocked down. Each one can be aimed at and hit like an orc.
function makeForts(game, hpScale) {
  const make = (kind, x, z) => {
    const spec = FORT[kind];
    const hp = Math.max(1, Math.round(spec.hp * hpScale));
    return {
      id: game.nextId++, fort: true, kind, x, z, vx: 0, vz: 0, hp, maxHp: hp, flash: 0,
      def: { name: spec.name, radius: spec.radius, scale: spec.scale, score: spec.score, beans: spec.beans, hit: 2 },
      open: kind !== 'keep', // the keep cannot be reached until the gate is down
      yaw: yawTo(-x, -z), cd: (spec.every || 0) * game.rng.range(0.4, 1), draw: 0, aimAnim: 0,
    };
  };
  const gate = gateSpot();
  return [
    ...FORT.watch.spots.map(([x, z]) => make('watch', x, z)),
    make('gate', gate.x, gate.z),
    make('keep', FORT.keep.x, FORT.keep.z),
  ];
}

function makeObstacles(rng, kinds, walls, storm) {
  const list = [];
  const gate = gateSpot();
  let tries = 0;
  while (list.length < 11 && tries++ < 600) {
    const k = rng.pick(kinds);
    const ang = rng.range(0, TAU);
    const rad = rng.range(10, ARENA.radius - 4);
    const x = Math.sin(ang) * rad;
    const z = Math.cos(ang) * rad;
    if (list.some((o) => Math.hypot(o.x - x, o.z - z) < 7)) continue;
    if (walls.some((w) => wallDist(w, x, z) < WALL.clear + k.r)) continue;
    if (storm && Math.hypot(x - gate.x, z - gate.z) < FORT.keepOut) continue;
    if (storm && FORT.watch.spots.some(([wx, wz]) => Math.hypot(x - wx, z - wz) < 6)) continue;
    list.push({ kind: k.kind, r: k.r, h: k.h, x, z, rot: rng.range(0, TAU), size: rng.range(0.9, 1.2) });
  }
  return list;
}

export class Game {
  constructor({ players = [{}], difficulty = 'normal', seed = 12345, place = 'forest', mode = 'guard' } = {}) {
    this.rng = makeRng(seed);
    this.seed = seed;
    this.place = PLACES[place] ? place : 'forest';
    this.mode = MODES[mode] ? mode : 'guard';
    this.storm = this.mode === 'storm';
    this.difficulty = DIFFICULTY[difficulty] ? difficulty : 'normal';
    this.diff = DIFFICULTY[this.difficulty];
    this.time = 0;
    this.events = [];
    this.nextId = 1;

    this.phase = 'build'; // build | wave | intermission | won | lost
    this.phaseTimer = TIMING.firstBuild;
    this.wave = -1; // index of the current or last wave
    this.waveClock = 0;
    this.spawnQueue = [];
    this.gates = [];

    this.bank = this.diff.startBeans;
    this.score = 0;

    this.unicorn = {
      x: 0, z: 0, yaw: 0, hp: UNICORN.maxHp, maxHp: UNICORN.maxHp,
      zapCd: 2, ramCd: 3, ram: null, hurtFlash: 0, zapAnim: 0,
    };

    const n = Math.max(1, players.length);
    this.countScale = (0.55 + 0.45 * n) * this.diff.count;
    this.walls = makeWalls(this.rng, this.storm);
    this.obstacles = makeObstacles(this.rng, PLACES[this.place].obstacles, this.walls, this.storm);
    // Storm the Fortress: the fort, its fence, and the war parties that come out of it.
    this.forts = this.storm ? makeForts(this, (0.55 + 0.45 * n) * this.diff.hp) : [];
    if (this.storm) this.walls.push(...makeFence());
    this.partyTimer = 0;
    this.lastStand = false;
    this.players = players.map((p, i) => {
      const ang = (i / n) * TAU + Math.PI;
      const x = Math.sin(ang) * 6.5;
      const z = Math.cos(ang) * 6.5;
      return {
        index: i,
        animal: p.animal || ANIMALS[i % ANIMALS.length],
        x, z, yaw: yawTo(x, z), // face away from the unicorn
        y: 0, vy: 0, jumpBuf: 0, prevJump: false, // y is the height of the feet above the ground
        vx: 0, vz: 0, kx: 0, kz: 0, turnVel: 0,
        hp: PLAYER.maxHp, sinceHurt: 99, hurtFlash: 0, invuln: 0,
        dizzy: 0, help: 0, helping: -1,
        fireCd: 0, throwAnim: 0, aimLock: false, aimTarget: null,
        dragon: i % DRAGON_ORDER.length, prevSwap: false, prevBuild: false, buildHeld: false, preview: null,
        walk: 0, speedNow: 0,
        stats: { kills: 0, beans: 0, built: 0, helps: 0, dizzies: 0, sidekicks: 0, smashed: 0 },
      };
    });

    this.orcs = [];
    this.towers = [];
    this.sidekicks = [];
    this.puffs = [];
    this.shots = [];
    this.arrows = [];
    this.fogs = [];
    this.beans = [];
  }

  emit(type, data) {
    this.events.push({ type, ...data });
  }

  get waveCount() {
    return WAVES.length;
  }

  get over() {
    return this.phase === 'won' || this.phase === 'lost';
  }

  // The parts of the fort, by name. All are undefined in Guard the Unicorn.
  get keep() {
    return this.forts.find((f) => f.kind === 'keep');
  }

  get gate() {
    return this.forts.find((f) => f.kind === 'gate');
  }

  // Where orcs are coming from right now: spots at the tree line, or the fort's gate.
  spawnMarks() {
    if (this.storm) {
      const g = gateSpot();
      return [{ x: g.x, z: g.z + 1.5 }];
    }
    return this.gates.map((a) => ({ x: Math.sin(a) * (ARENA.radius + 2), z: Math.cos(a) * (ARENA.radius + 2) }));
  }

  // Advance the game by dt seconds. inputs[i] drives players[i]:
  // { move, strafe, turn, fire, build, swap, jump }.
  step(dt, inputs = []) {
    if (this.over) return;
    this.time += dt;
    this.updatePhase(dt, inputs);
    for (const p of this.players) p.helping = -1;
    for (const p of this.players) this.updatePlayer(p, inputs[p.index] || {}, dt);
    this.updateUnicorn(dt);
    this.updateTowers(dt);
    this.updateSidekicks(dt);
    this.updateOrcs(dt);
    this.updateForts(dt);
    this.updatePuffs(dt);
    this.updateShots(dt);
    this.updateArrows(dt);
    this.updateFogs(dt);
    this.updateBeans(dt);
    if (this.orcs.some((o) => o.hp <= 0)) this.orcs = this.orcs.filter((o) => o.hp > 0);
    if (this.unicorn.hp <= 0 && this.phase !== 'lost') {
      this.unicorn.hp = 0;
      this.phase = 'lost';
      this.emit('lost', {});
    }
  }

  // ---------------------------------------------------------------- waves

  updatePhase(dt, inputs) {
    if (this.phase === 'build' || this.phase === 'intermission') {
      const active = this.players.filter((p) => p.dizzy <= 0);
      const hurry = active.length > 0 && active.every((p) => inputs[p.index]?.fire);
      this.hurrying = hurry;
      this.phaseTimer -= dt * (hurry ? TIMING.hurry : 1);
      if (this.phaseTimer <= 0) {
        if (this.storm) this.startRaid();
        else this.startWave(this.wave + 1);
      }
    } else if (this.phase === 'wave') {
      this.waveClock += dt;
      if (this.storm) {
        // War parties keep coming until the keep falls. A crowd at the gate holds the next one back.
        this.partyTimer -= dt;
        if (this.partyTimer <= 0 && this.orcs.length + this.spawnQueue.length < 26 * this.countScale) {
          this.partyTimer = FORT.partyEvery;
          this.sendParty(FORT.parties[Math.min(this.wave + 1, FORT.parties.length - 1)], this.wave + 1);
        }
      }
      while (this.spawnQueue.length && this.spawnQueue[0].t <= this.waveClock) {
        this.spawnOrc(this.spawnQueue.shift());
      }
      if (!this.storm && !this.spawnQueue.length && !this.orcs.length) this.waveCleared();
    }
  }

  startRaid() {
    this.phase = 'wave';
    this.waveClock = 0;
    this.partyTimer = FORT.firstParty;
    this.emit('raidStart', {});
  }

  // Queue up a war party at the fort's gate. `index` numbers the regular ones, which get tougher as they go.
  sendParty(groups, index = -1) {
    if (index >= 0) this.wave = index;
    const gate = gateSpot();
    for (const group of groups) {
      const boss = ORCS[group.type].boss;
      const count = boss ? group.count : Math.max(1, Math.round(group.count * this.countScale));
      const every = boss ? group.every : group.every / Math.max(0.6, this.countScale);
      for (let i = 0; i < count; i++) {
        this.spawnQueue.push({
          t: this.waveClock + group.at + i * every,
          type: group.type,
          x: gate.x + this.rng.range(-1.3, 1.3),
          z: gate.z + 2.6 + this.rng.range(0, 1.6),
        });
      }
    }
    this.spawnQueue.sort((a, b) => a.t - b.t);
    if (index >= 0) this.emit('party', { wave: index });
  }

  startWave(index) {
    const wave = WAVES[index];
    this.wave = index;
    this.phase = 'wave';
    this.waveClock = 0;
    const base = this.rng.range(0, TAU);
    this.gates = [];
    for (let g = 0; g < wave.gates; g++) {
      this.gates.push(base + (g / wave.gates) * TAU + this.rng.range(-0.3, 0.3));
    }
    const queue = [];
    for (const group of wave.groups) {
      const boss = ORCS[group.type].boss;
      const count = boss ? group.count : Math.max(1, Math.round(group.count * this.countScale));
      const every = boss ? group.every : group.every / Math.max(0.6, this.countScale);
      for (let i = 0; i < count; i++) {
        queue.push({
          t: group.at + i * every,
          type: group.type,
          angle: this.gates[group.gate % this.gates.length] + this.rng.range(-0.32, 0.32),
        });
      }
    }
    queue.sort((a, b) => a.t - b.t);
    this.spawnQueue = queue;
    this.waveTotal = queue.length;
    this.emit('waveStart', { wave: index, gates: this.gates.slice(), boss: wave.groups.some((g) => ORCS[g.type].boss) });
  }

  // An orc comes out of the trees at `angle`, or appears at (x, z) if those are given.
  spawnOrc({ type, angle, x, z }) {
    const def = ORCS[type];
    const hpScale = this.diff.hp * (def.boss ? (0.6 + 0.4 * this.players.length) * (this.storm ? FORT.chiefHp : 1) : 1 + 0.1 * Math.max(0, this.wave));
    if (x == null) {
      const rad = ARENA.spawnRadius + this.rng.range(0, 3);
      x = Math.sin(angle) * rad;
      z = Math.cos(angle) * rad;
    }
    const maxHp = Math.max(1, Math.round(def.hp * hpScale));
    const orc = {
      id: this.nextId++, type, def, x, z, yaw: yawTo(-x, -z),
      vx: 0, vz: 0, kx: 0, kz: 0,
      hp: maxHp, maxHp,
      stun: 0, slowT: 0, slow: 1, attackCd: 0, bonkCd: 0, roarCd: 6,
      attackAnim: 0, attacking: false, flash: 0, walk: this.rng.range(0, 6), age: 0,
      pass: null, // the wall this orc is walking around
      hunt: 0, tired: 0, // wargs
      draw: 0, // archers
      castCd: MAGE.firstCast, casting: 0, spell: 'fog', // mages
    };
    this.orcs.push(orc);
    this.emit('spawn', { orcType: type, x, z });
    return orc;
  }

  waveCleared() {
    const bonus = 12 + 4 * this.wave;
    this.bank += bonus;
    this.score += 100 * (this.wave + 1);
    for (const b of this.beans) b.homing = true;
    this.emit('waveClear', { wave: this.wave, bonus });
    if (this.wave >= WAVES.length - 1) {
      this.score += Math.round(this.unicorn.hp) * 10 + this.bank * 2;
      this.phase = 'won';
      this.emit('won', {});
    } else {
      this.phase = 'intermission';
      this.phaseTimer = TIMING.intermission;
    }
  }

  // -------------------------------------------------------------- players

  updatePlayer(p, inp, dt) {
    p.invuln = Math.max(0, p.invuln - dt);
    p.fireCd -= dt;
    p.throwAnim = Math.max(0, p.throwAnim - dt * 5);
    p.hurtFlash = Math.max(0, p.hurtFlash - dt * 2);
    p.sinceHurt += dt;
    p.jumpBuf = Math.max(0, p.jumpBuf - dt);

    if (p.dizzy > 0) {
      let helper = null;
      for (const q of this.players) {
        if (q === p || q.dizzy > 0) continue;
        if (Math.hypot(q.x - p.x, q.z - p.z) < PLAYER.helpRadius) { helper = q; break; }
      }
      if (helper) {
        p.help += dt;
        helper.helping = p.index;
      } else {
        p.help = Math.max(0, p.help - dt * 0.5);
      }
      p.dizzy -= dt;
      if (p.help >= PLAYER.helpTime || p.dizzy <= 0) {
        p.dizzy = 0;
        p.help = 0;
        p.hp = PLAYER.recoverHp;
        p.invuln = PLAYER.invuln;
        if (helper) helper.stats.helps++;
        this.emit('recovered', { player: p.index, helper: helper ? helper.index : -1, x: p.x, z: p.z });
      }
      const kd = Math.exp(-6 * dt);
      p.vx *= kd; p.vz *= kd; p.kx *= kd; p.kz *= kd;
      p.x += p.kx * dt; p.z += p.kz * dt;
      this.collidePlayer(p);
      this.fall(p, dt);
      p.speedNow = 0; p.turnVel = 0;
      p.aimLock = false; p.aimTarget = null; p.preview = null;
      p.buildHeld = false; p.prevBuild = false; p.prevSwap = false; p.prevJump = false; p.jumpBuf = 0;
      return;
    }

    // Turning ramps up over a moment, so a quick tap makes a small, exact turn.
    p.turnVel = approach(p.turnVel, clamp1(inp.turn) * PLAYER.turnSpeed, PLAYER.turnAccel * dt);
    p.yaw = wrapAngle(p.yaw - p.turnVel * dt);

    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    let mv = clamp1(inp.move), st = clamp1(inp.strafe);
    const len = Math.hypot(mv, st);
    if (len > 1) { mv /= len; st /= len; }
    const fs = mv > 0 ? PLAYER.speed : PLAYER.backSpeed;
    const tx = fx * mv * fs + rx * st * PLAYER.strafeSpeed;
    const tz = fz * mv * fs + rz * st * PLAYER.strafeSpeed;
    const k = 1 - Math.exp(-12 * dt);
    p.vx += (tx - p.vx) * k;
    p.vz += (tz - p.vz) * k;
    p.x += (p.vx + p.kx) * dt;
    p.z += (p.vz + p.kz) * dt;
    const kd = Math.exp(-5 * dt);
    p.kx *= kd; p.kz *= kd;
    this.collidePlayer(p);
    p.speedNow = Math.hypot(p.vx, p.vz);
    if (p.y <= this.groundAt(p)) p.walk += p.speedNow * dt;

    // A press just before landing still counts, so hopping along feels right.
    if (inp.jump && !p.prevJump) p.jumpBuf = 0.14;
    p.prevJump = !!inp.jump;
    if (p.jumpBuf > 0 && p.vy <= 0 && p.y <= this.groundAt(p) + 1e-6) {
      p.vy = PLAYER.jumpSpeed;
      p.jumpBuf = 0;
      this.emit('jump', { player: p.index, x: p.x, z: p.z });
    }
    this.fall(p, dt);

    if (p.sinceHurt > PLAYER.regenDelay) p.hp = Math.min(PLAYER.maxHp, p.hp + PLAYER.regen * dt);

    const target = this.findAimTarget(p);
    p.aimLock = !!target;
    p.aimTarget = target;
    if (inp.fire && p.fireCd <= 0) {
      this.firePuff(p, target);
      p.fireCd = PUFF.interval;
    }

    if (inp.swap && !p.prevSwap) {
      p.dragon = (p.dragon + 1) % DRAGON_ORDER.length;
      this.emit('swap', { player: p.index, dragon: DRAGON_ORDER[p.dragon] });
    }
    p.prevSwap = !!inp.swap;
    p.preview = this.buildPreview(p);
    if (!inp.build && p.prevBuild) this.tryBuild(p);
    p.buildHeld = !!inp.build;
    p.prevBuild = !!inp.build;
  }

  // How high the ground is under a player: the top of a stump or stone, or 0.
  groundAt(p) {
    let g = 0;
    for (const o of this.obstacles) {
      if (o.h > g && o.h < 3 && Math.hypot(p.x - o.x, p.z - o.z) < o.r) g = o.h;
    }
    for (const w of this.walls) {
      if (w.h > g && w.h < 3 && wallDist(w, p.x, p.z) < w.r) g = w.h;
    }
    return g;
  }

  // Jumping and falling. Players can land on top of anything low enough to jump onto.
  fall(p, dt) {
    const g = this.groundAt(p);
    if (p.y <= g && p.vy <= 0) { p.y = g; p.vy = 0; return; }
    p.vy -= PLAYER.gravity * dt;
    p.y += p.vy * dt;
    if (p.y <= g && p.vy <= 0) {
      const hard = p.vy < -3;
      p.y = g; p.vy = 0;
      if (hard) this.emit('land', { player: p.index, x: p.x, y: g, z: p.z });
    }
  }

  collidePlayer(p) {
    const r = PLAYER.radius;
    // Anything the player is above can be crossed, or stood on.
    for (const o of this.obstacles) if (p.y < o.h - 0.05) pushOut(p, o.x, o.z, o.r + r);
    for (const w of this.walls) if (p.y < w.h - 0.05) pushOutWall(p, w, w.r + r);
    for (const f of this.forts) if (f.hp > 0) pushOut(p, f.x, f.z, f.def.radius + r);
    for (const t of this.towers) pushOut(p, t.x, t.z, TOWER.radius + r);
    pushOut(p, this.unicorn.x, this.unicorn.z, UNICORN.radius + r);
    for (const o of this.orcs) if (o.hp > 0) pushOut(p, o.x, o.z, o.def.radius + r - 0.15);
    const d = Math.hypot(p.x, p.z);
    const max = ARENA.radius - r;
    if (d > max) { p.x *= max / d; p.z *= max / d; }
  }

  // Aim help: find the orc closest to the middle of the player's view. With no orc there,
  // a part of the fort will do.
  findAimTarget(p) {
    let best = null, bestScore = Infinity;
    const look = (o, extra) => {
      if (o.hp <= 0) return;
      const dx = o.x - p.x, dz = o.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > PUFF.aimRange || d < 0.05) return;
      const ang = Math.abs(wrapAngle(yawTo(dx, dz) - p.yaw));
      if (ang > PUFF.aimCone + Math.atan2(o.def.radius, d)) return;
      const s = ang + d * 0.004 + extra;
      if (s < bestScore) { bestScore = s; best = o; }
    };
    for (const o of this.orcs) if (!this.hiddenInFog(o, p)) look(o, 0);
    for (const f of this.forts) if (f.open) look(f, 10);
    return best;
  }

  firePuff(p, target) {
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    const x = p.x + fx * 0.5 + rx * 0.22;
    const z = p.z + fz * 0.5 + rz * 0.22;
    const y = 0.8 + p.y;
    let dx = fx, dz = fz, vy = 0;
    if (target) {
      const d = Math.hypot(target.x - x, target.z - z);
      const t = d / PUFF.speed;
      const ax = target.x + target.vx * t - x;
      const az = target.z + target.vz * t - z;
      const al = Math.hypot(ax, az) || 1;
      dx = ax / al; dz = az / al;
      vy = (target.def.scale * 0.95 - y) / Math.max(t, 0.05);
    }
    this.puffs.push({
      id: this.nextId++, owner: p.index, x, z, y,
      vx: dx * PUFF.speed, vz: dz * PUFF.speed, vy, life: PUFF.life,
    });
    p.throwAnim = 1;
    this.emit('puff', { player: p.index, x, z });
  }

  // What would happen if this player let go of the build button right now.
  buildPreview(p) {
    const x = p.x - Math.sin(p.yaw) * TOWER.reach;
    const z = p.z - Math.cos(p.yaw) * TOWER.reach;
    let near = null, nd = TOWER.snap;
    for (const t of this.towers) {
      const d = Math.hypot(t.x - x, t.z - z);
      if (d < nd) { nd = d; near = t; }
    }
    if (near) {
      const def = DRAGONS[near.type];
      if (near.level >= 2) {
        return { mode: 'max', tower: near, type: near.type, x: near.x, z: near.z, ok: false, reason: 'max', cost: 0, range: def.range[2] };
      }
      const cost = def.cost[near.level + 1];
      const ok = this.bank >= cost;
      // The last growth turns the dragon into a sidekick, if this player has room for one.
      const sidekick = near.level + 1 >= 2 && this.sidekicksOf(p) < SIDEKICK.perPlayer;
      return { mode: 'upgrade', tower: near, type: near.type, x: near.x, z: near.z, ok, reason: ok ? null : 'beans', cost, range: def.range[near.level + 1], sidekick };
    }
    const type = DRAGON_ORDER[p.dragon];
    const def = DRAGONS[type];
    const cost = def.cost[0];
    const fromHome = Math.hypot(x, z);
    let reason = null;
    if (this.towers.length >= TOWER.max) reason = 'full';
    else if (fromHome > ARENA.radius - 1.5) reason = 'edge';
    else if (fromHome < TOWER.keepOut) reason = 'unicorn';
    else if (this.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + TOWER.radius + 0.5)) reason = 'blocked';
    else if (this.walls.some((w) => wallDist(w, x, z) < w.r + TOWER.radius + 0.5)) reason = 'blocked';
    else if (this.forts.some((f) => f.hp > 0 && Math.hypot(f.x - x, f.z - z) < f.def.radius + TOWER.radius + 0.5)) reason = 'blocked';
    else if (this.towers.some((t) => Math.hypot(t.x - x, t.z - z) < TOWER.spacing)) reason = 'close';
    else if (this.bank < cost) reason = 'beans';
    return { mode: 'place', tower: null, type, x, z, ok: !reason, reason, cost, range: def.range[0] };
  }

  tryBuild(p) {
    const pv = p.preview;
    if (!pv) return;
    if (!pv.ok) {
      this.emit('buildFail', { player: p.index, reason: pv.reason });
      return;
    }
    this.bank -= pv.cost;
    p.stats.built++;
    if (pv.mode === 'upgrade' && pv.sidekick) {
      const t = pv.tower;
      this.towers = this.towers.filter((o) => o !== t);
      this.sidekicks.push({
        id: this.nextId++, type: t.type, owner: p.index, slot: this.sidekicksOf(p),
        x: t.x, z: t.z, y: 2.2, aimYaw: t.aimYaw, cd: 0.6, fireAnim: 0, scared: 0, age: 0, speedNow: 0,
      });
      p.stats.sidekicks++;
      this.emit('sidekick', { player: p.index, x: t.x, z: t.z, dragon: t.type });
    } else if (pv.mode === 'upgrade') {
      pv.tower.level++;
      this.emit('towerUpgraded', { player: p.index, x: pv.x, z: pv.z, dragon: pv.type, level: pv.tower.level });
    } else {
      this.towers.push({
        id: this.nextId++, type: pv.type, level: 0, x: pv.x, z: pv.z,
        cd: 0.5, aimYaw: yawTo(pv.x, pv.z), fireAnim: 0, scared: 0, hexed: 0, age: 0, owner: p.index,
      });
      this.emit('towerBuilt', { player: p.index, x: pv.x, z: pv.z, dragon: pv.type });
    }
    p.preview = this.buildPreview(p);
  }

  sidekicksOf(p) {
    let n = 0;
    for (const s of this.sidekicks) if (s.owner === p.index) n++;
    return n;
  }

  // True when a fog cloud keeps this player from seeing this orc. With no player given,
  // it is true for any orc inside a cloud.
  hiddenInFog(o, p) {
    for (const f of this.fogs) {
      if (f.t < 0.6 || f.life - f.t < 0.8) continue; // still gathering, or nearly gone
      if (Math.hypot(o.x - f.x, o.z - f.z) > f.r) continue;
      if (!p || Math.hypot(o.x - p.x, o.z - p.z) > MAGE.fogSight) return true;
    }
    return false;
  }

  hurtPlayer(p, dmg, from) {
    if (p.dizzy > 0 || p.invuln > 0) return;
    p.hp -= dmg;
    p.sinceHurt = 0;
    p.hurtFlash = 1;
    const dx = p.x - from.x, dz = p.z - from.z;
    const d = Math.hypot(dx, dz) || 1;
    p.kx += (dx / d) * 8;
    p.kz += (dz / d) * 8;
    this.emit('playerHurt', { player: p.index, x: p.x, z: p.z });
    if (p.hp <= 0) {
      p.hp = 0;
      p.dizzy = PLAYER.dizzyTime;
      p.help = 0;
      p.stats.dizzies++;
      this.emit('dizzy', { player: p.index, x: p.x, z: p.z });
    }
  }

  // -------------------------------------------------------------- unicorn

  updateUnicorn(dt) {
    const u = this.unicorn;
    u.zapCd -= dt;
    u.ramCd -= dt;
    u.hurtFlash = Math.max(0, u.hurtFlash - dt * 3);
    u.zapAnim = Math.max(0, u.zapAnim - dt * 2.5);
    // The unicorn gets its breath back between waves, or in a raid, whenever no orc is about.
    if (this.phase !== 'wave' || (this.storm && !this.orcs.length)) u.hp = Math.min(u.maxHp, u.hp + UNICORN.regen * dt);

    if (u.ram) {
      const r = u.ram;
      r.t += dt;
      const T = UNICORN.ramTime;
      const out = T * 0.4;
      const f = r.t < out ? r.t / out : Math.max(0, 1 - (r.t - out) / (T - out));
      u.x = r.dx * r.dist * f;
      u.z = r.dz * r.dist * f;
      if (!r.hit && r.t >= out) {
        r.hit = true;
        const hx = r.dx * r.dist, hz = r.dz * r.dist;
        let count = 0;
        for (const o of this.orcs) {
          if (o.hp <= 0) continue;
          const dx = o.x - hx, dz = o.z - hz;
          if (Math.hypot(dx, dz) > UNICORN.ramRadius + o.def.radius) continue;
          const away = Math.hypot(o.x, o.z) || 1;
          const weight = o.def.boss ? 0.25 : 1 / Math.max(1, o.def.scale);
          o.kx += (o.x / away) * UNICORN.ramKnock * weight;
          o.kz += (o.z / away) * UNICORN.ramKnock * weight;
          o.stun = Math.max(o.stun, UNICORN.ramStun * (o.def.boss ? 0.4 : 1));
          this.damageOrc(o, UNICORN.ramDamage, -1);
          count++;
        }
        this.emit('ram', { x: hx, z: hz, count });
      }
      if (r.t >= T) { u.ram = null; u.x = 0; u.z = 0; }
      return;
    }

    let near = null, nd = Infinity;
    for (const o of this.orcs) {
      if (o.hp <= 0) continue;
      const d = Math.hypot(o.x, o.z);
      if (d < nd) { nd = d; near = o; }
    }
    if (!near) return;
    const want = yawTo(near.x, near.z);
    if (nd < UNICORN.zapRange + 6) u.yaw = turnToward(u.yaw, want, 4 * dt);

    if (nd < UNICORN.ramRange && u.ramCd <= 0) {
      u.ram = {
        t: 0, dx: near.x / nd, dz: near.z / nd, hit: false,
        dist: Math.min(UNICORN.ramReach, Math.max(0.6, nd - near.def.radius - 0.8)),
      };
      u.ramCd = UNICORN.ramCooldown;
      u.yaw = want;
      this.emit('ramStart', {});
      return;
    }
    if (nd < UNICORN.zapRange && u.zapCd <= 0) {
      u.zapCd = UNICORN.zapCooldown;
      u.zapAnim = 1;
      u.yaw = want;
      const targets = [near];
      while (targets.length < UNICORN.zapDamage.length) {
        const last = targets[targets.length - 1];
        let next = null, bd = UNICORN.zapChainRange;
        for (const o of this.orcs) {
          if (o.hp <= 0 || targets.includes(o)) continue;
          const d = Math.hypot(o.x - last.x, o.z - last.z);
          if (d < bd) { bd = d; next = o; }
        }
        if (!next) break;
        targets.push(next);
      }
      const points = targets.map((o) => ({ x: o.x, z: o.z, y: o.def.scale * 1.0 }));
      targets.forEach((o, i) => this.damageOrc(o, UNICORN.zapDamage[i], -1));
      this.emit('zap', { points });
    }
  }

  hurtUnicorn(dmg, orc) {
    const u = this.unicorn;
    u.hp -= dmg;
    u.hurtFlash = 1;
    this.emit('unicornHurt', { dmg, x: orc.x, z: orc.z });
  }

  // --------------------------------------------------------------- towers

  // The orc a dragon at (x, z) should attack: by default, the one in range that is nearest the unicorn.
  dragonTarget(x, z, def, L, nearestToSelf = false) {
    const range = def.range[L];
    let best = null, bd = Infinity;
    for (const o of this.orcs) {
      if (o.hp <= 0) continue;
      const d = Math.hypot(o.x - x, o.z - z);
      if (d > range + o.def.radius) continue;
      if (def.minRange && d < def.minRange) continue;
      const score = nearestToSelf ? d : Math.hypot(o.x, o.z);
      if (score < bd) { bd = score; best = o; }
    }
    if (best) return best;
    // With no orc to fight, a dragon turns on the nearest part of the fort.
    for (const f of this.forts) {
      if (f.hp <= 0 || !f.open) continue;
      const d = Math.hypot(f.x - x, f.z - z);
      if (d > range + f.def.radius) continue;
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  }

  // Hurt an orc or a part of the fort.
  hit(target, dmg, by) {
    if (target.fort) this.damageFort(target, dmg, by);
    else this.damageOrc(target, dmg, by);
  }

  // One attack by a dragon at (x, z) whose mouth is `top` high. Towers and sidekicks share this.
  dragonFire(type, L, x, z, top, best) {
    const def = DRAGONS[type];
    if (type === 'ember') {
      this.shots.push({
        id: this.nextId++, kind: 'fire', x, z, y: top, target: best,
        tx: best.x, tz: best.z, ty: best.def.scale, speed: 26, damage: def.damage[L], level: L,
      });
      this.emit('emberShot', { x, z });
    } else if (type === 'frost') {
      const range = def.range[L];
      for (const o of this.orcs) {
        if (o.hp <= 0) continue;
        if (Math.hypot(o.x - x, o.z - z) > range + o.def.radius) continue;
        o.slowT = def.slowTime;
        o.slow = Math.min(o.slowT > 0 ? o.slow : 1, o.def.boss ? 0.5 + def.slow[L] * 0.5 : def.slow[L]);
        this.damageOrc(o, def.damage[L], -1);
      }
      this.emit('frostPulse', { x, z, range });
    } else if (type === 'cyborg') {
      // A laser. It goes straight through everything in its way, out to the end of its range.
      const dx = best.x - x, dz = best.z - z;
      const d = Math.hypot(dx, dz) || 1;
      const ux = dx / d, uz = dz / d;
      const len = def.range[L] + 1;
      const inBeam = (o) => {
        const along = (o.x - x) * ux + (o.z - z) * uz;
        if (along < 0 || along > len + o.def.radius) return false;
        return Math.abs((o.x - x) * uz - (o.z - z) * ux) <= def.width + o.def.radius;
      };
      for (const o of this.orcs) if (o.hp > 0 && inBeam(o)) this.damageOrc(o, def.damage[L], -1);
      for (const f of this.forts) if (f.hp > 0 && f.open && inBeam(f)) this.damageFort(f, def.damage[L], -1);
      this.emit('laser', { x, y: top, z, tx: x + ux * len, ty: Math.min(top, 1.1), tz: z + uz * len, level: L });
    } else {
      const fl = def.flight;
      this.shots.push({
        id: this.nextId++, kind: 'bomb', sx: x, sz: z, sy: top,
        tx: best.x + best.vx * fl, tz: best.z + best.vz * fl,
        x, z, y: top, t: 0, dur: fl, damage: def.damage[L], splash: def.splash[L], level: L,
      });
      this.emit('bombShot', { x, z });
    }
  }

  updateTowers(dt) {
    for (const t of this.towers) {
      t.cd -= dt;
      t.age += dt;
      t.fireAnim = Math.max(0, t.fireAnim - dt * 3);
      t.scared = Math.max(0, t.scared - dt);
      t.hexed = Math.max(0, (t.hexed || 0) - dt);
      if (t.hexed > 0) continue; // fast asleep
      const def = DRAGONS[t.type];
      const L = t.level;
      const best = this.dragonTarget(t.x, t.z, def, L);
      if (best) t.aimYaw = turnToward(t.aimYaw, yawTo(best.x - t.x, best.z - t.z), 6 * dt);
      if (!best || t.scared > 0 || t.cd > 0) continue;
      t.cd = def.cooldown[L];
      t.fireAnim = 1;
      this.dragonFire(t.type, L, t.x, t.z, 2.5 + L * 0.2, best);
    }
  }

  // ------------------------------------------------------------ sidekicks

  updateSidekicks(dt) {
    const L = SIDEKICK.level;
    for (const s of this.sidekicks) {
      const p = this.players[s.owner];
      s.cd -= dt;
      s.age += dt;
      s.fireAnim = Math.max(0, s.fireAnim - dt * 3);
      s.scared = Math.max(0, s.scared - dt);

      // Fly to this sidekick's own spot beside its player. A dizzy player gets a close guard.
      const slot = SIDEKICK.slots[s.slot % SIDEKICK.slots.length];
      const near = p.dizzy > 0 ? 0.6 : 1;
      const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
      const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
      const dx = p.x + (rx * slot[0] + fx * slot[1]) * near - s.x;
      const dz = p.z + (rz * slot[0] + fz * slot[1]) * near - s.z;
      const d = Math.hypot(dx, dz);
      s.speedNow = Math.min(SIDEKICK.speed, d * 5);
      if (d > 1e-4) {
        const step = Math.min(d, s.speedNow * dt);
        s.x += (dx / d) * step;
        s.z += (dz / d) * step;
      }
      s.y += (SIDEKICK.hover + slot[2] + p.y - s.y) * (1 - Math.exp(-5 * dt));

      // Attack what the player is aiming at, or else whatever is closest.
      const def = DRAGONS[s.type];
      let best = null;
      const aim = p.aimTarget;
      if (aim && aim.hp > 0) {
        const ad = Math.hypot(aim.x - s.x, aim.z - s.z);
        if (ad <= def.range[L] + aim.def.radius && !(def.minRange && ad < def.minRange)) best = aim;
      }
      if (!best) best = this.dragonTarget(s.x, s.z, def, L, true);
      const want = best ? yawTo(best.x - s.x, best.z - s.z) : p.yaw;
      s.aimYaw = turnToward(s.aimYaw, want, 7 * dt);
      if (!best || s.scared > 0 || s.cd > 0) continue;
      s.cd = def.cooldown[L];
      s.fireAnim = 1;
      this.dragonFire(s.type, L, s.x, s.z, s.y + 0.55, best);
    }
  }

  updateShots(dt) {
    for (const s of this.shots) {
      if (s.kind === 'fire') {
        if (s.target && s.target.hp > 0) {
          s.tx = s.target.x; s.tz = s.target.z;
        }
        const dx = s.tx - s.x, dz = s.tz - s.z, dy = s.ty - s.y;
        const d = Math.hypot(dx, dz, dy);
        const stepLen = s.speed * dt;
        if (d <= stepLen + 0.3) {
          s.done = true;
          if (s.target && s.target.hp > 0) this.hit(s.target, s.damage, -1);
          this.emit('emberHit', { x: s.tx, z: s.tz, y: s.ty });
        } else {
          s.x += (dx / d) * stepLen; s.z += (dz / d) * stepLen; s.y += (dy / d) * stepLen;
        }
      } else {
        s.t += dt;
        const f = Math.min(1, s.t / s.dur);
        s.x = s.sx + (s.tx - s.sx) * f;
        s.z = s.sz + (s.tz - s.sz) * f;
        s.y = s.sy * (1 - f) + 0.2 * f + 4.5 * f * (1 - f);
        if (f >= 1) {
          s.done = true;
          for (const o of this.orcs) {
            if (o.hp <= 0) continue;
            const d = Math.hypot(o.x - s.tx, o.z - s.tz);
            if (d < s.splash + o.def.radius) this.damageOrc(o, s.damage, -1);
          }
          for (const f of this.forts) {
            if (f.hp <= 0 || !f.open) continue;
            if (Math.hypot(f.x - s.tx, f.z - s.tz) < s.splash + f.def.radius) this.damageFort(f, s.damage, -1);
          }
          this.emit('bombLand', { x: s.tx, z: s.tz, radius: s.splash });
        }
      }
    }
    if (this.shots.some((s) => s.done)) this.shots = this.shots.filter((s) => !s.done);
  }

  // ----------------------------------------------------------------- orcs

  damageOrc(o, dmg, by) {
    if (o.hp <= 0) return;
    o.hp -= dmg;
    o.flash = 0.12;
    if (o.hp > 0) return;
    o.hp = 0;
    this.score += o.def.score;
    if (by >= 0 && this.players[by]) this.players[by].stats.kills++;
    if (o.def.beans > 0) {
      this.beans.push({ id: this.nextId++, x: o.x, z: o.z, value: o.def.beans, age: 0, homing: false });
    }
    this.emit('orcDied', { orcType: o.type, x: o.x, z: o.z, by, scale: o.def.scale });
    if (o.def.casts) {
      // A mage's spells end with the mage.
      let any = false;
      for (const f of this.fogs) if (f.owner === o.id && f.life - f.t > 1) { f.t = f.life - 1; any = true; }
      for (const t of this.towers) if (t.hexed > 0 && t.hexedBy === o.id) { t.hexed = 0; any = true; }
      if (any) this.emit('dispel', { x: o.x, z: o.z });
    }
  }

  // Bend a walking direction around anything solid that is just ahead.
  steer(o, dx, dz) {
    let ax = 0, az = 0;
    const check = (cx, cz, cr) => {
      const tx = cx - o.x, tz = cz - o.z;
      const d = Math.hypot(tx, tz) || 1;
      const clear = d - cr - o.def.radius;
      if (clear > 2.4) return;
      const ahead = (tx * dx + tz * dz) / d;
      if (ahead < 0.15) return;
      const cross = dx * tz - dz * tx;
      const side = cross > 0 ? 1 : cross < 0 ? -1 : (o.id & 1 ? 1 : -1);
      const w = (1 - Math.max(0, clear) / 2.4) * ahead * 1.8;
      ax += dz * side * w;
      az += -dx * side * w;
    };
    for (const ob of this.obstacles) check(ob.x, ob.z, ob.r);
    if (!o.def.boss) for (const t of this.towers) check(t.x, t.z, TOWER.radius);
    for (const f of this.forts) if (f.hp > 0 && f.kind !== 'gate') check(f.x, f.z, f.def.radius);
    dx += ax; dz += az;
    const l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  }

  // Where an orc should walk to get to (gx, gz): straight there, or to the corner of a wall that
  // is in the way. Of the two ends, it picks the one that makes the shorter trip.
  route(o, gx, gz) {
    let tx = gx, tz = gz;
    // An orc that has just reached a corner forgets that wall until it is well clear, and lets
    // the round end of the wall slide it the rest of the way around.
    if (o.pass && Math.hypot(o.x - o.pass.x, o.z - o.pass.z) > 4.5) o.pass = null;
    for (let pass = 0; pass < 3; pass++) {
      let wall = null, wd = Infinity;
      for (const w of this.walls) {
        if (o.pass && o.pass.wall === w) continue;
        const d0 = wallDist(w, o.x, o.z);
        const near = segSeg(o.x, o.z, tx, tz, w.ax, w.az, w.bx, w.bz);
        // In the way: the path runs into the wall, and is not just leaving from beside it.
        if (near > w.r + o.def.radius + 0.25 || near > d0 - 0.05) continue;
        if (d0 < wd) { wd = d0; wall = w; }
      }
      if (!wall) break;
      const len = Math.hypot(wall.bx - wall.ax, wall.bz - wall.az) || 1;
      const ux = (wall.bx - wall.ax) / len, uz = (wall.bz - wall.az) / len;
      // The corners on this orc's side of the wall, a little way out from each end.
      const side = (o.x - wall.ax) * uz - (o.z - wall.az) * ux >= 0 ? 1 : -1;
      const pad = (wall.r + o.def.radius + 0.9) * 0.75;
      const nx = uz * side * pad, nz = -ux * side * pad;
      const ex = wall.ax - ux * pad + nx, ez = wall.az - uz * pad + nz;
      const fx = wall.bx + ux * pad + nx, fz = wall.bz + uz * pad + nz;
      const viaA = Math.hypot(ex - o.x, ez - o.z) + Math.hypot(gx - ex, gz - ez);
      const viaB = Math.hypot(fx - o.x, fz - o.z) + Math.hypot(gx - fx, gz - fz);
      if (viaA <= viaB) { tx = ex; tz = ez; } else { tx = fx; tz = fz; }
      if (Math.hypot(tx - o.x, tz - o.z) < 0.7) {
        o.pass = { wall, x: tx, z: tz };
        tx = gx; tz = gz;
      }
    }
    return [tx, tz];
  }

  // True when a wall too tall to see over stands between two spots.
  fenceBetween(x0, z0, x1, z1) {
    for (const w of this.walls) {
      if (w.h > 2 && segSeg(x0, z0, x1, z1, w.ax, w.az, w.bx, w.bz) < w.r) return true;
    }
    return false;
  }

  updateOrcs(dt) {
    const orcs = this.orcs;
    for (const o of orcs) {
      if (o.hp <= 0) continue;
      const def = o.def;
      o.age += dt;
      o.flash = Math.max(0, o.flash - dt);
      o.attackCd -= dt;
      o.bonkCd -= dt;
      o.attackAnim = Math.max(0, o.attackAnim - dt * 2.5);
      o.stun = Math.max(0, o.stun - dt);
      o.slowT = Math.max(0, o.slowT - dt);
      if (o.slowT <= 0) o.slow = 1;

      o.x += o.kx * dt; o.z += o.kz * dt;
      const kd = Math.exp(-4 * dt);
      o.kx *= kd; o.kz *= kd;

      // Where this orc is headed, and how close it wants to get. Most walk up to the unicorn and club it.
      let gx = 0, gz = 0, stop = UNICORN.radius + def.radius + 0.4;
      let clubs = true, hold = false, face = null;
      const home = Math.hypot(o.x, o.z);
      const inside = home < ARENA.radius - 1;
      if (o.stun > 0) { o.draw = 0; o.casting = 0; }

      if (def.sniff) {
        // Wargs chase the nearest player they can smell. One that cannot catch its prey gives up for a while.
        o.tired = Math.max(0, o.tired - dt);
        let prey = null, pd = def.sniff;
        if (o.tired <= 0) {
          for (const p of this.players) {
            if (p.dizzy > 0) continue;
            const d = Math.hypot(p.x - o.x, p.z - o.z);
            if (d < pd && !this.fenceBetween(o.x, o.z, p.x, p.z)) { pd = d; prey = p; }
          }
        }
        if (prey) {
          o.hunt += dt;
          if (o.hunt > def.patience) { o.hunt = 0; o.tired = def.rest; }
          gx = prey.x; gz = prey.z;
          stop = def.radius + PLAYER.radius + 0.1;
          clubs = false;
          face = prey;
        } else {
          o.hunt = 0;
        }
      } else if (def.shoots) {
        // Archers shoot at a player who is close, and at the unicorn otherwise.
        clubs = false;
        stop = ARROW.range - 0.5;
        let prey = null, pd = ARROW.playerRange;
        for (const p of this.players) {
          if (p.dizzy > 0) continue;
          const d = Math.hypot(p.x - o.x, p.z - o.z);
          if (d < pd) { pd = d; prey = p; }
        }
        const mark = prey || (home <= ARROW.range ? this.unicorn : null);
        if (mark && inside && o.stun <= 0) {
          hold = true;
          face = mark;
          if (o.draw > 0) {
            o.draw -= dt;
            o.attackAnim = Math.max(o.attackAnim, 0.5);
            if (o.draw <= 0) {
              o.draw = 0;
              o.attackCd = def.hitEvery;
              o.attackAnim = 1;
              this.shootArrow(o, mark, mark === prey);
            }
          } else if (o.attackCd <= 0) {
            o.draw = ARROW.aimTime;
          }
        } else {
          o.draw = 0;
        }
      } else if (def.casts) {
        o.castCd -= dt;
        if (o.casting > 0) {
          hold = true;
          o.casting -= dt;
          o.attackAnim = Math.max(0, o.casting / MAGE.castTime); // the staff goes up and comes down
          if (o.casting <= 0) { o.casting = 0; this.castSpell(o); }
        } else if (o.castCd <= 0 && inside && o.stun <= 0 && home > stop) {
          o.castCd = MAGE.castEvery;
          o.casting = MAGE.castTime;
          o.attackAnim = 1;
          hold = true;
          this.emit('castStart', { x: o.x, z: o.z });
        }
      }

      const tx = gx - o.x, tz = gz - o.z;
      const dist = Math.hypot(tx, tz) || 1e-4;
      let tvx = 0, tvz = 0;
      o.attacking = false;
      if (o.stun <= 0) {
        if (hold) {
          // Standing still to shoot or cast.
        } else if (dist > stop) {
          const [wx, wz] = this.route(o, gx, gz);
          const wd = Math.hypot(wx - o.x, wz - o.z) || 1e-4;
          const [dx, dz] = this.steer(o, (wx - o.x) / wd, (wz - o.z) / wd);
          const sp = def.speed * o.slow * this.diff.speed;
          tvx = dx * sp; tvz = dz * sp;
        } else if (clubs) {
          o.attacking = true;
          face = this.unicorn;
          if (o.attackCd <= 0) {
            o.attackCd = def.hitEvery;
            o.attackAnim = 1;
            this.hurtUnicorn(def.hit * this.diff.damage, o);
          }
        }
        if (def.boss) {
          o.roarCd -= dt;
          if (o.roarCd <= 0) {
            // Cyborg dragons do not scare.
            const near = [...this.towers, ...this.sidekicks].filter((t) => !DRAGONS[t.type].steady && Math.hypot(t.x - o.x, t.z - o.z) < 14);
            if (near.length) {
              o.roarCd = 9;
              for (const t of near) t.scared = 3;
              this.emit('roar', { x: o.x, z: o.z });
            }
          }
        }
      }
      const k = 1 - Math.exp(-8 * dt);
      o.vx += (tvx - o.vx) * k;
      o.vz += (tvz - o.vz) * k;
      o.x += o.vx * dt; o.z += o.vz * dt;
      const sp = Math.hypot(o.vx, o.vz);
      o.walk += sp * dt;
      if (sp > 0.25) o.yaw = turnToward(o.yaw, yawTo(o.vx, o.vz), 8 * dt);
      else if (face) o.yaw = turnToward(o.yaw, yawTo(face.x - o.x, face.z - o.z), 8 * dt);
    }

    // Orcs shove each other apart. Big orcs barely budge.
    for (let i = 0; i < orcs.length; i++) {
      const a = orcs[i];
      if (a.hp <= 0) continue;
      for (let j = i + 1; j < orcs.length; j++) {
        const b = orcs[j];
        if (b.hp <= 0) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        const min = a.def.radius + b.def.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2) || 1e-3;
        const over = (min - d) * 0.5;
        const ma = a.def.radius * a.def.radius, mb = b.def.radius * b.def.radius;
        const wa = mb / (ma + mb), wb = ma / (ma + mb);
        const nx = d2 > 1e-6 ? dx / d : 1, nz = d2 > 1e-6 ? dz / d : 0;
        a.x -= nx * over * 2 * wa; a.z -= nz * over * 2 * wa;
        b.x += nx * over * 2 * wb; b.z += nz * over * 2 * wb;
      }
    }

    for (const o of orcs) {
      if (o.hp <= 0) continue;
      const r = o.def.radius;
      for (const ob of this.obstacles) pushOut(o, ob.x, ob.z, ob.r + r);
      for (const w of this.walls) pushOutWall(o, w, w.r + r);
      // Orcs go in and out through their own gate.
      for (const f of this.forts) if (f.hp > 0 && f.kind !== 'gate') pushOut(o, f.x, f.z, f.def.radius + r);
      if (!o.def.boss) for (const t of this.towers) pushOut(o, t.x, t.z, TOWER.radius + r);
      pushOut(o, 0, 0, UNICORN.radius + r);
    }

    for (const p of this.players) {
      if (p.dizzy > 0 || p.invuln > 0) continue;
      for (const o of orcs) {
        if (o.hp <= 0 || o.stun > 0 || o.bonkCd > 0) continue;
        if (p.y > (o.def.low ? PLAYER.jumpDodge : 1.15)) continue; // jumped clear
        if (Math.hypot(o.x - p.x, o.z - p.z) > o.def.radius + PLAYER.radius + 0.35) continue;
        o.bonkCd = 1.1;
        o.attackAnim = 1;
        o.hunt = 0;
        this.hurtPlayer(p, o.def.bonk * this.diff.damage, o);
        break;
      }
    }
  }

  // ------------------------------------------------------ arrows and spells

  shootArrow(o, mark, atPlayer, y = ARROW.height * o.def.scale) {
    let tx = mark.x, tz = mark.z;
    const far = Math.hypot(tx - o.x, tz - o.z) || 1;
    if (atPlayer) {
      // Lead a moving player a little. A sidestep or a jump still gets clear.
      const t = far / ARROW.speed;
      tx += mark.vx * t * 0.5;
      tz += mark.vz * t * 0.5;
    }
    const dx = tx - o.x, dz = tz - o.z;
    const d = Math.hypot(dx, dz) || 1;
    const ty = atPlayer ? mark.y + 0.6 : 1.3;
    this.arrows.push({
      id: this.nextId++, x: o.x + (dx / d) * 0.5, z: o.z + (dz / d) * 0.5, y,
      vx: (dx / d) * ARROW.speed, vz: (dz / d) * ARROW.speed, vy: (ty - y) / (d / ARROW.speed),
      life: ARROW.life, fx: o.x, fz: o.z,
      damage: o.def.hit * this.diff.damage, playerDamage: ARROW.playerDamage * this.diff.damage,
    });
    this.emit('arrow', { x: o.x, z: o.z });
  }

  updateArrows(dt) {
    const u = this.unicorn;
    for (const a of this.arrows) {
      const x0 = a.x, z0 = a.z;
      a.x += a.vx * dt; a.z += a.vz * dt; a.y += a.vy * dt;
      a.life -= dt;
      if (a.life <= 0 || a.y < 0) { a.done = true; continue; }
      const sx = a.x - x0, sz = a.z - z0;
      const sl2 = sx * sx + sz * sz || 1e-6;
      const near = (cx, cz) => {
        let t = ((cx - x0) * sx + (cz - z0) * sz) / sl2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        return Math.hypot(x0 + sx * t - cx, z0 + sz * t - cz);
      };
      const from = { x: a.fx, z: a.fz };
      for (const p of this.players) {
        if (p.dizzy > 0) continue;
        if (a.y < p.y - 0.1 || a.y > p.y + 1.3) continue; // over the head, or under a jump
        if (near(p.x, p.z) > PLAYER.radius + 0.15) continue;
        a.done = true;
        this.hurtPlayer(p, a.playerDamage, from);
        this.emit('arrowHit', { x: a.x, y: a.y, z: a.z });
        break;
      }
      if (a.done) continue;
      if (a.y < 2.6 && near(u.x, u.z) < UNICORN.radius + 0.2) {
        a.done = true;
        this.hurtUnicorn(a.damage, from);
        this.emit('arrowHit', { x: a.x, y: a.y, z: a.z });
        continue;
      }
      // Stones, trees, and dragon roosts make good cover.
      let blocked = false;
      for (const ob of this.obstacles) if (a.y < ob.h && near(ob.x, ob.z) < ob.r * 0.85) { blocked = true; break; }
      if (!blocked) for (const t of this.towers) if (a.y < 2 && near(t.x, t.z) < TOWER.radius * 0.9) { blocked = true; break; }
      if (!blocked) for (const w of this.walls) if (a.y < w.h && w.h > 2 && wallDist(w, a.x, a.z) < w.r) { blocked = true; break; }
      if (blocked) {
        a.done = true;
        this.emit('arrowMiss', { x: a.x, y: a.y, z: a.z });
      }
    }
    if (this.arrows.some((a) => a.done)) this.arrows = this.arrows.filter((a) => !a.done);
  }

  // A mage takes turns: a cloud of fog to hide the orcs, then a hex to put a dragon to sleep.
  castSpell(o) {
    let tower = null, td = MAGE.hexRange;
    for (const t of this.towers) {
      if (t.hexed > 0 || DRAGONS[t.type].steady) continue; // a hex slides off a cyborg
      const d = Math.hypot(t.x - o.x, t.z - o.z);
      if (d < td) { td = d; tower = t; }
    }
    const canFog = this.fogs.length < MAGE.maxFogs;
    const hex = tower && (o.spell === 'hex' || !canFog);
    if (hex) {
      tower.hexed = MAGE.hexTime;
      tower.hexedBy = o.id;
      this.emit('hex', { x: tower.x, z: tower.z, fromX: o.x, fromZ: o.z, dragon: tower.type });
    } else if (canFog) {
      const d = Math.hypot(o.x, o.z) || 1;
      const x = o.x - (o.x / d) * MAGE.fogAhead, z = o.z - (o.z / d) * MAGE.fogAhead;
      this.fogs.push({ id: this.nextId++, owner: o.id, x, z, r: MAGE.fogRadius, t: 0, life: MAGE.fogTime });
      this.emit('fog', { x, z, r: MAGE.fogRadius, fromX: o.x, fromZ: o.z });
    }
    o.spell = hex ? 'fog' : 'hex';
  }

  // ------------------------------------------------------------- the fort

  damageFort(f, dmg, by) {
    if (f.hp <= 0) return;
    if (by >= 0 && this.players[by]) this.players[by].stats.smashed += Math.min(dmg, f.hp);
    f.hp -= dmg;
    f.flash = 0.12;
    this.emit('fortHurt', { kind: f.kind, x: f.x, z: f.z });
    if (f.kind === 'keep' && !this.lastStand && f.hp <= f.maxHp / 2 && f.hp > 0) {
      this.lastStand = true;
      this.sendParty(FORT.lastStand);
      this.emit('lastStand', { x: f.x, z: f.z });
    }
    if (f.hp > 0) return;
    f.hp = 0;
    this.score += f.def.score;
    if (f.def.beans > 0) {
      this.beans.push({ id: this.nextId++, x: f.x, z: f.z + f.def.radius + 0.8, value: f.def.beans, age: 0, homing: false });
    }
    const left = this.forts.filter((o) => o.kind === f.kind && o.hp > 0).length;
    this.emit('fortDown', { kind: f.kind, x: f.x, z: f.z, radius: f.def.radius, left });
    if (f.kind === 'gate') {
      this.keep.open = true; // the way to the keep is clear
    } else if (f.kind === 'keep') {
      this.score += Math.round(this.unicorn.hp) * 10 + this.bank * 2;
      this.phase = 'won';
      this.emit('won', {});
    }
  }

  // The archer on each watchtower shoots at any player who comes close.
  updateForts(dt) {
    for (const f of this.forts) {
      f.flash = Math.max(0, f.flash - dt);
      if (f.kind !== 'watch' || f.hp <= 0) continue;
      f.cd -= dt;
      f.aimAnim = Math.max(0, f.aimAnim - dt * 2.5);
      let prey = null, pd = FORT.watch.range;
      if (this.phase === 'wave') {
        for (const p of this.players) {
          if (p.dizzy > 0) continue;
          const d = Math.hypot(p.x - f.x, p.z - f.z);
          if (d < pd) { pd = d; prey = p; }
        }
      }
      if (!prey) { f.draw = 0; continue; }
      f.yaw = turnToward(f.yaw, yawTo(prey.x - f.x, prey.z - f.z), 6 * dt);
      if (f.draw > 0) {
        f.draw -= dt;
        f.aimAnim = Math.max(f.aimAnim, 0.5);
        if (f.draw <= 0) {
          f.draw = 0;
          f.cd = FORT.watch.every;
          f.aimAnim = 1;
          this.shootArrow(f, prey, true, FORT.watch.height);
        }
      } else if (f.cd <= 0) {
        f.draw = ARROW.aimTime;
      }
    }
  }

  updateFogs(dt) {
    for (const f of this.fogs) f.t += dt;
    if (this.fogs.some((f) => f.t >= f.life)) this.fogs = this.fogs.filter((f) => f.t < f.life);
  }

  // ---------------------------------------------------------------- puffs

  updatePuffs(dt) {
    for (const f of this.puffs) {
      const x0 = f.x, z0 = f.z;
      f.x += f.vx * dt; f.z += f.vz * dt; f.y += f.vy * dt;
      f.life -= dt;
      if (f.life <= 0 || f.y < 0) { f.done = true; continue; }
      const sx = f.x - x0, sz = f.z - z0;
      const sl2 = sx * sx + sz * sz || 1e-6;
      // Closest point on this step's path to a circle.
      const near = (cx, cz) => {
        let t = ((cx - x0) * sx + (cz - z0) * sz) / sl2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        return Math.hypot(x0 + sx * t - cx, z0 + sz * t - cz);
      };
      let hit = null, hd = Infinity;
      for (const o of this.orcs) {
        if (o.hp <= 0) continue;
        if (near(o.x, o.z) > o.def.radius + PUFF.radius) continue;
        const d = Math.hypot(o.x - x0, o.z - z0);
        if (d < hd) { hd = d; hit = o; }
      }
      for (const o of this.forts) {
        if (o.hp <= 0) continue;
        if (near(o.x, o.z) > o.def.radius + PUFF.radius) continue;
        const d = Math.hypot(o.x - x0, o.z - z0);
        if (d < hd) { hd = d; hit = o; }
      }
      if (hit) {
        f.done = true;
        this.hit(hit, PUFF.damage, f.owner);
        this.emit('puffHit', { player: f.owner, x: f.x, z: f.z, y: f.y });
        continue;
      }
      for (const ob of this.obstacles) {
        if (near(ob.x, ob.z) < ob.r * 0.85) {
          f.done = true;
          this.emit('puffMiss', { x: f.x, z: f.z, y: f.y });
          break;
        }
      }
      // Fluff sails over a low wall, but not over the fort's fence.
      if (!f.done && this.fenceBetween(x0, z0, f.x, f.z)) {
        f.done = true;
        this.emit('puffMiss', { x: f.x, z: f.z, y: f.y });
      }
    }
    if (this.puffs.some((f) => f.done)) this.puffs = this.puffs.filter((f) => !f.done);
  }

  // ---------------------------------------------------------------- beans

  updateBeans(dt) {
    for (const b of this.beans) {
      b.age += dt;
      let best = null, bd = Infinity;
      for (const p of this.players) {
        if (p.dizzy > 0) continue;
        const d = Math.hypot(p.x - b.x, p.z - b.z);
        if (d < bd) { bd = d; best = p; }
      }
      if (!best) continue;
      if (bd < PLAYER.grab) {
        b.done = true;
        this.bank += b.value;
        best.stats.beans += b.value;
        this.emit('bean', { player: best.index, value: b.value });
        continue;
      }
      if (b.homing || bd < PLAYER.magnet) {
        const sp = (b.homing ? 26 : 11) * dt;
        b.x += ((best.x - b.x) / bd) * Math.min(sp, bd);
        b.z += ((best.z - b.z) / bd) * Math.min(sp, bd);
      }
    }
    if (this.beans.some((b) => b.done)) this.beans = this.beans.filter((b) => !b.done);
  }
}
