// The inside of the keep: a maze of stone passages, with a few rooms, a locked throne room at
// the far end, and the way in at the near end. The maze is a square grid of cells. Two cells
// that are next to each other have either a wall between them or a way through.
//
// Cell (i, j) is column i, row j. Row 0 is the far end, where the throne room is. The last row
// is the near end. `east[j][i]` is true when there is a way from (i, j) to (i + 1, j), and
// `south[j][i]` when there is a way from (i, j) to (i, j + 1).

import { DELVE } from './config.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export class Maze {
  constructor(rng) {
    const N = this.n = DELVE.cells;
    this.size = DELVE.size;
    this.half = (N * this.size) / 2;
    this.east = Array.from({ length: N }, () => Array(N).fill(false));
    this.south = Array.from({ length: N }, () => Array(N).fill(false));
    const mid = Math.floor(N / 2);
    this.start = { i: mid, j: N - 1 };
    // The throne room is a block of cells in the middle of the far end. Its door is in the
    // middle of its near side, and is shut until somebody comes with the key.
    const T = DELVE.throne;
    const t0 = mid - Math.floor(T.wide / 2);
    this.throne = { i0: t0, i1: t0 + T.wide - 1, j0: 0, j1: T.deep - 1 };
    this.door = { i: mid, j: T.deep - 1, open: false }; // the way from this cell to the one south of it
    this.carve(rng);
  }

  inThrone(i, j) {
    const T = this.throne;
    return i >= T.i0 && i <= T.i1 && j >= T.j0 && j <= T.j1;
  }

  inside(i, j) {
    return i >= 0 && j >= 0 && i < this.n && j < this.n;
  }

  // True when there is a way from (i, j) to the next cell over, in the direction (di, dj).
  // The throne room's door counts only once it is open.
  way(i, j, di, dj) {
    if (!this.inside(i + di, j + dj)) return false;
    const a = di > 0 || dj > 0 ? { i, j } : { i: i + di, j: j + dj };
    if (dj !== 0 && a.i === this.door.i && a.j === this.door.j) return this.door.open;
    return di !== 0 ? this.east[a.j][a.i] : this.south[a.j][a.i];
  }

  setWay(i, j, di, dj, open = true) {
    const a = di > 0 || dj > 0 ? { i, j } : { i: i + di, j: j + dj };
    if (di !== 0) this.east[a.j][a.i] = open; else this.south[a.j][a.i] = open;
  }

  carve(rng) {
    const N = this.n;
    // The throne room is one open room.
    for (let j = this.throne.j0; j <= this.throne.j1; j++) {
      for (let i = this.throne.i0; i <= this.throne.i1; i++) {
        if (i < this.throne.i1) this.east[j][i] = true;
        if (j < this.throne.j1) this.south[j][i] = true;
      }
    }
    // The rest is a maze with exactly one way between any two cells, to begin with.
    const seen = Array.from({ length: N }, () => Array(N).fill(false));
    const stack = [this.start];
    seen[this.start.j][this.start.i] = true;
    while (stack.length) {
      const c = stack[stack.length - 1];
      const next = DIRS.filter(([di, dj]) => {
        const i = c.i + di, j = c.j + dj;
        return this.inside(i, j) && !seen[j][i] && !this.inThrone(i, j);
      });
      if (!next.length) { stack.pop(); continue; }
      const [di, dj] = next[Math.floor(rng() * next.length)];
      this.setWay(c.i, c.j, di, dj);
      seen[c.j + dj][c.i + di] = true;
      stack.push({ i: c.i + di, j: c.j + dj });
    }
    // Then some walls come out, so that there is more than one way round, and a few rooms.
    const plain = (i, j) => this.inside(i, j) && !this.inThrone(i, j);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        if (!plain(i, j)) continue;
        if (plain(i + 1, j) && !this.east[j][i] && rng() < DELVE.loops) this.east[j][i] = true;
        if (plain(i, j + 1) && !this.south[j][i] && rng() < DELVE.loops) this.south[j][i] = true;
      }
    }
    this.rooms = [];
    let tries = 0;
    while (this.rooms.length < DELVE.rooms && tries++ < 200) {
      const i = Math.floor(rng() * (N - 1)), j = Math.floor(rng() * (N - 1));
      const cells = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]];
      if (!cells.every(([a, b]) => plain(a, b))) continue;
      if (cells.some(([a, b]) => a === this.start.i && b === this.start.j)) continue;
      if (this.rooms.some((r) => Math.abs(r.i - i) < 3 && Math.abs(r.j - j) < 3)) continue;
      this.east[j][i] = this.east[j + 1][i] = this.south[j][i] = this.south[j][i + 1] = true;
      this.rooms.push({ i, j });
    }
    // The cell south of the door has to be part of the maze, or nobody could ever get to the door.
    // It always is: the maze reaches every cell outside the throne room.
  }

  // Where a cell is in the world, and which cell a spot in the world is in.
  center(i, j) {
    return { x: -this.half + (i + 0.5) * this.size, z: -this.half + (j + 0.5) * this.size };
  }

  cellOf(x, z) {
    const clamp = (v) => Math.max(0, Math.min(this.n - 1, Math.floor((v + this.half) / this.size)));
    return { i: clamp(x), j: clamp(z) };
  }

  // How many cells there are to walk through from one cell to every other: a grid of steps.
  // A cell that cannot be reached has Infinity.
  flow(i0, j0) {
    const N = this.n;
    const dist = Array.from({ length: N }, () => Array(N).fill(Infinity));
    dist[j0][i0] = 0;
    const queue = [[i0, j0]];
    for (let q = 0; q < queue.length; q++) {
      const [i, j] = queue[q];
      for (const [di, dj] of DIRS) {
        if (!this.way(i, j, di, dj)) continue;
        const a = i + di, b = j + dj;
        if (dist[b][a] !== Infinity) continue;
        dist[b][a] = dist[j][i] + 1;
        queue.push([a, b]);
      }
    }
    return dist;
  }

  // The next cell to walk into, to get from (i, j) to wherever `dist` was measured from.
  // Null when already there, or when there is no way.
  step(dist, i, j) {
    const d = dist[j][i];
    if (!(d > 0) || d === Infinity) return null;
    for (const [di, dj] of DIRS) {
      if (this.way(i, j, di, dj) && dist[j + dj][i + di] === d - 1) return { i: i + di, j: j + dj };
    }
    return null;
  }

  // How many ways out a cell has. A cell with one is a dead end.
  ways(i, j) {
    return DIRS.filter(([di, dj]) => this.way(i, j, di, dj)).length;
  }

  // The stone walls, as straight pieces: { ax, az, bx, bz }. Walls in a line are joined up.
  // The throne room's door, while shut, is a piece of its own, marked `door`.
  walls() {
    const N = this.n, S = this.size, H = this.half;
    const list = [];
    const run = (blocked, piece) => {
      for (let line = 0; line <= N; line++) {
        let from = -1;
        for (let k = 0; k <= N; k++) {
          const wall = k < N && blocked(line, k);
          if (wall && from < 0) from = k;
          if (!wall && from >= 0) { list.push(piece(line, from, k)); from = -1; }
        }
      }
    };
    const isDoor = (i, j) => i === this.door.i && j === this.door.j;
    // Walls that run east to west: along the top of row `line`.
    run((line, i) => {
      if (line === 0 || line === N) return true;
      if (isDoor(i, line - 1)) return false; // the door is drawn by itself
      return !this.south[line - 1][i];
    }, (line, a, b) => ({ ax: -H + a * S, az: -H + line * S, bx: -H + b * S, bz: -H + line * S }));
    // Walls that run north to south: along the left of column `line`.
    run((line, j) => {
      if (line === 0 || line === N) return true;
      return !this.east[j][line - 1];
    }, (line, a, b) => ({ ax: -H + line * S, az: -H + a * S, bx: -H + line * S, bz: -H + b * S }));
    if (!this.door.open) {
      const z = -H + (this.door.j + 1) * S, x = -H + this.door.i * S;
      list.push({ ax: x, az: z, bx: x + S, bz: z, door: true });
    }
    return list;
  }
}
