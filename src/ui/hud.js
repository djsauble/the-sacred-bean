// The on-screen display: one shared strip at the top, and a small panel set for each player.

import { DRAGONS, DRAGON_ORDER, PLAYER, ANIMAL_NAMES, ARENA } from '../sim/config.js';
import { deviceInfo } from '../input.js';
import { DRAGON_COLORS } from '../gfx/models.js';

const FAIL_TEXT = {
  beans: 'Not enough beans.',
  blocked: 'Something is in the way.',
  close: 'Too close to another dragon.',
  unicorn: 'Too close to the unicorn.',
  edge: 'Too close to the trees.',
  full: 'The woods are full of dragons.',
  max: 'This dragon is fully grown.',
};

const WAVE_LINES = [
  'The orcs want their bean.',
  'Sneaks are quick. Watch your feet.',
  'They come from two sides now.',
  'A Brute lumbers in. It is not gentle.',
  'A stampede of Sneaks.',
  'Three sides. More Brutes.',
  'The orcs are apoplectic.',
  'Chief Grumblegut is here. He is incandescent.',
];

function el(tag, cls, parent, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}

function set(e, text) {
  if (e._text !== text) { e._text = text; e.textContent = text; }
}

function setHtml(e, html) {
  if (e._text !== html) { e._text = html; e.innerHTML = html; }
}

const hexCss = (n) => `#${n.toString(16).padStart(6, '0')}`;

export class Hud {
  constructor(root) {
    this.root = root;
    this.views = [];
    this.announceTimer = 0;
  }

  // seats: [{ device, animal, color }] in player order.
  setup(game, seats) {
    this.root.textContent = '';
    this.seats = seats;
    this.views = [];
    seats.forEach((seat, i) => {
      const box = el('div', 'pv', this.root);
      const hurt = el('div', 'hurt', box);
      const cross = el('div', 'cross', box);
      const radar = el('canvas', 'radar', box);
      radar.width = radar.height = 220;
      radar.style.width = radar.style.height = '110px';
      const tag = el('div', 'tag panel', box);
      const chip = el('span', 'chip', tag);
      chip.style.background = seat.color;
      el('span', 'name', tag, ANIMAL_NAMES[seat.animal]);
      const hp = el('div', 'bar hp', tag);
      const hpFill = el('i', '', hp);
      const pick = el('div', 'pick panel', box);
      const prompt = el('div', 'prompt panel', box);
      prompt.hidden = true;
      const dizzy = el('div', 'dizzy', box);
      const dizzyPanel = el('div', 'panel', dizzy);
      const dizzyBig = el('div', 'big', dizzyPanel, 'Dizzy!');
      const dizzyText = el('div', '', dizzyPanel);
      dizzy.hidden = true;
      this.views.push({
        box, hurt, cross, radar, ctx: radar.getContext('2d'), hp, hpFill, pick, prompt, dizzy, dizzyBig, dizzyText,
        keys: deviceInfo(seat.device || 'kb1'), flashText: '', flashTimer: 0, flashBad: false, index: i,
      });
    });
    this.spectator = el('div', 'pv', this.root);
    el('div', 'spectator panel', this.spectator, 'The clearing');
    this.spectator.hidden = true;

    this.top = el('div', 'top panel', this.root);
    this.waveLabel = el('span', 'label', this.top);
    const uni = el('span', '', this.top, 'Unicorn ');
    this.uniBar = el('span', 'bar', this.top);
    this.uniBar.style.display = 'inline-block';
    this.uniFill = el('i', '', this.uniBar);
    void uni;
    this.beans = el('span', 'beans', this.top);
    this.score = el('span', 'score', this.top);
    this.timer = el('span', 'timer', this.top);

    this.bossRow = el('div', 'boss-row panel', this.root);
    this.bossName = el('span', 'label', this.bossRow);
    const bb = el('span', 'bar boss', this.bossRow);
    bb.style.display = 'inline-block';
    this.bossFill = el('i', '', bb);
    this.bossRow.hidden = true;

    this.announceBox = el('div', 'announce panel', this.root);
    this.announceBig = el('div', 'big', this.announceBox);
    this.announceSub = el('div', 'sub', this.announceBox);
    this.announceBox.hidden = true;
  }

  // rects: one per player, plus an optional extra for the spectator view.
  layout(rects, playerCount) {
    this.views.forEach((v, i) => {
      const r = rects[i];
      v.box.hidden = !r;
      if (!r) return;
      const key = `${r.x},${r.y},${r.w},${r.h}`;
      if (v.box._rect === key) return;
      v.box._rect = key;
      Object.assign(v.box.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
      v.box.classList.toggle('toprow', r.y < 1);
      // In a grid, keep each radar on the outer edge, clear of the shared strip in the middle.
      v.box.classList.toggle('leftcol', r.x + r.w / 2 < window.innerWidth / 2 - 1);
    });
    const extra = rects.length > playerCount ? rects[playerCount] : null;
    this.spectator.hidden = !extra;
    if (extra) Object.assign(this.spectator.style, { left: `${extra.x}px`, top: `${extra.y}px`, width: `${extra.w}px`, height: `${extra.h}px` });
  }

  announce(big, sub = '', seconds = 3.2) {
    set(this.announceBig, big);
    set(this.announceSub, sub);
    this.announceBox.hidden = false;
    this.announceTimer = seconds;
  }

  flash(player, text, bad = false) {
    const v = this.views[player];
    if (!v) return;
    v.flashText = text;
    v.flashBad = bad;
    v.flashTimer = 1.6;
  }

  handleEvents(game, events) {
    for (const e of events) {
      if (e.type === 'waveStart') this.announce(`Wave ${e.wave + 1} of ${game.waveCount}`, WAVE_LINES[e.wave] || '');
      else if (e.type === 'waveClear' && e.wave < game.waveCount - 1) this.announce('Wave cleared', `The team earns ${e.bonus} beans.`, 2.6);
      else if (e.type === 'buildFail') this.flash(e.player, FAIL_TEXT[e.reason] || 'Not here.', true);
      else if (e.type === 'towerBuilt') this.flash(e.player, `${DRAGONS[e.dragon].name} hatched!`);
      else if (e.type === 'towerUpgraded') this.flash(e.player, `${DRAGONS[e.dragon].name} grew!`);
      else if (e.type === 'roar') this.announce('ROAR!', 'The dragons are spooked.', 1.6);
    }
  }

  update(game, dt) {
    if (this.announceTimer > 0) {
      this.announceTimer -= dt;
      if (this.announceTimer <= 0) this.announceBox.hidden = true;
    }
    const waiting = game.phase === 'build' || game.phase === 'intermission';
    set(this.waveLabel, game.wave < 0 ? 'Get ready' : `Wave ${game.wave + 1} of ${game.waveCount}`);
    const u = game.unicorn;
    const uf = Math.max(0, u.hp / u.maxHp);
    this.uniFill.style.width = `${(uf * 100).toFixed(1)}%`;
    this.uniBar.classList.toggle('low', uf < 0.3);
    setHtml(this.beans, `Beans <b>${game.bank}</b>`);
    setHtml(this.score, `Score <b>${game.score}</b>`);
    set(this.timer, waiting ? `Orcs in ${Math.ceil(game.phaseTimer)}. Hold fire to hurry.` : game.phase === 'wave' ? `${game.orcs.length + game.spawnQueue.length} orcs left` : '');

    const boss = game.orcs.find((o) => o.def.boss);
    this.bossRow.hidden = !boss;
    if (boss) {
      set(this.bossName, boss.def.name);
      this.bossFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100).toFixed(1)}%`;
    }

    this.views.forEach((v, i) => {
      const p = game.players[i];
      if (!p || v.box.hidden) return;
      const hf = p.hp / PLAYER.maxHp;
      v.hpFill.style.width = `${(hf * 100).toFixed(0)}%`;
      v.hp.classList.toggle('low', hf < 0.35);
      v.cross.classList.toggle('lock', p.aimLock);
      v.cross.hidden = p.dizzy > 0;
      const bw = Math.round(p.hurtFlash * 14);
      if (v.hurt._bw !== bw) { v.hurt._bw = bw; v.hurt.style.borderWidth = `${bw}px`; }

      v.dizzy.hidden = p.dizzy <= 0;
      if (p.dizzy > 0) {
        const alone = game.players.length < 2;
        set(v.dizzyText, p.help > 0 ? 'A friend is helping you up.' : `Back up in ${Math.ceil(p.dizzy)}.${alone ? '' : ' A friend can help you up sooner.'}`);
      }

      const pv = p.preview;
      const k = v.keys;
      let pick;
      if (pv && pv.mode === 'upgrade') {
        pick = `<kbd>${k.build}</kbd> Grow this ${DRAGONS[pv.type].name} · <b class="cost">${pv.cost}</b> beans`;
      } else if (pv && pv.mode === 'max') {
        pick = `This ${DRAGONS[pv.type].name} is fully grown.`;
      } else {
        const type = DRAGON_ORDER[p.dragon];
        const d = DRAGONS[type];
        pick = `<kbd>${k.build}</kbd> <span style="border-bottom:3px solid ${hexCss(DRAGON_COLORS[type])}">${d.name}</span> · <b class="cost">${d.cost[0]}</b> beans · <kbd>${k.swap}</kbd> swap<br><span class="small">${d.blurb}</span>`;
      }
      setHtml(v.pick, pick);
      v.pick.classList.toggle('poor', !!pv && pv.reason === 'beans');

      let text = '', bad = false;
      if (v.flashTimer > 0) {
        v.flashTimer -= dt;
        text = v.flashText;
        bad = v.flashBad;
      } else if (p.helping >= 0 && game.players[p.helping]) {
        text = `Helping ${ANIMAL_NAMES[game.players[p.helping].animal]} up…`;
      } else if (p.buildHeld && pv) {
        if (pv.ok) text = pv.mode === 'upgrade' ? `Let go to grow it for ${pv.cost} beans.` : `Let go to hatch it for ${pv.cost} beans.`;
        else { text = FAIL_TEXT[pv.reason]; bad = true; }
      }
      v.prompt.hidden = !text || p.dizzy > 0;
      set(v.prompt, text);
      v.prompt.classList.toggle('bad', bad);

      this.drawRadar(v, game, p);
    });
  }

  drawRadar(v, game, p) {
    const c = v.ctx, S = 220, R = S / 2 - 6, cx = S / 2, cy = S / 2;
    const range = ARENA.radius + 8;
    const k = R / range;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    const at = (wx, wz) => {
      const dx = wx - p.x, dz = wz - p.z;
      let x = (dx * rx + dz * rz) * k, y = -(dx * fx + dz * fz) * k;
      const d = Math.hypot(x, y);
      if (d > R) { x *= R / d; y *= R / d; }
      return [cx + x, cy + y];
    };
    const dot = (wx, wz, r, color) => {
      const [x, y] = at(wx, wz);
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    };
    c.clearRect(0, 0, S, S);
    // The view cone.
    c.fillStyle = 'rgba(250,249,246,0.14)';
    c.beginPath();
    c.moveTo(cx, cy);
    c.arc(cx, cy, R, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6);
    c.fill();
    // The edge of the clearing.
    const [ax, ay] = at(0, 0);
    c.save();
    c.beginPath();
    c.arc(cx, cy, R, 0, Math.PI * 2);
    c.clip();
    c.strokeStyle = 'rgba(250,249,246,0.5)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(cx + (ax - cx), cy + (ay - cy), ARENA.radius * k, 0, Math.PI * 2);
    c.stroke();
    c.restore();
    for (const t of game.towers) {
      const [x, y] = at(t.x, t.z);
      c.fillStyle = hexCss(DRAGON_COLORS[t.type]);
      c.fillRect(x - 5, y - 5, 10, 10);
    }
    for (const b of game.beans) dot(b.x, b.z, 3, '#32cd32');
    for (const o of game.orcs) dot(o.x, o.z, 3 + o.def.radius * 4, '#ff5a4d');
    dot(0, 0, 8, '#ff8fc8');
    game.players.forEach((q, i) => {
      if (q === p) return;
      dot(q.x, q.z, 6, this.seats[i]?.color || '#faf9f6');
      if (q.dizzy > 0) {
        const [x, y] = at(q.x, q.z);
        c.strokeStyle = '#faf9f6';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(x, y, 10, 0, Math.PI * 2);
        c.stroke();
      }
    });
    // You.
    c.fillStyle = this.seats[v.index]?.color || '#faf9f6';
    c.strokeStyle = '#faf9f6';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(cx, cy - 11);
    c.lineTo(cx + 8, cy + 8);
    c.lineTo(cx - 8, cy + 8);
    c.closePath();
    c.fill();
    c.stroke();
  }
}
