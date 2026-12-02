// The whole game, with no graphics or sound. It runs the same in a browser and in Node,
// which lets tests and bots play it.
//
// Coordinates: the ground is the x/z plane and the unicorn's home is the origin.
// A yaw of 0 faces -z. Turning left raises yaw. forward = (-sin yaw, -cos yaw).

import { makeRng } from './rng.js';
import {
  TAU, ARENA, TIMING, CHOICE, UNICORN, PLAYER, POWERS, PUFF, PET_FLUFF, ORCS, RIDER, ARROW, MAGE, NECRO, LEADER,
  ENGINEER, FORMATION, DRAGONS, DRAGON_ORDER, START_DRAGONS, BABY, BARRICADE, UPGRADES, UPGRADE_ORDER, TRICKS, TOWER,
  SIDEKICK, SUPER, WAVES, WAVE_HP, DIFFICULTY, ANIMALS, PLACES, WALL, MODES, FORT, TEAM, DELVE, CAMERA,
  SAPPER, GIANT, CHARGE, CANNON, CUSHION, POWERUPS, POWERUP_ORDER, TERRAIN,
} from './config.js';
import { Maze } from './maze.js';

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

// Plain ground: nothing slows anybody down, and there is plenty of grip. See Game.groundFor.
const FLAT = { kind: null, speed: 1, grip: 1, patch: null };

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
function makeWalls(rng, storm, home) {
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
      kind: 'wall', r: WALL.radius, h: WALL.height, hp: WALL.hp, maxHp: WALL.hp, seed: rng.range(0, 100),
      ax: cx - ux * half, az: cz - uz * half, bx: cx + ux * half, bz: cz + uz * half,
    };
    if (Math.max(Math.hypot(w.ax, w.az), Math.hypot(w.bx, w.bz)) > ARENA.radius - 5) continue;
    if (storm && wallDist(w, gate.x, gate.z) < FORT.keepOut) continue;
    if (storm && wallDist(w, FORT.keep.x, FORT.keep.z) < FORT.fence.ring + 3) continue; // not in the yard, or through the fence
    if (storm && FORT.watch.spots.some(([x, z]) => wallDist(w, x, z) < 6)) continue;
    if (wallDist(w, home.x, home.z) < 9) continue; // room around the unicorn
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

// One part of a fort. `hpScale` is how tough it is next to the numbers in FORT.
function makeFort(game, kind, x, z, hpScale) {
  const spec = FORT[kind];
  const hp = Math.max(1, Math.round(spec.hp * hpScale));
  return {
    id: game.nextId++, fort: true, kind, x, z, vx: 0, vz: 0, hp, maxHp: hp, flash: 0,
    def: { name: spec.name, radius: spec.radius, scale: spec.scale, score: spec.score, beans: spec.beans, hit: 2 },
    open: kind !== 'keep', // the keep, and the towers in the yard, cannot be reached until the gate is down
    yaw: yawTo(-x, -z), cd: (spec.every || 0) * game.rng.range(0.4, 1), draw: 0, aimAnim: 0,
  };
}

// What the ground does, in Guard the Unicorn: tar pits, and whatever else the place has.
// Each is a round patch: { kind, x, z, r }. They keep clear of stones, walls, and the unicorn.
function makeTerrain(rng, kinds, walls, obstacles, home) {
  const list = [];
  let tries = 0;
  for (const kind of kinds) {
    const T = TERRAIN[kind];
    while (tries++ < 900) {
      const ang = rng.range(0, TAU), rad = rng.range(TERRAIN.ring[0], TERRAIN.ring[1]);
      const r = rng.range(T.r[0], T.r[1]);
      const x = home.x + Math.sin(ang) * rad, z = home.z + Math.cos(ang) * rad;
      if (Math.hypot(x, z) > ARENA.radius - r - 3) continue;
      if (list.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + TERRAIN.apart)) continue;
      if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 1)) continue;
      if (walls.some((w) => wallDist(w, x, z) < w.r + r + 1)) continue;
      list.push({ id: list.length + 1, kind, x, z, r, rot: rng.range(0, TAU), fire: 0, rest: 0, tick: 0, cd: T.every ? rng.range(T.every[0], T.every[1]) : 0, warn: 0 });
      break;
    }
  }
  return list;
}

// The parts of the fort that can be knocked down. Each one can be aimed at and hit like an orc.
function makeForts(game, hpScale) {
  const make = (kind, x, z) => makeFort(game, kind, x, z, hpScale);
  const gate = gateSpot();
  const inYard = ([x, z]) => {
    const f = make('watch', x, z);
    f.yard = true;
    f.open = false;
    return f;
  };
  // The trebuchets stand in the yard too.
  const treb = ([x, z]) => {
    const f = make('treb', x, z);
    f.yard = true;
    f.open = false;
    f.cd = FORT.treb.first * game.rng.range(0.8, 1.3);
    f.yaw = 0;
    f.flung = 0;
    return f;
  };
  return [
    ...FORT.watch.spots.map(([x, z]) => make('watch', x, z)),
    ...FORT.watch.yard.map(inYard),
    ...FORT.treb.spots.map(treb),
    make('gate', gate.x, gate.z),
    make('keep', FORT.keep.x, FORT.keep.z),
  ];
}

function makeObstacles(rng, kinds, walls, storm, home) {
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
    if (storm && Math.hypot(x - FORT.keep.x, z - FORT.keep.z) < FORT.fence.ring + 2 + k.r) continue;
    if (storm && FORT.watch.spots.some(([wx, wz]) => Math.hypot(x - wx, z - wz) < 6)) continue;
    if (Math.hypot(x - home.x, z - home.z) < 10) continue;
    list.push({ kind: k.kind, r: k.r, h: k.h, x, z, rot: rng.range(0, TAU), size: rng.range(0.9, 1.2) });
  }
  return list;
}

export class Game {
  // `upgrades` lists upgrades the team has from the start. A normal game starts with none.
  constructor({ players = [{}], difficulty = 'normal', seed = 12345, place = 'forest', mode = 'guard', upgrades = [] } = {}) {
    this.rng = makeRng(seed);
    // Dice of their own for powerups and the like, so that the orcs of a seed come as they always did.
    this.luck = makeRng(seed * 13 + 977);
    this.seed = seed;
    this.place = PLACES[place] ? place : 'forest';
    this.mode = MODES[mode] ? mode : 'guard';
    this.storm = this.mode === 'storm';
    this.delve = this.mode === 'delve';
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
    this.upgrades = []; // the upgrades the team has picked, in order
    this.choice = null; // the vote on the next upgrade, while one is going on
    this.pendingChoice = 0; // votes that are owed
    this.wallsVersion = 0; // goes up whenever a wall or barricade changes, so the renderer can tell
    this.squads = [];
    this.squadSeq = { foot: 0, sneak: 0, pack: 0 };
    this.traps = []; // bear traps the engineers have set
    this.planSeq = 0; // which of the engineers' plans comes next

    // Inside the keep there is a maze, and the team starts at the way in.
    this.maze = this.delve ? new Maze(this.rng) : null;
    // How big the world is: the clearing, or inside the keep, a round big enough to hold the maze.
    const reach = this.maze ? Math.ceil(this.maze.half * Math.SQRT2 + 1.5) : 0;
    this.arena = this.maze ? { radius: reach, spawnRadius: reach + 5 } : ARENA;
    // Where the unicorn stands: the middle of the clearing, or well back from the fort in a raid.
    // Inside the keep it is where the team comes in, and the unicorn itself waits outside.
    this.home = this.storm ? { x: FORT.home.x, z: FORT.home.z } : this.delve ? this.maze.center(this.maze.start.i, this.maze.start.j) : { x: 0, z: 0 };
    // What this place does for the team, and to it. Every number is something to multiply by.
    const P = PLACES[this.place];
    this.fx = { zapRange: 1, aimRange: 1, dragonRange: 1, uniRegen: 1, chillTime: 1, orcHp: 1, fire: 1, orcSpeed: 1 };
    for (const part of [P.buff, P.debuff]) {
      for (const [k, v] of Object.entries(part || {})) if (typeof v === 'number') this.fx[k] = (this.fx[k] ?? 1) * v;
    }
    this.orcPace = this.diff.speed * this.fx.orcSpeed;

    this.unicorn = {
      x: this.home.x, z: this.home.z, yaw: 0, hp: UNICORN.maxHp, maxHp: UNICORN.maxHp,
      zapCd: 2, ramCd: 3, ram: null, hurtFlash: 0, zapAnim: 0, hic: 0, hicCd: UNICORN.hiccup.first, hics: 0, hicLeft: 0,
    };

    const n = Math.max(1, players.length);
    this.countScale = (0.55 + 0.45 * n) * this.diff.count;
    this.walls = this.delve ? this.stoneWalls() : makeWalls(this.rng, this.storm, this.home);
    this.obstacles = this.delve ? [] : makeObstacles(this.rng, PLACES[this.place].obstacles, this.walls, this.storm, this.home);
    // Storm the Fortress: the fort, its fence, and the war parties that come out of it.
    this.fortHp = (0.55 + 0.45 * n) * this.diff.hp * this.diff.raid.fort;
    this.forts = this.storm ? makeForts(this, this.fortHp) : [];
    if (this.storm) this.walls.push(...makeFence());
    this.partyTimer = 0;
    this.lastStand = false;
    this.breached = false; // true once the keep's door is down, and the way in is open
    this.players = players.map((p, i) => {
      const ang = (i / n) * TAU + Math.PI;
      const spread = this.delve ? 2.3 : 6.5; // indoors, everybody fits in the first cell, round the unicorn
      const ox = Math.sin(ang) * spread, oz = Math.cos(ang) * spread;
      const x = this.home.x + ox, z = this.home.z + oz;
      const animal = POWERS[p.animal] ? p.animal : ANIMALS[i % ANIMALS.length];
      const maxHp = Math.round(PLAYER.maxHp * (POWERS[animal].hp || 1));
      return {
        index: i,
        animal,
        x, z, yaw: this.delve ? 0 : yawTo(ox, oz), // face away from the unicorn, or into the keep
        y: 0, vy: 0, jumpBuf: 0, prevJump: false, // y is the height of the feet above the ground
        vx: 0, vz: 0, kx: 0, kz: 0, turnVel: 0,
        hp: maxHp, maxHp, sinceHurt: 99, hurtFlash: 0, invuln: 0,
        dizzy: 0, help: 0, helping: -1, helpBy: -1, // helpBy: who last threw fluff to get this player up
        fireCd: 0, throwAnim: 0, aimLock: false, aimTarget: null, aimFriend: null, thrown: 0,
        pick: START_DRAGONS[0], // what the build button builds: a kind of dragon, or 'barricade'
        prevSwap: false, prevBuild: false, buildHeld: false, preview: null,
        powerCd: 0, prevPower: false, powerAnim: 0, thump: false,
        trapped: 0, // seconds a bear trap will hold on for
        riding: null, // the number of the super dragon this player is on
        manning: null, // the number of the cannon this player is in
        aimDist: CANNON.start, // how far off that cannon is aimed
        boost: { zoom: 0, storm: 0, mega: 0 }, // seconds left of each powerup that lasts
        bubble: 0, bubbleT: 0, // knocks a bubble will still soak up, and how long it lasts
        heavy: 0, // seconds of heavy paws, after a mage's bolt
        inTar: false, sprung: 0,
        voteFire: false, voteTurn: 0,
        walk: 0, speedNow: 0,
        stats: { kills: 0, beans: 0, built: 0, helps: 0, dizzies: 0, sidekicks: 0, supers: 0, smashed: 0, powers: 0, rides: 0, powerups: 0 },
      };
    });

    this.orcs = [];
    this.towers = [];
    this.sidekicks = [];
    this.supers = [];
    this.babies = [];
    this.puffs = [];
    this.shots = [];
    this.arrows = [];
    this.yarns = [];
    this.decoys = [];
    this.fogs = [];
    this.beans = [];
    this.bolts = []; // the magic that mages throw
    this.shells = []; // what a bombard tower lobs
    this.flung = []; // orcs in the air, on their way from a trebuchet
    this.cannons = []; // fluff cannons the team has built
    this.cushions = []; // and whoopee cushions
    this.powerups = [];
    this.powerT = POWERUPS.every * 0.5; // seconds until the next powerup turns up by itself
    this.drops = 1; // how often orcs drop powerups, next to the chances in POWERUPS: 0 is never
    this.spikes = []; // inside the keep: see fillKeep
    this.fountains = [];
    // What the ground does. It has dice of its own, so that the walls and stones of a seed stay where they were.
    this.terrain = this.mode === 'guard' ? makeTerrain(makeRng(seed * 7 + 4099), PLACES[this.place].terrain || [], this.walls, this.obstacles, this.home) : [];
    if (this.delve) this.fillKeep();
    for (const id of upgrades) this.applyUpgrade(id);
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

  // True for a player who has walked in through the keep's doorway.
  insideKeep(p) {
    const K = FORT.keep;
    return Math.hypot(p.x - K.x, p.z - K.z) < K.radius - 1.5;
  }

  // Where orcs are coming from right now: spots at the tree line, or the fort's gate.
  spawnMarks() {
    if (this.storm) {
      const g = gateSpot();
      return [{ x: g.x, z: g.z + 1.5 }];
    }
    return this.gates.map((a) => ({ x: Math.sin(a) * (this.arena.radius + 2), z: Math.cos(a) * (this.arena.radius + 2) }));
  }

  // Advance the game by dt seconds. inputs[i] drives players[i]:
  // { move, strafe, turn, fire, build, swap, jump, power }.
  step(dt, inputs = []) {
    if (this.over) return;
    // Everything stands still while the team votes on an upgrade.
    if (this.choice) { this.updateChoice(dt, inputs); return; }
    this.time += dt;
    this.updatePhase(dt, inputs);
    for (const p of this.players) p.helping = -1;
    for (const p of this.players) this.updatePlayer(p, inputs[p.index] || {}, dt);
    this.updateUnicorn(dt);
    this.updateTowers(dt);
    this.updateSidekicks(dt);
    this.updateSupers(dt);
    this.updateSquads(dt);
    this.updateOrcs(dt);
    this.updateBabies(dt);
    this.updateForts(dt);
    this.updateTraps(dt);
    this.updateTerrain(dt);
    this.updateCannons(dt);
    this.updateCushions();
    this.updatePuffs(dt);
    this.updateShots(dt);
    this.updateShells(dt);
    this.updateFlung(dt);
    this.updateBolts(dt);
    this.updateArrows(dt);
    this.updateYarns(dt);
    this.updateDecoys(dt);
    this.updateFogs(dt);
    this.updateBeans(dt);
    this.updatePowerups(dt);
    if (this.orcs.some((o) => o.hp <= 0)) this.orcs = this.orcs.filter((o) => o.hp > 0);
    if (this.delve) this.updateDelve(dt);
    // A raid is won by getting inside the keep, once its door is down.
    if (this.breached && !this.over) {
      const first = this.players.find((p) => p.dizzy <= 0 && p.riding == null && this.insideKeep(p));
      if (first) {
        this.score += Math.round(this.unicorn.hp) * 10 + this.bank * 2;
        this.phase = 'won';
        this.emit('inside', { player: first.index, x: first.x, z: first.z });
        this.emit('won', {});
      }
    }
    if (this.unicorn.hp <= 0 && this.phase !== 'lost') {
      this.unicorn.hp = 0;
      this.phase = 'lost';
      this.emit('lost', {});
    }
    if (this.pendingChoice > 0 && !this.over) {
      this.pendingChoice--;
      this.offerChoice();
    }
  }

  // ------------------------------------------------------------- upgrades

  has(id) {
    return this.upgrades.includes(id);
  }

  // Everything a player can build right now, in the order the swap button steps through it.
  // With a player given, the list has that player's super dragon in it, when they can make one.
  buildList(p = null) {
    const list = DRAGON_ORDER.filter((t) => START_DRAGONS.includes(t) || this.has(t));
    // A cannon lobs its fluff high, and there is a roof inside the keep.
    if (!this.delve) list.push('cannon');
    list.push('cushion');
    if (this.has('barricade')) list.push('barricade');
    if (p && this.canMerge(p)) list.push('super');
    if (p && this.canRide(p)) list.push('ride');
    if (p && this.canBash(p)) list.push('bash');
    return list;
  }

  // The super dragon that would come if this player whistled: the nearest one with nobody on
  // it and nobody waiting for it. Null when there is none, or the player is riding already.
  freeSuper(p) {
    if (p.riding != null) return null;
    let best = null, bd = Infinity;
    for (const s of this.supers) {
      if (s.rider != null || s.fetch != null) continue;
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  canRide(p) {
    return !!this.freeSuper(p);
  }

  // The super dragon a player is on, if any.
  mount(p) {
    return p.riding == null ? null : this.supers.find((s) => s.id === p.riding) || null;
  }

  // True when this player leads a full set of sidekicks, and the team has room for a super dragon.
  canMerge(p) {
    return this.supers.length < this.superRoom() && this.sidekicksOf(p) >= SUPER.needs;
  }

  // How many sidekicks each player can lead, and how many super dragons the team can have.
  // Upgrades make room for more.
  petRoom() {
    return SIDEKICK.perPlayer + (this.has('whisperer') ? TRICKS.whisperer.more : 0);
  }

  superRoom() {
    return SUPER.max + (this.has('flock') ? TRICKS.flock.more : 0);
  }

  // How much farther this team's animal powers reach. Big Finish stretches them.
  encore() {
    return this.has('encore') ? TRICKS.encore.reach : 1;
  }

  // Piggy Bank: a few beans on top of what the team has saved, whenever it earns an upgrade.
  payInterest() {
    if (!this.has('piggy')) return;
    const beans = Math.min(TRICKS.piggy.max, Math.floor(this.bank / TRICKS.piggy.per));
    if (beans <= 0) return;
    this.bank += beans;
    this.emit('interest', { beans });
  }

  // The upgrades that could be offered next: not picked yet, and with everything they need.
  openUpgrades() {
    return UPGRADE_ORDER.filter((id) => !this.has(id) && (UPGRADES[id].needs || []).every((n) => this.has(n)));
  }

  // Put a few upgrades to the vote. Returns false if there are none left.
  offerChoice() {
    const pool = this.openUpgrades();
    if (!pool.length) return false;
    const options = [];
    const take = (id) => { options.push(id); pool.splice(pool.indexOf(id), 1); };
    // While there is a new dragon to be had, one is always on offer.
    const dragons = pool.filter((id) => UPGRADES[id].kind === 'dragon');
    if (dragons.length) take(this.rng.pick(dragons));
    while (options.length < CHOICE.offers && pool.length) take(this.rng.pick(pool));
    options.sort((a, b) => UPGRADE_ORDER.indexOf(a) - UPGRADE_ORDER.indexOf(b));
    const middle = Math.floor((options.length - 1) / 2);
    this.choice = {
      options, timer: CHOICE.time, age: 0,
      picks: this.players.map(() => middle), // the card each player has their marker on
      locked: this.players.map(() => false),
    };
    for (const p of this.players) { p.voteFire = true; p.voteTurn = 0; }
    this.emit('choice', { options: options.slice() });
    return true;
  }

  // Each player turns left or right to move their marker, and throws to lock in their vote.
  updateChoice(dt, inputs) {
    const c = this.choice;
    c.age += dt;
    c.timer -= dt;
    const n = c.options.length;
    for (const p of this.players) {
      const inp = inputs[p.index] || {};
      const lean = Math.abs(inp.turn || 0) >= Math.abs(inp.strafe || 0) ? inp.turn || 0 : inp.strafe || 0;
      const turn = lean > 0.5 ? 1 : lean < -0.5 ? -1 : 0;
      if (!c.locked[p.index]) {
        if (turn && turn !== p.voteTurn) {
          c.picks[p.index] = (c.picks[p.index] + turn + n) % n;
          this.emit('choiceMove', { player: p.index });
        }
        if (inp.fire && !p.voteFire && c.age >= CHOICE.grace) {
          c.locked[p.index] = true;
          this.emit('choiceLock', { player: p.index });
        }
      }
      p.voteTurn = turn;
      p.voteFire = !!inp.fire;
    }
    if (c.locked.every(Boolean) || c.timer <= 0) this.resolveChoice();
  }

  // The upgrade with the most votes wins. A tie is settled by a coin toss.
  resolveChoice() {
    const c = this.choice;
    const votes = c.options.map((_, i) => c.picks.filter((k) => k === i).length);
    const most = Math.max(...votes);
    const id = this.rng.pick(c.options.filter((_, i) => votes[i] === most));
    this.choice = null;
    this.applyUpgrade(id);
    this.emit('upgrade', { id });
  }

  applyUpgrade(id) {
    if (!UPGRADES[id] || this.has(id)) return;
    this.upgrades.push(id);
    const u = this.unicorn;
    if (id === 'hide') {
      u.maxHp = Math.round(UNICORN.maxHp * TRICKS.hide.hp);
      u.hp = Math.min(u.maxHp, u.hp + TRICKS.hide.heal);
    } else if (id === 'spikes') {
      for (const w of this.walls) {
        if (w.kind !== 'barricade') continue;
        w.hp += BARRICADE.spikedHp - w.maxHp;
        w.maxHp = BARRICADE.spikedHp;
        w.spiked = true;
      }
      this.wallsVersion++;
    } else if (id === 'sharp') {
      this.fx.dragonRange *= TRICKS.sharp.range;
    }
  }

  // ---------------------------------------------------------------- waves

  updatePhase(dt, inputs) {
    if (this.delve) return; // inside the keep there are no waves: see updateDelve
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
          this.partyTimer = this.diff.raid.every * (this.players.length === 1 ? FORT.alone : 1);
          // Past the end of the list, the last party comes again, with more orcs in it every time.
          const last = FORT.parties.length - 1;
          this.sendParty(FORT.parties[Math.min(this.wave + 1, last)], this.wave + 1, 1 + FORT.grow * Math.max(0, this.wave + 1 - last));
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
  // `more` makes the party bigger: 1.5 is half as many orcs again.
  sendParty(groups, index = -1, more = 1) {
    if (index >= 0) this.wave = index;
    const gate = gateSpot();
    for (const group of groups) {
      const boss = ORCS[group.type].boss;
      const count = boss ? group.count : Math.max(1, Math.round(group.count * this.countScale * more));
      const every = boss ? group.every : group.every / Math.max(0.6, this.countScale);
      for (let i = 0; i < count; i++) {
        this.spawnQueue.push({
          t: this.waveClock + group.at + i * every,
          type: group.type,
          gate: 0,
          x: gate.x + this.rng.range(-1.6, 1.6),
          z: gate.z + FORT.gate.radius + 0.7 + this.rng.range(0, 1.6),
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
    this.squadSeq = { foot: 0, sneak: 0, pack: 0 };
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
          gate: group.gate % this.gates.length,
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
  // One that comes with a `gate` number joins a squad there. The rest make their own way.
  spawnOrc({ type, angle, x, z, gate, tough: tougher }) {
    const def = ORCS[type];
    // Orcs get tougher as the game goes on: see WAVE_HP. In a raid it is a little with every war party.
    const w = Math.max(0, Math.min(this.wave, WAVE_HP.each.length - 1));
    const tough = this.storm ? 1 + 0.1 * Math.max(0, Math.min(this.wave, FORT.toughest)) : WAVE_HP.each[w] * (1 + WAVE_HP.team[w] * Math.sqrt(this.players.length - 1));
    const hpScale = this.diff.hp * this.fx.orcHp * (def.boss ? (0.6 + 0.4 * this.players.length) * (this.storm ? FORT.chiefHp : this.delve ? DELVE.chiefHp : 1) : tougher || tough);
    if (x == null) {
      const rad = this.arena.spawnRadius + this.rng.range(0, 3);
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
      touch: null, stuckT: 0, wantSp: 0, px: x, pz: z, // walls it has run into
      squad: null, burn: 0, burnDps: 0, frozen: 0, kettle: 0,
      hunt: 0, tired: 0, // wargs
      draw: 0, // archers
      castCd: def.summons ? NECRO.firstCast : MAGE.firstCast, casting: 0, spell: 'fog', // mages and necromancers
      master: 0, // bats: the necromancer that called them
      shield: 0, shieldMax: 0, shieldT: 0, shieldBy: 0, // a mage's magic shield
      rage: this.diff.rage ? Infinity : 0, cryCd: LEADER.cryFirst, // captains, and the orcs they shout at. Grim orcs are always in a rage.
      stomp: 0, stompCd: LEADER.stompEvery * 0.5, // the chief
      job: null, site: null, hammer: 0, // engineers
      boltCd: MAGE.bolt.first, // mages: the bolt of magic
      fuse: 0, // demolition orcs: seconds until the barrel goes up
      crew: def.carries ? GIANT.crew : 0, crewCd: 2, crewAnim: 0, // giants: the archers in the carriage
      rev: 0, dash: 0, dashYaw: 0, dashCd: CHARGE.every * 0.4, // brutes: the charge
      drum: 0, // seconds for which it can still hear a drum tower
      flung: false, // thrown by a trebuchet: it hunts animals
    };
    this.orcs.push(orc);
    if (gate != null) this.joinSquad(orc, gate);
    this.emit('spawn', { orcType: type, x, z });
    return orc;
  }

  // ---------------------------------------------------------------- squads

  // Put a new orc in a squad that is still forming up at its gate, or start a new one.
  joinSquad(orc, gate) {
    const kind = FORMATION.kinds[orc.type];
    if (!kind) return;
    let sq = this.squads.find((s) => s.state === 'muster' && s.age < FORMATION.join && s.kind === kind && s.gate === gate && s.members.length < FORMATION.size[kind]);
    if (!sq) sq = this.makeSquad(kind, gate, orc);
    sq.members.push(orc);
    orc.squad = sq;
    const rank = (o) => FORMATION.rank[o.type] ?? 1;
    sq.members.sort((a, b) => rank(a) - rank(b) || a.id - b.id);
  }

  makeSquad(kind, gate, orc) {
    const F = FORMATION;
    // Where the squad forms up: just inside the trees, or just outside the fort's gate.
    let x, z;
    if (this.storm) {
      const g = gateSpot();
      x = g.x + this.rng.range(-2.5, 2.5);
      z = g.z + F.stormRally;
    } else {
      const a = this.gates.length ? this.gates[gate % this.gates.length] : Math.atan2(orc.x, orc.z);
      x = Math.sin(a) * F.rally;
      z = Math.cos(a) * F.rally;
    }
    const seq = this.squadSeq[kind]++;
    // The first squad on foot comes straight in. The ones after it swing left and right, so the
    // unicorn is hit from three sides. Sneaks and wargs always come around the side.
    const side = kind === 'foot' ? (this.wave < 1 && !this.storm ? 0 : [0, -1, 1][seq % 3]) : seq % 2 ? 1 : -1;
    const sq = {
      id: this.nextId++, kind, gate, state: 'muster', members: [], age: 0,
      shape: kind === 'foot' ? F.shapes[seq % F.shapes.length] : kind === 'sneak' ? 'file' : 'pack',
      x, z, yaw: 0, speedNow: 0, side,
      def: { radius: 1.0, smashes: false }, pass: null, // so the squad can find its way like an orc does
      pts: [],
    };
    this.clearSpot(sq);
    const H = this.home;
    if (side) {
      const [lo, hi] = kind === 'sneak' ? F.sneakFlank : F.flank;
      const a = Math.atan2(sq.x - H.x, sq.z - H.z) + side * this.rng.range(lo, hi);
      const r = Math.min(F.flankRing, Math.hypot(sq.x - H.x, sq.z - H.z));
      const turn = { x: H.x + Math.sin(a) * r, z: H.z + Math.cos(a) * r, def: sq.def };
      // Not off into the trees.
      const out = Math.hypot(turn.x, turn.z), max = this.arena.radius - 4;
      if (out > max) { turn.x *= max / out; turn.z *= max / out; }
      this.clearSpot(turn);
      sq.pts.push(turn);
    }
    sq.pts.push({ x: H.x, z: H.z });
    sq.yaw = yawTo(sq.pts[0].x - sq.x, sq.pts[0].z - sq.z);
    this.squads.push(sq);
    return sq;
  }

  // Nudge a spot out of anything solid, so a squad is never told to stand inside a stone.
  clearSpot(s) {
    for (const ob of this.obstacles) pushOut(s, ob.x, ob.z, ob.r + 1.6);
    for (const w of this.walls) pushOutWall(s, w, w.r + 1.6);
  }

  // Where an orc stands in its squad: `i` is its place in the list, counted from the front.
  slot(sq, i) {
    const g = FORMATION.gap;
    let right = 0, back = 0;
    if (sq.shape === 'wedge') { // a V, with the first orc at the point
      const row = Math.ceil(i / 2);
      right = (i % 2 ? -1 : 1) * row * g * 0.8;
      back = row * g;
    } else if (sq.shape === 'line') { // ranks of four, side by side
      right = ((i % 4) - 1.5) * g;
      back = Math.floor(i / 4) * g;
    } else if (sq.shape === 'column') { // two by two
      right = ((i % 2) - 0.5) * g;
      back = Math.floor(i / 2) * g;
    } else if (sq.shape === 'file') { // one behind the other
      back = i * g;
    } else { // a pack, spread out side by side
      right = (i - (sq.members.length - 1) / 2) * g * 1.6;
    }
    const fx = -Math.sin(sq.yaw), fz = -Math.cos(sq.yaw);
    const rx = Math.cos(sq.yaw), rz = -Math.sin(sq.yaw);
    return [sq.x + rx * right - fx * back, sq.z + rz * right - fz * back];
  }

  updateSquads(dt) {
    const F = FORMATION;
    for (const sq of this.squads) {
      if (sq.members.some((o) => o.hp <= 0 || o.squad !== sq)) sq.members = sq.members.filter((o) => o.hp > 0 && o.squad === sq);
      const n = sq.members.length;
      if (!n) { sq.done = true; continue; }
      sq.age += dt;
      sq.def.smashes = sq.members.some((o) => o.def.smashes);
      // How far the orcs are from their places: on the whole, and the one who is farthest.
      let lag = 0, worst = 0;
      sq.members.forEach((o, i) => {
        const [sx, sz] = this.slot(sq, i);
        const d = Math.hypot(sx - o.x, sz - o.z);
        lag += d / n;
        worst = Math.max(worst, d);
      });
      const goal = sq.pts[0];
      if (sq.state === 'muster') {
        sq.speedNow = 0;
        const full = n >= F.size[sq.kind];
        const due = this.spawnQueue.some((q) => q.gate === sq.gate && F.kinds[q.type] === sq.kind && q.t <= this.waveClock + F.wait);
        // Set off when everyone who is coming has come, and has found their place.
        if ((full || !due || sq.age > F.join) && (worst < 2.5 || sq.age > F.muster)) {
          sq.state = 'march';
          sq.age = 0;
          this.emit('march', { x: sq.x, z: sq.z, kind: sq.kind, count: n, side: sq.side });
        }
        continue;
      }
      // The squad moves as fast as its slowest orc. Slow orcs step out to keep up. The squad
      // slows down for stragglers, and stops behind a brute that is smashing a wall for it.
      let speed = Infinity;
      for (const o of sq.members) speed = Math.min(speed, o.def.speed * (o.def.speed < 1.9 ? F.hustle : 1) * (o.rage > 0 ? LEADER.rageSpeed : 1));
      const wait = sq.members[0].smashing ? 0 : Math.max(0.35, Math.min(1, 1 - (lag - 1.5) / 3));
      const v = speed * this.orcPace * wait;
      sq.speedNow = v;
      const [wx, wz] = this.route(sq, goal.x, goal.z);
      const dx = wx - sq.x, dz = wz - sq.z;
      const d = Math.hypot(dx, dz) || 1e-4;
      const step = Math.min(d, v * dt);
      sq.x += (dx / d) * step;
      sq.z += (dz / d) * step;
      if (d > 0.5) sq.yaw = turnToward(sq.yaw, yawTo(dx, dz), 1.2 * dt);
      // The middle of a squad is only a spot on the ground. Walls do not stop it: each orc
      // finds its own way around them.
      for (const ob of this.obstacles) pushOut(sq, ob.x, ob.z, ob.r + 1.0);
      if (sq.pts.length > 1 && Math.hypot(goal.x - sq.x, goal.z - sq.z) < 2.2) sq.pts.shift();
      if (Math.hypot(sq.x - this.home.x, sq.z - this.home.z) < F.charge || sq.age > F.patience) {
        // Close enough, or out of patience. Break ranks and charge.
        for (const o of sq.members) o.squad = null;
        sq.done = true;
        this.emit('charge', { x: sq.x, z: sq.z, kind: sq.kind, count: n });
      }
    }
    if (this.squads.some((s) => s.done)) this.squads = this.squads.filter((s) => !s.done);
  }

  waveCleared() {
    const bonus = 12 + 4 * this.wave;
    this.squads = [];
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
      this.payInterest();
      this.pendingChoice++; // the team picks an upgrade before the next wave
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
    p.powerCd = Math.max(0, p.powerCd - dt);
    p.powerAnim = Math.max(0, p.powerAnim - dt * 3);
    for (const k of Object.keys(p.boost)) p.boost[k] = Math.max(0, p.boost[k] - dt);
    p.heavy = Math.max(0, p.heavy - dt);
    p.sprung = Math.max(0, p.sprung - dt);
    if (p.bubble > 0) {
      p.bubbleT -= dt;
      if (p.bubbleT <= 0) { p.bubble = 0; this.emit('bubblePop', { player: p.index, x: p.x, y: p.y + 0.8, z: p.z }); }
    }

    if (p.dizzy > 0) {
      if (p.riding != null) this.hopOff(p, true); // nobody stays on a dragon with stars going round their head
      if (p.manning != null) this.climbOut(p, true); // or in a cannon
      const helper = this.friendBy(p);
      if (helper) {
        p.help += dt;
        helper.helping = p.index;
      } else {
        p.help = Math.max(0, p.help - dt * 0.5);
      }
      p.dizzy -= dt;
      if (p.help >= PLAYER.helpTime || p.dizzy <= 0) {
        // The friend who stood by gets the thanks, or else the one whose fluff did it from afar.
        const by = helper || (p.help >= PLAYER.helpTime && this.players[p.helpBy]) || null;
        p.dizzy = 0;
        p.help = 0;
        p.helpBy = -1;
        p.hp = PLAYER.recoverHp;
        p.invuln = PLAYER.invuln;
        if (by) by.stats.helps++;
        this.emit('recovered', { player: p.index, helper: by ? by.index : -1, x: p.x, z: p.z });
      }
      const kd = Math.exp(-6 * dt);
      p.vx *= kd; p.vz *= kd; p.kx *= kd; p.kz *= kd;
      p.x += p.kx * dt; p.z += p.kz * dt;
      this.collidePlayer(p);
      this.fall(p, dt);
      p.speedNow = 0; p.turnVel = 0;
      p.aimLock = false; p.aimTarget = null; p.aimFriend = null; p.preview = null;
      p.buildHeld = false; p.prevBuild = false; p.prevSwap = false; p.prevJump = false; p.jumpBuf = 0;
      p.prevPower = false; p.thump = false;
      p.trapped = 0;
      return;
    }
    if (p.riding != null) { this.ride(p, inp, dt); return; }
    if (p.manning != null) { this.man(p, inp, dt); return; }
    // A bear trap holds an animal where it is. It can still turn, throw, and use its power.
    const stuck = p.trapped > 0;
    if (stuck) {
      // A friend who stands close gets the trap open sooner. A Bear Cub knows these, and has it open at once.
      const friend = this.friendBy(p, true);
      if (friend) friend.helping = p.index;
      const bear = friend && POWERS[friend.animal].trapProof;
      p.trapped = bear ? 0 : Math.max(0, p.trapped - dt * (friend ? TEAM.trap.speed : 1));
      p.kx = 0; p.kz = 0;
      if (p.trapped <= 0) {
        if (friend) friend.stats.helps++;
        this.emit('trapFree', { player: p.index, x: p.x, z: p.z, helper: friend ? friend.index : -1 });
      }
    }

    // Turning ramps up over a moment, so a quick tap makes a small, exact turn.
    p.turnVel = approach(p.turnVel, clamp1(inp.turn) * PLAYER.turnSpeed, PLAYER.turnAccel * dt);
    p.yaw = wrapAngle(p.yaw - p.turnVel * dt);

    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    let mv = stuck ? 0 : clamp1(inp.move), st = stuck ? 0 : clamp1(inp.strafe);
    const len = Math.hypot(mv, st);
    if (len > 1) { mv /= len; st /= len; }
    // What the ground is like underfoot: tar is slow going, and there is no grip on ice.
    const ground = this.groundFor(p);
    p.inTar = ground.kind === 'tar';
    // Zoomies make an animal faster. Tar, and a mage's bolt, make it slower.
    const pace = (p.boost.zoom > 0 ? POWERUPS.kinds.zoom.speed : 1) * (p.heavy > 0 ? MAGE.bolt.slow : 1) * ground.speed;
    const fs = (mv > 0 ? PLAYER.speed : PLAYER.backSpeed) * pace;
    const tx = fx * mv * fs + rx * st * PLAYER.strafeSpeed * pace;
    const tz = fz * mv * fs + rz * st * PLAYER.strafeSpeed * pace;
    const k = 1 - Math.exp(-12 * ground.grip * dt);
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
    if (p.jumpBuf > 0 && !stuck && !p.inTar && p.vy <= 0 && p.y <= this.groundAt(p) + 1e-6) {
      p.vy = PLAYER.jumpSpeed * (POWERS[p.animal].jump || 1);
      p.jumpBuf = 0;
      this.emit('jump', { player: p.index, x: p.x, z: p.z });
    }
    this.fall(p, dt);

    if (p.sinceHurt > PLAYER.regenDelay) p.hp = Math.min(p.maxHp, p.hp + PLAYER.regen * dt);

    const target = this.findAimTarget(p);
    p.aimLock = !!target;
    p.aimTarget = target;
    // With no orc to aim at, the fluff can go to a friend who needs it.
    p.aimFriend = target ? null : this.findFriend(p);
    if (inp.fire && p.fireCd <= 0) {
      this.firePuff(p, target, p.aimFriend);
      p.fireCd = this.fluffEvery(p);
    }
    if (inp.power && !p.prevPower) {
      if (p.powerCd <= 0) this.usePower(p, target);
      else this.emit('powerFail', { player: p.index });
    }
    p.prevPower = !!inp.power;

    const list = this.buildList(p);
    if (!list.includes(p.pick)) p.pick = list[0];
    if (inp.swap && !p.prevSwap) {
      p.pick = list[(list.indexOf(p.pick) + 1) % list.length];
      this.emit('swap', { player: p.index, dragon: p.pick });
    }
    p.prevSwap = !!inp.swap;
    p.preview = this.buildPreview(p);
    if (!inp.build && p.prevBuild) this.tryBuild(p);
    p.buildHeld = !!inp.build;
    p.prevBuild = !!inp.build;
  }

  // ------------------------------------------------------- riding a super dragon

  // The player wants a ride. The nearest super dragon with nobody on it comes to fetch them.
  whistle(p) {
    const s = this.freeSuper(p);
    if (!s) return null;
    s.fetch = p.index;
    this.emit('whistle', { player: p.index, x: p.x, z: p.z, dragon: s.id });
    return s;
  }

  // True over the fort's yard while the gate still stands. Nobody is set down in there: there
  // would be no way out.
  overYard(x, z) {
    const gate = this.gate;
    return !!gate && gate.hp > 0 && Math.hypot(x - FORT.keep.x, z - FORT.keep.z) < FORT.fence.ring + 1;
  }

  // Off the dragon. `fell` is for a rider who has been knocked dizzy and has no say in it.
  hopOff(p, fell = false) {
    const s = this.mount(p);
    if (!fell && this.overYard(p.x, p.z)) {
      this.emit('rideFail', { player: p.index });
      return false;
    }
    if (fell && this.overYard(p.x, p.z)) {
      // The dragon drops them outside the gate, not in with the orcs.
      const g = gateSpot();
      p.x = g.x; p.z = g.z + FORT.gate.radius + 2;
    }
    p.riding = null;
    p.vy = fell ? 0 : 3;
    p.jumpBuf = 0;
    if (s) {
      s.rider = null;
      s.angle = Math.atan2(s.x - this.home.x, s.z - this.home.z); // back to its circle, from where it is
    }
    this.emit('hopOff', { player: p.index, x: p.x, y: p.y, z: p.z, fell });
    return true;
  }

  // A player on a super dragon. It flies where they steer, faster than they could walk, over
  // everything. They can still turn and throw. Their power button is a triple blast.
  ride(p, inp, dt) {
    const s = this.mount(p);
    if (!s) { p.riding = null; return; }
    const R = SUPER.ride;
    p.turnVel = approach(p.turnVel, clamp1(inp.turn) * PLAYER.turnSpeed, PLAYER.turnAccel * dt);
    p.yaw = wrapAngle(p.yaw - p.turnVel * dt);
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    let mv = clamp1(inp.move), st = clamp1(inp.strafe);
    const len = Math.hypot(mv, st);
    if (len > 1) { mv /= len; st /= len; }
    const top = R.speed * (this.delve ? DELVE.super.ride : 1);
    const fs = mv > 0 ? top : top * 0.55;
    const tx = fx * mv * fs + rx * st * top * 0.55;
    const tz = fz * mv * fs + rz * st * top * 0.55;
    const k = 1 - Math.exp(-3 * dt); // a big dragon takes a moment to get going, and to stop
    p.vx += (tx - p.vx) * k;
    p.vz += (tz - p.vz) * k;
    p.kx = 0; p.kz = 0;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    const out = Math.hypot(p.x, p.z), max = this.arena.radius - 1;
    if (out > max) { p.x *= max / out; p.z *= max / out; }
    // Inside the keep it goes along the floor, and round the walls.
    if (this.delve) for (const w of this.walls) if (w.h > 2) pushOutWall(p, w, w.r + DELVE.super.girth);
    s.x = p.x; s.z = p.z;
    s.y += ((this.delve ? DELVE.super.hover : SUPER.height) - s.y) * (1 - Math.exp(-1.5 * dt));
    s.yaw = turnToward(s.yaw, p.yaw, 6 * dt);
    s.speedNow = Math.hypot(p.vx, p.vz);
    p.y = this.seatOf(s);
    p.vy = 0;
    p.speedNow = 0;
    p.trapped = 0;
    if (p.sinceHurt > PLAYER.regenDelay) p.hp = Math.min(p.maxHp, p.hp + PLAYER.regen * dt);

    const target = this.findAimTarget(p);
    p.aimLock = !!target;
    p.aimTarget = target;
    p.aimFriend = null;
    if (inp.fire && p.fireCd <= 0) {
      this.firePuff(p, target);
      p.fireCd = this.fluffEvery(p);
    }
    if (inp.power && !p.prevPower) {
      if (p.powerCd <= 0) this.tripleBlast(p, s);
      else this.emit('powerFail', { player: p.index });
    }
    p.prevPower = !!inp.power;
    if (this.delve) {
      // Inside the keep, the build button has the dragon knock a hole in the wall ahead.
      p.preview = this.bashPreview(p);
      if (!inp.build && p.prevBuild) {
        if (p.preview.ok) this.bash(p, p.preview);
        else this.emit('buildFail', { player: p.index, reason: p.preview.reason });
      }
      p.buildHeld = !!inp.build;
    } else {
      // There is nothing to build from up here. Jump to hop off.
      if (!inp.build && p.prevBuild) this.emit('buildFail', { player: p.index, reason: 'riding' });
      p.preview = null;
      p.buildHeld = false;
    }
    p.prevBuild = !!inp.build;
    p.prevSwap = !!inp.swap;
    const hop = inp.jump && !p.prevJump;
    p.prevJump = !!inp.jump;
    if (hop) this.hopOff(p);
  }

  // How high up a super dragon's rider sits. The dragon is smaller inside the keep, and so is the climb.
  seatOf(s) {
    return s.y + SUPER.ride.seat * (this.delve ? DELVE.super.size : 1);
  }

  // The rider's power: every head fires at once, right now, at whatever it can reach.
  tripleBlast(p, s) {
    const B = SUPER.ride.blast;
    p.powerCd = B.cooldown * (this.has('wind') ? TRICKS.wind.cooldown : 1);
    p.powerAnim = 1;
    p.stats.powers++;
    let count = 0;
    for (const h of s.heads) {
      const def = DRAGONS[h.type];
      if (def.hatches) { h.cd = 0; this.tendBrood(h, SUPER.level, s.y - 1); count++; continue; }
      const best = this.headTarget(s, def, p);
      if (!best) continue;
      h.fireAnim = 1;
      this.dragonFire(h.type, SUPER.level, s.x - Math.sin(s.yaw) * 2, s.z - Math.cos(s.yaw) * 2, s.y - 0.4, best, h);
      count++;
    }
    s.fireAnim = 1;
    this.emit('blast', { player: p.index, x: s.x, y: s.y, z: s.z, count });
  }

  // What one head of a super dragon should attack. With a rider, it is what the rider is
  // aiming at, if that is in reach.
  headTarget(s, def, rider = null) {
    const L = SUPER.level;
    const aim = rider && rider.aimTarget;
    if (aim && aim.hp > 0) {
      const d = Math.hypot(aim.x - s.x, aim.z - s.z);
      if (d <= def.range[L] * this.fx.dragonRange * SUPER.reach + aim.def.radius && !(def.minRange && d < def.minRange)) return aim;
    }
    return this.dragonTarget(s.x, s.z, def, L, false, SUPER.reach);
  }

  // The friend who is close enough to help this player: up when they are dizzy, or out of a
  // bear trap. A trap takes paws on the ground, so for that the friend must be `free`: not
  // stuck in a trap too, and not up on a dragon.
  friendBy(p, free = false) {
    for (const q of this.players) {
      if (q === p || q.dizzy > 0) continue;
      if (free && (q.trapped > 0 || q.riding != null)) continue;
      if (Math.hypot(q.x - p.x, q.z - p.z) < PLAYER.helpRadius) return q;
    }
    return null;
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
    if (p.y <= g && p.vy <= 0) {
      p.y = g; p.vy = 0;
      if (p.thump) this.thump(p);
      return;
    }
    p.vy -= PLAYER.gravity * dt;
    p.y += p.vy * dt;
    if (p.y <= g && p.vy <= 0) {
      const hard = p.vy < -3;
      p.y = g; p.vy = 0;
      if (p.thump) this.thump(p);
      else if (hard) this.emit('land', { player: p.index, x: p.x, y: g, z: p.z });
    }
  }

  // ---------------------------------------------------------- animal powers

  // Push an orc away from a spot. Big orcs barely budge.
  shove(o, x, z, knock) {
    const dx = o.x - x, dz = o.z - z;
    const d = Math.hypot(dx, dz) || 1;
    const weight = o.def.boss ? 0.25 : 1 / Math.max(1, o.def.scale);
    o.kx += (dx / d) * knock * weight;
    o.kz += (dz / d) * knock * weight;
  }

  usePower(p, target) {
    const P = POWERS[p.animal];
    p.powerCd = P.cooldown * (this.has('wind') ? TRICKS.wind.cooldown : 1);
    p.powerAnim = 1;
    p.stats.powers++;
    this.emit('power', { player: p.index, animal: p.animal, x: p.x, z: p.z });
    // Aim where the aim help points, or straight ahead.
    let yaw = p.yaw;
    if (target) yaw = yawTo(target.x - p.x, target.z - p.z);
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    if (p.animal === 'bunny') {
      // A great leap. The thump comes when the bunny lands. A bunny in a bear trap thumps where it stands.
      if (p.y <= this.groundAt(p) + 1e-6 && p.trapped <= 0) p.vy = P.leap;
      p.thump = true;
    } else if (p.animal === 'kitten') {
      this.yarns.push({
        id: this.nextId++, owner: p.index, x: p.x + fx * 0.7, z: p.z + fz * 0.7,
        vx: fx * P.speed, vz: fz * P.speed, life: P.life * this.encore(), hit: new Set(),
      });
    } else if (p.animal === 'bear') {
      let count = 0;
      const reach = P.reach * this.encore();
      const inReach = (o) => {
        const dx = o.x - p.x, dz = o.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d > reach + o.def.radius) return false;
        return d < 1.2 + o.def.radius || Math.abs(wrapAngle(yawTo(dx, dz) - yaw)) < P.cone;
      };
      for (const o of this.orcs) {
        if (o.hp <= 0 || !inReach(o)) continue;
        this.shove(o, p.x, p.z, P.knock);
        o.stun = Math.max(o.stun, P.stun * (o.def.boss ? 0.4 : 1));
        this.damageOrc(o, P.damage, p.index);
        count++;
      }
      for (const f of this.forts) if (f.hp > 0 && f.open && inReach(f)) this.damageFort(f, P.damage, p.index);
      // The swipe goes through a log wall too, and sets off any trap in its way.
      for (const w of this.walls.slice()) if (w.kind === 'palisade' && wallDist(w, p.x, p.z) < reach) this.hitWall(w, P.damage, p.x, p.z);
      this.springTraps(p.x + fx * reach * 0.5, p.z + fz * reach * 0.5, reach * 0.6, p.index);
      this.emit('swipe', { player: p.index, x: p.x + fx * 1.6, z: p.z + fz * 1.6, yaw, count });
    } else {
      // One decoy for each fox. A new one takes the place of the old.
      this.decoys = this.decoys.filter((d) => d.owner !== p.index);
      this.decoys.push({ id: this.nextId++, owner: p.index, x: p.x, z: p.z, yaw: p.yaw, hp: P.hp, life: P.life * this.encore(), flash: 0 });
      this.emit('decoy', { player: p.index, x: p.x, z: p.z });
      // A fake fox is just the thing to set off a trap with.
      this.springTraps(p.x, p.z, P.trapReach, p.index);
    }
  }

  // Set off every bear trap within `reach` of a spot, with nobody in it. Returns how many.
  springTraps(x, z, reach, by = -1) {
    let n = 0;
    for (const t of this.traps) {
      if (t.done || t.held != null || Math.hypot(t.x - x, t.z - z) > reach + ENGINEER.trap.radius) continue;
      t.done = true;
      n++;
      this.emit('trapSprung', { x: t.x, z: t.z, player: by });
    }
    return n;
  }

  // The bunny lands. Orcs close by are knocked back and see stars.
  thump(p) {
    const P = POWERS.bunny;
    const radius = P.radius * this.encore();
    p.thump = false;
    let count = 0;
    for (const o of this.orcs) {
      if (o.hp <= 0 || Math.hypot(o.x - p.x, o.z - p.z) > radius + o.def.radius) continue;
      this.shove(o, p.x, p.z, P.knock);
      o.stun = Math.max(o.stun, P.stun * (o.def.boss ? 0.4 : 1));
      this.damageOrc(o, P.damage, p.index);
      count++;
    }
    for (const w of this.walls.slice()) if (w.kind === 'palisade' && wallDist(w, p.x, p.z) < radius) this.hitWall(w, P.wallDamage, p.x, p.z);
    this.springTraps(p.x, p.z, radius, p.index);
    this.emit('thump', { player: p.index, x: p.x, y: p.y, z: p.z, radius, count });
  }

  // A ball of yarn rolls in a straight line and tangles every orc it touches.
  updateYarns(dt) {
    const P = POWERS.kitten;
    const fat = P.radius * this.encore();
    for (const y of this.yarns) {
      y.x += y.vx * dt; y.z += y.vz * dt;
      y.life -= dt;
      if (y.life <= 0 || Math.hypot(y.x, y.z) > this.arena.radius + 2) { y.done = true; continue; }
      this.springTraps(y.x, y.z, fat, y.owner); // the yarn tangles a trap shut
      for (const o of this.orcs) {
        if (o.hp <= 0 || y.hit.has(o.id)) continue;
        if (Math.hypot(o.x - y.x, o.z - y.z) > fat + o.def.radius) continue;
        y.hit.add(o.id);
        o.stun = Math.max(o.stun, P.stun * (o.def.boss ? 0.3 : 1));
        this.damageOrc(o, P.damage, y.owner);
        this.emit('tangle', { x: o.x, z: o.z, y: o.def.scale });
      }
    }
    if (this.yarns.some((y) => y.done)) this.yarns = this.yarns.filter((y) => !y.done);
  }

  updateDecoys(dt) {
    for (const d of this.decoys) {
      d.life -= dt;
      d.flash = Math.max(0, d.flash - dt);
      if (d.life <= 0 || d.hp <= 0) {
        d.done = true;
        this.emit('decoyGone', { x: d.x, z: d.z });
      }
    }
    if (this.decoys.some((d) => d.done)) this.decoys = this.decoys.filter((d) => !d.done);
  }

  // The decoy an orc at (x, z) would fall for, if any.
  lure(x, z) {
    let best = null, bd = POWERS.fox.lure * this.encore();
    for (const d of this.decoys) {
      const dist = Math.hypot(d.x - x, d.z - z);
      if (dist < bd) { bd = dist; best = d; }
    }
    return best;
  }

  collidePlayer(p) {
    const r = PLAYER.radius;
    // Orcs shove first, and solid things after, so that a crowd of orcs cannot push anybody into a stone.
    for (const o of this.orcs) if (o.hp > 0 && !o.def.flies) pushOut(p, o.x, o.z, o.def.radius + r - 0.15);
    // Anything the player is above can be crossed, or stood on.
    for (const o of this.obstacles) if (p.y < o.h - 0.05) pushOut(p, o.x, o.z, o.r + r);
    for (const w of this.walls) if (p.y < w.h - 0.05) pushOutWall(p, w, w.r + r);
    for (const f of this.forts) {
      if (f.hp > 0) pushOut(p, f.x, f.z, f.def.radius + r);
      // The keep still stands when its door is down. The doorway, on the side that faces the gate, is the only way in.
      else if (f.kind === 'keep' && !(Math.abs(p.x - f.x) < FORT.keep.door - r * 0.5 && p.z > f.z)) pushOut(p, f.x, f.z, f.def.radius + r);
    }
    for (const t of this.towers) pushOut(p, t.x, t.z, TOWER.radius + r);
    for (const c of this.cannons) pushOut(p, c.x, c.z, CANNON.radius + r);
    // Inside the keep the unicorn is in the passage with everybody else, and it lets a friend squeeze past.
    if (!this.delve) pushOut(p, this.unicorn.x, this.unicorn.z, UNICORN.radius + r);
    const d = Math.hypot(p.x, p.z);
    const max = this.arena.radius - r;
    if (d > max) { p.x *= max / d; p.z *= max / d; }
  }

  // Aim help: find the orc closest to the middle of the player's view. With no orc there,
  // a part of the fort will do.
  findAimTarget(p) {
    if (p.riding != null && !this.delve) return this.findRideTarget(p); // on the floor of the keep, a rider aims like anybody else
    let best = null, bestScore = Infinity;
    const look = (o, extra) => {
      if (o.hp <= 0) return;
      const dx = o.x - p.x, dz = o.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > PUFF.aimRange * this.fx.aimRange || d < 0.05) return;
      const ang = Math.abs(wrapAngle(yawTo(dx, dz) - p.yaw));
      if (ang > PUFF.aimCone + Math.atan2(o.def.radius, d)) return;
      if (this.delve && this.fenceBetween(p.x, p.z, o.x, o.z)) return; // not through a wall
      const s = ang + d * 0.004 + extra;
      if (s < bestScore) { bestScore = s; best = o; }
    };
    for (const o of this.orcs) if (!this.hiddenInFog(o, p)) look(o, 0);
    // A powder keg that is right in the middle of the view is worth more than an orc off to one side of it.
    for (const f of this.forts) if (f.open) look(f, f.kind === 'keg' ? 0.06 : 10);
    return best;
  }

  // The spot on the ground that a player on a super dragon is aiming at: out in front of the
  // dragon, where the rider is looking.
  rideSpot(p) {
    const ahead = SUPER.ride.aim.ahead;
    return { x: p.x - Math.sin(p.yaw) * ahead, z: p.z - Math.cos(p.yaw) * ahead };
  }

  // Aim help from a dragon's back. Up there the orcs are spread out below, not lined up in
  // front, so it takes the orc nearest the spot the rider is aiming at, from well around it.
  findRideTarget(p) {
    const A = SUPER.ride.aim;
    const spot = this.rideSpot(p);
    const reach = A.radius * this.fx.aimRange;
    let best = null, bestScore = Infinity;
    const look = (o, extra) => {
      if (o.hp <= 0) return;
      const d = Math.hypot(o.x - spot.x, o.z - spot.z) - o.def.radius;
      if (d > reach) return;
      // The orc it has already is hard to shake off, so the aim does not hop from one to the next.
      const s = d + extra - (o === p.aimTarget ? A.sticky : 0);
      if (s < bestScore) { bestScore = s; best = o; }
    };
    for (const o of this.orcs) if (!this.hiddenInFog(o, p)) look(o, 0);
    for (const f of this.forts) if (f.open) look(f, 100);
    return best;
  }

  // True for a player that fluff would do some good: one who is dizzy, or hurt.
  needsFluff(q) {
    return q.dizzy > 0 || q.hp <= q.maxHp - TEAM.fluff.heal;
  }

  // The friend this player's fluff would go to: one who needs it, near the middle of the view.
  // Aim help looks for a friend only when it has found no orc.
  findFriend(p) {
    const F = TEAM.fluff;
    let best = null, bestAng = Infinity;
    for (const q of this.players) {
      if (q === p || q.riding != null || !this.needsFluff(q)) continue;
      const dx = q.x - p.x, dz = q.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > F.range || d < 0.05) continue;
      const ang = Math.abs(wrapAngle(yawTo(dx, dz) - p.yaw));
      if (ang > F.cone + Math.atan2(F.radius, d)) continue;
      if (ang < bestAng) { bestAng = ang; best = q; }
    }
    return best;
  }

  firePuff(p, target, friend = null) {
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    const x = p.x + fx * 0.5 + rx * 0.22;
    const z = p.z + fz * 0.5 + rz * 0.22;
    const y = 0.8 + p.y;
    const sky = p.riding != null && !this.delve;
    let dx = fx, dz = fz, vy = 0;
    // Throw at where the mark will be when the fluff gets there, `my` above the ground.
    const throwAt = (mx, mz, mvx, mvz, my) => {
      const d = Math.hypot(mx - x, mz - z);
      const t = d / PUFF.speed;
      const ax = mx + mvx * t - x;
      const az = mz + mvz * t - z;
      const al = Math.hypot(ax, az) || 1;
      dx = ax / al; dz = az / al;
      vy = (my - y) / Math.max(t, 0.05);
    };
    if (target) throwAt(target.x, target.z, target.vx, target.vz, target.def.scale * 0.95);
    else if (friend) throwAt(friend.x, friend.z, friend.vx, friend.vz, friend.y + (friend.dizzy > 0 ? 0.4 : 0.8));
    else if (sky) {
      // From a dragon's back, with no orc to aim at, the fluff comes down on the spot the rider is aiming at.
      const spot = this.rideSpot(p);
      throwAt(spot.x, spot.z, 0, 0, 0);
    }
    p.thrown++;
    const pet = this.petFluff(p);
    this.puffs.push({
      id: this.nextId++, owner: p.index, x, z, y,
      vx: dx * PUFF.speed, vz: dz * PUFF.speed, vy, life: PUFF.life,
      kind: pet ? pet.type : null, pet: pet ? pet.id : 0, seen: null,
      sky, // thrown from a dragon's back: it flies over everything until it has come down
      pal: !target && friend ? friend.index : -1, // the friend it was thrown to, if it was
      mega: p.boost.mega > 0, // thrown with Mega Fluff: it hits much harder
    });
    p.throwAnim = 1;
    this.emit('puff', { player: p.index, x, z, kind: pet ? pet.type : null });
  }

  // The sidekick that makes this player's newest fluff special, if one does. Out of every few
  // fluffs, each sidekick gets one, and they take their turns evenly spaced.
  petFluff(p) {
    const pets = this.sidekicks.filter((s) => s.owner === p.index).sort((a, b) => a.slot - b.slot);
    const E = PET_FLUFF.every;
    const k = p.thrown % E;
    for (let i = 0; i < pets.length; i++) {
      if (k === Math.round(((i + 1) * E) / pets.length) % E) return pets[i];
    }
    return null;
  }

  // What a special fluff does when it lands on `hit`, on top of the harm any fluff does.
  petHit(f, hit) {
    const F = PET_FLUFF[f.kind];
    const orc = !hit.fort;
    if (f.kind === 'ember') {
      this.lightTar(f.x, f.z);
      if (orc && hit.hp > 0) {
        hit.burn = Math.max(hit.burn, F.burn);
        hit.burnDps = Math.max(hit.burnDps, F.dps * this.fx.fire);
      } else if (!orc) {
        this.damageFort(hit, F.burn * F.dps * this.fx.fire, f.owner);
      }
    } else if (f.kind === 'frost') {
      if (orc && hit.hp > 0) {
        this.chill(hit, F.slow, F.time);
        hit.frozen = hit.def.boss ? F.bossFreeze : F.freeze;
        hit.stun = Math.max(hit.stun, hit.frozen);
      }
    } else if (f.kind === 'boom') {
      for (const o of this.orcs) {
        if (o.hp > 0 && Math.hypot(o.x - f.x, o.z - f.z) < F.splash + o.def.radius) this.damageOrc(o, F.damage, f.owner);
      }
      for (const o of this.forts) {
        if (o.hp > 0 && o.open && Math.hypot(o.x - f.x, o.z - f.z) < F.splash + o.def.radius) this.damageFort(o, F.damage, f.owner);
      }
    } else if (f.kind === 'cyborg') {
      this.hit(hit, F.damage, f.owner);
    } else if (f.kind === 'mother') {
      // An egg. The baby belongs to the mother dragon that made the fluff, if she is still about.
      const mom = this.momOf(f.pet);
      if (mom) {
        const L = SIDEKICK.level;
        const want = DRAGONS.mother.brood[L] + (this.has('brood') ? TRICKS.brood.more : 0) + F.extra;
        if (this.babies.filter((b) => b.mom === mom.id).length < want) this.hatchBaby(mom, L, f.x, f.z, Math.min(1, f.y));
      }
    }
    this.emit('petFluff', { kind: f.kind, player: f.owner, x: f.x, y: f.y, z: f.z, radius: F.splash || 0 });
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
        return { mode: 'max', tower: near, type: near.type, x: near.x, z: near.z, ok: false, reason: 'max', cost: 0, range: def.range[2] * this.fx.dragonRange };
      }
      const cost = def.cost[near.level + 1];
      const ok = this.bank >= cost;
      // The last growth turns the dragon into a sidekick, if this player has room for one.
      const sidekick = near.level + 1 >= 2 && this.sidekicksOf(p) < this.petRoom();
      return { mode: 'upgrade', tower: near, type: near.type, x: near.x, z: near.z, ok, reason: ok ? null : 'beans', cost, range: def.range[near.level + 1] * this.fx.dragonRange, sidekick };
    }
    // A cannon the team has built, right in front: the build button climbs into it.
    const gun = this.cannons.find((c) => Math.hypot(c.x - x, c.z - z) < TOWER.snap);
    if (gun) {
      const reason = gun.gunner != null ? 'manned' : null;
      return { mode: 'man', tower: null, cannon: gun, type: 'cannon', x: gun.x, z: gun.z, ok: !reason, reason, cost: 0, range: 0 };
    }
    const type = p.pick;
    if (type === 'barricade') return this.barricadePreview(p, x, z);
    if (type === 'cannon') {
      const reason = this.cannons.length >= CANNON.max ? 'guns' : this.roostReason(x, z) || (this.bank < CANNON.cost ? 'beans' : null);
      return { mode: 'place', tower: null, type, x, z, ok: !reason, reason, cost: CANNON.cost, range: 0 };
    }
    if (type === 'cushion') return this.cushionPreview(p);
    if (type === 'bash') return this.bashPreview(p);
    if (type === 'ride') {
      // Whistling for a ride is free.
      const ok = this.canRide(p);
      return { mode: 'ride', tower: null, type, x: p.x, z: p.z, ok, reason: ok ? null : 'taken', cost: 0, range: 0 };
    }
    if (type === 'super') {
      // Merging costs beans, and it costs three sidekicks.
      const reason = !this.canMerge(p) ? 'pets' : this.bank < SUPER.cost ? 'beans' : null;
      return { mode: 'merge', tower: null, type, x: p.x, z: p.z, ok: !reason, reason, cost: SUPER.cost, range: 0 };
    }
    const def = DRAGONS[type];
    const cost = def.cost[0];
    const reason = this.towers.length >= TOWER.max ? 'full' : this.roostReason(x, z) || (this.bank < cost ? 'beans' : null);
    return { mode: 'place', tower: null, type, x, z, ok: !reason, reason, cost, range: def.range[0] * this.fx.dragonRange };
  }

  // Why a roost or a cannon cannot stand at (x, z), or null if it can.
  roostReason(x, z) {
    const fromHome = Math.hypot(x - this.home.x, z - this.home.z);
    const room = TOWER.radius + 0.5;
    if (Math.hypot(x, z) > this.arena.radius - 1.5) return 'edge';
    if (fromHome < TOWER.keepOut && !this.delve) return 'unicorn';
    if (this.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + room)) return 'blocked';
    if (this.walls.some((w) => wallDist(w, x, z) < w.r + room)) return 'blocked';
    if (this.forts.some((f) => (f.hp > 0 || f.kind === 'keep') && Math.hypot(f.x - x, f.z - z) < f.def.radius + room)) return 'blocked';
    if (this.terrain.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + TOWER.radius)) return 'ground';
    if (this.spikes.some((k) => pointSeg(x, z, k.ax, k.az, k.bx, k.bz) < DELVE.spikes.depth + TOWER.radius)) return 'blocked';
    if (this.towers.some((t) => Math.hypot(t.x - x, t.z - z) < TOWER.spacing)) return 'close';
    if (this.cannons.some((c) => Math.hypot(c.x - x, c.z - z) < TOWER.spacing)) return 'close';
    return null;
  }

  // A whoopee cushion goes down on the ground, a step or two in front.
  cushionPreview(p) {
    const x = p.x - Math.sin(p.yaw) * 2.2, z = p.z - Math.cos(p.yaw) * 2.2;
    const room = CUSHION.radius;
    let reason = null;
    if (this.cushions.length >= CUSHION.max) reason = 'cushions';
    else if (Math.hypot(x, z) > this.arena.radius - 1.5) reason = 'edge';
    else if (this.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + room)) reason = 'blocked';
    else if (this.walls.some((w) => wallDist(w, x, z) < w.r + room)) reason = 'blocked';
    else if (this.forts.some((f) => (f.hp > 0 || f.kind === 'keep') && Math.hypot(f.x - x, f.z - z) < f.def.radius + room)) reason = 'blocked';
    else if (this.towers.some((t) => Math.hypot(t.x - x, t.z - z) < TOWER.radius + room)) reason = 'blocked';
    else if (this.cushions.some((c) => Math.hypot(c.x - x, c.z - z) < room * 2.5)) reason = 'blocked';
    else if (this.bank < CUSHION.cost) reason = 'beans';
    return { mode: 'place', tower: null, type: 'cushion', x, z, ok: !reason, reason, cost: CUSHION.cost, range: CUSHION.splash };
  }

  // A barricade goes down across the way the player is facing, a little way in front.
  barricadePreview(p, x, z) {
    const B = BARRICADE;
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    const half = B.length / 2;
    const ax = x - rx * half, az = z - rz * half, bx = x + rx * half, bz = z + rz * half;
    const near = (cx, cz) => pointSeg(cx, cz, ax, az, bx, bz);
    let reason = null;
    if (this.walls.filter((w) => w.kind === 'barricade').length >= B.max) reason = 'many';
    else if (Math.max(Math.hypot(ax, az), Math.hypot(bx, bz)) > this.arena.radius - 1.5) reason = 'edge';
    else if (near(this.home.x, this.home.z) < TOWER.keepOut && !this.delve) reason = 'unicorn';
    else if (this.obstacles.some((o) => near(o.x, o.z) < o.r + B.radius + 0.3)) reason = 'blocked';
    else if (this.walls.some((w) => segSeg(ax, az, bx, bz, w.ax, w.az, w.bx, w.bz) < w.r + B.radius)) reason = 'blocked';
    else if (this.towers.some((t) => near(t.x, t.z) < TOWER.radius + B.radius + 0.3)) reason = 'blocked';
    else if (this.forts.some((f) => f.hp > 0 && near(f.x, f.z) < f.def.radius + B.radius + 0.5)) reason = 'blocked';
    else if (this.bank < B.cost) reason = 'beans';
    return { mode: 'place', tower: null, type: 'barricade', x, z, ax, az, bx, bz, ok: !reason, reason, cost: B.cost, range: 0 };
  }

  tryBuild(p) {
    const pv = p.preview;
    if (!pv) return;
    if (!pv.ok) {
      this.emit('buildFail', { player: p.index, reason: pv.reason });
      return;
    }
    if (pv.mode === 'bash') {
      this.bash(p, pv);
      p.preview = this.buildPreview(p);
      return;
    }
    if (pv.mode === 'ride') {
      this.whistle(p);
      p.preview = this.buildPreview(p);
      return;
    }
    if (pv.mode === 'man') {
      this.climbIn(p, pv.cannon);
      return;
    }
    this.bank -= pv.cost;
    if (pv.mode === 'merge') {
      this.mergePets(p);
      this.freshPreviews();
      return;
    }
    p.stats.built++;
    if (pv.type === 'barricade' && pv.mode === 'place') {
      const spiked = this.has('spikes');
      const hp = spiked ? BARRICADE.spikedHp : BARRICADE.hp;
      this.walls.push({
        id: this.nextId++, kind: 'barricade', r: BARRICADE.radius, h: BARRICADE.height, hp, maxHp: hp, spiked,
        seed: this.nextId, ax: pv.ax, az: pv.az, bx: pv.bx, bz: pv.bz, owner: p.index,
      });
      this.wallsVersion++;
      this.emit('barricadeBuilt', { player: p.index, x: pv.x, z: pv.z });
    } else if (pv.type === 'cannon') {
      // It starts out aimed away from the unicorn, at the orcs' side of things.
      const yaw = yawTo(pv.x - this.home.x, pv.z - this.home.z);
      const c = { id: this.nextId++, x: pv.x, z: pv.z, yaw, dist: CANNON.start, hp: CANNON.hp, maxHp: CANNON.hp, cd: 0.6, fireAnim: 0, age: 0, owner: p.index, gunner: null, aimed: false, flash: 0 };
      this.cannons.push(c);
      this.emit('cannonBuilt', { player: p.index, x: pv.x, z: pv.z });
    } else if (pv.type === 'cushion') {
      this.cushions.push({ id: this.nextId++, x: pv.x, z: pv.z, owner: p.index, age: 0 });
      this.emit('cushionSet', { player: p.index, x: pv.x, z: pv.z });
    } else if (pv.mode === 'upgrade' && pv.sidekick) {
      const t = pv.tower;
      this.towers = this.towers.filter((o) => o !== t);
      // It keeps its number, so a mother dragon's babies still know her.
      this.sidekicks.push({
        id: t.id, type: t.type, owner: p.index, slot: this.sidekicksOf(p),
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
        cd: 0.5, aimYaw: yawTo(pv.x - this.home.x, pv.z - this.home.z), fireAnim: 0, scared: 0, hexed: 0, age: 0, owner: p.index,
      });
      this.emit('towerBuilt', { player: p.index, x: pv.x, z: pv.z, dragon: pv.type });
    }
    this.freshPreviews();
  }

  // Something was built, so what every player would build next has changed, not only the
  // builder's. Two players can be looking at the same dragon: when one of them grows it, the
  // other must not be left looking at the dragon it was. A player on a super dragon builds nothing.
  freshPreviews() {
    for (const q of this.players) if (q.preview && q.riding == null) q.preview = this.buildPreview(q);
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
    if (p.bubble > 0) {
      // A bubble soaks the knock up. The last one bursts it.
      p.bubble--;
      p.hurtFlash = 0.4;
      this.emit(p.bubble > 0 ? 'bubbleHit' : 'bubblePop', { player: p.index, x: p.x, y: p.y + 0.8, z: p.z });
      return;
    }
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
      p.dizzy = PLAYER.dizzyTime * (POWERS[p.animal].dizzy || 1);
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
    // The bean does not agree with the unicorn. It hiccups every few seconds, which does nothing
    // at all. Every so often one hiccup sets off a fit of them. (No dice are rolled here, so the
    // hiccups never change how a game with the same seed plays out.)
    u.hic = Math.max(0, u.hic - dt * 2.6);
    u.hicCd -= dt;
    if (u.hicCd <= 0) {
      const HC = UNICORN.hiccup;
      u.hics++;
      const n = u.hicLeft > 0 ? HC.fit - u.hicLeft : 0; // which hiccup of a fit this is, from 0
      if (u.hicLeft > 0) u.hicLeft--;
      else if (u.hics % HC.fitEvery === 0) u.hicLeft = HC.fit - 1;
      u.hicCd = u.hicLeft > 0 ? HC.gap : HC.every[0] + ((this.time * 7.3) % (HC.every[1] - HC.every[0]));
      u.hic = 1;
      this.emit('hiccup', { x: u.x, z: u.z, n, more: u.hicLeft });
      if (this.has('hiccups')) this.mightyHiccup();
    }
    // The unicorn gets its breath back between waves, or in a raid, whenever no orc is about.
    if (this.phase !== 'wave' || (this.storm && !this.orcs.length)) u.hp = Math.min(u.maxHp, u.hp + UNICORN.regen * this.fx.uniRegen * dt);
    // Inside the keep, it does whenever no orc is awake.
    else if (this.delve && !this.orcs.some((o) => !o.asleep)) u.hp = Math.min(u.maxHp, u.hp + DELVE.unicorn.rest * this.fx.uniRegen * dt);
    const H = this.home;

    if (u.ram) {
      const r = u.ram;
      r.t += dt;
      const T = UNICORN.ramTime;
      const out = T * 0.4;
      const f = r.t < out ? r.t / out : Math.max(0, 1 - (r.t - out) / (T - out));
      u.x = H.x + r.dx * r.dist * f;
      u.z = H.z + r.dz * r.dist * f;
      if (!r.hit && r.t >= out) {
        r.hit = true;
        const hx = H.x + r.dx * r.dist, hz = H.z + r.dz * r.dist;
        let count = 0;
        for (const o of this.orcs) {
          if (o.hp <= 0) continue;
          const dx = o.x - hx, dz = o.z - hz;
          if (Math.hypot(dx, dz) > UNICORN.ramRadius + o.def.radius) continue;
          const away = Math.hypot(o.x - H.x, o.z - H.z) || 1;
          const weight = o.def.boss ? 0.25 : 1 / Math.max(1, o.def.scale);
          o.kx += ((o.x - H.x) / away) * UNICORN.ramKnock * weight;
          o.kz += ((o.z - H.z) / away) * UNICORN.ramKnock * weight;
          o.stun = Math.max(o.stun, UNICORN.ramStun * (o.def.boss ? 0.4 : 1));
          this.damageOrc(o, UNICORN.ramDamage, -1);
          count++;
        }
        this.emit('ram', { x: hx, z: hz, count });
      }
      if (r.t >= T) { u.ram = null; u.x = H.x; u.z = H.z; }
      return;
    }

    let near = null, nd = Infinity;
    for (const o of this.orcs) {
      if (o.hp <= 0) continue;
      const d = Math.hypot(o.x - H.x, o.z - H.z);
      // Inside the keep, it leaves sleeping orcs lie, and its lightning does not go through walls.
      if (this.delve && (o.asleep || d > 20 || this.fenceBetween(H.x, H.z, o.x, o.z))) continue;
      if (d < nd) { nd = d; near = o; }
    }
    if (!near) return;
    const want = yawTo(near.x - H.x, near.z - H.z);
    const zapRange = UNICORN.zapRange * this.fx.zapRange;
    if (nd < zapRange + 6) u.yaw = turnToward(u.yaw, want, 4 * dt);

    if (nd < UNICORN.ramRange && u.ramCd <= 0) {
      u.ram = {
        t: 0, dx: (near.x - H.x) / nd, dz: (near.z - H.z) / nd, hit: false,
        dist: Math.min(UNICORN.ramReach, Math.max(0.6, nd - near.def.radius - 0.8)),
      };
      u.ramCd = UNICORN.ramCooldown;
      u.yaw = want;
      this.emit('ramStart', {});
      return;
    }
    if (nd < zapRange && u.zapCd <= 0) {
      const horn = this.has('horn');
      const zapDamage = horn ? TRICKS.horn.damage : UNICORN.zapDamage;
      u.zapCd = horn ? TRICKS.horn.cooldown : UNICORN.zapCooldown;
      u.zapAnim = 1;
      u.yaw = want;
      const targets = [near];
      while (targets.length < zapDamage.length) {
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
      targets.forEach((o, i) => {
        if (this.has('thunder')) o.stun = Math.max(o.stun, o.def.boss ? TRICKS.thunder.bossStun : TRICKS.thunder.stun);
        this.damageOrc(o, zapDamage[i], -1);
      });
      this.emit('zap', { points });
    }
  }

  // Mighty Hiccups: with the upgrade, a hiccup knocks back every orc that is close to the unicorn.
  mightyHiccup() {
    const T = TRICKS.hiccups, u = this.unicorn;
    let count = 0;
    for (const o of this.orcs) {
      if (o.hp <= 0 || o.def.flies || Math.hypot(o.x - u.x, o.z - u.z) > T.radius + o.def.radius) continue;
      this.shove(o, u.x, u.z, T.knock);
      o.stun = Math.max(o.stun, o.def.boss ? T.bossStun : T.stun);
      this.damageOrc(o, T.damage, -1);
      count++;
    }
    this.emit('hicBlast', { x: u.x, z: u.z, radius: T.radius, count });
  }

  hurtUnicorn(dmg, orc) {
    if (this.delve) dmg *= DELVE.unicorn.hide;
    const u = this.unicorn;
    u.hp -= dmg;
    u.hurtFlash = 1;
    this.emit('unicornHurt', { dmg, x: orc.x, z: orc.z });
  }

  // --------------------------------------------------------------- towers

  // The orc a dragon at (x, z) should attack: by default, the one in range that is nearest the unicorn.
  // `reach` stretches the dragon's range, for a super dragon.
  dragonTarget(x, z, def, L, nearestToSelf = false, reach = 1) {
    const range = def.range[L] * this.fx.dragonRange * reach;
    let best = null, bd = Infinity;
    for (const o of this.orcs) {
      if (o.hp <= 0) continue;
      const d = Math.hypot(o.x - x, o.z - z);
      if (d > range + o.def.radius) continue;
      if (def.minRange && d < def.minRange) continue;
      if (this.delve && this.fenceBetween(x, z, o.x, o.z)) continue; // not through a wall
      const score = nearestToSelf ? d : Math.hypot(o.x - this.home.x, o.z - this.home.z);
      if (score < bd) { bd = score; best = o; }
    }
    if (best) return best;
    // With no orc to fight, a dragon turns on the nearest part of the fort.
    for (const f of this.forts) {
      if (f.hp <= 0 || !f.open || f.inert) continue; // dragons leave powder kegs alone
      const d = Math.hypot(f.x - x, f.z - z);
      if (d > range + f.def.radius) continue;
      if (this.delve && this.fenceBetween(x, z, f.x, f.z)) continue;
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  }

  // Hurt an orc or a part of the fort.
  hit(target, dmg, by) {
    if (target.fort) this.damageFort(target, dmg, by);
    else this.damageOrc(target, dmg, by);
  }

  // Slow an orc down for a while. The chief shrugs off half of it.
  chill(o, slow, time) {
    const s = o.def.boss ? 0.5 + slow * 0.5 : slow;
    o.slow = o.slowT > 0 ? Math.min(o.slow, s) : s;
    o.slowT = Math.max(o.slowT, time * this.fx.chillTime);
  }

  // One attack by a dragon at (x, z) whose mouth is `top` high. Towers and sidekicks share this.
  // `src` is the tower or sidekick itself. A head of a super dragon hits harder and reaches farther.
  dragonFire(type, L, x, z, top, best, src) {
    const def = DRAGONS[type];
    const boost = src.boost || 1;
    const reach = this.fx.dragonRange * (src.reach || 1);
    if (type === 'ember') {
      this.shots.push({
        id: this.nextId++, kind: 'fire', x, z, y: top, target: best,
        tx: best.x, tz: best.z, ty: best.def.scale, speed: 26, damage: def.damage[L] * boost * this.fx.fire, level: L,
      });
      this.emit('emberShot', { x, z });
      if (this.has('twin')) {
        // Twin Flames: a second fireball, for the next orc along. With only one orc about, there is only one fireball.
        const range = def.range[L] * reach;
        let other = null, od = Infinity;
        for (const o of this.orcs) {
          if (o.hp <= 0 || o === best || Math.hypot(o.x - x, o.z - z) > range + o.def.radius) continue;
          const d = Math.hypot(o.x - this.home.x, o.z - this.home.z);
          if (d < od) { od = d; other = o; }
        }
        if (other) {
          this.shots.push({
            id: this.nextId++, kind: 'fire', x, z, y: top, target: other,
            tx: other.x, tz: other.z, ty: other.def.scale, speed: 26, damage: def.damage[L] * boost * this.fx.fire, level: L,
          });
        }
      }
    } else if (type === 'frost') {
      const range = def.range[L] * reach;
      // Deep Freeze: every so often, a breath freezes orcs where they stand.
      src.breaths = (src.breaths || 0) + 1;
      const freeze = this.has('deepfreeze') && src.breaths % TRICKS.deepfreeze.every === 0;
      for (const o of this.orcs) {
        if (o.hp <= 0) continue;
        if (Math.hypot(o.x - x, o.z - z) > range + o.def.radius) continue;
        this.chill(o, def.slow[L], def.slowTime);
        if (freeze) {
          o.frozen = o.def.boss ? TRICKS.deepfreeze.bossStun : TRICKS.deepfreeze.stun;
          o.stun = Math.max(o.stun, o.frozen);
        }
        this.damageOrc(o, def.damage[L] * boost, -1);
      }
      this.emit('frostPulse', { x, z, range, freeze });
    } else if (type === 'cyborg') {
      // A laser. It goes straight through everything in its way, out to the end of its range.
      const dx = best.x - x, dz = best.z - z;
      const d = Math.hypot(dx, dz) || 1;
      const ux = dx / d, uz = dz / d;
      const len = def.range[L] * reach + 1;
      const over = this.has('overcharge');
      const width = def.width * (over ? TRICKS.overcharge.width : 1);
      const damage = def.damage[L] * boost * (over ? TRICKS.overcharge.damage : 1);
      const inBeam = (o) => {
        const along = (o.x - x) * ux + (o.z - z) * uz;
        if (along < 0 || along > len + o.def.radius) return false;
        return Math.abs((o.x - x) * uz - (o.z - z) * ux) <= width + o.def.radius;
      };
      for (const o of this.orcs) if (o.hp > 0 && inBeam(o)) this.damageOrc(o, damage, -1);
      for (const f of this.forts) if (f.hp > 0 && f.open && inBeam(f)) this.damageFort(f, damage, -1);
      this.emit('laser', { x, y: top, z, tx: x + ux * len, ty: Math.min(top, 1.1), tz: z + uz * len, level: L, wide: over });
      // Rapid Fire: every other laser has another one hard on its heels.
      src.shots = (src.shots || 0) + 1;
      if (this.has('rapid') && src.shots % 2 === 1) src.cd = Math.min(src.cd, TRICKS.rapid.gap);
    } else {
      const fl = def.flight;
      this.shots.push({
        id: this.nextId++, kind: 'bomb', sx: x, sz: z, sy: top,
        tx: best.x + best.vx * fl, tz: best.z + best.vz * fl,
        x, z, y: top, t: 0, dur: fl, damage: def.damage[L] * boost, splash: def.splash[L] * (this.has('bigbang') ? TRICKS.bigbang.splash : 1), level: L,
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
      t.dazed = Math.max(0, (t.dazed || 0) - dt);
      if (t.hexed > 0 || t.dazed > 0) continue; // fast asleep, or seeing stars after a blast
      const def = DRAGONS[t.type];
      const L = t.level;
      const best = this.dragonTarget(t.x, t.z, def, L);
      if (best) t.aimYaw = turnToward(t.aimYaw, yawTo(best.x - t.x, best.z - t.z), 6 * dt);
      if (def.hatches) { this.tendBrood(t, L, 1.9); continue; }
      if (!best || t.scared > 0 || t.cd > 0) continue;
      t.cd = def.cooldown[L];
      t.fireAnim = 1;
      this.dragonFire(t.type, L, t.x, t.z, 2.5 + L * 0.2, best, t);
    }
  }

  // ------------------------------------------------------- mother dragons

  // A mother dragon, on her roost or flying as a sidekick, hatches a baby whenever she is short of one.
  tendBrood(mom, L, y) {
    const def = DRAGONS[mom.type];
    const big = this.has('brood');
    const want = def.brood[L] + (big ? TRICKS.brood.more : 0);
    const every = def.cooldown[L] * (big ? TRICKS.brood.sooner : 1);
    let mine = 0;
    for (const b of this.babies) if (b.mom === mom.id) mine++;
    if (mine >= want) { mom.cd = Math.max(mom.cd, every); return; } // the next egg takes its full time
    if (mom.cd > 0 || mom.scared > 0) return;
    mom.cd = every;
    mom.fireAnim = 1;
    const a = this.rng.range(0, TAU);
    this.hatchBaby(mom, L, mom.x + Math.sin(a) * 1.3, mom.z + Math.cos(a) * 1.3, y, a);
  }

  // A baby dragon breaks out of its egg at (x, z), `y` above the ground.
  hatchBaby(mom, L, x, z, y, spot = this.rng.range(0, TAU)) {
    const def = DRAGONS.mother;
    const hp = def.babyHp[L];
    this.babies.push({
      id: this.nextId++, mom: mom.id, x, z, y,
      yaw: spot + Math.PI, hp, maxHp: hp, damage: def.damage[L] * (mom.boost || 1), range: def.range[L] * this.fx.dragonRange * (mom.reach || 1),
      cd: 0.4, nipAnim: 0, flash: 0, walk: 0, speedNow: 0, age: 0, spot,
    });
    this.emit('hatch', { x, z, y });
  }

  // The mother of a baby: a tower, a sidekick, or one head of a super dragon.
  momOf(id) {
    for (const t of this.towers) if (t.id === id) return t;
    for (const s of this.sidekicks) if (s.id === id) return s;
    for (const s of this.supers) for (const h of s.heads) if (h.id === id) return h;
    return null;
  }

  // Babies run at the nearest orc that is not too far from their mother, and nip it.
  updateBabies(dt) {
    for (const b of this.babies) {
      b.age += dt;
      b.cd -= dt;
      b.nipAnim = Math.max(0, b.nipAnim - dt * 4);
      b.flash = Math.max(0, b.flash - dt);
      b.y = Math.max(0, b.y - 6 * dt); // a new baby hops down from the nest
      const mom = this.momOf(b.mom);
      const home = mom || b;
      let prey = null, pd = Infinity;
      for (const o of this.orcs) {
        if (o.hp <= 0) continue;
        if (Math.hypot(o.x - home.x, o.z - home.z) > b.range + o.def.radius) continue;
        const d = Math.hypot(o.x - b.x, o.z - b.z);
        if (d < pd && !this.fenceBetween(b.x, b.z, o.x, o.z)) { pd = d; prey = o; }
      }
      // With nothing to chase, a baby trots back to its own spot beside its mother.
      let gx = home.x + Math.sin(b.spot) * 1.7, gz = home.z + Math.cos(b.spot) * 1.7, stop = 0.25;
      if (prey) { gx = prey.x; gz = prey.z; stop = prey.def.radius + BABY.radius + BABY.reach * 0.6; }
      const dx = gx - b.x, dz = gz - b.z;
      const d = Math.hypot(dx, dz) || 1e-4;
      if (d > stop) {
        b.speedNow = Math.min(BABY.speed, (d - stop) * 6 + 0.5);
        const step = Math.min(d - stop, b.speedNow * dt);
        b.x += (dx / d) * step;
        b.z += (dz / d) * step;
        b.walk += step;
        b.yaw = turnToward(b.yaw, yawTo(dx, dz), 12 * dt);
      } else {
        b.speedNow = 0;
        if (prey) b.yaw = turnToward(b.yaw, yawTo(dx, dz), 12 * dt);
      }
      if (prey && d <= stop + 0.15 && b.cd <= 0) {
        b.cd = BABY.nipEvery;
        b.nipAnim = 1;
        this.damageOrc(prey, b.damage, -1);
        if (prey.hp > 0 && this.has('hicfire')) {
          // Fire Hiccups: the nip comes with a little flame.
          prey.burn = Math.max(prey.burn, TRICKS.hicfire.time);
          prey.burnDps = Math.max(prey.burnDps, b.damage * TRICKS.hicfire.share * this.fx.fire);
        }
        this.emit('nip', { x: prey.x, z: prey.z, y: prey.def.flies ? 1.6 : prey.def.scale * 0.5 });
      }
      const out = Math.hypot(b.x, b.z);
      if (out > this.arena.radius - 0.5) { b.x *= (this.arena.radius - 0.5) / out; b.z *= (this.arena.radius - 0.5) / out; }
    }
    // An orc with a baby at its ankles takes a swing at it.
    for (const b of this.babies) {
      for (const o of this.orcs) {
        if (o.hp <= 0 || o.stun > 0 || o.bonkCd > 0 || o.def.flies) continue;
        if (Math.hypot(o.x - b.x, o.z - b.z) > o.def.radius + BABY.radius + BABY.reach) continue;
        o.bonkCd = BABY.orcRest;
        o.attackAnim = 1;
        b.hp -= this.hitOf(o) * this.diff.damage;
        b.flash = 0.15;
        if (b.hp <= 0) this.emit('babyDown', { x: b.x, z: b.z });
        else this.emit('babyHurt', { x: b.x, z: b.z });
        break;
      }
    }
    if (this.babies.some((b) => b.hp <= 0)) this.babies = this.babies.filter((b) => b.hp > 0);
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
      if (def.hatches) {
        s.aimYaw = turnToward(s.aimYaw, p.yaw, 7 * dt);
        this.tendBrood(s, L, s.y);
        continue;
      }
      let best = null;
      const aim = p.aimTarget;
      if (aim && aim.hp > 0) {
        const ad = Math.hypot(aim.x - s.x, aim.z - s.z);
        if (ad <= def.range[L] * this.fx.dragonRange + aim.def.radius && !(def.minRange && ad < def.minRange)) best = aim;
      }
      if (!best) best = this.dragonTarget(s.x, s.z, def, L, true);
      const want = best ? yawTo(best.x - s.x, best.z - s.z) : p.yaw;
      s.aimYaw = turnToward(s.aimYaw, want, 7 * dt);
      if (!best || s.scared > 0 || s.cd > 0) continue;
      s.cd = def.cooldown[L];
      s.fireAnim = 1;
      this.dragonFire(s.type, L, s.x, s.z, s.y + 0.55, best, s);
    }
  }

  // ---------------------------------------------------------- super dragons

  // Three sidekicks become one super dragon. It keeps what each of them could do.
  mergePets(p) {
    if (!this.canMerge(p)) return null;
    const pets = this.sidekicks.filter((s) => s.owner === p.index).sort((a, b) => a.slot - b.slot).slice(0, SUPER.needs);
    this.sidekicks = this.sidekicks.filter((s) => !pets.includes(s));
    // Any sidekick left over moves up to fill the gap.
    this.sidekicks.filter((s) => s.owner === p.index).forEach((s, i) => { s.slot = i; });
    const n = this.supers.length;
    const x = pets.reduce((a, s) => a + s.x, 0) / pets.length;
    const z = pets.reduce((a, s) => a + s.z, 0) / pets.length;
    const y = pets.reduce((a, s) => a + s.y, 0) / pets.length;
    const sup = {
      id: this.nextId++, owner: p.index, x, z, y, yaw: p.yaw, aimYaw: p.yaw, age: 0, fireAnim: 0, speedNow: 0,
      rider: null, fetch: null, // the player on its back, and the player it is on its way to pick up
      ring: SUPER.rings[n % SUPER.rings.length], dir: n % 2 ? -1 : 1, angle: Math.atan2(x - this.home.x, z - this.home.z),
      // A head keeps its sidekick's number, so a mother dragon's babies still know her.
      heads: pets.map((s, i) => ({
        id: s.id, type: s.type, x, z, cd: 0.8 + i * 0.5, breaths: s.breaths || 0, scared: 0, fireAnim: 0,
        boost: SUPER.damage, reach: SUPER.reach,
      })),
    };
    this.supers.push(sup);
    p.stats.supers++;
    this.emit('superDragon', { player: p.index, x, y, z, kinds: sup.heads.map((h) => h.type) });
    return sup;
  }

  // A super dragon flies round and round the unicorn, wherever the unicorn is, and each of its
  // heads fights whatever comes into reach below.
  updateSupers(dt) {
    const L = SUPER.level;
    const H = this.home;
    const R = SUPER.ride;
    for (const s of this.supers) {
      s.age += dt;
      s.fireAnim = Math.max(0, s.fireAnim - dt * 3);
      const rider = s.rider != null ? this.players[s.rider] : null;
      const caller = s.fetch != null ? this.players[s.fetch] : null;
      s.bashCd = Math.max(0, (s.bashCd || 0) - dt);
      if (rider) {
        // It goes where its rider steers: see ride().
      } else if (caller && caller.dizzy <= 0 && caller.riding == null) {
        // Somebody whistled. Swoop down to them, and pick them up.
        const dx = caller.x - s.x, dz = caller.z - s.z;
        const d = Math.hypot(dx, dz);
        s.speedNow = Math.min(R.fetchSpeed, d * 3 + 2);
        if (d > 1e-4) {
          const step = Math.min(d, s.speedNow * dt);
          s.x += (dx / d) * step;
          s.z += (dz / d) * step;
          if (d > 0.5) s.yaw = turnToward(s.yaw, yawTo(dx, dz), 5 * dt);
        }
        // Inside the keep it does not swoop. It trots over, along the floor.
        const low = this.delve ? DELVE.super.hover : caller.y + R.swoop;
        s.y += ((d < 9 || this.delve ? low : SUPER.height) - s.y) * (1 - Math.exp(-3.5 * dt));
        if (d < R.reach && s.y < low + 1.2) {
          s.fetch = null;
          s.rider = caller.index;
          caller.riding = s.id;
          caller.vy = 0; caller.vx = 0; caller.vz = 0; caller.trapped = 0;
          caller.y = this.seatOf(s);
          caller.stats.rides++;
          this.emit('mount', { player: caller.index, x: s.x, y: s.y, z: s.z, dragon: s.id });
        }
      } else if (this.delve) {
        s.fetch = null;
        this.walkSuper(s, dt);
      } else {
        s.fetch = null;
        s.angle += (s.dir * SUPER.speed * dt) / s.ring;
        const tx = H.x + Math.sin(s.angle) * s.ring, tz = H.z + Math.cos(s.angle) * s.ring;
        const dx = tx - s.x, dz = tz - s.z;
        const d = Math.hypot(dx, dz);
        // It keeps up with its place on the circle, and hurries to it when it has just been made.
        s.speedNow = Math.min(SUPER.speed * 2.5, Math.max(SUPER.speed, d * 2));
        if (d > 1e-4) {
          const step = Math.min(d, s.speedNow * dt);
          s.x += (dx / d) * step;
          s.z += (dz / d) * step;
        }
        s.y += (SUPER.height - s.y) * (1 - Math.exp(-1.2 * dt));
        // It faces the way it flies: along the circle, once it is on it.
        const along = s.angle + (s.dir * Math.PI) / 2;
        const want = d > 2 ? yawTo(dx, dz) : yawTo(Math.sin(along), Math.cos(along));
        s.yaw = turnToward(s.yaw, want, 2.5 * dt);
      }
      let look = null;
      for (const h of s.heads) {
        h.x = s.x; h.z = s.z;
        h.cd -= dt;
        h.fireAnim = Math.max(0, h.fireAnim - dt * 3);
        const def = DRAGONS[h.type];
        if (def.hatches) { this.tendBrood(h, L, s.y - 1); continue; }
        const best = this.headTarget(s, def, this.delve ? rider || this.players[s.owner] : rider);
        if (best && !look) look = best;
        if (!best || h.cd > 0) continue;
        h.cd = def.cooldown[L];
        h.fireAnim = 1;
        s.fireAnim = 1;
        this.dragonFire(h.type, L, s.x - Math.sin(s.yaw) * 2, s.z - Math.cos(s.yaw) * 2, s.y - 0.4, best, h);
      }
      s.aimYaw = turnToward(s.aimYaw, look ? yawTo(look.x - s.x, look.z - s.z) : s.yaw, 4 * dt);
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
          if (s.target && s.target.hp > 0) {
            this.hit(s.target, s.damage, -1);
            if (!s.target.fort && this.has('wildfire')) {
              s.target.burn = TRICKS.wildfire.time;
              s.target.burnDps = Math.max(s.target.burnDps, s.damage * TRICKS.wildfire.share);
            }
          }
          this.lightTar(s.tx, s.tz);
          this.emit('emberHit', { x: s.tx, z: s.tz, y: s.ty });
        } else {
          s.x += (dx / d) * stepLen; s.z += (dz / d) * stepLen; s.y += (dy / d) * stepLen;
        }
      } else {
        s.t += dt;
        const f = Math.min(1, s.t / s.dur);
        s.x = s.sx + (s.tx - s.sx) * f;
        s.z = s.sz + (s.tz - s.sz) * f;
        s.y = s.sy * (1 - f) + 0.2 * f + (s.mini ? 1.6 : s.fluff ? 7 : 4.5) * f * (1 - f);
        if (f >= 1) {
          s.done = true;
          const by = s.by ?? -1; // a ball of fluff from a cannon counts for whoever aimed it
          const bang = this.has('bigbang') && !s.mini && !s.fluff;
          for (const o of this.orcs) {
            if (o.hp <= 0) continue;
            const d = Math.hypot(o.x - s.tx, o.z - s.tz);
            if (d >= s.splash + o.def.radius) continue;
            if (bang && !o.def.flies) this.shove(o, s.tx, s.tz, TRICKS.bigbang.knock); // Big Bang throws them back
            this.damageOrc(o, s.damage, by);
          }
          for (const f of this.forts) {
            if (f.hp <= 0 || !f.open) continue;
            if (Math.hypot(f.x - s.tx, f.z - s.tz) < s.splash + f.def.radius) this.damageFort(f, s.damage, by);
          }
          this.emit('bombLand', { x: s.tx, z: s.tz, radius: s.splash, mini: !!s.mini, fluff: !!s.fluff });
          if (this.has('cluster') && !s.mini && !s.fluff) {
            // Three little bombs hop out and land a moment later.
            const C = TRICKS.cluster;
            for (let i = 0; i < C.count; i++) {
              const a = s.id + (i / C.count) * TAU;
              this.shots.push({
                id: this.nextId++, kind: 'bomb', mini: true, sx: s.tx, sz: s.tz, sy: 0.3,
                tx: s.tx + Math.sin(a) * s.splash * C.spread, tz: s.tz + Math.cos(a) * s.splash * C.spread,
                x: s.tx, z: s.tz, y: 0.3, t: 0, dur: C.flight, damage: s.damage * C.damage, splash: s.splash * C.splash, level: 0,
              });
            }
          }
        }
      }
    }
    if (this.shots.some((s) => s.done)) this.shots = this.shots.filter((s) => !s.done);
  }

  // ----------------------------------------------------------------- orcs

  // `quiet` is for slow harm like fire, which should not make the orc flash white the whole time.
  damageOrc(o, dmg, by, quiet = false) {
    if (o.hp <= 0) return;
    if (o.asleep) this.wake(o); // nobody sleeps through that
    if ((o.slowT > 0 || o.frozen > 0) && this.has('brittle')) dmg *= TRICKS.brittle.harm; // Brittle Ice
    if (o.drum > 0) dmg *= ENGINEER.drum.harm; // marching to a drum tower's beat
    if (o.shield > 0) {
      // A magic shield soaks it all up, until it bursts.
      o.shield -= dmg;
      if (o.shield <= 0) {
        o.shield = 0;
        this.emit('shieldPop', { x: o.x, z: o.z, y: o.def.scale });
      } else if (!quiet) {
        this.emit('shieldHit', { x: o.x, z: o.z, y: o.def.scale });
      }
      return;
    }
    o.hp -= dmg;
    if (!quiet) o.flash = 0.12;
    if (o.hp > 0) return;
    o.hp = 0;
    this.score += o.def.score;
    if (by >= 0 && this.players[by]) this.players[by].stats.kills++;
    if (o.def.beans > 0) {
      const value = o.def.beans + (this.has('magnet') ? TRICKS.magnet.beans : 0);
      this.beans.push({ id: this.nextId++, x: o.x, z: o.z, value, age: 0, homing: false });
    }
    this.emit('orcDied', { orcType: o.type, x: o.x, z: o.z, by, scale: o.def.scale, flies: !!o.def.flies });
    // Now and then an orc drops a powerup.
    if (this.luck() < (POWERUPS.drop[o.type] ?? POWERUPS.drops) * this.drops) this.dropPowerup(o.x, o.z);
    if (this.delve) this.delveFall(o);
    if (o.def.bombs && !o.banged) {
      // The barrel is still lit. It goes off where it fell: sooner, if the fuse had been burning already.
      const fuse = o.fuse > 0 ? Math.min(o.fuse, SAPPER.dropFuse) : SAPPER.dropFuse;
      this.dropKeg(o.x, o.z, fuse, SAPPER, by);
      this.emit('barrelDrop', { x: o.x, z: o.z, radius: SAPPER.radius, time: fuse });
    }
    if (o.crew > 0) {
      // The carriage comes down with the giant. The archers climb out of the wreck, and fight on foot.
      for (let i = 0; i < o.crew; i++) {
        const a = o.yaw + i * 2.1;
        const r = this.spawnOrc({ type: o.def.carries, x: o.x + Math.sin(a) * 1.3, z: o.z + Math.cos(a) * 1.3 });
        r.stun = GIANT.stun + i * 0.3;
        if (o.asleep != null) r.asleep = false;
      }
      this.emit('spill', { x: o.x, z: o.z, count: o.crew });
    }
    if (o.def.rider) {
      // The wolf runs off. Its rider lands in a heap, gets up, and fights on foot.
      const r = this.spawnOrc({ type: o.def.rider, x: o.x, z: o.z });
      r.hp = r.maxHp = Math.max(1, Math.round(r.maxHp * RIDER.hp));
      r.stun = RIDER.stun;
      r.yaw = o.yaw;
      this.emit('dismount', { x: o.x, z: o.z });
    }
    if (o.def.casts) {
      // A mage's spells end with the mage.
      let any = false;
      for (const f of this.fogs) if (f.owner === o.id && f.life - f.t > 1) { f.t = f.life - 1; any = true; }
      for (const t of this.towers) if (t.hexed > 0 && t.hexedBy === o.id) { t.hexed = 0; any = true; }
      for (const b of this.orcs) if (b.shield > 0 && b.shieldBy === o.id) { b.shield = 0; any = true; }
      if (this.bolts.some((b) => b.owner === o.id)) { this.bolts = this.bolts.filter((b) => b.owner !== o.id); any = true; }
      if (any) this.emit('dispel', { x: o.x, z: o.z });
    }
    if (o.def.summons) {
      // And a necromancer's bats drop out of the air with him.
      let any = false;
      for (const b of this.orcs) if (b.master === o.id && b.hp > 0) { this.damageOrc(b, b.hp, by); any = true; }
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
    for (const c of this.cannons) check(c.x, c.z, CANNON.radius);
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
        if (o.def.smashes && w.hp != null) continue; // a brute goes through, not around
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

  // The wall too tall to see over that stands between two spots, if there is one.
  tallWall(x0, z0, x1, z1) {
    for (const w of this.walls) {
      if (w.h > 2 && segSeg(x0, z0, x1, z1, w.ax, w.az, w.bx, w.bz) < w.r) return w;
    }
    return null;
  }

  // True when a wall too tall to see over stands between two spots.
  fenceBetween(x0, z0, x1, z1) {
    return !!this.tallWall(x0, z0, x1, z1);
  }

  // How far a straight line from (x, z) runs, in the direction (dx, dz), before it meets a wall
  // too tall to see over: `max` if it meets none that soon. The answer changes smoothly as the
  // line swings round, which is what a camera needs. It is found by halving, to within a
  // hair: a longer line meets every wall a shorter one does, so there is one place to find.
  roomTo(x, z, dx, dz, max) {
    if (!this.fenceBetween(x, z, x + dx * max, z + dz * max)) return max;
    let lo = 0, hi = max;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      if (this.fenceBetween(x, z, x + dx * mid, z + dz * mid)) hi = mid; else lo = mid;
    }
    return lo;
  }

  // How far behind animal `p` a camera can sit, inside the keep: see CAMERA. `was` is the answer
  // from the frame before, or null if there was none, and `dt` is how long ago that was.
  // The camera used to come in by steps, straight to wherever it fitted. In a passage it moves
  // whenever the animal turns, and steps made that look like the game stuttering. So now it
  // glides. It is never on the far side of the wall right behind the animal: that part is not
  // eased. But it feels to each side too, so by the time a corner swings round behind the
  // animal, the camera is most of the way in already.
  followRoom(p, was, dt) {
    const C = CAMERA, reach = C.back + C.gap;
    const roomAt = (turn) => Math.max(C.near, this.roomTo(p.x, p.z, Math.sin(p.yaw + turn), Math.cos(p.yaw + turn), reach) - C.gap);
    const hard = roomAt(0);
    let soft = hard;
    for (const turn of C.feel) soft = Math.min(soft, roomAt(turn));
    if (was == null) return soft;
    const eased = was + (soft - was) * (1 - Math.exp(-(soft < was ? C.in : C.out) * dt));
    return Math.min(hard, eased);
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
      o.frozen = Math.max(0, o.frozen - dt);
      o.slowT = Math.max(0, o.slowT - dt);
      if (o.slowT <= 0) o.slow = 1;
      o.rage = Math.max(0, o.rage - dt);
      o.drum = Math.max(0, o.drum - dt);
      o.crewAnim = Math.max(0, o.crewAnim - dt * 2.5);
      if (o.shield > 0) {
        o.shieldT -= dt;
        if (o.shieldT <= 0) o.shield = 0;
      }
      o.kettle = Math.max(0, o.kettle - dt);
      if (o.burn > 0 && (o.slowT > 0 || o.frozen > 0) && o.kettle <= 0 && this.has('kettle')) {
        // Fire and Ice: on fire and chilled at once, it goes off like a kettle. The fire goes out.
        const K = TRICKS.kettle;
        o.kettle = K.rest;
        o.burn = 0; o.burnDps = 0;
        o.stun = Math.max(o.stun, o.def.boss ? K.stun * 0.4 : K.stun);
        this.emit('kettle', { x: o.x, z: o.z, y: o.def.scale * 1.7, orc: o.id });
        this.damageOrc(o, K.damage, -1);
        if (o.hp <= 0) continue;
      }
      if (o.burn > 0) {
        // On fire, thanks to an Ember Dragon.
        o.burn -= dt;
        this.damageOrc(o, o.burnDps * dt, -1, true);
        if (o.hp <= 0) continue;
        if (o.burn <= 0) o.burnDps = 0;
      }

      // Has this orc been held up at a wall? It counts as stuck when it wants to walk and cannot.
      const moved = Math.hypot(o.x - o.px, o.z - o.pz);
      o.px = o.x; o.pz = o.z;
      const wall = o.touch && !o.touch.gone ? o.touch : null;
      if (wall && o.wantSp > 0.5 && moved < o.wantSp * dt * 0.3) o.stuckT += dt;
      else o.stuckT = Math.max(0, o.stuckT - dt * 2);
      o.wantSp = 0;

      o.x += o.kx * dt; o.z += o.kz * dt;
      const kd = Math.exp(-4 * dt);
      o.kx *= kd; o.kz *= kd;

      // Where this orc is headed, and how close it wants to get. Most walk up to the unicorn and club it.
      const H = this.home;
      let gx = H.x, gz = H.z, stop = UNICORN.radius + def.radius + 0.4;
      let clubs = true, hold = false, face = null, victim = null;
      let mark = null; // what a demolition orc is going to blow up: { x, z, r }
      let pace = def.speed; // how fast it walks, before frost and the like
      const home = Math.hypot(o.x - H.x, o.z - H.z); // how far it is from the unicorn's spot
      const inside = Math.hypot(o.x, o.z) < this.arena.radius - 1;
      if (o.stun > 0) { o.draw = 0; o.casting = 0; o.stomp = 0; o.rev = 0; o.dash = 0; }

      // An orc in a squad keeps its place in the formation until the squad charges.
      let slot = null;
      const sq = o.squad;
      if (sq) {
        const i = sq.members.indexOf(o);
        const [sx, sz] = i >= 0 ? this.slot(sq, i) : [o.x, o.z];
        const far = Math.hypot(sx - o.x, sz - o.z);
        if (i < 0 || (sq.state === 'march' && far > FORMATION.straggler)) o.squad = null; // left behind
        else slot = { x: sx, z: sz, far };
      }
      // A fox's decoy fools any orc that fights with a club or with teeth.
      const fooled = !def.boss && !def.shoots && !def.casts && !def.summons && !def.flies ? this.lure(o.x, o.z) : null;

      if (this.delve) {
        // Inside the keep, orcs stand guard until they notice an animal, and then they go for it.
        ({ gx, gz, stop, clubs, hold, face, victim, mark } = this.delveOrc(o, fooled, dt));
      } else if (fooled) {
        gx = fooled.x; gz = fooled.z;
        stop = def.radius + 0.75;
        victim = fooled;
        slot = null;
        o.hunt = 0;
        if (def.bombs) { mark = { x: fooled.x, z: fooled.z, r: 0.4 }; clubs = false; } // it blows the fake fox up
      } else if (def.bombs) {
        // A demolition orc runs at the nearest thing the team has built, or else at the unicorn.
        mark = this.sapperMark(o) || { x: H.x, z: H.z, r: UNICORN.radius };
        gx = mark.x; gz = mark.z;
        stop = mark.r + def.radius + SAPPER.reach;
        clubs = false;
        face = mark;
      } else if (def.sniff || o.flung) {
        // Wargs chase the nearest player they can smell. One that cannot catch its prey gives up for a while.
        // So does an orc that a trebuchet has thrown, and when it gives up, it gives up for good.
        const nose = def.sniff ? def : FORT.treb;
        o.tired = Math.max(0, o.tired - dt);
        let prey = null, pd = nose.sniff;
        if (o.tired <= 0) {
          for (const p of this.players) {
            if (p.dizzy > 0) continue;
            const d = Math.hypot(p.x - o.x, p.z - o.z);
            if (d < pd && !this.fenceBetween(o.x, o.z, p.x, p.z)) { pd = d; prey = p; }
          }
        }
        if (prey) {
          o.hunt += dt;
          if (o.hunt > nose.patience) { o.hunt = 0; o.tired = nose.rest; o.flung = false; }
          gx = prey.x; gz = prey.z;
          stop = def.radius + PLAYER.radius + 0.1;
          clubs = false;
          face = prey;
          slot = null; // the hunt comes before the pack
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
      } else if (def.casts || def.summons) {
        // Mages cast spells on the way in. Necromancers stop well short and call up bats.
        const S = def.summons ? NECRO : MAGE;
        if (def.summons) { clubs = false; stop = NECRO.standoff; }
        else if (inside) this.mageBolt(o, dt);
        o.castCd -= dt;
        if (o.casting > 0) {
          hold = true;
          o.casting -= dt;
          o.attackAnim = Math.max(0, o.casting / S.castTime); // the staff goes up and comes down
          if (o.casting <= 0) {
            o.casting = 0;
            if (def.summons) this.summonBats(o);
            else this.castSpell(o);
          }
        } else if (o.castCd <= 0 && inside && o.stun <= 0 && (def.summons ? this.batsOf(o) < NECRO.maxBats : home > stop)) {
          o.castCd = S.castEvery;
          o.casting = S.castTime;
          o.attackAnim = 1;
          hold = true;
          this.emit('castStart', { x: o.x, z: o.z, orcType: o.type });
        }
      } else if (def.builds) {
        // Engineers have work to do. One with nothing to build goes for the unicorn like a grunt.
        const job = this.engineerJob(o);
        if (job) {
          gx = job.x; gz = job.z;
          stop = (job.def ? job.def.radius : job.what === 'trap' ? 0.3 : job.what === 'palisade' ? ENGINEER.palisade.radius : FORT[job.what === 'tower' ? 'watch' : job.what].radius) + def.radius + 0.6;
          clubs = false;
          face = job;
          if (Math.hypot(gx - o.x, gz - o.z) <= stop + 0.25 && o.stun <= 0) {
            hold = true;
            this.hammer(o, job, dt);
          }
        }
      }
      if (def.leads && o.stun <= 0 && inside && !o.asleep && !this.diff.rage) {
        // A captain bellows, and every orc that hears him goes into a rage. Grim orcs are in one
        // already, so a Grim captain saves his breath.
        o.cryCd -= dt;
        if (o.cryCd <= 0) this.warCry(o);
      }
      if (def.boss) {
        // The chief stomps when a fluffy animal comes close. He lifts his foot first.
        o.stompCd -= dt;
        if (o.stomp > 0) {
          hold = true;
          o.stomp -= dt;
          o.attackAnim = Math.max(o.attackAnim, 0.5);
          if (o.stomp <= 0) { o.stomp = 0; this.stomp(o); }
        } else if (o.stompCd <= 0 && o.stun <= 0 && !o.asleep && this.players.some((p) => p.dizzy <= 0 && Math.hypot(p.x - o.x, p.z - o.z) < LEADER.stompRange)) {
          o.stomp = LEADER.stompWindup;
          o.stompCd = LEADER.stompEvery;
          hold = true;
          this.emit('stompStart', { x: o.x, z: o.z, radius: LEADER.stompRadius, time: LEADER.stompWindup });
        }
      }
      if (def.bombs) {
        // The fuse burns down whatever else happens to the orc. Stars round its head do not put it out.
        if (o.fuse > 0) {
          hold = true;
          o.fuse -= dt;
          if (o.fuse <= 0) { this.sapperBang(o); continue; }
        } else if (mark && o.stun <= 0 && Math.hypot(mark.x - o.x, mark.z - o.z) <= mark.r + def.radius + SAPPER.reach + 0.3) {
          o.fuse = SAPPER.fuse;
          hold = true;
          this.emit('fuse', { x: o.x, z: o.z, radius: SAPPER.radius, time: SAPPER.fuse });
        }
      }
      if (o.crew > 0 && o.stun <= 0 && inside && !o.asleep) {
        // The archers in a giant's carriage take turns to shoot: at an animal who is close, and at the unicorn if not.
        o.crewCd -= dt;
        if (o.crewCd <= 0) {
          let prey = null, pd = GIANT.range;
          for (const p of this.players) {
            if (p.dizzy > 0) continue;
            const d = Math.hypot(p.x - o.x, p.z - o.z);
            if (d < pd && d > 2.5 && !(this.delve && this.fenceBetween(o.x, o.z, p.x, p.z))) { pd = d; prey = p; }
          }
          const u = this.unicorn;
          const shot = prey || (Math.hypot(u.x - o.x, u.z - o.z) <= GIANT.range && !(this.delve && this.fenceBetween(o.x, o.z, u.x, u.z)) ? u : null);
          if (shot) {
            o.crewCd = GIANT.every / o.crew;
            o.crewAnim = 1;
            this.shootArrow(o, shot, shot === prey, def.scale * GIANT.height, ORCS[def.carries].hit);
          } else {
            o.crewCd = 0.4;
          }
        }
      }
      if (def.charges && !o.asleep) {
        // A brute puts its head down and charges at an animal that is close, and right in front of it.
        o.dashCd -= dt;
        if (o.rev > 0) {
          hold = true;
          o.rev -= dt;
          o.attackAnim = Math.max(o.attackAnim, 0.4);
          face = { x: o.x - Math.sin(o.dashYaw), z: o.z - Math.cos(o.dashYaw) };
          if (o.rev <= 0) { o.rev = 0; o.dash = CHARGE.time; o.bonkCd = Math.max(o.bonkCd, 0.25); }
        } else if (o.dash <= 0 && o.dashCd <= 0 && o.stun <= 0 && inside && !(sq && sq.state === 'muster')) {
          for (const p of this.players) {
            if (p.dizzy > 0 || (p.riding != null && !this.delve) || p.manning != null) continue;
            const dx = p.x - o.x, dz = p.z - o.z;
            const d = Math.hypot(dx, dz);
            if (d > CHARGE.range || d < def.radius + 1.6) continue;
            if (Math.abs(wrapAngle(yawTo(dx, dz) - o.yaw)) > CHARGE.cone || this.fenceBetween(o.x, o.z, p.x, p.z)) continue;
            o.rev = CHARGE.windup;
            o.dashYaw = yawTo(dx, dz);
            o.dashCd = CHARGE.every;
            hold = true;
            this.emit('chargeStart', { x: o.x, z: o.z, yaw: o.dashYaw, orc: o.id, time: CHARGE.windup, reach: CHARGE.speed * CHARGE.time });
            break;
          }
        }
      }
      if (slot) {
        gx = slot.x; gz = slot.z;
        stop = 0.3;
        clubs = false;
        // Hurry to catch up, and then keep step with the squad.
        const top = def.speed * (slot.far > 3 ? FORMATION.catchUp : def.speed < 1.9 ? FORMATION.hustle : 1.15);
        pace = Math.min(top * (o.rage > 0 ? LEADER.rageSpeed : 1), sq.speedNow / this.orcPace + (slot.far - stop) * 2);
        if (!face) face = { x: o.x - Math.sin(sq.yaw), z: o.z - Math.cos(sq.yaw) };
      }

      const tx = gx - o.x, tz = gz - o.z;
      const dist = Math.hypot(tx, tz) || 1e-4;
      let tvx = 0, tvz = 0;
      o.attacking = false;
      o.smashing = false;
      // What the ground is like under it: tar is slow going, and there is no grip on ice.
      const ground = def.flies || !this.terrain.length ? FLAT : this.groundFor(o, true);
      if (o.dash > 0 && o.stun <= 0) {
        // Head down, in a straight line. It cannot turn, and it does not stop for much.
        o.dash -= dt;
        o.attacking = true;
        o.attackAnim = Math.max(o.attackAnim, 0.6);
        const sp = CHARGE.speed * o.slow * ground.speed;
        o.wantSp = sp;
        tvx = -Math.sin(o.dashYaw) * sp; tvz = -Math.cos(o.dashYaw) * sp;
        for (const p of this.players) {
          if (p.dizzy > 0 || p.invuln > 0 || p.manning != null) continue;
          if (p.y > 1.15 && !(this.delve && p.riding != null)) continue; // jumped clear, or up on a dragon
          if (Math.hypot(p.x - o.x, p.z - o.z) > def.radius + PLAYER.radius + 0.5) continue;
          const was = p.hp;
          this.hurtPlayer(p, def.bonk * CHARGE.damage * this.diff.damage * (o.rage > 0 ? LEADER.rageHit : 1), o);
          if (p.hp < was) { p.kx += -Math.sin(o.dashYaw) * CHARGE.knock; p.kz += -Math.cos(o.dashYaw) * CHARGE.knock; }
          o.dash = 0;
          o.bonkCd = 1.1;
          this.emit('chargeHit', { x: p.x, z: p.z, player: p.index });
          break;
        }
        if (o.dash <= 0) { o.dash = 0; o.stun = Math.max(o.stun, CHARGE.winded); this.emit('chargeEnd', { x: o.x, z: o.z, orc: o.id }); }
      } else if (o.stun <= 0) {
        if (hold) {
          // Standing still to shoot or cast.
        } else if (dist > stop) {
          let dx, dz;
          if (def.flies) {
            // Bats go straight there, over everything, with a flutter from side to side.
            const weave = dist > 3 ? Math.sin(o.age * 5 + o.id) * 0.55 : 0;
            const c = Math.cos(weave), s = Math.sin(weave);
            dx = (tx * c - tz * s) / dist; dz = (tx * s + tz * c) / dist;
          } else if (this.delve) {
            dx = tx / dist; dz = tz / dist; // the way through the maze is worked out already: see delveHunt
          } else {
            const [wx, wz] = this.route(o, gx, gz);
            const wd = Math.hypot(wx - o.x, wz - o.z) || 1e-4;
            [dx, dz] = this.steer(o, (wx - o.x) / wd, (wz - o.z) / wd);
          }
          const sp = pace * o.slow * this.orcPace * (o.rage > 0 && !slot ? LEADER.rageSpeed : 1) * ground.speed;
          o.wantSp = sp;
          // A brute smashes any wall in its way. So does any orc that has been stuck at one for a while.
          if (wall && ((def.smashes && this.wallBlocks(wall, o, dx, dz)) || o.stuckT > WALL.stuck)) {
            o.attacking = true;
            o.smashing = true;
            face = this.wallPoint(wall, o.x, o.z);
            if (o.attackCd <= 0) {
              o.attackCd = def.hitEvery;
              o.attackAnim = 1;
              this.damageWall(wall, this.hitOf(o), o);
              if (o.hp <= 0) continue; // pricked by a spike
            }
          } else {
            tvx = dx * sp; tvz = dz * sp;
          }
        } else if (clubs) {
          o.attacking = true;
          face = victim || this.unicorn;
          if (o.attackCd <= 0) {
            o.attackCd = def.hitEvery;
            o.attackAnim = 1;
            if (victim) {
              victim.hp -= this.hitOf(o);
              victim.flash = 0.15;
              this.emit('decoyHurt', { x: victim.x, z: victim.z });
            } else {
              this.hurtUnicorn(this.hitOf(o) * this.diff.damage, o);
            }
          }
        }
        if (def.boss) {
          o.roarCd -= dt;
          if (o.roarCd <= 0) {
            // Cyborg dragons do not scare.
            // Nor does any dragon of a team with Brave Hearts.
            const near = this.has('brave') ? [] : [...this.towers, ...this.sidekicks].filter((t) => !DRAGONS[t.type].steady && Math.hypot(t.x - o.x, t.z - o.z) < 14);
            if (near.length) {
              o.roarCd = 9;
              for (const t of near) t.scared = 3;
              this.emit('roar', { x: o.x, z: o.z });
            }
          }
        }
      }
      const k = 1 - Math.exp(-8 * ground.grip * dt);
      o.vx += (tvx - o.vx) * k;
      o.vz += (tvz - o.vz) * k;
      o.x += o.vx * dt; o.z += o.vz * dt;
      const sp = Math.hypot(o.vx, o.vz);
      o.walk += sp * dt;
      if (sp > 0.25) o.yaw = turnToward(o.yaw, yawTo(o.vx, o.vz), 8 * dt);
      else if (face) o.yaw = turnToward(o.yaw, yawTo(face.x - o.x, face.z - o.z), 8 * dt);
    }

    // Orcs shove each other apart. Big orcs barely budge. Bats only bump into other bats.
    for (let i = 0; i < orcs.length; i++) {
      const a = orcs[i];
      if (a.hp <= 0) continue;
      for (let j = i + 1; j < orcs.length; j++) {
        const b = orcs[j];
        if (b.hp <= 0 || !a.def.flies !== !b.def.flies) continue;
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
      o.touch = null;
      if (!o.def.flies) {
        for (const ob of this.obstacles) pushOut(o, ob.x, ob.z, ob.r + r);
        // Remember a wall that can be broken, in case this orc decides to break it.
        for (const w of this.walls) if (pushOutWall(o, w, w.r + r) && w.hp != null) o.touch = w;
        // Orcs go in and out through their own gate.
        for (const f of this.forts) if (f.hp > 0 && f.kind !== 'gate') pushOut(o, f.x, f.z, f.def.radius + r);
        if (!o.def.boss) for (const t of this.towers) pushOut(o, t.x, t.z, TOWER.radius + r);
        for (const c of this.cannons) pushOut(o, c.x, c.z, CANNON.radius + r);
      }
      pushOut(o, this.home.x, this.home.z, UNICORN.radius + r);
    }

    for (const p of this.players) {
      if (p.dizzy > 0 || p.invuln > 0) continue;
      for (const o of orcs) {
        if (o.hp <= 0 || o.stun > 0 || o.bonkCd > 0 || !o.def.bonk) continue;
        // Jumped clear, or up on a dragon. Inside the keep a dragon goes along the floor, and its rider is in reach.
        if (p.y > (o.def.low ? PLAYER.jumpDodge : 1.15) && !(this.delve && p.riding != null)) continue;
        if (Math.hypot(o.x - p.x, o.z - p.z) > o.def.radius + PLAYER.radius + 0.35) continue;
        o.bonkCd = 1.1;
        o.attackAnim = 1;
        o.hunt = 0;
        this.hurtPlayer(p, o.def.bonk * this.diff.damage * (o.rage > 0 ? LEADER.rageHit : 1), o);
        break;
      }
    }
  }

  // ------------------------------------------------------- inside the keep

  // The maze's walls, as the game keeps walls: thick, and far too tall to jump or to throw over.
  stoneWalls() {
    const W = DELVE.wall;
    return this.maze.walls().map((w, i) => ({ kind: w.door ? 'door' : 'stone', r: W.radius, h: W.height, seed: i, ax: w.ax, az: w.az, bx: w.bx, bz: w.bz }));
  }

  // The maze has changed: a door has opened, or a super dragon has knocked a hole in a wall.
  rebuildWalls() {
    this.walls = [...this.walls.filter((w) => w.kind !== 'stone' && w.kind !== 'door'), ...this.stoneWalls()];
    this.wallsVersion++;
    this.flowT = 0;
  }

  // Put the orcs, the key, and the chests where they belong, before anybody comes in.
  fillKeep() {
    const M = this.maze, D = DELVE, N = M.n;
    this.phase = 'wave';
    this.wave = 0;
    this.seen = new Set(); // the cells the team has looked into, for the map
    this.flows = []; // for each player, how far every cell is from them
    this.flowT = 0;
    this.chests = [];
    this.key = null; // { x, z, held } once the captain who carries it has dropped it
    const from = M.flow(M.start.i, M.start.j);
    const cells = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (!M.inThrone(i, j) && from[j][i] !== Infinity) cells.push({ i, j, d: from[j][i] });
    cells.sort((a, b) => b.d - a.d || a.j - b.j || a.i - b.i); // the farthest first
    const far = Math.max(1, cells[0].d);
    const post = (c, group, more = {}) => {
      const at = M.center(c.i, c.j);
      const depth = Math.min(1, (c.d ?? far) / far);
      const made = [];
      for (const [type, count] of group) {
        const boss = ORCS[type].boss;
        const n = boss ? count : Math.max(1, Math.round(count * this.countScale));
        for (let q = 0; q < n; q++) {
          const a = made.length * 2.4 + c.i * 1.3 + c.j, r = boss ? 0 : Math.min(2.3, 0.9 + made.length * 0.45);
          const o = this.spawnOrc({ type, x: at.x + Math.sin(a) * r, z: at.z + Math.cos(a) * r, tough: D.hp * (1 + D.tough * depth) });
          Object.assign(o, { asleep: true, yaw: this.rng.range(0, TAU) }, more);
          made.push(o);
        }
      }
      return made;
    };
    const used = new Set([`${M.start.i},${M.start.j}`]);
    const take = (c) => { used.add(`${c.i},${c.j}`); return c; };
    const free = (c) => !used.has(`${c.i},${c.j}`);
    const deadEnds = cells.filter((c) => M.ways(c.i, c.j) === 1 && free(c));
    // The key is with a captain, as far from the way in as a captain can get.
    const keyCell = take(deadEnds[0] || cells[0]);
    post(keyCell, D.keyGuard)[0].hasKey = true;
    // Chests stand in the dead ends, the far ones first, and after that wherever is far.
    for (const c of [...deadEnds, ...cells]) {
      if (this.chests.length >= D.chests) break;
      if (!free(c) || c.d < 2) continue;
      take(c);
      const at = M.center(c.i, c.j);
      this.chests.push({ id: this.nextId++, x: at.x, z: at.z, i: c.i, j: c.j, open: false });
    }
    // Every room has a captain and his squad in it.
    for (const r of M.rooms) {
      const c = cells.find((q) => q.i === r.i && q.j === r.j);
      if (c && free(c) && c.d >= 3) post(take(c), D.room);
    }
    this.furnish(cells, free, take);
    // And the rest stand guard in the passages. The deeper in, the worse they are.
    const turn = D.garrison.map(() => 0);
    for (const c of cells.slice().reverse()) {
      if (c.d < 3 || !free(c) || this.rng() > D.posts) continue; // nobody within sight of the way in
      let tier = 0;
      D.garrison.forEach((g, k) => { if (c.d / far >= g.depth) tier = k; });
      const groups = D.garrison[tier].groups;
      post(c, groups[turn[tier]++ % groups.length]);
    }
    // The chief holds court in the throne room.
    const T = M.throne;
    post({ i: Math.floor((T.i0 + T.i1) / 2), j: T.j0, d: far }, D.court);
    this.garrison = this.orcs.length;
    this.events.length = 0;
  }

  // What the orcs have left about the keep, to make life hard for visitors: fountains (those
  // are an accident), spikes, crossbows, powder kegs, bear traps, and a few powerups. See DELVE.
  // `cells` is every cell of the maze, the farthest from the way in first. `free` says whether
  // a cell is still empty, and `take` marks it as used.
  furnish(cells, free, take) {
    const M = this.maze, D = DELVE, S = M.size, rng = this.rng;
    const some = (list, n) => {
      const pool = list.slice(), out = [];
      while (out.length < n && pool.length) out.push(pool.splice(rng.int(pool.length), 1)[0]);
      return out;
    };
    const inRoom = (c) => M.rooms.some((r) => (c.i === r.i || c.i === r.i + 1) && (c.j === r.j || c.j === r.j + 1));
    // A fountain, in the middle of a room. A room is four cells, so its middle is where they meet.
    for (const r of M.rooms.slice(0, D.fountains.count)) {
      const c = M.center(r.i, r.j);
      const x = c.x + S / 2, z = c.z + S / 2;
      this.fountains.push({ id: this.nextId++, x, z, used: false });
      this.obstacles.push({ kind: 'fountain', r: 1.0, h: 1.1, x, z, rot: 0, size: 1 });
    }
    // A crossbow, with its back to a wall, looking down the longest straight passage it can find.
    const posts = [];
    for (const c of cells) {
      if (!free(c) || c.d < 3 || inRoom(c)) continue;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (M.way(c.i, c.j, di, dj) || !M.way(c.i, c.j, -di, -dj)) continue;
        let run = 0;
        while (M.way(c.i - di * run, c.j - dj * run, -di, -dj)) run++;
        if (run >= 2) posts.push({ c, di, dj, run });
      }
    }
    posts.sort((a, b) => b.run - a.run || b.c.d - a.c.d);
    const hp = (0.55 + 0.45 * this.players.length) * this.diff.hp;
    for (const q of posts) {
      if (this.forts.filter((f) => f.kind === 'sentry').length >= D.sentries.count) break;
      if (!free(q.c)) continue;
      take(q.c);
      const at = M.center(q.c.i, q.c.j);
      const f = makeFort(this, 'sentry', at.x + q.di * (S / 2 - 1.5), at.z + q.dj * (S / 2 - 1.5), hp);
      f.minor = true;
      f.yaw = yawTo(-q.di, -q.dj);
      f.cd = D.sentries.every;
      this.forts.push(f);
    }
    // Spikes, across a straight piece of passage, from wall to wall.
    const period = D.spikes.down + D.spikes.warn + D.spikes.up;
    const straight = cells.filter((c) => {
      if (!free(c) || c.d < 2 || inRoom(c) || M.ways(c.i, c.j) !== 2) return false;
      return (M.way(c.i, c.j, 1, 0) && M.way(c.i, c.j, -1, 0)) || (M.way(c.i, c.j, 0, 1) && M.way(c.i, c.j, 0, -1));
    });
    for (const c of some(straight, D.spikes.count)) {
      take(c);
      const at = M.center(c.i, c.j);
      const ew = M.way(c.i, c.j, 1, 0); // the passage runs east and west, so the spikes run north and south
      const half = S / 2 - D.wall.radius;
      this.spikes.push({
        id: this.nextId++, x: at.x, z: at.z, state: 'down', lift: 0, hit: new Set(), phase: rng.range(0, period),
        ax: at.x - (ew ? 0 : half), az: at.z - (ew ? half : 0), bx: at.x + (ew ? 0 : half), bz: at.z + (ew ? half : 0),
      });
    }
    // Everything else goes in a corner of a cell, out of the way of anybody walking down the middle.
    const open = cells.filter((c) => free(c) && c.d >= 2);
    const corner = (c, far) => {
      const at = M.center(c.i, c.j);
      return { x: at.x + (rng() < 0.5 ? -far : far), z: at.z + (rng() < 0.5 ? -far : far) };
    };
    const bang = { radius: D.kegs.radius, damage: D.kegs.damage, unicorn: D.kegs.unicorn, orcs: D.kegs.orcs, knock: 8 };
    for (const c of some(open.filter((q) => !inRoom(q)), D.kegs.count)) {
      const at = corner(c, 1.9);
      this.dropKeg(at.x, at.z, null, bang);
    }
    // Bear traps lie nearer the middle, where feet go.
    for (const c of some(open, D.bearTraps)) {
      const at = corner(c, 1.1);
      this.traps.push({ id: this.nextId++, x: at.x, z: at.z, age: 1, held: null, hold: 0 });
    }
    // Powerups, down the dead ends that have nothing else in them, and after that anywhere.
    const ends = open.filter((c) => M.ways(c.i, c.j) === 1);
    for (const c of [...ends, ...some(open.filter((q) => M.ways(q.i, q.j) !== 1), D.powerups)].slice(0, D.powerups)) {
      const at = M.center(c.i, c.j);
      this.dropPowerup(at.x + 1.4, at.z - 1.4, null, true);
    }
  }

  // Wake an orc, and every orc close enough to hear it shout.
  wake(o) {
    if (!o.asleep) return;
    o.asleep = false;
    this.emit('alarm', { x: o.x, z: o.z, orcType: o.type });
    for (const b of this.orcs) {
      if (!b.asleep || b.hp <= 0 || Math.hypot(b.x - o.x, b.z - o.z) > DELVE.shout) continue;
      if (!this.fenceBetween(o.x, o.z, b.x, b.z)) b.asleep = false;
    }
  }

  // An orc has fallen inside the keep. The captain with the key drops it. The chief ends the game.
  delveFall(o) {
    if (o.hasKey && !this.key) {
      this.key = { x: o.x, z: o.z, held: false };
      this.emit('keyDrop', { x: o.x, z: o.z });
    }
    if (o.def.boss && !this.over) {
      this.score += Math.round(this.unicorn.hp) * 10 + this.bank * 2;
      this.phase = 'won';
      this.emit('won', {});
    }
  }

  updateDelve(dt) {
    const M = this.maze, N = M.n;
    // The map: a cell is drawn once somebody has been in it, or looked into it from next door.
    for (const p of this.players) {
      const c = M.cellOf(p.x, p.z);
      this.seen.add(c.j * N + c.i);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (M.way(c.i, c.j, di, dj)) this.seen.add((c.j + dj) * N + c.i + di);
    }
    // How far every cell is from each animal, for the orcs that are after them.
    this.flowT -= dt;
    if (this.flowT <= 0) {
      this.flowT = 0.2;
      this.flows = this.players.map((p) => { const c = M.cellOf(p.x, p.z); return p.dizzy > 0 ? null : M.flow(c.i, c.j); });
      const uc = M.cellOf(this.home.x, this.home.z);
      this.flowU = M.flow(uc.i, uc.j); // and from the unicorn
    }
    const up = this.players.filter((p) => p.dizzy <= 0);
    this.leadUnicorn(up, dt);
    const u = this.unicorn;
    for (const o of this.orcs) {
      if (!o.asleep || o.hp <= 0) continue;
      // An orc wakes when it sees an animal. A pink unicorn is hard to miss, too.
      if ([...up, u].some((p) => Math.hypot(p.x - o.x, p.z - o.z) < DELVE.notice && !this.fenceBetween(o.x, o.z, p.x, p.z))) this.wake(o);
    }
    for (const c of this.chests) {
      if (c.open) continue;
      const p = up.find((q) => Math.hypot(q.x - c.x, q.z - c.z) < 1.6);
      if (!p) continue;
      c.open = true;
      this.bank += DELVE.chestBeans;
      this.payInterest();
      this.pendingChoice++;
      this.emit('chest', { player: p.index, x: c.x, z: c.z, beans: DELVE.chestBeans });
    }
    // A fountain gives everybody their health back, and the unicorn a good drink. Then it runs dry.
    for (const f of this.fountains) {
      if (f.used) continue;
      const p = up.find((q) => Math.hypot(q.x - f.x, q.z - f.z) < DELVE.fountains.reach);
      if (!p) continue;
      f.used = true;
      for (const q of up) q.hp = q.maxHp;
      u.hp = Math.min(u.maxHp, u.hp + DELVE.fountains.unicorn);
      this.emit('fountain', { player: p.index, x: f.x, z: f.z });
    }
    this.updateSpikes();
    const key = this.key;
    if (key && !key.held) {
      const p = up.find((q) => Math.hypot(q.x - key.x, q.z - key.z) < 1.4);
      if (p) { key.held = true; this.emit('key', { player: p.index, x: key.x, z: key.z }); }
    }
    if (key && key.held && !M.door.open) {
      const d = this.doorSpot();
      const p = up.find((q) => Math.hypot(q.x - d.x, q.z - d.z) < DELVE.doorReach);
      if (p) {
        M.door.open = true;
        this.rebuildWalls();
        this.emit('doorOpen', { player: p.index, x: d.x, z: d.z });
      }
    }
  }

  // Spikes come up out of the floor and go down again, over and over. Whoever is standing on
  // them when they come up is hurt, and so is whoever walks onto them while they are up: once
  // each time. They hurt orcs too. The unicorn steps over them without looking.
  updateSpikes() {
    const S = DELVE.spikes, period = S.down + S.warn + S.up;
    for (const k of this.spikes) {
      const t = (this.time + k.phase) % period;
      const was = k.state;
      k.state = t < S.down ? 'down' : t < S.down + S.warn ? 'warn' : 'up';
      // How far out of the floor they are, for drawing: they rattle, shoot up, and sink back.
      k.lift = k.state === 'up' ? Math.min(1, (t - S.down - S.warn) / 0.08, (period - t) / 0.25) : k.state === 'warn' ? 0.12 : 0;
      if (k.state !== 'up') continue;
      const on = (e, more = 0) => pointSeg(e.x, e.z, k.ax, k.az, k.bx, k.bz) < S.depth + more;
      if (was !== 'up') {
        k.hit.clear();
        if (this.players.some((p) => Math.hypot(p.x - k.x, p.z - k.z) < 16)) this.emit('spikes', { x: k.x, z: k.z });
      }
      for (const p of this.players) {
        if (p.dizzy > 0 || p.riding != null || p.y > S.clear || k.hit.has(-1 - p.index) || !on(p)) continue;
        k.hit.add(-1 - p.index);
        // The knock sends them back the way they came, off the spikes.
        const c = this.wallPoint(k, p.x, p.z);
        this.hurtPlayer(p, S.damage * this.diff.damage, { x: c.x - p.vx * 0.05, z: c.z - p.vz * 0.05 });
        this.emit('spiked', { player: p.index, x: p.x, z: p.z });
      }
      for (const o of this.orcs) {
        if (o.hp <= 0 || o.asleep || o.def.flies || k.hit.has(o.id) || !on(o, o.def.radius * 0.3)) continue;
        k.hit.add(o.id);
        o.stun = Math.max(o.stun, o.def.boss ? 0 : S.orcStun);
        this.damageOrc(o, S.orcDamage, -1);
        this.emit('spiked', { player: -1, x: o.x, z: o.z });
      }
    }
  }

  // The unicorn comes along. It follows whichever animal is nearest through the maze, and stops
  // a little short of it. `home` is where the unicorn stands, so that moves with it.
  leadUnicorn(up, dt) {
    const M = this.maze, U = DELVE.unicorn, u = this.unicorn, H = this.home;
    if (u.ram) return; // busy
    const c = M.cellOf(H.x, H.z);
    let lead = null, best = Infinity;
    for (const p of up) {
      const flow = this.flows[p.index];
      if (!flow || flow[c.j][c.i] === Infinity) continue;
      // It sticks with the animal it is following, when two are about as near.
      const far = flow[c.j][c.i] * M.size + Math.hypot(p.x - H.x, p.z - H.z) * 0.05 - (p.index === this.leader ? 3 : 0);
      if (far < best) { best = far; lead = p; }
    }
    if (!lead) return;
    this.leader = lead.index;
    // It hangs back while there is fighting to be done.
    if (this.orcs.some((o) => !o.asleep && Math.hypot(o.x - H.x, o.z - H.z) < U.wary && !this.fenceBetween(H.x, H.z, o.x, o.z))) return;
    let tx = lead.x, tz = lead.z, stop = U.follow;
    const clear = !this.walls.some((w) => w.h > 2 && segSeg(H.x, H.z, lead.x, lead.z, w.ax, w.az, w.bx, w.bz) < w.r + UNICORN.radius * 0.8);
    if (!clear) {
      const next = M.step(this.flows[lead.index], c.i, c.j);
      if (next) { const at = M.center(next.i, next.j); tx = at.x; tz = at.z; stop = 0.3; }
    }
    const dx = tx - H.x, dz = tz - H.z;
    const d = Math.hypot(dx, dz);
    if (d > stop) {
      const step = Math.min(d - stop, U.speed * dt);
      H.x += (dx / d) * step;
      H.z += (dz / d) * step;
      u.yaw = turnToward(u.yaw, yawTo(dx, dz), 6 * dt);
    }
    for (const ob of this.obstacles) pushOut(H, ob.x, ob.z, ob.r + UNICORN.radius * 0.6); // round the fountain
    for (const w of this.walls) if (w.h > 2) pushOutWall(H, w, w.r + UNICORN.radius);
    u.x = H.x; u.z = H.z;
  }

  // The middle of the throne room's door.
  doorSpot() {
    const M = this.maze;
    const c = M.center(M.door.i, M.door.j);
    return { x: c.x, z: c.z + M.size / 2 };
  }

  // What the team is trying to do right now, inside the keep: 'key', 'door', or 'chief'.
  delveGoal() {
    if (this.maze.door.open) return 'chief';
    return this.key && this.key.held ? 'door' : 'key';
  }

  // What an orc inside the keep goes for, and the next spot to walk to on the way. Some orcs
  // want their bean, and go for the unicorn unless an animal is a good deal nearer. The rest go
  // for the animals: see DELVE.bean. An orc goes straight at what it can see, and through the
  // maze, cell by cell, to what it cannot.
  delveHunt(o) {
    const M = this.maze, c = M.cellOf(o.x, o.z);
    let prey = null, best = Infinity, flowTo = null;
    const def = o.def;
    const greedy = def.boss || def.smashes || (!def.sniff && o.type !== 'runner' && o.id % 2 === 0); // after the bean
    for (const p of this.players) {
      const flow = this.flows[p.index];
      if (p.dizzy > 0 || !flow || flow[c.j][c.i] === Infinity) continue;
      const far = flow[c.j][c.i] * M.size + Math.hypot(p.x - o.x, p.z - o.z) * 0.05 + (greedy ? DELVE.bean : 0);
      if (far < best) { best = far; prey = p; flowTo = flow; }
    }
    const u = this.unicorn, H = this.home;
    // An orc with no animal to go for makes do with the unicorn.
    if ((greedy || !prey) && this.flowU && this.flowU[c.j][c.i] !== Infinity) {
      const far = this.flowU[c.j][c.i] * M.size + Math.hypot(H.x - o.x, H.z - o.z) * 0.05;
      if (far < best) { best = far; prey = H; flowTo = this.flowU; }
    }
    if (!prey) return null;
    const unicorn = prey === H;
    const d = Math.hypot(prey.x - o.x, prey.z - o.z);
    const sees = !this.fenceBetween(o.x, o.z, prey.x, prey.z);
    // Room to walk straight there, and not just a crack to see through.
    const clear = sees && !this.walls.some((w) => w.h > 2 && segSeg(o.x, o.z, prey.x, prey.z, w.ax, w.az, w.bx, w.bz) < w.r + o.def.radius * 0.8);
    if (clear) return { prey: unicorn ? u : prey, unicorn, gx: prey.x, gz: prey.z, d, sees, direct: true };
    const next = M.step(flowTo, c.i, c.j);
    const at = next ? M.center(next.i, next.j) : M.center(c.i, c.j);
    return { prey: unicorn ? u : prey, unicorn, gx: at.x, gz: at.z, d, sees, direct: false };
  }

  // What one orc inside the keep does this moment. This stands in for marching on the unicorn.
  delveOrc(o, fooled, dt) {
    const def = o.def;
    const plan = { gx: o.x, gz: o.z, stop: 0.4, clubs: false, hold: false, face: null, victim: null, mark: null };
    if (o.asleep) { plan.hold = true; return plan; }
    if (fooled && !this.fenceBetween(o.x, o.z, fooled.x, fooled.z)) {
      const bang = def.bombs ? { x: fooled.x, z: fooled.z, r: 0.4 } : null; // a demolition orc blows the fake fox up
      return Object.assign(plan, { gx: fooled.x, gz: fooled.z, stop: def.radius + 0.75, clubs: !bang, victim: fooled, mark: bang });
    }
    const hunt = this.delveHunt(o);
    if (!hunt) { plan.hold = true; o.draw = 0; return plan; }
    plan.gx = hunt.gx; plan.gz = hunt.gz;
    if (hunt.direct) {
      plan.face = hunt.prey;
      // It clubs the unicorn when it gets there. An animal it just walks into: see the end of updateOrcs.
      plan.stop = hunt.unicorn ? UNICORN.radius + def.radius + 0.4 : def.radius + PLAYER.radius + 0.1;
      plan.clubs = hunt.unicorn;
      // A demolition orc does not club anybody. It runs up, and lights the fuse.
      if (def.bombs) { plan.clubs = false; plan.mark = { x: hunt.prey.x, z: hunt.prey.z, r: hunt.unicorn ? UNICORN.radius : PLAYER.radius }; }
    }
    if (def.shoots) {
      // Archers stop and shoot as soon as they can see their mark.
      if (hunt.sees && hunt.d < (hunt.unicorn ? ARROW.range : ARROW.playerRange) && o.stun <= 0) {
        plan.hold = true;
        plan.face = hunt.prey;
        if (o.draw > 0) {
          o.draw -= dt;
          o.attackAnim = Math.max(o.attackAnim, 0.5);
          if (o.draw <= 0) {
            o.draw = 0;
            o.attackCd = def.hitEvery;
            o.attackAnim = 1;
            this.shootArrow(o, hunt.prey, !hunt.unicorn);
          }
        } else if (o.attackCd <= 0) {
          o.draw = ARROW.aimTime;
        }
      } else {
        o.draw = 0;
      }
    } else if (def.casts) {
      // Mages hang back and cast, and throw bolts of magic at whatever they can see.
      if (hunt.direct) plan.stop = 6;
      this.mageBolt(o, dt);
      o.castCd -= dt;
      if (o.casting > 0) {
        plan.hold = true;
        o.casting -= dt;
        o.attackAnim = Math.max(0, o.casting / MAGE.castTime);
        if (o.casting <= 0) { o.casting = 0; this.castSpell(o); }
      } else if (o.castCd <= 0 && o.stun <= 0 && hunt.d < 18) {
        o.castCd = MAGE.castEvery;
        o.casting = MAGE.castTime;
        o.attackAnim = 1;
        plan.hold = true;
        this.emit('castStart', { x: o.x, z: o.z, orcType: o.type });
      }
    }
    return plan;
  }

  // A super dragon inside the keep. It cannot fly in here, so it walks behind the animal that
  // made it, close to the ground, and its heads go for whatever that animal aims at.
  walkSuper(s, dt) {
    const S = DELVE.super;
    const p = this.players[s.owner] || this.players[0];
    const tx = p.x + Math.sin(p.yaw) * S.behind - Math.cos(p.yaw) * S.side, tz = p.z + Math.cos(p.yaw) * S.behind + Math.sin(p.yaw) * S.side;
    const dx = tx - s.x, dz = tz - s.z;
    const d = Math.hypot(dx, dz);
    s.speedNow = Math.min(S.speed, d * 4);
    if (d > 1e-4) {
      const step = Math.min(d, s.speedNow * dt);
      s.x += (dx / d) * step;
      s.z += (dz / d) * step;
    }
    s.y += (S.hover + p.y - s.y) * (1 - Math.exp(-4 * dt));
    s.yaw = turnToward(s.yaw, p.yaw, 5 * dt);
  }

  // The super dragon that would knock a hole in a wall for this player: their own, inside the keep.
  // Or, for a rider, the one they are sitting on.
  basher(p) {
    return this.delve ? this.mount(p) || this.supers.find((s) => s.owner === p.index && s.rider == null) || null : null;
  }

  canBash(p) {
    return !!this.basher(p);
  }

  // What would happen if this player asked for a hole in the wall they are facing. The hole
  // goes through to the next cell of the maze, the way the player is looking.
  bashPreview(p) {
    const M = this.maze, s = this.basher(p);
    const c = M.cellOf(p.x, p.z);
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const [di, dj] = Math.abs(fx) > Math.abs(fz) ? [Math.sign(fx), 0] : [0, Math.sign(fz)];
    const at = M.center(c.i, c.j);
    const x = at.x + di * M.size / 2, z = at.z + dj * M.size / 2;
    let reason = null;
    if (!s) reason = 'pets';
    else if (s.bashCd > 0) reason = 'puffed';
    else if (!M.inside(c.i + di, c.j + dj)) reason = 'outside';
    else if (M.inThrone(c.i, c.j) !== M.inThrone(c.i + di, c.j + dj)) reason = 'throne';
    else if (M.way(c.i, c.j, di, dj)) reason = 'nowall';
    else if (Math.hypot(p.x - x, p.z - z) > DELVE.bash.reach) reason = 'farwall';
    return { mode: 'bash', tower: null, type: 'bash', x, z, i: c.i, j: c.j, di, dj, ok: !reason, reason, cost: 0, range: 0 };
  }

  bash(p, pv) {
    const s = this.basher(p);
    this.maze.setWay(pv.i, pv.j, pv.di, pv.dj, true);
    s.bashCd = DELVE.bash.cooldown;
    s.fireAnim = 1;
    this.rebuildWalls();
    this.emit('bash', { player: p.index, x: pv.x, z: pv.z });
  }

  // -------------------------------------------------------------- leaders

  // How hard an orc hits. One in a rage hits harder.
  hitOf(o) {
    return o.def.hit * (o.rage > 0 ? LEADER.rageHit : 1);
  }

  // A captain's power. Every orc on foot that is close enough goes into a rage for a while:
  // it walks faster and hits harder. He saves his breath when there is nobody to hear.
  warCry(o) {
    const near = this.orcs.filter((b) => b !== o && b.hp > 0 && !b.def.flies && !b.def.boss && Math.hypot(b.x - o.x, b.z - o.z) < LEADER.cryRadius);
    if (!near.length) { o.cryCd = 1; return; }
    o.cryCd = LEADER.cryEvery;
    o.attackAnim = 1;
    for (const b of [o, ...near]) b.rage = Math.max(b.rage, LEADER.rageTime);
    this.emit('warCry', { x: o.x, z: o.z, radius: LEADER.cryRadius, count: near.length });
  }

  // The chief's power. His foot comes down, and every player close by who is on the ground
  // is knocked flying. One who jumped in time feels nothing.
  stomp(o) {
    let count = 0;
    for (const p of this.players) {
      if (p.dizzy > 0 || Math.hypot(p.x - o.x, p.z - o.z) > LEADER.stompRadius) continue;
      if (p.y > this.groundAt(p) + 0.25) continue; // in the air
      const was = p.hp;
      this.hurtPlayer(p, LEADER.stompDamage * this.diff.damage, o);
      if (p.hp < was) {
        const d = Math.hypot(p.x - o.x, p.z - o.z) || 1;
        p.kx += ((p.x - o.x) / d) * LEADER.stompKnock;
        p.kz += ((p.z - o.z) / d) * LEADER.stompKnock;
        count++;
      }
    }
    o.attackAnim = 1;
    this.emit('stomp', { x: o.x, z: o.z, radius: LEADER.stompRadius, count });
  }

  // ------------------------------------------------------------ engineers

  // The towers of one kind that the engineers have put up themselves, and that still stand.
  builtTowers(kind = 'watch') {
    return this.forts.filter((f) => f.built && f.kind === kind && f.hp > 0);
  }

  // What an engineer should work on: a tower or gate that needs mending, a fallen tower of the
  // fort, or a spot for a new tower. Null when there is nothing to do.
  engineerJob(o) {
    // The towers in the yard are left as they are. Nobody can get a ladder in there.
    const mendable = (f) => (f.kind === 'watch' || f.kind === 'gate' || f.kind === 'bombard' || f.kind === 'drum') && !f.yard && f.hp > 0 && f.hp < f.maxHp;
    // A tower of the fort can be put back up once. After that the orcs are out of logs.
    const fallen = (f) => f.kind === 'watch' && !f.yard && f.hp <= 0 && !f.built && !f.rebuilt;
    const j = o.job;
    if (j && j.fort && (mendable(j) || fallen(j))) return j;
    // Something new that it has begun is finished. Something it has only set out for can wait,
    // if the fort needs mending.
    const planned = j && !j.fort ? j : null;
    if (planned && planned.work > 0) return planned;
    o.job = null;
    let best = null, bd = Infinity;
    for (const f of this.forts) {
      if (!mendable(f) && !fallen(f)) continue;
      // One engineer to a job. The rest find something else to do.
      if (this.orcs.some((b) => b !== o && b.hp > 0 && b.job === f)) continue;
      // A fallen tower is worth a longer walk than a scratched one.
      const d = Math.hypot(f.x - o.x, f.z - o.z) * (f.hp <= 0 || f.rising ? 0.5 : 1);
      if (d < bd) { bd = d; best = f; }
    }
    if (!best) best = planned || this.site(o);
    o.job = best;
    return best;
  }

  // Something new for an engineer to build, and where: { x, z, what }. The plans come round in
  // turn: a watchtower, a bear trap, a bombard tower, a log wall, a drum tower. Null when there
  // is nothing left to build.
  site(o) {
    const plans = this.storm ? ENGINEER.raidPlans : ENGINEER.plans;
    for (let i = 0; i < plans.length; i++) {
      const what = plans[(this.planSeq + i) % plans.length];
      const s = what === 'trap' ? this.trapSite(o) : what === 'palisade' ? this.palisadeSite(o) : this.towerSite(o, what);
      if (!s) continue;
      this.planSeq = (this.planSeq + i + 1) % plans.length;
      s.what = what;
      s.work = 0;
      return s;
    }
    return null;
  }

  // How many of something the engineers are in the middle of building.
  sites(what) {
    return this.orcs.filter((b) => b.hp > 0 && b.job && !b.job.fort && b.job.what === what).length;
  }

  // True when the spot (x, z) has `room` clear around it: no stone, wall, dragon, fort, trap, or
  // building site, and not off in the trees.
  clearFor(x, z, room) {
    if (Math.hypot(x, z) > this.arena.radius - 3) return false;
    if (this.obstacles.some((ob) => Math.hypot(ob.x - x, ob.z - z) < ob.r + room)) return false;
    if (this.walls.some((w) => wallDist(w, x, z) < w.r + room)) return false;
    if (this.towers.some((t) => Math.hypot(t.x - x, t.z - z) < TOWER.radius + room)) return false;
    if (this.cannons.some((c) => Math.hypot(c.x - x, c.z - z) < CANNON.radius + room)) return false;
    if (this.terrain.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + room)) return false;
    if (this.forts.some((f) => f.hp > 0 && Math.hypot(f.x - x, f.z - z) < f.def.radius + room)) return false;
    if (this.traps.some((t) => Math.hypot(t.x - x, t.z - z) < room + 2)) return false;
    if (this.orcs.some((b) => b.hp > 0 && b.job && !b.job.fort && Math.hypot(b.job.x - x, b.job.z - z) < room + 3)) return false;
    return true;
  }

  // A spot for a bear trap: where the animals walk. That is around the unicorn, or in a raid,
  // in front of the fort's gate.
  trapSite(o) {
    const T = ENGINEER.trap;
    if (this.traps.length + this.sites('trap') >= T.max) return null;
    const H = this.home, gate = gateSpot();
    const base = Math.atan2(o.x - H.x, o.z - H.z);
    for (let i = 0; i < 12; i++) {
      let x, z;
      if (this.storm) {
        x = gate.x + this.rng.range(-10, 10);
        z = gate.z + this.rng.range(5, 13);
      } else {
        const a = base + this.rng.range(-1.2, 1.2), rad = this.rng.range(T.ring[0], T.ring[1]);
        x = H.x + Math.sin(a) * rad; z = H.z + Math.cos(a) * rad;
      }
      if (this.clearFor(x, z, 1.2)) return { x, z };
    }
    return null;
  }

  // A place for a log wall: across the way between the orcs and the unicorn, on the engineer's side.
  palisadeSite(o) {
    const P = ENGINEER.palisade;
    if (this.walls.filter((w) => w.kind === 'palisade').length + this.sites('palisade') >= P.max) return null;
    const H = this.home;
    const base = Math.atan2(o.x - H.x, o.z - H.z);
    const half = P.length / 2;
    for (let i = 0; i < 12; i++) {
      const a = base + this.rng.range(-0.7, 0.7), rad = this.rng.range(P.ring[0], P.ring[1]);
      const x = H.x + Math.sin(a) * rad, z = H.z + Math.cos(a) * rad;
      const ux = Math.cos(a), uz = -Math.sin(a); // along the wall
      let ok = true;
      for (let k = -2; k <= 2 && ok; k++) ok = this.clearFor(x + ux * half * (k / 2), z + uz * half * (k / 2), 1.4);
      if (ok) return { x, z, ax: x - ux * half, az: z - uz * half, bx: x + ux * half, bz: z + uz * half };
    }
    return null;
  }

  // A clear spot for a new tower, on the engineer's side of the unicorn, or null. `what` is
  // the plan: 'tower' for a watchtower, or 'bombard', or 'drum'.
  towerSite(o, what = 'tower') {
    if (this.storm) return null; // in a raid, the engineers have a fort to look after
    const kind = what === 'tower' ? 'watch' : what;
    const most = what === 'tower' ? ENGINEER.maxBuilt : ENGINEER[what].max;
    if (this.builtTowers(kind).length + this.sites(what) >= most) return null;
    const ring = what === 'tower' ? ENGINEER.ring : ENGINEER[what].ring;
    const H = this.home;
    const base = Math.atan2(o.x - H.x, o.z - H.z);
    const r = FORT[kind].radius;
    for (let i = 0; i < 12; i++) {
      const a = base + (i ? this.rng.range(-0.9, 0.9) : 0);
      const rad = this.rng.range(ring[0], ring[1]);
      const x = H.x + Math.sin(a) * rad, z = H.z + Math.cos(a) * rad;
      if (Math.hypot(x, z) > this.arena.radius - 3) continue;
      if (this.obstacles.some((ob) => Math.hypot(ob.x - x, ob.z - z) < ob.r + r + 1.2)) continue;
      if (this.walls.some((w) => wallDist(w, x, z) < w.r + r + 1.2)) continue;
      if (this.towers.some((t) => Math.hypot(t.x - x, t.z - z) < TOWER.radius + r + 1.5)) continue;
      if (this.cannons.some((c) => Math.hypot(c.x - x, c.z - z) < CANNON.radius + r + 1.5)) continue;
      if (this.terrain.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + r + 0.5)) continue;
      if (this.forts.some((f) => f.hp > 0 && Math.hypot(f.x - x, f.z - z) < f.def.radius + r + 3)) continue;
      if (this.orcs.some((b) => b.job && !b.job.fort && Math.hypot(b.job.x - x, b.job.z - z) < 6)) continue;
      return { x, z };
    }
    return null;
  }

  // An engineer at work. It starts a tower if there is none yet, and then hammers it up.
  hammer(o, job, dt) {
    let f = job;
    if (!f.fort && (job.what === 'trap' || job.what === 'palisade')) {
      // A trap or a log wall. There is nothing to see until it is done.
      const spec = ENGINEER[job.what];
      if (!job.work) this.emit('siteStart', { what: job.what, x: job.x, z: job.z });
      job.work += dt;
      o.hammer -= dt;
      if (o.hammer <= 0) {
        o.hammer = 0.55;
        o.attackAnim = 1;
        this.emit('hammer', { x: job.x, z: job.z });
      }
      if (job.work < spec.time) return;
      if (job.what === 'trap') {
        this.traps.push({ id: this.nextId++, x: job.x, z: job.z, age: 0, held: null, hold: 0 });
        this.emit('trapSet', { x: job.x, z: job.z });
      } else {
        this.walls.push({
          id: this.nextId++, kind: 'palisade', r: spec.radius, h: spec.height, hp: spec.hp, maxHp: spec.hp,
          seed: this.nextId, ax: job.ax, az: job.az, bx: job.bx, bz: job.bz,
        });
        this.wallsVersion++;
        this.emit('palisadeBuilt', { x: job.x, z: job.z });
      }
      o.job = null;
      return;
    }
    if (!f.fort) {
      // Break ground on a new tower. It is flimsier than the ones the fort began with.
      const kind = !job.what || job.what === 'tower' ? 'watch' : job.what;
      f = makeFort(this, kind, job.x, job.z, this.fortHp * ENGINEER.hp);
      f.built = true;
      if (kind === 'watch') { f.def.beans = ENGINEER.beans; f.def.score = ENGINEER.score; }
      f.hp = 0;
      this.forts.push(f);
      o.job = f;
    }
    if (f.hp <= 0) {
      // A tower that is put back up is flimsier than it was.
      if (!f.built && !f.rebuilt) f.maxHp = Math.max(1, Math.round(f.maxHp * ENGINEER.hp));
      f.hp = Math.max(1, Math.round(f.maxHp * ENGINEER.startHp));
      f.rising = true;
      f.rebuilt = !f.built;
      f.cd = FORT.watch.every;
      this.emit('fortStart', { x: f.x, z: f.z, built: !!f.built, kind: f.kind });
    }
    o.hammer -= dt;
    if (o.hammer <= 0) {
      o.hammer = 0.55;
      o.attackAnim = 1;
      this.emit('hammer', { x: f.x, z: f.z });
    }
    f.hp = Math.min(f.maxHp, f.hp + (f.rising ? f.maxHp / ENGINEER.buildTime : ENGINEER.mend) * dt);
    if (f.hp >= f.maxHp) {
      if (f.rising) this.emit('fortBuilt', { x: f.x, z: f.z, kind: f.kind, built: !!f.built });
      f.rising = false;
      o.job = null;
    }
  }

  // ---------------------------------------------------------------- walls

  // The spot on a wall that is closest to (x, z).
  wallPoint(w, x, z) {
    const dx = w.bx - w.ax, dz = w.bz - w.az;
    let t = ((x - w.ax) * dx + (z - w.az) * dz) / (dx * dx + dz * dz || 1e-9);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return { x: w.ax + dx * t, z: w.az + dz * t, t };
  }

  // True when the orc is up against this wall and wants to go through it.
  wallBlocks(w, o, dx, dz) {
    const c = this.wallPoint(w, o.x, o.z);
    const nx = c.x - o.x, nz = c.z - o.z;
    const d = Math.hypot(nx, nz) || 1e-4;
    return d < w.r + o.def.radius + 0.3 && (dx * nx + dz * nz) / d > 0.3;
  }

  // An orc hits a wall or a barricade. When it has had enough, a barricade falls down, and a
  // stone wall gets a hole in it where the orc stands.
  damageWall(w, dmg, o) {
    if (w.gone || w.hp == null) return;
    w.hp -= dmg;
    this.wallsVersion++;
    const c = this.wallPoint(w, o.x, o.z);
    this.emit('wallHurt', { kind: w.kind, x: c.x, z: c.z });
    if (w.hp <= 0) this.breakWall(w, c.t, o.def.radius + WALL.hole, 'orcs');
    if (w.spiked) this.damageOrc(o, BARRICADE.prick, -1);
  }

  // The animals hit a log wall that the engineers put up, from (x, z). Enough of that and it falls down.
  hitWall(w, dmg, x, z) {
    if (w.gone || w.hp == null) return;
    w.hp -= dmg;
    this.wallsVersion++;
    const c = this.wallPoint(w, x, z);
    this.emit('wallHurt', { kind: w.kind, x: c.x, z: c.z });
    if (w.hp <= 0) this.breakWall(w, c.t, 1, 'animals');
  }

  // Bear traps. One grabs the first animal to tread on it, and holds on for a while. An orc that
  // is sent sliding into one is caught the same way.
  updateTraps(dt) {
    const T = ENGINEER.trap;
    for (const t of this.traps) {
      t.age += dt;
      if (t.done) continue;
      if (t.held != null) {
        // It has somebody. It lets go when it has had enough, or when they have been knocked dizzy.
        t.hold -= dt;
        const p = this.players[t.held];
        if (t.hold <= 0 || !p || p.trapped <= 0) t.done = true;
        continue;
      }
      for (const p of this.players) {
        if (p.dizzy > 0 || p.riding != null || p.y > T.clear) continue;
        if (Math.hypot(p.x - t.x, p.z - t.z) > T.radius) continue;
        if (POWERS[p.animal].trapProof) {
          // It shuts on thin air. Bears know all about these.
          t.done = true;
          this.emit('trapSprung', { x: t.x, z: t.z, player: p.index, proof: true });
          break;
        }
        t.held = p.index;
        t.hold = T.hold;
        p.trapped = T.hold;
        p.x = t.x; p.z = t.z; p.vx = 0; p.vz = 0;
        const invuln = p.invuln;
        p.invuln = 0; // a trap does not care that you have just got up
        this.hurtPlayer(p, T.damage * this.diff.damage, { x: t.x, z: t.z });
        p.invuln = invuln;
        p.kx = 0; p.kz = 0;
        if (p.dizzy > 0) p.trapped = 0;
        this.emit('trap', { x: t.x, z: t.z, player: p.index });
        break;
      }
      if (t.held != null || t.done) continue;
      for (const o of this.orcs) {
        if (o.hp <= 0 || o.def.flies || o.def.boss) continue;
        if (Math.hypot(o.kx, o.kz) < T.knock || Math.hypot(o.x - t.x, o.z - t.z) > T.radius + o.def.radius * 0.5) continue;
        t.done = true;
        o.kx = 0; o.kz = 0;
        o.stun = Math.max(o.stun, T.orcStun);
        this.damageOrc(o, T.orcDamage, -1);
        this.emit('trapOrc', { x: t.x, z: t.z, orc: o.id });
        break;
      }
    }
    if (this.traps.some((t) => t.done)) this.traps = this.traps.filter((t) => !t.done);
  }

  // Knock a hole in a wall, `half` wide on each side of the spot `t` along it (from 0 to 1).
  // `by` says who did it: 'orcs' or 'animals'.
  breakWall(w, t, half, by = 'orcs') {
    w.gone = true;
    w.hp = 0;
    // The way is open. Orcs that were hitting this wall go back to walking.
    for (const o of this.orcs) if (o.touch === w) { o.touch = null; o.stuckT = 0; }
    const len = Math.hypot(w.bx - w.ax, w.bz - w.az) || 1;
    const ux = (w.bx - w.ax) / len, uz = (w.bz - w.az) / len;
    const pieces = [];
    if (w.kind === 'wall') {
      const at = t * len;
      const piece = (from, to) => {
        if (to - from < WALL.stub) return;
        pieces.push({
          ...w, gone: false, hp: w.maxHp, seed: w.seed + from,
          ax: w.ax + ux * from, az: w.az + uz * from, bx: w.ax + ux * to, bz: w.az + uz * to,
        });
      };
      piece(0, at - half);
      piece(at + half, len);
    }
    this.walls = this.walls.filter((o) => o !== w).concat(pieces);
    this.wallsVersion++;
    this.emit('wallDown', { kind: w.kind, x: w.ax + ux * t * len, z: w.az + uz * t * len, yaw: Math.atan2(-uz, ux), left: pieces.length, by });
  }

  // ---------------------------------------------------------- necromancers

  batsOf(o) {
    let n = 0;
    for (const b of this.orcs) if (b.master === o.id && b.hp > 0) n++;
    return n;
  }

  summonBats(o) {
    for (let i = 0; i < NECRO.bats; i++) {
      const a = this.rng.range(0, TAU);
      const bat = this.spawnOrc({ type: 'bat', x: o.x + Math.sin(a) * 0.9, z: o.z + Math.cos(a) * 0.9 });
      bat.master = o.id;
    }
    this.emit('summon', { x: o.x, z: o.z });
  }

  // ------------------------------------------------------ arrows and spells

  shootArrow(o, mark, atPlayer, y = ARROW.height * o.def.scale, hit = o.def.hit) {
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
      damage: hit * this.diff.damage, playerDamage: ARROW.playerDamage * this.diff.damage,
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
      if (!blocked) for (const c of this.cannons) if (a.y < 1.4 && near(c.x, c.z) < CANNON.radius * 0.9) { blocked = true; break; }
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
    // The orcs close by that could do with a shield: the ones nearest the unicorn first.
    const H = this.home;
    const front = (b) => Math.hypot(b.x - H.x, b.z - H.z);
    const wards = this.orcs
      .filter((b) => b !== o && b.hp > 0 && b.shield <= 0 && !b.def.flies && !b.def.boss && !b.def.casts && Math.hypot(b.x - o.x, b.z - o.z) < MAGE.shieldRange)
      .sort((a, b) => front(a) - front(b))
      .slice(0, MAGE.shieldCount);
    const can = { fog: this.fogs.length < MAGE.maxFogs, hex: !!tower, shield: wards.length > 0 };
    // The spells come round in turn. One that cannot be cast is passed over.
    const order = ['fog', 'hex', 'shield'];
    const from = Math.max(0, order.indexOf(o.spell));
    let spell = null;
    for (let i = 0; i < order.length && !spell; i++) if (can[order[(from + i) % order.length]]) spell = order[(from + i) % order.length];
    if (spell === 'hex') {
      tower.hexed = MAGE.hexTime * (this.has('brave') ? TRICKS.brave.hex : 1);
      tower.hexedBy = o.id;
      this.emit('hex', { x: tower.x, z: tower.z, fromX: o.x, fromZ: o.z, dragon: tower.type });
    } else if (spell === 'fog') {
      const d = Math.hypot(o.x - H.x, o.z - H.z) || 1;
      const x = o.x - ((o.x - H.x) / d) * MAGE.fogAhead, z = o.z - ((o.z - H.z) / d) * MAGE.fogAhead;
      this.fogs.push({ id: this.nextId++, owner: o.id, x, z, r: MAGE.fogRadius, t: 0, life: MAGE.fogTime });
      this.emit('fog', { x, z, r: MAGE.fogRadius, fromX: o.x, fromZ: o.z });
    } else if (spell === 'shield') {
      for (const b of wards) {
        b.shield = b.shieldMax = Math.max(MAGE.shieldHp, Math.round(b.maxHp * MAGE.shieldBig));
        b.shieldT = MAGE.shieldTime;
        b.shieldBy = o.id;
      }
      this.emit('shield', { fromX: o.x, fromZ: o.z, points: wards.map((b) => ({ x: b.x, z: b.z, y: b.def.scale })) });
    }
    if (spell) o.spell = order[(order.indexOf(spell) + 1) % order.length];
  }

  // ------------------------------------------------------------- the fort

  // `by` is the player who did it. Anything else that hurts the fort is a dragon, and dragon
  // fire does not do much to thick logs.
  damageFort(f, dmg, by) {
    if (f.hp <= 0) return;
    // One knock sets a powder keg off.
    if (f.kind === 'keg') { this.kegBang(f, by); return; }
    if (by < 0) dmg *= FORT.dragonHarm;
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
    // What falls of the keep is its door, on the side that faces the gate.
    const door = f.kind === 'keep';
    this.emit('fortDown', { kind: f.kind, x: f.x, z: door ? f.z + f.def.radius : f.z, radius: door ? FORT.keep.door : f.def.radius, left, built: !!f.built });
    f.rising = false;
    // A prize for every watchtower of the fort that falls, and for the gate: but only the first
    // time it falls, and not for a tower the engineers put up. Those are cleared away.
    const first = (f.kind === 'watch' || f.kind === 'gate') && !f.built && !f.rebuilt;
    if (first) { this.payInterest(); this.pendingChoice++; }
    // And the first time a watchtower falls, the orcs let the wargs out.
    const packs = this.diff.raid.dogs;
    if (first && f.kind === 'watch' && this.storm && packs > 0) {
      this.sendParty([{ ...FORT.dogs, count: FORT.dogs.count * packs }]);
      this.emit('dogs', { x: f.x, z: f.z });
    }
    if (f.built || f.minor) this.forts = this.forts.filter((o) => o !== f);
    if (f.kind === 'gate') {
      for (const o of this.forts) o.open = true; // the way to the keep, and to the towers in the yard, is clear
    } else if (f.kind === 'keep') {
      this.breached = true; // the door is down. Now somebody has to get inside: see step().
    }
  }

  // The archer on each watchtower shoots at any player who comes close. A tower that the
  // engineers have built within reach of the unicorn shoots at that, when no player is near.
  updateForts(dt) {
    const u = this.unicorn;
    for (const f of this.forts.slice()) {
      f.flash = Math.max(0, f.flash - dt);
      if (f.kind === 'keg') {
        // A keg with a lit fuse: one that a demolition orc dropped, or one that another bang set off.
        if (f.fuse != null && !f.gone) { f.fuse -= dt; if (f.fuse <= 0) this.kegBang(f, f.by ?? -1); }
        continue;
      }
      if (f.kind === 'treb') { this.workTreb(f, dt); continue; }
      if (f.kind === 'bombard') { this.workBombard(f, dt); continue; }
      if (f.kind === 'drum') { this.workDrum(f, dt); continue; }
      const sentry = f.kind === 'sentry'; // a crossbow on a stand, inside the keep
      if ((f.kind !== 'watch' && !sentry) || f.hp <= 0 || f.rising || !f.open) continue; // behind a shut gate, there is nobody to shoot at
      f.cd -= dt;
      f.aimAnim = Math.max(0, f.aimAnim - dt * 2.5);
      const reach = sentry ? DELVE.sentries.range : FORT.watch.range;
      const sees = (q) => !sentry || !this.fenceBetween(f.x, f.z, q.x, q.z);
      let prey = null, pd = reach;
      if (this.phase === 'wave') {
        for (const p of this.players) {
          if (p.dizzy > 0) continue;
          const d = Math.hypot(p.x - f.x, p.z - f.z);
          if (d < pd && sees(p)) { pd = d; prey = p; }
        }
      }
      const atPlayer = !!prey;
      if (!prey && this.phase === 'wave' && Math.hypot(this.home.x - f.x, this.home.z - f.z) < reach && sees(this.home)) prey = u;
      if (!prey) { f.draw = 0; continue; }
      f.yaw = turnToward(f.yaw, yawTo(prey.x - f.x, prey.z - f.z), 6 * dt);
      if (f.draw > 0) {
        f.draw -= dt;
        f.aimAnim = Math.max(f.aimAnim, 0.5);
        if (f.draw <= 0) {
          f.draw = 0;
          f.cd = sentry ? DELVE.sentries.every : FORT.watch.every;
          f.aimAnim = 1;
          this.shootArrow(f, prey, atPlayer, sentry ? DELVE.sentries.height : FORT.watch.height);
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
      // Fluff that hits the ground is done. Fluff from a dragon's back comes down steeply, so it
      // still gets to hit whatever is at the spot where it lands.
      const landed = f.y < 0;
      if (f.life <= 0 || (landed && !f.sky)) { f.done = true; continue; }
      // And on its way down it flies over the heads of the orcs it has not come down to yet.
      const over = (o) => f.sky && !o.fort && f.y > o.def.scale * 2 + 1;
      const sx = f.x - x0, sz = f.z - z0;
      const sl2 = sx * sx + sz * sz || 1e-6;
      // Closest point on this step's path to a circle.
      const near = (cx, cz) => {
        let t = ((cx - x0) * sx + (cz - z0) * sz) / sl2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        return Math.hypot(x0 + sx * t - cx, z0 + sz * t - cz);
      };
      const damage = PUFF.damage * (this.has('heavy') ? TRICKS.heavy.damage : 1) * (f.mega ? POWERUPS.kinds.mega.damage : 1);
      if (f.kind === 'cyborg') {
        // Laser fluff does not stop. It hits everything in its way, once each.
        f.seen = f.seen || new Set();
        for (const o of [...this.orcs, ...this.forts]) {
          if (o.hp <= 0 || f.seen.has(o.id) || (o.fort && !o.open) || over(o)) continue;
          if (near(o.x, o.z) > o.def.radius + PUFF.radius) continue;
          f.seen.add(o.id);
          this.hit(o, this.teamFluff(o, f, damage), f.owner);
          if (!o.fort && o.hp > 0 && this.has('sticky')) this.chill(o, TRICKS.sticky.slow, TRICKS.sticky.time);
          this.petHit({ ...f, x: o.x, z: o.z }, o);
          this.emit('puffHit', { player: f.owner, x: o.x, z: o.z, y: f.y });
        }
      } else {
        let hit = null, hd = Infinity;
        for (const o of this.orcs) {
          if (o.hp <= 0 || over(o)) continue;
          if (near(o.x, o.z) > o.def.radius + PUFF.radius) continue;
          const d = Math.hypot(o.x - x0, o.z - z0);
          if (d < hd) { hd = d; hit = o; }
        }
        for (const o of this.forts) {
          if (o.hp <= 0 || !o.open) continue; // not the keep, while the gate stands: not even from a dragon's back
          if (near(o.x, o.z) > o.def.radius + PUFF.radius) continue;
          const d = Math.hypot(o.x - x0, o.z - z0);
          if (d < hd) { hd = d; hit = o; }
        }
        // Fluff thrown to a friend lands on the friend, unless an orc is in the way.
        const pal = this.players[f.pal];
        if (pal && pal.riding == null && Math.abs(f.y - pal.y - 0.6) < 1.5 && near(pal.x, pal.z) <= TEAM.fluff.radius
          && Math.hypot(pal.x - x0, pal.z - z0) < hd) {
          f.done = true;
          this.fluffFriend(f, pal);
          continue;
        }
        if (hit) {
          f.done = true;
          this.hit(hit, this.teamFluff(hit, f, damage), f.owner);
          if (!hit.fort && hit.hp > 0 && this.has('sticky')) this.chill(hit, TRICKS.sticky.slow, TRICKS.sticky.time);
          if (f.kind) this.petHit(f, hit);
          this.emit('puffHit', { player: f.owner, x: f.x, z: f.z, y: f.y });
          if (!hit.fort && this.has('bouncy')) this.bounce(f, hit, damage);
          continue;
        }
      }
      for (const ob of this.obstacles) {
        if (f.sky && f.y > ob.h) continue;
        if (near(ob.x, ob.z) < ob.r * 0.85) {
          f.done = true;
          this.emit('puffMiss', { x: f.x, z: f.z, y: f.y });
          break;
        }
      }
      // Fluff sails over a low wall, but not over the fort's fence, or a log wall the engineers
      // have put up. Enough fluff knocks a log wall down.
      const wall = f.done ? null : this.tallWall(x0, z0, f.x, f.z);
      const tall = wall && f.sky && f.y > wall.h ? null : wall; // from a dragon's back, fluff clears it
      if (tall) {
        f.done = true;
        this.emit('puffMiss', { x: f.x, z: f.z, y: f.y });
        if (tall.kind === 'palisade') this.hitWall(tall, damage, f.x, f.z);
      }
      if (landed && !f.done) {
        f.done = true;
        this.emit('puffMiss', { x: f.x, z: f.z, y: 0 });
      }
    }
    if (this.puffs.some((f) => f.done)) this.puffs = this.puffs.filter((f) => !f.done);
  }

  // Team fluff. When two animals fluff the same orc, one after the other, the fluff hits harder.
  // This takes the harm a fluff would do to `o`, and gives back the harm it does.
  teamFluff(o, f, damage) {
    if (o.fort) return damage;
    const C = TEAM.combo;
    const team = o.fluffBy != null && o.fluffBy !== f.owner && this.time - o.fluffAt <= C.window;
    o.fluffBy = f.owner;
    o.fluffAt = this.time;
    if (!team) return damage;
    this.emit('teamFluff', { player: f.owner, x: o.x, y: f.y, z: o.z });
    return damage * C.damage;
  }

  // Fluff lands on a friend. It is soft: it gets a dizzy friend up sooner, and gives a hurt
  // one some health back.
  fluffFriend(f, q) {
    const F = TEAM.fluff;
    const dizzy = q.dizzy > 0;
    if (dizzy) {
      q.help += F.help;
      q.helpBy = f.owner;
    } else {
      q.hp = Math.min(q.maxHp, q.hp + F.heal);
    }
    this.emit('friendFluff', { player: f.owner, friend: q.index, x: q.x, y: q.y + (dizzy ? 0.4 : 0.9), z: q.z, dizzy });
  }

  // Bouncy Fluff: off the orc it hit, and onto the nearest other orc that is close by.
  bounce(f, hit, damage) {
    const T = TRICKS.bouncy;
    let next = null, nd = T.reach;
    for (const o of this.orcs) {
      if (o.hp <= 0 || o === hit) continue;
      const d = Math.hypot(o.x - hit.x, o.z - hit.z);
      if (d < nd + o.def.radius) { nd = d; next = o; }
    }
    if (!next) return;
    this.damageOrc(next, damage * T.share, f.owner);
    if (next.hp > 0 && this.has('sticky')) this.chill(next, TRICKS.sticky.slow, TRICKS.sticky.time);
    this.emit('bounce', { x: hit.x, z: hit.z, y: f.y, tx: next.x, tz: next.z, ty: next.def.scale * 0.9, player: f.owner });
  }

  // ------------------------------------------------------------- powerups

  // How long a player waits between one fluff and the next. A Fluff Storm halves it.
  fluffEvery(p) {
    return PUFF.interval * (p.boost.storm > 0 ? POWERUPS.kinds.storm.rate : 1);
  }

  // A powerup lands on the ground at (x, z). With no `kind` given, it is whatever the dice say.
  // One that is to `keep` does not fade away.
  dropPowerup(x, z, kind = null, keep = false) {
    const u = { id: this.nextId++, kind: POWERUPS.kinds[kind] ? kind : this.luck.pick(POWERUP_ORDER), x, z, age: 0, keep };
    this.powerups.push(u);
    this.emit('powerupDrop', { x, z, kind: u.kind });
    return u;
  }

  // A clear spot for a powerup to turn up at, somewhere an animal can walk to. Null if the dice find none.
  powerSpot() {
    const H = this.home;
    for (let i = 0; i < 12; i++) {
      const a = this.luck.range(0, TAU), rad = this.luck.range(POWERUPS.ring[0], POWERUPS.ring[1]);
      const x = H.x + Math.sin(a) * rad, z = H.z + Math.cos(a) * rad;
      if (Math.hypot(x, z) > this.arena.radius - 3 || this.overYard(x, z)) continue;
      if (this.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1)) continue;
      if (this.walls.some((w) => wallDist(w, x, z) < w.r + 1)) continue;
      if (this.forts.some((f) => (f.hp > 0 || f.kind === 'keep') && Math.hypot(f.x - x, f.z - z) < f.def.radius + 1.5)) continue;
      if (this.towers.some((t) => Math.hypot(t.x - x, t.z - z) < TOWER.radius + 1)) continue;
      if (this.terrain.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 0.5)) continue;
      return { x, z };
    }
    return null;
  }

  updatePowerups(dt) {
    // One turns up by itself every so often, while there are orcs about.
    if (!this.delve && this.phase === 'wave') {
      this.powerT -= dt;
      if (this.powerT <= 0) {
        this.powerT = POWERUPS.every;
        const spot = this.powerups.length < POWERUPS.max ? this.powerSpot() : null;
        if (spot) this.dropPowerup(spot.x, spot.z);
      }
    }
    for (const u of this.powerups) {
      u.age += dt;
      if (!u.keep && u.age > POWERUPS.life) { u.done = true; continue; }
      for (const p of this.players) {
        // Not from the back of a dragon in the sky, and not from inside a cannon.
        if (p.dizzy > 0 || p.manning != null || (p.riding != null && !this.delve)) continue;
        if (Math.hypot(p.x - u.x, p.z - u.z) > POWERUPS.reach) continue;
        this.takePowerup(p, u.kind);
        u.done = true;
        this.emit('powerup', { player: p.index, kind: u.kind, x: u.x, z: u.z });
        break;
      }
    }
    if (this.powerups.some((u) => u.done)) this.powerups = this.powerups.filter((u) => !u.done);
  }

  // What a powerup does for the animal that picks it up.
  takePowerup(p, kind) {
    const K = POWERUPS.kinds[kind];
    if (kind === 'cake') {
      p.hp = p.maxHp;
      const u = this.unicorn;
      u.hp = Math.min(u.maxHp, u.hp + K.unicorn);
    } else if (kind === 'bubble') {
      p.bubble = K.hits;
      p.bubbleT = K.time;
    } else {
      p.boost[kind] = K.time;
    }
    p.stats.powerups++;
  }

  // -------------------------------------------------------------- terrain

  // What the ground is like under somebody: { kind, speed, grip, patch }. `speed` is how fast
  // they can go there, and `grip` is how quickly they can change the way they are going. Both
  // are 1 on plain ground. An animal in the air is not on the ground at all.
  groundFor(e, orc = false) {
    if (!this.terrain.length || (!orc && e.y > 0.25)) return FLAT;
    for (const t of this.terrain) {
      if (Math.hypot(e.x - t.x, e.z - t.z) > t.r) continue;
      const T = TERRAIN[t.kind];
      if (t.kind === 'tar') {
        // The chief and the giants wade through it. It only comes up to their ankles.
        const slow = orc ? (e.def.boss || e.def.carries ? (1 + T.orcSpeed) / 2 : T.orcSpeed) : T.speed;
        return { kind: 'tar', speed: slow, grip: 1, patch: t };
      }
      if (t.kind === 'ice') return { kind: 'ice', speed: 1, grip: orc ? T.orcGrip : T.grip, patch: t };
      return { kind: t.kind, speed: 1, grip: 1, patch: t };
    }
    return FLAT;
  }

  // Fire has landed at (x, z). If that is in a tar pit, the tar is alight.
  lightTar(x, z) {
    for (const t of this.terrain) {
      if (t.kind !== 'tar' || t.fire > 0 || t.rest > 0 || Math.hypot(x - t.x, z - t.z) > t.r) continue;
      t.fire = TERRAIN.tar.burn;
      t.tick = 0;
      this.emit('tarFire', { x: t.x, z: t.z, radius: t.r });
    }
  }

  updateTerrain(dt) {
    for (const t of this.terrain) {
      const T = TERRAIN[t.kind];
      const inside = (e) => Math.hypot(e.x - t.x, e.z - t.z) < t.r;
      if (t.kind === 'tar') {
        t.rest = Math.max(0, t.rest - dt);
        if (t.fire > 0) {
          // Burning tar sets fire to every orc in it, and singes any animal who has not got out yet.
          t.fire -= dt;
          for (const o of this.orcs) {
            if (o.hp <= 0 || o.def.flies || !inside(o)) continue;
            o.burn = Math.max(o.burn, 0.6);
            o.burnDps = Math.max(o.burnDps, T.dps * this.fx.fire);
          }
          t.tick -= dt;
          if (t.tick <= 0) {
            t.tick = T.tick;
            for (const p of this.players) if (p.riding == null && p.y < 0.5 && inside(p)) this.hurtPlayer(p, T.player * this.diff.damage, t);
          }
          if (t.fire <= 0) { t.fire = 0; t.rest = T.rest; this.emit('tarOut', { x: t.x, z: t.z }); }
        } else if (t.rest <= 0 && this.orcs.some((o) => o.hp > 0 && o.burn > 0 && !o.def.flies && inside(o))) {
          // An orc that is on fire has walked into it.
          this.lightTar(t.x, t.z);
        }
      } else if (t.kind === 'spring') {
        for (const p of this.players) {
          if (p.dizzy > 0 || p.riding != null || p.manning != null || p.sprung > 0 || p.trapped > 0) continue;
          if (p.y > 0.05 || p.vy > 0 || Math.hypot(p.x - t.x, p.z - t.z) > t.r * 0.9) continue;
          p.vy = T.bounce;
          p.sprung = T.rest;
          t.squash = 1;
          this.emit('spring', { player: p.index, x: t.x, z: t.z });
        }
        t.squash = Math.max(0, (t.squash || 0) - dt * 3);
      } else if (t.kind === 'vent') {
        if (t.warn > 0) {
          t.warn -= dt;
          if (t.warn <= 0) { t.warn = 0; this.erupt(t); }
        } else {
          t.cd -= dt;
          if (t.cd <= 0) {
            t.cd = this.luck.range(T.every[0], T.every[1]);
            t.warn = T.warn;
            this.emit('ventWarn', { x: t.x, z: t.z, radius: t.r, time: T.warn });
          }
        }
      }
    }
  }

  // A steam vent blows. Whatever is standing on it goes up in the air.
  erupt(t) {
    const T = TERRAIN.vent;
    let count = 0;
    for (const p of this.players) {
      if (p.dizzy > 0 || p.riding != null || p.manning != null || p.y > 0.6) continue;
      if (Math.hypot(p.x - t.x, p.z - t.z) > t.r) continue;
      this.hurtPlayer(p, T.damage * this.diff.damage, t);
      if (p.dizzy <= 0 && p.trapped <= 0) p.vy = T.launch;
      count++;
    }
    for (const o of this.orcs) {
      if (o.hp <= 0 || o.def.flies || Math.hypot(o.x - t.x, o.z - t.z) > t.r + o.def.radius * 0.5) continue;
      this.shove(o, t.x, t.z, T.orcKnock);
      o.stun = Math.max(o.stun, o.def.boss ? T.orcStun * 0.3 : T.orcStun);
      this.damageOrc(o, T.orcDamage, -1);
      count++;
    }
    this.emit('vent', { x: t.x, z: t.z, radius: t.r, count });
  }

  // ------------------------------------------------- cannons and cushions

  // The cannon a player is in, if any.
  gunOf(p) {
    return p.manning == null ? null : this.cannons.find((c) => c.id === p.manning) || null;
  }

  // The spot on the ground that a cannon is aimed at.
  cannonSpot(c) {
    let x = c.x - Math.sin(c.yaw) * c.dist, z = c.z - Math.cos(c.yaw) * c.dist;
    const out = Math.hypot(x, z), max = this.arena.radius - 1;
    if (out > max) { x *= max / out; z *= max / out; }
    return { x, z };
  }

  climbIn(p, c) {
    if (!c || c.gunner != null || c.hp <= 0) return false;
    c.gunner = p.index;
    p.manning = c.id;
    p.aimDist = c.dist;
    p.x = c.x; p.z = c.z; p.y = CANNON.seat;
    p.vx = 0; p.vz = 0; p.vy = 0; p.kx = 0; p.kz = 0; p.trapped = 0;
    p.preview = null; p.buildHeld = false;
    this.emit('climbIn', { player: p.index, x: c.x, z: c.z });
    return true;
  }

  // Out of the cannon, and down beside it. `fell` is for a gunner who was knocked dizzy, or whose cannon was wrecked.
  climbOut(p, fell = false) {
    const c = this.gunOf(p);
    p.manning = null;
    if (c) {
      c.gunner = null;
      // Down on the side away from where it is aimed, which is the side away from the orcs.
      p.x = c.x + Math.sin(p.yaw) * (CANNON.radius + PLAYER.radius + 0.2);
      p.z = c.z + Math.cos(p.yaw) * (CANNON.radius + PLAYER.radius + 0.2);
    }
    p.vy = fell ? 0 : 3;
    p.jumpBuf = 0;
    this.emit('climbOut', { player: p.index, x: p.x, z: p.z, fell });
  }

  // A player in a cannon. Turning swings it round. Walking forward and back moves the aim out
  // and in. Throw fires it, and jump climbs out. Up there, clubs and teeth cannot reach, but arrows can.
  man(p, inp, dt) {
    const c = this.gunOf(p);
    if (!c) { p.manning = null; return; }
    p.turnVel = approach(p.turnVel, clamp1(inp.turn) * PLAYER.turnSpeed * 0.75, PLAYER.turnAccel * dt);
    p.yaw = wrapAngle(p.yaw - p.turnVel * dt);
    p.aimDist = Math.max(CANNON.range[0], Math.min(CANNON.range[1], p.aimDist + clamp1(inp.move) * CANNON.aimSpeed * dt));
    c.yaw = p.yaw;
    c.dist = p.aimDist;
    c.aimed = true;
    p.x = c.x; p.z = c.z; p.y = CANNON.seat;
    p.vx = 0; p.vz = 0; p.vy = 0; p.kx = 0; p.kz = 0;
    p.speedNow = 0; p.trapped = 0; p.inTar = false;
    if (p.sinceHurt > PLAYER.regenDelay) p.hp = Math.min(p.maxHp, p.hp + PLAYER.regen * dt);
    // The crosshair lights up when there is an orc where the fluff will land.
    const spot = this.cannonSpot(c);
    p.aimTarget = null;
    p.aimFriend = null;
    p.aimLock = this.orcs.some((o) => o.hp > 0 && !o.def.flies && Math.hypot(o.x - spot.x, o.z - spot.z) < CANNON.splash + o.def.radius);
    if (inp.fire && c.cd <= 0) {
      c.cd = CANNON.every * (p.boost.storm > 0 ? POWERUPS.kinds.storm.rate : 1);
      this.fireCannon(c, p.index, p.boost.mega > 0);
      p.throwAnim = 1;
    }
    if (inp.power && !p.prevPower) this.emit('buildFail', { player: p.index, reason: 'gunner' });
    if (!inp.build && p.prevBuild) this.emit('buildFail', { player: p.index, reason: 'gunner' });
    p.prevPower = !!inp.power;
    p.prevBuild = !!inp.build;
    p.prevSwap = !!inp.swap;
    p.preview = null;
    p.buildHeld = false;
    const out = inp.jump && !p.prevJump;
    p.prevJump = !!inp.jump;
    if (out) this.climbOut(p);
  }

  // A ball of fluff, from a cannon to the spot it is aimed at. `by` is the player it counts for.
  fireCannon(c, by, mega = false) {
    const spot = this.cannonSpot(c);
    const d = Math.hypot(spot.x - c.x, spot.z - c.z);
    const sx = c.x - Math.sin(c.yaw) * 1.1, sz = c.z - Math.cos(c.yaw) * 1.1;
    const damage = CANNON.damage * (this.has('heavy') ? TRICKS.heavy.damage : 1) * (mega ? POWERUPS.kinds.mega.damage : 1);
    this.shots.push({
      id: this.nextId++, kind: 'bomb', fluff: true, by, sx, sz, sy: 1.9, tx: spot.x, tz: spot.z,
      x: sx, z: sz, y: 1.9, t: 0, dur: CANNON.flight[0] + CANNON.flight[1] * d, damage, splash: CANNON.splash, level: 0,
    });
    c.fireAnim = 1;
    this.emit('cannonShot', { x: c.x, z: c.z, player: by });
  }

  updateCannons(dt) {
    for (const c of this.cannons) {
      c.age += dt;
      c.cd -= dt;
      c.fireAnim = Math.max(0, c.fireAnim - dt * 3);
      c.flash = Math.max(0, c.flash - dt);
      if (c.hp <= 0) {
        // Wrecked. Whoever was in it climbs out of the bits.
        const p = this.players[c.gunner];
        if (p && p.manning === c.id) this.climbOut(p, true);
        c.done = true;
        this.emit('cannonDown', { x: c.x, z: c.z });
        continue;
      }
      // Left alone, it keeps lobbing at the last spot it was aimed at, whenever there is an orc there.
      if (c.gunner != null || !c.aimed || c.cd > 0) continue;
      const spot = this.cannonSpot(c);
      if (!this.orcs.some((o) => o.hp > 0 && !o.def.flies && Math.hypot(o.x - spot.x, o.z - spot.z) < CANNON.splash + o.def.radius)) continue;
      c.cd = CANNON.auto;
      this.fireCannon(c, c.owner);
    }
    if (this.cannons.some((c) => c.done)) this.cannons = this.cannons.filter((c) => !c.done);
  }

  // A whoopee cushion waits for an orc to tread on it. Animals are light enough to walk over one.
  updateCushions() {
    for (const c of this.cushions) {
      if (c.done) continue;
      for (const o of this.orcs) {
        if (o.hp <= 0 || o.def.flies || o.asleep) continue;
        if (Math.hypot(o.x - c.x, o.z - c.z) > CUSHION.radius + o.def.radius * 0.5) continue;
        this.popCushion(c);
        break;
      }
    }
    if (this.cushions.some((c) => c.done)) this.cushions = this.cushions.filter((c) => !c.done);
  }

  popCushion(c) {
    c.done = true;
    let count = 0;
    for (const o of this.orcs) {
      if (o.hp <= 0 || o.def.flies || Math.hypot(o.x - c.x, o.z - c.z) > CUSHION.splash + o.def.radius) continue;
      this.shove(o, c.x, c.z, CUSHION.knock);
      o.stun = Math.max(o.stun, o.def.boss ? CUSHION.bossStun : CUSHION.stun);
      this.damageOrc(o, CUSHION.damage, c.owner);
      count++;
    }
    this.emit('cushion', { x: c.x, z: c.z, radius: CUSHION.splash, count, player: c.owner });
  }

  // ---------------------------------------------------------------- blasts

  // A bang at (x, z). `B` says how big: { radius, damage, unicorn, orcs, knock, daze, cannon, hole }.
  // It hurts animals, the unicorn, and orcs alike. It knocks holes in walls, flattens barricades,
  // wrecks cannons, sets off traps and cushions and other kegs, and leaves dragons seeing stars.
  // `src` is the orc that made it, which is past caring. `by` is the player who set it off, if one did.
  blast(x, z, B, src = null, by = -1) {
    const R = B.radius;
    // Inside the keep, a stone wall stops it.
    const shut = (e) => this.delve && this.fenceBetween(x, z, e.x, e.z);
    for (const o of this.orcs) {
      if (o === src || o.hp <= 0 || Math.hypot(o.x - x, o.z - z) > R + o.def.radius || shut(o)) continue;
      if (!o.def.flies) this.shove(o, x, z, B.knock || 0);
      this.damageOrc(o, B.orcs, by);
    }
    for (const p of this.players) {
      if (p.dizzy > 0 || (p.riding != null && !this.delve)) continue;
      if (Math.hypot(p.x - x, p.z - z) > R + PLAYER.radius || shut(p)) continue;
      this.hurtPlayer(p, B.damage * this.diff.damage, { x, z });
    }
    const u = this.unicorn;
    if (B.unicorn && Math.hypot(u.x - x, u.z - z) < R + UNICORN.radius && !shut(u)) this.hurtUnicorn(B.unicorn * this.diff.damage, { x, z });
    if (B.daze) for (const t of this.towers) if (Math.hypot(t.x - x, t.z - z) < R + TOWER.radius) t.dazed = Math.max(t.dazed || 0, B.daze);
    if (B.cannon) for (const c of this.cannons) if (Math.hypot(c.x - x, c.z - z) < R + CANNON.radius) { c.hp -= B.cannon; c.flash = 0.15; }
    for (const c of this.cushions) if (Math.hypot(c.x - x, c.z - z) < R) c.done = true;
    this.springTraps(x, z, R);
    for (const w of this.walls.slice()) {
      if (w.hp == null || w.gone || wallDist(w, x, z) > R * 0.7 + w.r) continue;
      this.breakWall(w, this.wallPoint(w, x, z).t, B.hole || 1.5, 'orcs');
    }
    // One keg sets off the next.
    for (const f of this.forts) if (f.kind === 'keg' && !f.gone && Math.hypot(f.x - x, f.z - z) < R + 0.5 && !shut(f)) f.fuse = Math.min(f.fuse ?? 9, 0.25);
    this.emit('kaboom', { x, z, radius: R });
  }

  // What a demolition orc is going to blow up: the nearest thing the team has built, if one is in reach.
  sapperMark(o) {
    let best = null, bd = SAPPER.seek;
    const see = (x, z, r) => {
      const d = Math.hypot(x - o.x, z - o.z);
      if (d < bd) { bd = d; best = { x, z, r }; }
    };
    for (const t of this.towers) see(t.x, t.z, TOWER.radius);
    for (const c of this.cannons) see(c.x, c.z, CANNON.radius);
    for (const w of this.walls) {
      if (w.kind !== 'barricade') continue;
      const c = this.wallPoint(w, o.x, o.z);
      see(c.x, c.z, w.r);
    }
    return best;
  }

  // The fuse has burned down. The orc goes up with its barrel.
  sapperBang(o) {
    o.banged = true;
    o.hp = 0;
    this.emit('orcDied', { orcType: o.type, x: o.x, z: o.z, by: -1, scale: o.def.scale, flies: false });
    this.blast(o.x, o.z, SAPPER, o);
  }

  // A powder keg stands at (x, z). With a `fuse`, it is lit, and goes off when the fuse runs
  // out. `bang` says how big the bang will be. It is kept with the parts of the fort, so that
  // fluff can hit it and animals can aim at it.
  dropKeg(x, z, fuse = null, bang = SAPPER, by = -1) {
    const f = makeFort(this, 'keg', x, z, 1);
    f.hp = f.maxHp = 1;
    f.minor = true;
    f.inert = true;
    f.fuse = fuse;
    f.bang = bang;
    f.by = by;
    this.forts.push(f);
    return f;
  }

  kegBang(f, by = -1) {
    if (f.gone) return;
    f.gone = true;
    f.hp = 0;
    this.forts = this.forts.filter((o) => o !== f);
    this.blast(f.x, f.z, f.bang, null, by);
  }

  // ---------------------------------------------------- the orcs' machines

  // A trebuchet, in the fort's yard. Every so often it flings an orc over the fence at the
  // nearest animal it can reach. An animal that stays back with the unicorn is out of reach, and
  // then the trebuchet waits, loaded, for somebody to come closer.
  workTreb(f, dt) {
    f.aimAnim = Math.max(0, f.aimAnim - dt * 1.1);
    if (f.hp <= 0 || this.phase !== 'wave') return;
    f.cd -= dt;
    let prey = null, pd = FORT.treb.range;
    for (const p of this.players) {
      if (p.dizzy > 0) continue;
      const d = Math.hypot(p.x - f.x, p.z - f.z);
      if (d < pd) { pd = d; prey = p; }
    }
    if (!prey) return;
    f.yaw = turnToward(f.yaw, yawTo(prey.x - f.x, prey.z - f.z), 1.2 * dt);
    // A crowd of orcs about already holds it back, the way it holds back the war parties.
    if (f.cd > 0 || this.orcs.length + this.spawnQueue.length + this.flung.length >= 30 * this.countScale) return;
    f.cd = this.diff.raid.fling * (this.players.length === 1 ? FORT.alone : 1);
    this.fling(f, prey);
  }

  // One orc, on its way. It comes down where the animal is standing now, give or take. An
  // animal right under the fence is too close: the orc goes over its head.
  fling(f, prey) {
    const T = FORT.treb;
    const dx = prey.x - f.x, dz = prey.z - f.z;
    const d = Math.hypot(dx, dz) || 1;
    const far = Math.max(T.near, Math.min(T.range, d));
    const spot = { x: f.x + (dx / d) * far + this.luck.range(-T.scatter, T.scatter), z: f.z + (dz / d) * far + this.luck.range(-T.scatter, T.scatter) };
    // Not back into the yard while the gate stands, and not off into the trees.
    if (this.overYard(spot.x, spot.z)) pushOut(spot, FORT.keep.x, FORT.keep.z, FORT.fence.ring + 3);
    const out = Math.hypot(spot.x, spot.z), max = this.arena.radius - 2;
    if (out > max) { spot.x *= max / out; spot.z *= max / out; }
    const type = T.types[f.flung++ % T.types.length];
    this.flung.push({ id: this.nextId++, type, sx: f.x, sz: f.z, sy: 4.5, tx: spot.x, tz: spot.z, x: f.x, y: 4.5, z: f.z, t: 0, dur: T.flight });
    f.aimAnim = 1;
    this.emit('fling', { x: f.x, z: f.z, tx: spot.x, tz: spot.z, time: T.flight, radius: T.crush });
  }

  // Orcs in the air. Each one lands, flattens any animal underneath, sits and looks at the
  // stars for a moment, and then goes for whoever is nearest.
  updateFlung(dt) {
    const T = FORT.treb;
    for (const f of this.flung) {
      f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      f.x = f.sx + (f.tx - f.sx) * k;
      f.z = f.sz + (f.tz - f.sz) * k;
      f.y = f.sy * (1 - k) + 46 * k * (1 - k);
      if (k < 1) continue;
      f.done = true;
      const o = this.spawnOrc({ type: f.type, x: f.tx, z: f.tz, tough: T.tough });
      o.stun = T.stun;
      o.flung = true;
      let count = 0;
      for (const p of this.players) {
        if (p.dizzy > 0 || p.riding != null || p.y > 1.6 || Math.hypot(p.x - f.tx, p.z - f.tz) > T.crush) continue;
        const was = p.hp;
        this.hurtPlayer(p, T.damage * this.diff.damage, { x: f.tx, z: f.tz });
        if (p.hp < was) {
          const d = Math.hypot(p.x - f.tx, p.z - f.tz) || 1;
          p.kx += ((p.x - f.tx) / d) * T.knock; p.kz += ((p.z - f.tz) / d) * T.knock;
          count++;
        }
      }
      this.emit('flungLand', { x: f.tx, z: f.tz, radius: T.crush, count, orc: o.id });
    }
    if (this.flung.some((f) => f.done)) this.flung = this.flung.filter((f) => !f.done);
  }

  // A bombard tower. It lobs a slow shell at an animal who is in reach. With none, it shells
  // the unicorn, and with that out of reach too, a dragon or a cannon.
  workBombard(f, dt) {
    const B = ENGINEER.bombard;
    f.aimAnim = Math.max(0, f.aimAnim - dt * 2);
    if (f.hp <= 0 || f.rising || this.phase !== 'wave') return;
    f.cd -= dt;
    let mark = null, md = B.range;
    for (const p of this.players) {
      if (p.dizzy > 0 || p.riding != null) continue;
      const d = Math.hypot(p.x - f.x, p.z - f.z);
      if (d < md) { md = d; mark = p; }
    }
    if (!mark && Math.hypot(this.home.x - f.x, this.home.z - f.z) < B.range) mark = this.unicorn;
    if (!mark) {
      for (const t of [...this.towers, ...this.cannons]) {
        const d = Math.hypot(t.x - f.x, t.z - f.z);
        if (d < md && !(t.dazed > 0)) { md = d; mark = t; }
      }
    }
    if (!mark) return;
    f.yaw = turnToward(f.yaw, yawTo(mark.x - f.x, mark.z - f.z), 3 * dt);
    if (f.cd > 0) return;
    f.cd = B.every;
    f.aimAnim = 1;
    this.shells.push({ id: this.nextId++, sx: f.x, sz: f.z, sy: 3.4, tx: mark.x, tz: mark.z, x: f.x, y: 3.4, z: f.z, t: 0, dur: B.flight });
    this.emit('shellShot', { x: f.x, z: f.z, tx: mark.x, tz: mark.z, radius: B.splash, time: B.flight });
  }

  // Shells from the bombard towers. A shell does not care who is under it: orcs get some too.
  updateShells(dt) {
    const B = ENGINEER.bombard;
    for (const s of this.shells) {
      s.t += dt;
      const k = Math.min(1, s.t / s.dur);
      s.x = s.sx + (s.tx - s.sx) * k;
      s.z = s.sz + (s.tz - s.sz) * k;
      s.y = s.sy * (1 - k) + 30 * k * (1 - k);
      if (k < 1) continue;
      s.done = true;
      const near = (e, r = 0) => Math.hypot(e.x - s.tx, e.z - s.tz) < B.splash + r;
      for (const p of this.players) {
        if (p.dizzy > 0 || p.riding != null || !near(p, PLAYER.radius)) continue;
        this.hurtPlayer(p, B.damage * this.diff.damage, { x: s.tx, z: s.tz });
      }
      if (near(this.unicorn, UNICORN.radius)) this.hurtUnicorn(B.unicorn * this.diff.damage, { x: s.tx, z: s.tz });
      for (const t of this.towers) if (near(t, TOWER.radius)) t.dazed = Math.max(t.dazed || 0, B.daze);
      for (const c of this.cannons) if (near(c, CANNON.radius)) { c.hp -= B.cannon; c.flash = 0.15; }
      for (const o of this.orcs) if (o.hp > 0 && !o.def.flies && near(o, o.def.radius)) this.damageOrc(o, B.damage * 0.5, -1);
      this.emit('shellLand', { x: s.tx, z: s.tz, radius: B.splash });
    }
    if (this.shells.some((s) => s.done)) this.shells = this.shells.filter((s) => !s.done);
  }

  // A drum tower. Every orc that can hear it marches in step, and shrugs off a share of all harm.
  workDrum(f, dt) {
    const D = ENGINEER.drum;
    f.aimAnim = Math.max(0, f.aimAnim - dt * 3);
    if (f.hp <= 0 || f.rising) return;
    let any = false;
    for (const o of this.orcs) {
      if (o.hp <= 0 || o.def.flies || Math.hypot(o.x - f.x, o.z - f.z) > D.radius) continue;
      o.drum = 0.4;
      any = true;
    }
    f.cd -= dt;
    if (f.cd > 0) return;
    f.cd = D.beat;
    if (!any) return; // nobody to drum for
    f.aimAnim = 1;
    this.emit('drumBeat', { x: f.x, z: f.z, radius: D.radius });
  }

  // ---------------------------------------------------- the mage's bolt

  // A mage throws a bolt of magic at an animal it can see, or at the unicorn when no animal is close.
  mageBolt(o, dt) {
    const B = MAGE.bolt;
    o.boltCd -= dt;
    if (o.boltCd > 0 || o.casting > 0 || o.stun > 0) return;
    let prey = null, pd = B.range;
    for (const p of this.players) {
      if (p.dizzy > 0 || (p.riding != null && !this.delve)) continue;
      const d = Math.hypot(p.x - o.x, p.z - o.z);
      if (d < pd && !this.fenceBetween(o.x, o.z, p.x, p.z)) { pd = d; prey = p; }
    }
    const u = this.unicorn;
    const mark = prey || (Math.hypot(u.x - o.x, u.z - o.z) < B.range && !this.fenceBetween(o.x, o.z, u.x, u.z) ? u : null);
    if (!mark) { o.boltCd = 0.4; return; }
    o.boltCd = B.every;
    o.attackAnim = 1;
    const dx = mark.x - o.x, dz = mark.z - o.z;
    const d = Math.hypot(dx, dz) || 1;
    this.bolts.push({
      id: this.nextId++, owner: o.id, mark: prey ? prey.index : -1, x: o.x + (dx / d) * 0.7, z: o.z + (dz / d) * 0.7, y: B.height,
      vx: (dx / d) * B.speed, vz: (dz / d) * B.speed, life: B.life, fx: o.x, fz: o.z,
    });
    this.emit('bolt', { x: o.x, z: o.z });
  }

  updateBolts(dt) {
    const B = MAGE.bolt;
    const u = this.unicorn;
    for (const b of this.bolts) {
      b.life -= dt;
      // It bends its way after the animal it was thrown at, but it cannot turn sharply.
      const prey = this.players[b.mark];
      if (prey && prey.dizzy <= 0) {
        const yaw = turnToward(yawTo(b.vx, b.vz), yawTo(prey.x - b.x, prey.z - b.z), B.turn * dt);
        b.vx = -Math.sin(yaw) * B.speed; b.vz = -Math.cos(yaw) * B.speed;
      }
      const x0 = b.x, z0 = b.z;
      b.x += b.vx * dt; b.z += b.vz * dt;
      const near = (cx, cz) => pointSeg(cx, cz, x0, z0, b.x, b.z);
      const from = { x: b.fx, z: b.fz };
      const fizz = () => { b.done = true; this.emit('boltFizz', { x: b.x, y: b.y, z: b.z }); };
      if (b.life <= 0) { fizz(); continue; }
      for (const p of this.players) {
        if (p.dizzy > 0 || (p.riding != null && !this.delve) || p.y > b.y + 0.9) continue;
        if (near(p.x, p.z) > PLAYER.radius + B.radius) continue;
        b.done = true;
        const was = p.hp;
        this.hurtPlayer(p, B.damage * this.diff.damage, from);
        if (p.hp < was && p.dizzy <= 0) p.heavy = B.slowTime; // heavy paws, for a moment
        this.emit('boltHit', { player: p.index, x: b.x, y: b.y, z: b.z });
        break;
      }
      if (b.done) continue;
      if (near(u.x, u.z) < UNICORN.radius + B.radius) {
        b.done = true;
        this.hurtUnicorn(B.unicorn * this.diff.damage, from);
        this.emit('boltHit', { player: -1, x: b.x, y: b.y, z: b.z });
        continue;
      }
      // Anything solid and tall enough stops it: a stone, a roost, a cannon, a tall wall.
      if (this.obstacles.some((ob) => b.y < ob.h && near(ob.x, ob.z) < ob.r * 0.9)
        || this.towers.some((t) => near(t.x, t.z) < TOWER.radius)
        || this.cannons.some((c) => near(c.x, c.z) < CANNON.radius)
        || this.walls.some((w) => w.h > b.y + 0.3 && wallDist(w, b.x, b.z) < w.r)) fizz();
    }
    if (this.bolts.some((b) => b.done)) this.bolts = this.bolts.filter((b) => !b.done);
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
      const reach = PLAYER.magnet * (POWERS[best.animal].magnet || 1) * (this.has('magnet') ? TRICKS.magnet.reach : 1);
      if (b.homing || bd < reach) {
        const sp = (b.homing ? 26 : 11) * dt;
        b.x += ((best.x - b.x) / bd) * Math.min(sp, bd);
        b.z += ((best.z - b.z) / bd) * Math.min(sp, bd);
      }
    }
    if (this.beans.some((b) => b.done)) this.beans = this.beans.filter((b) => !b.done);
  }
}
