// A pool of soft round sprites that always face the camera.

import { QuadBatch } from './gl.js';

export class Particles {
  constructor(gl, max) {
    this.max = max;
    this.batch = new QuadBatch(gl, max + 768, 8, [4, 4]);
    this.list = [];
  }

  // o: { x, y, z, vx, vy, vz, life, size, grow, r, g, b, a, gravity, drag }
  add(o) {
    if (this.list.length >= this.max) return;
    o.age = 0;
    o.vx = o.vx || 0; o.vy = o.vy || 0; o.vz = o.vz || 0;
    o.grow = o.grow ?? 1;
    o.gravity = o.gravity || 0;
    o.drag = o.drag || 0;
    o.a = o.a ?? 1;
    this.list.push(o);
  }

  clear() {
    this.list.length = 0;
  }

  update(dt) {
    const list = this.list;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.age += dt;
      if (p.age >= p.life) {
        list[i] = list[list.length - 1];
        list.pop();
        continue;
      }
      p.vy -= p.gravity * dt;
      if (p.drag) {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k; p.vy *= k; p.vz *= k;
      }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.03 && p.gravity > 0) { p.y = 0.03; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }
    }
  }

  // Copies live particles into the batch. `extra` sprites can be pushed after this.
  fill() {
    const b = this.batch, d = b.data;
    b.reset();
    let k = 0;
    for (const p of this.list) {
      const f = p.age / p.life;
      d[k++] = p.x; d[k++] = p.y; d[k++] = p.z;
      d[k++] = p.size * (1 + (p.grow - 1) * f);
      d[k++] = p.r; d[k++] = p.g; d[k++] = p.b;
      d[k++] = p.a * (1 - f * f);
    }
    b.count = this.list.length;
  }

  // Adds a sprite for this frame only.
  sprite(x, y, z, size, r, g, b, a) {
    const bt = this.batch;
    if (bt.count >= bt.max) return;
    const d = bt.data;
    let k = bt.count * 8;
    d[k++] = x; d[k++] = y; d[k++] = z; d[k++] = size;
    d[k++] = r; d[k++] = g; d[k++] = b; d[k++] = a;
    bt.count++;
  }
}
