// 🎨 Oboji arenu: hodaj i boji pod svojom bojom. Mrlja boje oboji veliki krug oko tebe. Najviše obojenog nakon 60 s pobjeđuje.
const { Base2D, SIZE, CENTER, PR, dist } = require('./base2d');

const N = 20, CELL = SIZE / N;          // 20 x 20 polja po 30 px
const BRUSH = 28, SPLASH = 80;

class Paint extends Base2D {
  constructor(slots, onEnd) {
    super(slots, onEnd, { duration: 60, cooldown: 4 });
    this.grid = new Array(N * N).fill(0);   // 0 = prazno, 1-4 = strana + 1
    for (const p of this.players) if (p) { p.goal = null; this.paint(p, p.x, p.y, 60); }
  }

  paint(p, x, y, r) {
    const i0 = Math.max(0, Math.floor((x - r) / CELL)), i1 = Math.min(N - 1, Math.floor((x + r) / CELL));
    const j0 = Math.max(0, Math.floor((y - r) / CELL)), j1 = Math.min(N - 1, Math.floor((y + r) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (dist(x, y, (i + 0.5) * CELL, (j + 0.5) * CELL) <= r) this.grid[j * N + i] = p.side + 1;
    }
  }

  onAction(p) {   // mrlja boje
    this.paint(p, p.x, p.y, SPLASH);
    this.events.push({ t: 'splash', side: p.side, x: Math.round(p.x), y: Math.round(p.y) });
    return true;
  }

  modeStep() {
    for (const p of this.alivePlayers()) this.paint(p, p.x, p.y, BRUSH);
    const counts = [0, 0, 0, 0, 0];
    for (const v of this.grid) counts[v]++;
    for (const p of this.players) if (p) p.score = counts[p.side + 1];
  }

  // bot: ide prema području s najviše tuđe/prazne boje, mrlju baca kad je oko njega puno tuđeg
  botThink(p, L) {
    const mine = p.side + 1;
    if (!p.goal || dist(p.x, p.y, p.goal[0], p.goal[1]) < 25 || Math.random() < 0.15) {
      let best = null, bestS = -1e9;
      for (let t = 0; t < 30; t++) {
        const x = 40 + Math.random() * (SIZE - 80), y = 40 + Math.random() * (SIZE - 80);
        let foreign = 0;
        for (let a = 0; a < 8; a++) { const k = this.cellAt(x + Math.cos(a) * 40, y + Math.sin(a) * 40); if (k >= 0 && this.grid[k] !== mine) foreign++; }
        const s = foreign * 3 - dist(p.x, p.y, x, y) / 50;
        if (s > bestS) { bestS = s; best = [x, y]; }
      }
      p.goal = best;
    }
    this.botGo(p, L, p.goal[0], p.goal[1]);
    if (p.cd <= 0) {
      let foreign = 0, total = 0;
      for (let a = 0; a < 12; a++) for (const r of [30, 60]) { const k = this.cellAt(p.x + Math.cos(a / 2) * r, p.y + Math.sin(a / 2) * r); if (k >= 0) { total++; if (this.grid[k] !== mine) foreign++; } }
      if (foreign / total > 0.55 && Math.random() < L.action) p.actionReq = true;
    }
  }

  cellAt(x, y) { const i = Math.floor(x / CELL), j = Math.floor(y / CELL); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; }
  modeSnap() { return { g: this.grid.join('') }; }
}

module.exports = { Paint, PAINT_N: N };
