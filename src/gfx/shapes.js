// Builds meshes out of balls, tubes, and boxes. Each shape is tagged with the current
// `bone` (which part of the body it moves with) and `glow` (how much it ignores lighting).

import { Mesh, VERTEX_FLOATS } from './gl.js';
import { xf, scale, mul, hexRgb } from './math.js';

function normalMatrix(m) {
  // Cofactors of the upper 3x3. Handles squashed and stretched shapes correctly.
  const a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], k = m[10];
  return [
    e * k - f * h, f * g - d * k, d * h - e * g,
    c * h - b * k, a * k - c * g, b * g - a * h,
    b * f - c * e, c * d - a * f, a * e - b * d,
  ];
}

function norm3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

export class MeshBuilder {
  constructor() {
    this.verts = [];
    this.idx = [];
    this.bone = 0;
    this.glow = 0;
    this.n = 0;
    this.frame = null; // when set, a matrix that moves every shape added after it
  }

  framed(m) {
    return this.frame ? mul(new Float32Array(16), this.frame, m) : m;
  }

  // Adds one vertex in local shape space and returns its index.
  vert(m, nm, p, n, on, col) {
    const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
    const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
    const z = m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14];
    const tn = norm3([
      nm[0] * n[0] + nm[3] * n[1] + nm[6] * n[2],
      nm[1] * n[0] + nm[4] * n[1] + nm[7] * n[2],
      nm[2] * n[0] + nm[5] * n[1] + nm[8] * n[2],
    ]);
    const to = norm3([
      nm[0] * on[0] + nm[3] * on[1] + nm[6] * on[2],
      nm[1] * on[0] + nm[4] * on[1] + nm[7] * on[2],
      nm[2] * on[0] + nm[5] * on[1] + nm[8] * on[2],
    ]);
    this.verts.push(x, y, z, tn[0], tn[1], tn[2], col[0], col[1], col[2], this.bone, to[0], to[1], to[2], this.glow);
    return this.n++;
  }

  // Adds a triangle, flipping it if needed so that it faces the way its normals point.
  tri(a, b, c) {
    const v = this.verts, F = VERTEX_FLOATS;
    const ax = v[a * F], ay = v[a * F + 1], az = v[a * F + 2];
    const ux = v[b * F] - ax, uy = v[b * F + 1] - ay, uz = v[b * F + 2] - az;
    const wx = v[c * F] - ax, wy = v[c * F + 1] - ay, wz = v[c * F + 2] - az;
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    if (nx * nx + ny * ny + nz * nz < 1e-14) return;
    const sx = v[a * F + 3] + v[b * F + 3] + v[c * F + 3];
    const sy = v[a * F + 4] + v[b * F + 4] + v[c * F + 4];
    const sz = v[a * F + 5] + v[b * F + 5] + v[c * F + 5];
    if (nx * sx + ny * sy + nz * sz >= 0) this.idx.push(a, b, c);
    else this.idx.push(a, c, b);
  }

  sphereM(color, m, seg = 12, rings = 8) {
    m = this.framed(m);
    const col = hexRgb(color), nm = normalMatrix(m);
    const start = this.n;
    for (let i = 0; i <= rings; i++) {
      const phi = (i / rings) * Math.PI;
      for (let j = 0; j <= seg; j++) {
        const th = (j / seg) * Math.PI * 2;
        const p = [Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th)];
        this.vert(m, nm, p, p, p, col);
      }
    }
    const w = seg + 1;
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < seg; j++) {
        const a = start + i * w + j, b = a + w, c = b + 1, d = a + 1;
        this.tri(a, c, b);
        this.tri(a, d, c);
      }
    }
    return this;
  }

  // A tube along local +y from 0 to 1. rBot and rTop are the radii at each end.
  tubeM(color, m, rBot, rTop, seg = 10) {
    m = this.framed(m);
    const col = hexRgb(color), nm = normalMatrix(m);
    const slope = rBot - rTop;
    const bot = [], top = [];
    for (let j = 0; j <= seg; j++) {
      const th = (j / seg) * Math.PI * 2;
      const c = Math.cos(th), s = Math.sin(th);
      const n = [c, slope, s];
      bot.push(this.vert(m, nm, [c * rBot, 0, s * rBot], n, [c, -0.7, s], col));
      top.push(this.vert(m, nm, [c * rTop, 1, s * rTop], n, [c, 0.7, s], col));
    }
    for (let j = 0; j < seg; j++) {
      this.tri(bot[j], top[j], top[j + 1]);
      this.tri(bot[j], top[j + 1], bot[j + 1]);
    }
    const cap = (y, r, ny) => {
      if (r <= 1e-4) return;
      const center = this.vert(m, nm, [0, y, 0], [0, ny, 0], [0, ny, 0], col);
      const ring = [];
      for (let j = 0; j <= seg; j++) {
        const th = (j / seg) * Math.PI * 2;
        const c = Math.cos(th), s = Math.sin(th);
        ring.push(this.vert(m, nm, [c * r, y, s * r], [0, ny, 0], [c, ny * 0.7, s], col));
      }
      for (let j = 0; j < seg; j++) this.tri(center, ring[j], ring[j + 1]);
    };
    cap(0, rBot, -1);
    cap(1, rTop, 1);
    return this;
  }

  boxM(color, m) {
    m = this.framed(m);
    const col = hexRgb(color), nm = normalMatrix(m);
    const faces = [
      [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, 1]],
      [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
      [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [1, 0, 0], [0, 1, 0]],
    ];
    for (const [n, u, v] of faces) {
      const ids = [];
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = [
          (n[0] + u[0] * su + v[0] * sv) * 0.5,
          (n[1] + u[1] * su + v[1] * sv) * 0.5,
          (n[2] + u[2] * su + v[2] * sv) * 0.5,
        ];
        ids.push(this.vert(m, nm, p, n, p, col));
      }
      this.tri(ids[0], ids[1], ids[2]);
      this.tri(ids[0], ids[2], ids[3]);
    }
    return this;
  }

  // Friendlier forms. `size` is a radius, or [x, y, z] radii. Angles are [pitch, yaw, roll].
  ball(color, pos, size, rot = [0, 0, 0], seg = 12, rings = 8) {
    return this.sphereM(color, xf(pos, rot, size), seg, rings);
  }

  // A tube that starts at `pos` and reaches `h` along its own up direction.
  tube(color, pos, h, rBot, rTop, rot = [0, 0, 0], seg = 10) {
    return this.tubeM(color, xf(pos, rot, [1, h, 1]), rBot, rTop, seg);
  }

  // Like tube, but placed with a matrix. Used for tree branches.
  limb(color, m, h, rBot, rTop, seg = 7) {
    const t = new Float32Array(m);
    scale(t, 0, 1, h, 1);
    return this.tubeM(color, t, rBot, rTop, seg);
  }

  box(color, pos, size, rot = [0, 0, 0]) {
    return this.boxM(color, xf(pos, rot, size));
  }

  // A cloud of small balls over an ellipsoid. This is what makes things look fluffy.
  fluff(color, pos, radii, count, bump, seed = 0) {
    for (let i = 0; i < count; i++) {
      const y = 1 - ((i + 0.5) / count) * 2;
      const r = Math.sqrt(1 - y * y);
      const th = i * 2.399963 + seed;
      const p = [pos[0] + Math.cos(th) * r * radii[0], pos[1] + y * radii[1], pos[2] + Math.sin(th) * r * radii[2]];
      this.ball(color, p, bump, [0, 0, 0], 8, 6);
    }
    return this;
  }

  build(gl) {
    return new Mesh(gl, new Float32Array(this.verts), new Uint32Array(this.idx));
  }
}

