// Reads keyboards and gamepads. Each "device" drives one player:
// the left side of the keyboard, the right side of the keyboard, or a gamepad.

const KEYS = {
  kb1: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', strafeL: 'KeyQ', strafeR: 'KeyE', fire: 'Space', build: 'KeyF', swap: 'KeyR', jump: 'KeyC', power: 'KeyX' },
  kb2: { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', strafeL: 'Comma', strafeR: 'Period', fire: 'Enter', build: 'ShiftRight', swap: 'Slash', jump: 'KeyM', power: 'KeyN' },
};

export const DEVICE_INFO = {
  kb1: { name: 'Left keys', move: 'W A S D', turn: 'A D', strafe: 'Q E', fire: 'Space', build: 'F', swap: 'R', jump: 'C', power: 'X', view: 'C' },
  kb2: { name: 'Right keys', move: 'Arrows', turn: '← →', strafe: ', .', fire: 'Enter', build: 'Right Shift', swap: '/', jump: 'M', power: 'N', view: 'M' },
  pad: { name: 'Gamepad', move: 'Left stick', turn: 'Stick', strafe: 'Left stick', fire: 'A', build: 'X', swap: 'Y', jump: 'B', power: 'LB', view: 'LT' }, // B leaves a seat, so LT picks the view
};

export function deviceInfo(id) {
  return DEVICE_INFO[id.startsWith('pad') ? 'pad' : id];
}

const GAME_CODES = new Set([...Object.values(KEYS.kb1), ...Object.values(KEYS.kb2), 'Escape']);
const dead = (v) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82);

// Which way a device points in the menus. Sideways is the turn or the sidestep, whichever is
// pushed harder, so on a gamepad either stick will do, and so will the D-pad. A push counts
// as sideways or as up and down, never both, so a stick held at a slant does one thing.
export function menuDir(o) {
  const turn = o.turn || 0, strafe = o.strafe || 0, y = o.move || 0;
  const x = Math.abs(turn) >= Math.abs(strafe) ? turn : strafe;
  return Math.abs(x) > Math.abs(y) ? { x, y: 0 } : { x: 0, y };
}

export class Input {
  constructor() {
    this.down = new Set();
    this.pressed = new Set(); // keys that went down since the last frame
    this.prev = new Map();
    this.onGesture = null;
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (GAME_CODES.has(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
      if (this.onGesture) this.onGesture();
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
    window.addEventListener('pointerdown', () => this.onGesture && this.onGesture());
  }

  // Every device that could join right now.
  devices() {
    const list = ['kb1', 'kb2'];
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let i = 0; i < pads.length && i < 4; i++) if (pads[i] && pads[i].connected) list.push(`pad${i}`);
    return list;
  }

  read(id) {
    const out = { move: 0, strafe: 0, turn: 0, fire: false, build: false, swap: false, jump: false, power: false, pause: false, back: false };
    if (id.startsWith('pad')) {
      const pad = (navigator.getGamepads ? navigator.getGamepads() : [])[Number(id.slice(3))];
      if (!pad) return out;
      const b = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
      out.move = -dead(pad.axes[1] || 0) + (b(12) ? 1 : 0) - (b(13) ? 1 : 0);
      out.strafe = dead(pad.axes[0] || 0);
      out.turn = dead(pad.axes[2] || 0) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0);
      out.fire = b(0) || b(7);
      out.build = b(2) || b(5);
      out.swap = b(3);
      out.power = b(4); // LB
      out.jump = b(1) || b(6); // B also means "back" in the menus
      out.pause = b(9);
      out.back = b(1);
      return out;
    }
    const k = KEYS[id];
    const d = (code) => this.down.has(code);
    out.move = (d(k.up) ? 1 : 0) - (d(k.down) ? 1 : 0);
    out.turn = (d(k.right) ? 1 : 0) - (d(k.left) ? 1 : 0);
    out.strafe = (d(k.strafeR) ? 1 : 0) - (d(k.strafeL) ? 1 : 0);
    out.fire = d(k.fire);
    out.build = d(k.build);
    out.swap = d(k.swap);
    out.jump = d(k.jump);
    out.power = d(k.power);
    return out;
  }

  // Like read, but also reports which buttons were just pressed this frame.
  poll(id) {
    const now = this.read(id);
    const before = this.prev.get(id) || {};
    const dir = menuDir(now), was = menuDir(before);
    const edge = {
      fire: now.fire && !before.fire,
      build: now.build && !before.build,
      swap: now.swap && !before.swap,
      jump: now.jump && !before.jump,
      pause: now.pause && !before.pause,
      back: now.back && !before.back,
      left: dir.x < -0.5 && !(was.x < -0.5), // these four are for the menus
      right: dir.x > 0.5 && !(was.x > 0.5),
      up: dir.y > 0.5 && !(was.y > 0.5),
      down: dir.y < -0.5 && !(was.y < -0.5),
    };
    this.prev.set(id, now);
    return { now, edge };
  }

  keyPressed(code) {
    return this.pressed.has(code);
  }

  endFrame() {
    this.pressed.clear();
  }
}
