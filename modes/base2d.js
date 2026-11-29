// Zajednička osnova za mini-igre u kojima se likovi slobodno kreću po areni (2D, gledano odozgo).
// Svaka igra nasljeđuje Base2D i dodaje svoja pravila (modeStep, onAction, botThink, modeSnap).
const SIZE = 600;
const CENTER = SIZE / 2;
const PR = 22;               // polumjer igrača
const SPEED = 250;           // px/s
const ACCEL = 12;            // koliko brzo igrač postigne željenu brzinu (1/s)
const DASH_SPEED = 680;
const DASH_TIME = 0.17;
const COLORS = ['#ff5a5f', '#3ec1ff', '#ffd23f', '#6ee36e'];

const BOT_LEVELS = {
  easy:   { speed: 0.72, react: [0.35, 0.6], aimErr: 40, action: 0.35 },
  medium: { speed: 0.88, react: [0.2, 0.4],  aimErr: 20, action: 0.6 },
  hard:   { speed: 1.0,  react: [0.08, 0.16], aimErr: 6, action: 0.9 },
};

// početni položaji: blizu svoje strane (0 dolje, 1 lijevo, 2 gore, 3 desno)
const START = [[CENTER, SIZE - 110], [110, CENTER], [CENTER, 110], [SIZE - 110, CENTER]];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

class Base2D {
  constructor(slots, onEnd, opts = {}) {
    this.players = slots.map((s, side) => s && {
      ...s, side, x: START[side][0], y: START[side][1], vx: 0, vy: 0, fx: 0, fy: side === 0 ? -1 : side === 2 ? 1 : 0,
      mx: 0, my: 0, aim: null, actionReq: false, alive: true, score: 0, place: 0,
      dashT: 0, cd: 0, cdMax: opts.cooldown || 1.6, stunT: 0, level: BOT_LEVELS[s.level] ? s.level : 'medium',
      botTimer: 0, ack: 0,
    });
    this.time = 0;
    this.countdown = 3;
    this.over = false;
    this.onEnd = onEnd;
    this.events = [];
    this.nextId = 1;
    this.startedAt = Date.now();
    this.duration = opts.duration || null;   // igre na vrijeme
    this.bounded = opts.bounded !== false;   // zidovi oko arene
    this.knock = opts.knock || 1;            // koliko se igrači odbijaju pri sudaru
    this.elimOrder = [];                     // redoslijed ispadanja (za igre "zadnji ostaje")
  }

  alivePlayers() { return this.players.filter(p => p && p.alive); }
  pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  timeLeft() { return this.duration ? Math.max(0, this.duration - this.time) : null; }

  input(id, msg) {
    const p = this.players.find(p => p && p.id === id);
    if (!p || !p.alive) return;
    if (Number.isInteger(msg.q)) p.ack = msg.q;
    if (Array.isArray(msg.move)) {
      let [x, y] = msg.move.map(Number); const l = Math.hypot(x, y);
      if (l > 1) { x /= l; y /= l; }
      if (isFinite(x) && isFinite(y)) { p.mx = x; p.my = y; p.aim = null; }
    }
    if (Array.isArray(msg.aim)) {
      const [x, y] = msg.aim.map(Number);
      if (isFinite(x) && isFinite(y)) p.aim = [clamp(x, 0, SIZE), clamp(y, 0, SIZE)];
    }
    if (msg.action) p.actionReq = true;
  }

  setBot(id, bot, level = 'medium') {
    const p = this.players.find(p => p && p.id === id);
    if (p) { p.bot = bot; p.level = level; }
  }

  speedOf(p) { return SPEED * (p.bot ? BOT_LEVELS[p.level].speed : 1) * this.speedMul(p); }
  speedMul() { return 1; }

  // trzaj: kratki nalet u smjeru kretanja (ili gledanja)
  dash(p) {
    let dx = p.vx, dy = p.vy, l = Math.hypot(dx, dy);
    if (l < 20) { dx = p.fx; dy = p.fy; l = Math.hypot(dx, dy) || 1; }
    p.vx = dx / l * DASH_SPEED; p.vy = dy / l * DASH_SPEED;
    p.dashT = DASH_TIME;
    this.events.push({ t: 'dash', side: p.side });
  }
  onAction(p) { this.dash(p); return true; }

  step(dt) {
    if (this.over) return;
    if (this.countdown > 0) { this.countdown -= dt; return; }
    this.time += dt;
    for (const p of this.players) {
      if (!p || !p.alive) continue;
      if (p.bot) { p.botTimer -= dt; if (p.botTimer <= 0) { const L = BOT_LEVELS[p.level]; p.botTimer = L.react[0] + Math.random() * (L.react[1] - L.react[0]); this.botThink(p, L); } }
      p.cd = Math.max(0, p.cd - dt);
      p.stunT = Math.max(0, p.stunT - dt);
      if (p.actionReq) { p.actionReq = false; if (p.cd <= 0 && p.stunT <= 0 && this.onAction(p)) p.cd = p.cdMax; }
      this.move(p, dt);
    }
    this.collidePlayers();
    this.modeStep(dt);
    if (!this.over && this.duration && this.time >= this.duration) this.finishByScore();
  }

  move(p, dt) {
    if (this.frozen && this.frozen(p)) { p.vx *= 0.9; p.vy *= 0.9; return; }
    let dx = p.mx, dy = p.my;
    if (p.aim) {
      const ax = p.aim[0] - p.x, ay = p.aim[1] - p.y, l = Math.hypot(ax, ay);
      if (l < 4) { dx = 0; dy = 0; } else { const s = Math.min(1, l / 35); dx = ax / l * s; dy = ay / l * s; }
    }
    if (p.stunT > 0) { dx = 0; dy = 0; }
    if (p.dashT > 0) p.dashT -= dt;
    else if (this.locked && this.locked(p)) { /* npr. u skoku: zadrži smjer i brzinu */ }
    else {
      const sp = this.speedOf(p), k = Math.min(1, ACCEL * dt);
      p.vx += (dx * sp - p.vx) * k; p.vy += (dy * sp - p.vy) * k;
    }
    const l = Math.hypot(p.vx, p.vy);
    if (l > 25) { p.fx = p.vx / l; p.fy = p.vy / l; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (this.bounded) {
      if (p.x < PR) { p.x = PR; p.vx = Math.abs(p.vx) * 0.3; }
      if (p.x > SIZE - PR) { p.x = SIZE - PR; p.vx = -Math.abs(p.vx) * 0.3; }
      if (p.y < PR) { p.y = PR; p.vy = Math.abs(p.vy) * 0.3; }
      if (p.y > SIZE - PR) { p.y = SIZE - PR; p.vy = -Math.abs(p.vy) * 0.3; }
    }
  }

  // sudari igrača: razmakni ih i odbij (trzaj odbija puno jače)
  collidePlayers() {
    const ps = this.alivePlayers().filter(p => !this.ghost || !this.ghost(p));
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], b = ps[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= PR * 2 || d < 1e-6) continue;
      const nx = dx / d, ny = dy / d, push = (PR * 2 - d) / 2;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel > 0) {
        // jači udara: tko je u trzaju, daje dodatni udarac
        const boostA = a.dashT > 0 ? 1.8 : 1, boostB = b.dashT > 0 ? 1.8 : 1;
        const imp = rel * this.knock;
        a.vx -= imp * nx * boostB; a.vy -= imp * ny * boostB;
        b.vx += imp * nx * boostA; b.vy += imp * ny * boostA;
        this.events.push({ t: 'bump', a: a.side, b: b.side, f: Math.round(Math.min(1, rel / 600) * 100) / 100 });
        this.onBump && this.onBump(a, b, rel);
      }
    }
  }

  // ispadanje igrača (za igre "zadnji ostaje")
  eliminate(p, why = 'out') {
    if (!p.alive) return;
    p.alive = false; p.vx = p.vy = 0;
    this.elimOrder.push(p);
    this.events.push({ t: 'out', side: p.side, why });
    if (this.alivePlayers().length <= 1) this.finishByElimination();
  }

  finishByElimination() {
    if (this.over) return;
    const alive = this.alivePlayers().sort((a, b) => b.score - a.score);
    const order = [...alive, ...[...this.elimOrder].reverse()];
    this.finish(order);
  }

  finishByScore() {
    if (this.over) return;
    const all = this.players.filter(Boolean);
    const order = all.sort((a, b) => (b.alive - a.alive) || (b.score - a.score));
    this.finish(order);
  }

  finish(order) {
    if (this.over) return;
    order.forEach((p, i) => { p.place = i + 1; });
    this.over = true;
    this.onEnd && this.onEnd(this);
  }

  // pomoćno za botove: idi prema točki uz malu nepreciznost
  botGo(p, L, x, y) {
    const e = L.aimErr;
    p.aim = [clamp(x + (Math.random() - 0.5) * e, PR, SIZE - PR), clamp(y + (Math.random() - 0.5) * e, PR, SIZE - PR)];
  }

  modeStep() {}
  botThink() {}
  modeSnap() { return {}; }
  playerFlags() { return 0; }

  snapshot() {
    const ev = this.events; this.events = [];
    const r1 = v => Math.round(v * 10) / 10;
    return {
      t: Math.round(this.time * 1000) / 1000,
      cd: Math.max(0, Math.ceil(this.countdown)),
      over: this.over,
      tl: this.duration ? Math.ceil(this.timeLeft()) : null,
      // [x, y, vx, vy, živ, bodovi, spremnost akcije 0-100, zadnja naredba, zastavice]
      p: this.players.map(p => p && [r1(p.x), r1(p.y), Math.round(p.vx), Math.round(p.vy), p.alive ? 1 : 0, p.score,
        Math.round(100 * (1 - p.cd / p.cdMax)), p.ack, (p.dashT > 0 ? 1 : 0) | (p.stunT > 0 ? 4 : 0) | this.playerFlags(p)]),
      w: this.over ? (this.players.find(p => p && p.place === 1) || { side: -1 }).side : -1,   // pobjednik
      ...this.modeSnap(),
      e: ev,
    };
  }
}

module.exports = { Base2D, SIZE, CENTER, PR, SPEED, COLORS, BOT_LEVELS, clamp, dist };
