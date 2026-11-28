// Thin helpers over WebGL2: shader programs and meshes.

export const VERTEX_FLOATS = 14; // position 3, normal 3, color 3, bone 1, outline normal 3, glow 1

export function createProgram(gl, vsSource, fsSource, name = 'shader') {
  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(`${name}: ${gl.getShaderInfoLog(sh)}`);
    }
    return sh;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSource));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSource));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(`${name}: ${gl.getProgramInfoLog(prog)}`);
  }
  const u = {};
  const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(prog, i);
    const key = info.name.replace(/\[0\]$/, '');
    u[key] = gl.getUniformLocation(prog, info.name);
  }
  return { prog, u };
}

export class Mesh {
  constructor(gl, vertices, indices) {
    this.gl = gl;
    this.count = indices.length;
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    const stride = VERTEX_FLOATS * 4;
    const attr = (loc, size, offset) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset * 4);
    };
    attr(0, 3, 0);
    attr(1, 3, 3);
    attr(2, 3, 6);
    attr(3, 1, 9);
    attr(4, 3, 10);
    attr(5, 1, 13);
    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.instances = 0;
  }

  // Per-instance data: a 4x4 matrix and an rgba tint, 20 floats each.
  setInstances(data) {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    if (!this.instanceBuffer) {
      this.instanceBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuffer);
      for (let c = 0; c < 4; c++) {
        gl.enableVertexAttribArray(6 + c);
        gl.vertexAttribPointer(6 + c, 4, gl.FLOAT, false, 80, c * 16);
        gl.vertexAttribDivisor(6 + c, 1);
      }
      gl.enableVertexAttribArray(10);
      gl.vertexAttribPointer(10, 4, gl.FLOAT, false, 80, 64);
      gl.vertexAttribDivisor(10, 1);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.instances = data.length / 20;
  }

  draw() {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
  }

  drawInstanced() {
    if (!this.instances) return;
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0, this.instances);
  }
}

// A buffer of instanced quads that is refilled every frame (particles and ground decals).
export class QuadBatch {
  constructor(gl, max, floatsPer, layout) {
    this.gl = gl;
    this.max = max;
    this.floatsPer = floatsPer;
    this.data = new Float32Array(max * floatsPer);
    this.count = 0;
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    let offset = 0;
    layout.forEach((size, k) => {
      gl.enableVertexAttribArray(1 + k);
      gl.vertexAttribPointer(1 + k, size, gl.FLOAT, false, floatsPer * 4, offset * 4);
      gl.vertexAttribDivisor(1 + k, 1);
      offset += size;
    });
    gl.bindVertexArray(null);
  }

  reset() {
    this.count = 0;
  }

  upload() {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.count * this.floatsPer);
  }

  draw() {
    if (this.count <= 0) return;
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
  }
}
