// The whole game, with no graphics or sound. It runs the same in a browser and in Node,
// which lets tests and bots play it.
//
// Coordinates: the ground is the x/z plane and the unicorn's home is the origin.
// A yaw of 0 faces -z. Turning left raises yaw. forward = (-sin yaw, -cos yaw).

import { makeRng } from './rng.js';
import {
  TAU, ARENA, TIMING, UNICORN, PLAYER, PUFF, ORCS, DRAGONS, DRAGON_ORDER, TOWER, WAVES,
  DIFFICULTY, ANIMALS,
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

function makeObstacles(rng) {
  const kinds = [
    { kind: 'tomb', r: 0.7 },
    { kind: 'tomb', r: 0.7 },
    { kind: 'rock', r: 1.2 },
    { kind: 'stump', r: 0.85 },
    { kind: 'tree', r: 0.8 },
  ];
  const list = [];
  let tries = 0;
  while (list.length < 11 && tries++ < 400) {
    const k = rng.pick(kinds);
    const ang = rng.range(0, TAU);
    const rad = rng.range(10, ARENA.radius - 4);
    const x = Math.sin(ang) * rad;
    const z = Math.cos(ang) * rad;
    if (list.some((o) => Math.hypot(o.x - x, o.z - z) < 7)) continue;
    list.push({ kind: k.kind, r: k.r, x, z, rot: rng.range(0, TAU), size: rng.range(0.9, 1.2) });
  }
  return list;
}

export class Game {
  constructor({ players = [{}], difficulty = 'normal', seed = 12345 } = {}) {
    this.rng = makeRng(seed);
    this.seed = seed;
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

    this.obstacles = makeObstacles(this.rng);
    const n = Math.max(1, players.length);
    this.countScale = (0.55 + 0.45 * n) * this.diff.count;
    this.players = players.map((p, i) => {
      const ang = (i / n) * TAU + Math.PI;
      const x = Math.sin(ang) * 6.5;
      const z = Math.cos(ang) * 6.5;
      return {
        index: i,
        animal: p.animal || ANIMALS[i % ANIMALS.length],
        x, z, yaw: yawTo(x, z), // face away from the unicorn
        vx: 0, vz: 0, kx: 0, kz: 0, turnVel: 0,
        hp: PLAYER.maxHp, sinceHurt: 99, hurtFlash: 0, invuln: 0,
        dizzy: 0, help: 0, helping: -1,
        fireCd: 0, throwAnim: 0, aimLock: false,
        dragon: i % DRAGON_ORDER.length, prevSwap: false, prevBuild: false, buildHeld: false, preview: null,
        walk: 0, speedNow: 0,
        stats: { kills: 0, beans: 0, built: 0, helps: 0, dizzies: 0 },
      };
    });

    this.orcs = [];
    this.towers = [];
    this.puffs = [];
    this.shots = [];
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

  // Advance the game by dt seconds. inputs[i] drives players[i]:
  // { move, strafe, turn, fire, build, swap }.
  step(dt, inputs = []) {
    if (this.over) return;
    this.time += dt;
    this.updatePhase(dt, inputs);
    for (const p of this.players) p.helping = -1;
    for (const p of this.players) this.updatePlayer(p, inputs[p.index] || {}, dt);
    this.updateUnicorn(dt);
    this.updateTowers(dt);
    this.updateOrcs(dt);
    this.updatePuffs(dt);
    this.updateShots(dt);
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
      if (this.phaseTimer <= 0) this.startWave(this.wave + 1);
    } else if (this.phase === 'wave') {
      this.waveClock += dt;
      while (this.spawnQueue.length && this.spawnQueue[0].t <= this.waveClock) {
        this.spawnOrc(this.spawnQueue.shift());
      }
      if (!this.spawnQueue.length && !this.orcs.length) this.waveCleared();
    }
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

  spawnOrc({ type, angle }) {
    const def = ORCS[type];
    const hpScale = this.diff.hp * (def.boss ? 0.6 + 0.4 * this.players.length : 1 + 0.1 * this.wave);
    const rad = ARENA.spawnRadius + this.rng.range(0, 3);
    const x = Math.sin(angle) * rad;
    const z = Math.cos(angle) * rad;
    const maxHp = Math.max(1, Math.round(def.hp * hpScale));
    const orc = {
      id: this.nextId++, type, def, x, z, yaw: yawTo(-x, -z),
      vx: 0, vz: 0, kx: 0, kz: 0,
      hp: maxHp, maxHp,
      stun: 0, slowT: 0, slow: 1, attackCd: 0, bonkCd: 0, roarCd: 6,
      attackAnim: 0, attacking: false, flash: 0, walk: this.rng.range(0, 6), age: 0,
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
      p.speedNow = 0; p.turnVel = 0;
      p.aimLock = false; p.preview = null; p.buildHeld = false; p.prevBuild = false; p.prevSwap = false;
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
    p.walk += p.speedNow * dt;

    if (p.sinceHurt > PLAYER.regenDelay) p.hp = Math.min(PLAYER.maxHp, p.hp + PLAYER.regen * dt);

    const target = this.findAimTarget(p);
    p.aimLock = !!target;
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

  collidePlayer(p) {
    const r = PLAYER.radius;
    for (const o of this.obstacles) pushOut(p, o.x, o.z, o.r + r);
    for (const t of this.towers) pushOut(p, t.x, t.z, TOWER.radius + r);
    pushOut(p, this.unicorn.x, this.unicorn.z, UNICORN.radius + r);
    for (const o of this.orcs) if (o.hp > 0) pushOut(p, o.x, o.z, o.def.radius + r - 0.15);
    const d = Math.hypot(p.x, p.z);
    const max = ARENA.radius - r;
    if (d > max) { p.x *= max / d; p.z *= max / d; }
  }

  // Aim help: find the orc closest to the middle of the player's view.
  findAimTarget(p) {
    let best = null, bestScore = Infinity;
    for (const o of this.orcs) {
      if (o.hp <= 0) continue;
      const dx = o.x - p.x, dz = o.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > PUFF.aimRange || d < 0.05) continue;
      const ang = Math.abs(wrapAngle(yawTo(dx, dz) - p.yaw));
      if (ang > PUFF.aimCone + Math.atan2(o.def.radius, d)) continue;
      const s = ang + d * 0.004;
      if (s < bestScore) { bestScore = s; best = o; }
    }
    return best;
  }

  firePuff(p, target) {
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    const x = p.x + fx * 0.5 + rx * 0.22;
    const z = p.z + fz * 0.5 + rz * 0.22;
    const y = 0.8;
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
      return { mode: 'upgrade', tower: near, type: near.type, x: near.x, z: near.z, ok, reason: ok ? null : 'beans', cost, range: def.range[near.level + 1] };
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
    if (pv.mode === 'upgrade') {
      pv.tower.level++;
      this.emit('towerUpgraded', { player: p.index, x: pv.x, z: pv.z, dragon: pv.type, level: pv.tower.level });
    } else {
      this.towers.push({
        id: this.nextId++, type: pv.type, level: 0, x: pv.x, z: pv.z,
        cd: 0.5, aimYaw: yawTo(pv.x, pv.z), fireAnim: 0, scared: 0, age: 0, owner: p.index,
      });
      this.emit('towerBuilt', { player: p.index, x: pv.x, z: pv.z, dragon: pv.type });
    }
    p.preview = this.buildPreview(p);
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
    if (this.phase !== 'wave') u.hp = Math.min(u.maxHp, u.hp + UNICORN.regen * dt);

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

  updateTowers(dt) {
    for (const t of this.towers) {
      t.cd -= dt;
      t.age += dt;
      t.fireAnim = Math.max(0, t.fireAnim - dt * 3);
      t.scared = Math.max(0, t.scared - dt);
      const def = DRAGONS[t.type];
      const L = t.level;
      const range = def.range[L];
      let best = null, bd = Infinity;
      for (const o of this.orcs) {
        if (o.hp <= 0) continue;
        const d = Math.hypot(o.x - t.x, o.z - t.z);
        if (d > range + o.def.radius) continue;
        if (def.minRange && d < def.minRange) continue;
        const home = Math.hypot(o.x, o.z);
        if (home < bd) { bd = home; best = o; }
      }
      if (best) t.aimYaw = turnToward(t.aimYaw, yawTo(best.x - t.x, best.z - t.z), 6 * dt);
      if (!best || t.scared > 0 || t.cd > 0) continue;
      t.cd = def.cooldown[L];
      t.fireAnim = 1;
      const top = 2.5 + L * 0.2;
      if (t.type === 'ember') {
        this.shots.push({
          id: this.nextId++, kind: 'fire', x: t.x, z: t.z, y: top, target: best,
          tx: best.x, tz: best.z, ty: best.def.scale, speed: 26, damage: def.damage[L], level: L,
        });
        this.emit('emberShot', { x: t.x, z: t.z });
      } else if (t.type === 'frost') {
        for (const o of this.orcs) {
          if (o.hp <= 0) continue;
          if (Math.hypot(o.x - t.x, o.z - t.z) > range + o.def.radius) continue;
          o.slowT = def.slowTime;
          o.slow = Math.min(o.slowT > 0 ? o.slow : 1, o.def.boss ? 0.5 + def.slow[L] * 0.5 : def.slow[L]);
          this.damageOrc(o, def.damage[L], -1);
        }
        this.emit('frostPulse', { x: t.x, z: t.z, range });
      } else {
        const fl = def.flight;
        this.shots.push({
          id: this.nextId++, kind: 'bomb', sx: t.x, sz: t.z, sy: top,
          tx: best.x + best.vx * fl, tz: best.z + best.vz * fl,
          x: t.x, z: t.z, y: top, t: 0, dur: fl, damage: def.damage[L], splash: def.splash[L], level: L,
        });
        this.emit('bombShot', { x: t.x, z: t.z });
      }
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
          if (s.target && s.target.hp > 0) this.damageOrc(s.target, s.damage, -1);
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
    dx += ax; dz += az;
    const l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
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

      const dist = Math.hypot(o.x, o.z) || 1e-4;
      const reach = UNICORN.radius + def.radius + 0.4;
      let tvx = 0, tvz = 0;
      o.attacking = false;
      if (o.stun <= 0) {
        if (dist > reach) {
          const [dx, dz] = this.steer(o, -o.x / dist, -o.z / dist);
          const sp = def.speed * o.slow * this.diff.speed;
          tvx = dx * sp; tvz = dz * sp;
        } else {
          o.attacking = true;
          if (o.attackCd <= 0) {
            o.attackCd = def.hitEvery;
            o.attackAnim = 1;
            this.hurtUnicorn(def.hit * this.diff.damage, o);
          }
        }
        if (def.boss) {
          o.roarCd -= dt;
          if (o.roarCd <= 0) {
            const near = this.towers.filter((t) => Math.hypot(t.x - o.x, t.z - o.z) < 14);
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
      else if (o.attacking) o.yaw = turnToward(o.yaw, yawTo(-o.x, -o.z), 8 * dt);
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
      if (!o.def.boss) for (const t of this.towers) pushOut(o, t.x, t.z, TOWER.radius + r);
      pushOut(o, 0, 0, UNICORN.radius + r);
    }

    for (const p of this.players) {
      if (p.dizzy > 0 || p.invuln > 0) continue;
      for (const o of orcs) {
        if (o.hp <= 0 || o.stun > 0 || o.bonkCd > 0) continue;
        if (Math.hypot(o.x - p.x, o.z - p.z) > o.def.radius + PLAYER.radius + 0.35) continue;
        o.bonkCd = 1.1;
        o.attackAnim = 1;
        this.hurtPlayer(p, o.def.bonk * this.diff.damage, o);
        break;
      }
    }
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
      if (hit) {
        f.done = true;
        this.damageOrc(hit, PUFF.damage, f.owner);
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
