// Just enough 4x4 matrix math for the renderer. Matrices are column-major Float32Arrays.
// Every function takes an offset `i`, so many matrices can live in one big array.

export function ident(o, i = 0) {
  o[i] = 1; o[i + 1] = 0; o[i + 2] = 0; o[i + 3] = 0;
  o[i + 4] = 0; o[i + 5] = 1; o[i + 6] = 0; o[i + 7] = 0;
  o[i + 8] = 0; o[i + 9] = 0; o[i + 10] = 1; o[i + 11] = 0;
  o[i + 12] = 0; o[i + 13] = 0; o[i + 14] = 0; o[i + 15] = 1;
  return o;
}

export function copy(o, i, a, j = 0) {
  for (let k = 0; k < 16; k++) o[i + k] = a[j + k];
  return o;
}

const T = new Float32Array(16);
// o = a * b. Safe when o is a or b.
export function mul(o, a, b) {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    T[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    T[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    T[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    T[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  o.set(T);
  return o;
}

// The functions below all post-multiply in place: o = o * M.
export function translate(o, i, x, y, z) {
  o[i + 12] += o[i] * x + o[i + 4] * y + o[i + 8] * z;
  o[i + 13] += o[i + 1] * x + o[i + 5] * y + o[i + 9] * z;
  o[i + 14] += o[i + 2] * x + o[i + 6] * y + o[i + 10] * z;
  o[i + 15] += o[i + 3] * x + o[i + 7] * y + o[i + 11] * z;
  return o;
}

export function rotY(o, i, a) {
  if (!a) return o;
  const c = Math.cos(a), s = Math.sin(a);
  for (let k = 0; k < 4; k++) {
    const c0 = o[i + k], c2 = o[i + 8 + k];
    o[i + k] = c * c0 - s * c2;
    o[i + 8 + k] = s * c0 + c * c2;
  }
  return o;
}

export function rotX(o, i, a) {
  if (!a) return o;
  const c = Math.cos(a), s = Math.sin(a);
  for (let k = 0; k < 4; k++) {
    const c1 = o[i + 4 + k], c2 = o[i + 8 + k];
    o[i + 4 + k] = c * c1 + s * c2;
    o[i + 8 + k] = -s * c1 + c * c2;
  }
  return o;
}

export function rotZ(o, i, a) {
  if (!a) return o;
  const c = Math.cos(a), s = Math.sin(a);
  for (let k = 0; k < 4; k++) {
    const c0 = o[i + k], c1 = o[i + 4 + k];
    o[i + k] = c * c0 + s * c1;
    o[i + 4 + k] = -s * c0 + c * c1;
  }
  return o;
}

export function scale(o, i, x, y = x, z = x) {
  for (let k = 0; k < 4; k++) {
    o[i + k] *= x;
    o[i + 4 + k] *= y;
    o[i + 8 + k] *= z;
  }
  return o;
}

export function perspective(o, fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  o.fill(0);
  o[0] = f / aspect;
  o[5] = f;
  o[10] = (far + near) / (near - far);
  o[11] = -1;
  o[14] = (2 * far * near) / (near - far);
  return o;
}

// View matrix for a camera at (x, y, z) with yaw, pitch, and roll.
export function view(o, x, y, z, yaw, pitch = 0, roll = 0) {
  ident(o);
  rotZ(o, 0, -roll);
  rotX(o, 0, -pitch);
  rotY(o, 0, -yaw);
  translate(o, 0, -x, -y, -z);
  return o;
}

// A new matrix: translate, then rotate (yaw, pitch, roll order), then scale.
export function xf(pos = [0, 0, 0], rot = [0, 0, 0], s = [1, 1, 1]) {
  const m = ident(new Float32Array(16));
  translate(m, 0, pos[0], pos[1], pos[2]);
  rotY(m, 0, rot[1]);
  rotX(m, 0, rot[0]);
  rotZ(m, 0, rot[2]);
  if (typeof s === 'number') scale(m, 0, s, s, s);
  else scale(m, 0, s[0], s[1], s[2]);
  return m;
}

// Writes a bone matrix: base, moved by (tx, ty, tz), turned about the pivot (px, py, pz).
export function bone(o, i, base, px, py, pz, rx = 0, ry = 0, rz = 0, tx = 0, ty = 0, tz = 0, s = 1) {
  copy(o, i, base);
  translate(o, i, tx + px, ty + py, tz + pz);
  rotY(o, i, ry);
  rotX(o, i, rx);
  rotZ(o, i, rz);
  if (s !== 1) scale(o, i, s, s, s);
  translate(o, i, -px, -py, -pz);
  return o;
}

export function hexRgb(hex) {
  if (typeof hex === 'string') hex = parseInt(hex.replace('#', ''), 16);
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}
