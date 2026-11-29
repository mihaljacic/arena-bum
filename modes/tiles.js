// 🧱 Pod koji se ruši: pločice pucaju kad staneš na njih i nestanu. Rupe se vraćaju sve sporije, a pucanje se ubrzava.
// Skokom preskočiš rupu. Zadnji na nogama pobjeđuje.
const { Base2D, SIZE, CENTER, PR, dist } = require('./base2d');

const N = 10, TILE = SIZE / N;          // 10 x 10 pločica po 60 px
const CRACK = 1.0;                      // od prvog koraka do pada pločice (s)
const JUMP = 0.5;                       // trajanje skoka (s)
const JUMP_SPEED = 260;                 // skok sa zaletom: preleti oko 130 px (dvije pločice)
const RANDOM_FROM = 15;                 // nakon toliko sekundi pucaju i nasumične pločice
const DWELL = 0.15;                     // pločica puca tek kad na njoj stojiš toliko (prelazak preko kuta ne ruši je)

class Tiles extends Base2D {
  constructor(slots, onEnd) {
    super(slots, onEnd, { cooldown: 1.3 });
    // 0 = cijela, >0 = puca (preostalo vrijeme), -1 = nema je
    this.t = new Array(N * N).fill(0);
    this.back = new Array(N * N).fill(0);   // kad se rupa ponovno zatvori
    for (const p of this.players) if (p) { p.airT = 0; p.fallT = 0; p.onTile = -1; p.onT = 0; }
  }

  idx(x, y) { const i = Math.floor(x / TILE), j = Math.floor(y / TILE); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; }
  tileCenter(k) { return [(k % N + 0.5) * TILE, (Math.floor(k / N) + 0.5) * TILE]; }

  onAction(p) {   // skok sa zaletom u smjeru kretanja
    if (p.airT > 0) return false;
    p.airT = JUMP;
    let dx = p.vx, dy = p.vy, l = Math.hypot(dx, dy);
    if (l < 20) { dx = p.fx; dy = p.fy; l = Math.hypot(dx, dy) || 1; }
    p.vx = dx / l * JUMP_SPEED; p.vy = dy / l * JUMP_SPEED;
    this.events.push({ t: 'jump', side: p.side });
    return true;
  }

  frozen(p) { return p.fallT > 0; }
  speedMul() { return 0.65; }
  locked(p) { return p.airT > 0; }
  ghost(p) { return p.fallT > 0; }

  crack(k) { if (k >= 0 && this.t[k] === 0) { this.t[k] = CRACK; } }

  modeStep(dt) {
    for (let k = 0; k < this.t.length; k++) {
      if (this.t[k] > 0) {
        this.t[k] -= dt;
        // rupa se zatvara sve sporije: 4 s na početku, 4 + vrijeme/6 s kasnije (nakon 60 s: 14 s)
        if (this.t[k] <= 0) { this.t[k] = -1; this.back[k] = this.time + 4 + this.time / 6; this.events.push({ t: 'tile', k }); }
      } else if (this.t[k] === -1 && this.time >= this.back[k]
        && !this.alivePlayers().some(p => this.idx(p.x, p.y) === k)) { this.t[k] = 0; this.events.push({ t: 'regrow', k }); }
    }
    // nasumično pucanje, sve brže
    if (this.time > RANDOM_FROM && Math.random() < dt * (0.8 + (this.time - RANDOM_FROM) / 20)) {
      const whole = []; this.t.forEach((v, k) => { if (v === 0) whole.push(k); });
      if (whole.length) this.crack(this.pick(whole));
    }
    for (const p of this.alivePlayers()) {
      if (p.bot && p.fallT <= 0 && p.airT <= 0) this.botReflex(p);
      if (p.fallT > 0) { p.fallT -= dt; if (p.fallT <= 0) this.eliminate(p, 'fall'); continue; }
      if (p.airT > 0) { p.airT -= dt; continue; }
      const k = this.idx(p.x, p.y);
      if (k < 0) continue;
      if (this.t[k] === -1) { p.fallT = 0.6; p.vx *= 0.3; p.vy *= 0.3; this.events.push({ t: 'fall', side: p.side }); continue; }
      if (k !== p.onTile) { p.onTile = k; p.onT = 0; }
      p.onT += dt;
      if (p.onT >= DWELL) this.crack(k);
      p.score = Math.floor(this.time);   // preživljeno vrijeme
    }
  }

  // ima li na ravnom putu do točke rupa (ili pločica koja će pasti prije nego stignemo)
  pathHoles(p, x, y, speed) {
    const d = dist(p.x, p.y, x, y), steps = Math.max(1, Math.ceil(d / 15));
    let holes = 0;
    for (let s = 1; s <= steps; s++) {
      const k = this.idx(p.x + (x - p.x) * s / steps, p.y + (y - p.y) * s / steps);
      if (k < 0) continue;
      const tArrive = d * s / steps / speed;
      if (this.t[k] === -1 || (this.t[k] > 0 && this.t[k] < tArrive + 0.2)) holes++;
    }
    return holes;
  }

  // bot: traži sigurnu pločicu s puno cijelih susjeda do koje vodi put bez rupa; skače preko rupa
  botThink(p, L) {
    if (p.fallT > 0) return;
    const here = this.idx(p.x, p.y), speed = this.speedOf(p);
    // ostani pri cilju dok je siguran
    if (p.goalTile != null && this.t[p.goalTile] === 0 && p.goalTile !== here) {
      const [cx, cy] = this.tileCenter(p.goalTile);
      if (!this.pathHoles(p, cx, cy, speed)) { this.botGo(p, L, cx, cy); return this.botJump(p, L, here); }
    }
    let best = -1, bestS = -1e9;
    for (let k = 0; k < this.t.length; k++) {
      if (this.t[k] !== 0 || k === here) continue;
      const [cx, cy] = this.tileCenter(k);
      const d = dist(p.x, p.y, cx, cy);
      if (d > 260) continue;
      let around = 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const i = k % N + di, j = Math.floor(k / N) + dj;
        if (i >= 0 && j >= 0 && i < N && j < N && this.t[j * N + i] === 0) around++;
      }
      const holes = this.pathHoles(p, cx, cy, speed);
      let crowd = 0;
      for (const o of this.alivePlayers()) if (o !== p) { const od = dist(o.x, o.y, cx, cy); if (od < 150) crowd += (150 - od) / 25; }
      const s = around * 1.5 - d / 80 - crowd - holes * 6 + Math.random() * 0.5;
      if (s > bestS) { bestS = s; best = k; }
    }
    p.goalTile = best >= 0 ? best : null;
    if (best >= 0) { const [cx, cy] = this.tileCenter(best); this.botGo(p, L, cx, cy); }
    this.botJump(p, L, here);
  }

  // Skoči samo ako je ispred rupa (ili se pločica pod nogama ruši) I ako je mjesto doskoka sigurno.
  // Ako doskok nije siguran, odmah traži novi cilj.
  botJump(p, L, here) {
    const l = Math.hypot(p.vx, p.vy) || 1, ux = p.vx / l, uy = p.vy / l;
    const ahead = this.idx(p.x + ux * 30, p.y + uy * 30);
    const holeAhead = ahead >= 0 && (this.t[ahead] === -1 || (this.t[ahead] > 0 && this.t[ahead] < 0.3));
    const sinking = here >= 0 && this.t[here] > 0 && this.t[here] < 0.25;
    if (!holeAhead && !sinking) return;
    const land = this.idx(p.x + ux * JUMP_SPEED * JUMP, p.y + uy * JUMP_SPEED * JUMP);
    const safe = land >= 0 && (this.t[land] === 0 || this.t[land] > JUMP + 0.3);
    if (safe && p.cd <= 0 && p.airT <= 0 && Math.random() < L.action + 0.1) p.actionReq = true;
    else if (holeAhead) { p.goalTile = null; p.botTimer = 0; }   // promijeni put
  }

  // refleks bota (svaki korak): rupa odmah ispred -> skoči ako je doskok siguran, inače stani i promijeni put
  botReflex(p) {
    const l = Math.hypot(p.vx, p.vy);
    if (l < 30) return;
    const ux = p.vx / l, uy = p.vy / l, ahead = this.idx(p.x + ux * 26, p.y + uy * 26);
    if (ahead < 0 || !(this.t[ahead] === -1 || (this.t[ahead] > 0 && this.t[ahead] < 0.25))) return;
    const chance = { easy: 0.12, medium: 0.35, hard: 0.7 }[p.level] || 0.35;
    if (Math.random() > chance) return;
    const land = this.idx(p.x + ux * JUMP_SPEED * JUMP, p.y + uy * JUMP_SPEED * JUMP);
    const safe = land >= 0 && (this.t[land] === 0 || this.t[land] > JUMP + 0.3);
    if (safe && p.cd <= 0) { p.actionReq = true; return; }
    p.vx *= 0.2; p.vy *= 0.2; p.aim = [p.x - ux * 20, p.y - uy * 20]; p.goalTile = null; p.botTimer = 0.05;
  }

  playerFlags(p) { return (p.airT > 0 ? 2 : 0) | (p.fallT > 0 ? 64 : 0); }
  modeSnap() {
    // '0' cijela, '1'-'9' puca (koliko je još ostalo), 'x' nema je
    return { g: this.t.map(v => (v === -1 ? 'x' : v === 0 ? '0' : String(Math.max(1, Math.ceil(v / CRACK * 9))))).join('') };
  }
}

module.exports = { Tiles, TILE_N: N };
