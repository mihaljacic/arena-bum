// Logika igre: kvadratna arena, svaki igrač brani svoju stranu od loptica.
// Strane: 0 = dolje, 1 = lijevo, 2 = gore, 3 = desno.
const SIZE = 600;
const CORNER = 70;            // kutni blokovi
const PADDLE_LEN = 96;
const PADDLE_DEPTH = 22;      // udaljenost reketa od ruba
const PADDLE_SPEED = 760;     // px/s

// Težina botova: reakcija (s), greška ciljanja (px), brzina reketa, šansa za udarac, koliko unaprijed gleda (s)
const BOT_LEVELS = {
  easy:   { react: [0.3, 0.5],   err: 75,  speed: 0.75, smash: 0,    horizon: 1.6 },
  medium: { react: [0.22, 0.45], err: 65,  speed: 0.8,  smash: 0.08, horizon: 3 },
  hard:   { react: [0.06, 0.12], err: 16,  speed: 1.0,  smash: 0.35, horizon: 9 },
};
const BALL_R = 10;
const START_LIVES = 10;
const SMASH_WINDOW = 250;     // ms
const SMASH_COOLDOWN = 1500;  // ms
const MIN_POS = CORNER + PADDLE_LEN / 2;
const MAX_POS = SIZE - CORNER - PADDLE_LEN / 2;

const COLORS = ['#ff5a5f', '#3ec1ff', '#ffd23f', '#6ee36e'];

class Game {
  constructor(slots, onEnd) {
    // slots: [{id, nickname, bot}] po stranama 0..3 (null = prazno -> zid)
    this.players = slots.map((s, side) => s && {
      ...s, side, color: COLORS[side], pos: SIZE / 2, dir: 0, target: null,
      lives: START_LIVES, alive: true, place: 0,
      level: BOT_LEVELS[s.level] ? s.level : 'medium', smashAt: -1e9, smashReady: 0, botErr: 0, botTimer: 0,
    });
    this.balls = [];
    this.time = 0;
    this.countdown = 3;
    this.over = false;
    this.onEnd = onEnd;
    this.events = [];
    this.nextBallId = 1;
    this.startedAt = Date.now();
  }

  alivePlayers() { return this.players.filter(p => p && p.alive); }

  input(id, msg) {
    const p = this.players.find(p => p && p.id === id);
    if (!p || !p.alive) return;
    if (typeof msg.dir === 'number') { p.dir = Math.max(-1, Math.min(1, msg.dir)); p.target = null; }
    if (typeof msg.target === 'number') { p.target = Math.max(MIN_POS, Math.min(MAX_POS, msg.target)); }
    if (msg.smash && this.now() >= p.smashReady) {
      p.smashAt = this.now();
      p.smashReady = this.now() + SMASH_COOLDOWN;
    }
  }

  setBot(id, bot, level = 'medium') {
    const p = this.players.find(p => p && p.id === id);
    if (p) { p.bot = bot; p.level = level; }
  }

  now() { return this.time * 1000; }

  spawnBall() {
    const alive = this.alivePlayers();
    // usmjeri lopticu prema nekom živom igraču
    const target = alive[Math.floor(Math.random() * alive.length)];
    const base = [Math.PI / 2, Math.PI, -Math.PI / 2, 0][target.side];
    const a = base + (Math.random() - 0.5) * 0.9;
    const speed = 230 + Math.min(this.time, 120) * 2.2;
    this.balls.push({ id: this.nextBallId++, x: SIZE / 2, y: SIZE / 2, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, hot: 0, delay: 0.6 });
  }

  maxBalls() { return Math.min(5, 2 + Math.floor(this.time / 20)); }

  step(dt) {
    if (this.over) return;
    if (this.countdown > 0) { this.countdown -= dt; return; }
    this.time += dt;

    for (const p of this.players) {
      if (!p || !p.alive) continue;
      if (p.bot) {
        this.botThink(p, dt);
        if (p.smashPlan != null && this.time >= p.smashPlan) { p.smashPlan = null; this.input(p.id, { smash: true }); }
      }
      const maxStep = PADDLE_SPEED * (p.bot ? BOT_LEVELS[p.level].speed : 1) * dt;
      let move = p.dir * maxStep;
      if (p.target != null) {
        // ravno prema cilju punom brzinom, bez usporavanja (isto kao predviđanje u pregledniku)
        const d = p.target - p.pos;
        move = Math.sign(d) * Math.min(Math.abs(d), maxStep);
      }
      p.pos = Math.max(MIN_POS, Math.min(MAX_POS, p.pos + move));
    }

    if (this.balls.length < this.maxBalls() && Math.random() < dt * 0.8) this.spawnBall();

    for (const b of [...this.balls]) {
      if (b.delay > 0) { b.delay -= dt; continue; }
      const sub = 3;
      for (let i = 0; i < sub; i++) {
        b.x += b.vx * dt / sub;
        b.y += b.vy * dt / sub;
        if (this.collide(b)) break;
      }
      if (b.hot > 0) b.hot -= dt;
    }
  }

  // vraća true ako je loptica uklonjena
  collide(b) {
    // 0 dolje (y=SIZE), 1 lijevo (x=0), 2 gore (y=0), 3 desno (x=SIZE)
    const checks = [
      { side: 0, dist: SIZE - b.y, along: b.x, vin: b.vy },
      { side: 1, dist: b.x, along: b.y, vin: -b.vx },
      { side: 2, dist: b.y, along: b.x, vin: -b.vy },
      { side: 3, dist: SIZE - b.x, along: b.y, vin: b.vx },
    ];
    for (const c of checks) {
      if (c.vin <= 0) continue;
      const p = this.players[c.side];
      const open = p && p.alive && c.along > CORNER && c.along < SIZE - CORNER;

      // reket
      if (open && c.dist <= PADDLE_DEPTH + BALL_R && c.dist > PADDLE_DEPTH - 14 && Math.abs(c.along - p.pos) <= PADDLE_LEN / 2 + BALL_R) {
        const off = (c.along - p.pos) / (PADDLE_LEN / 2); // -1..1
        let speed = Math.hypot(b.vx, b.vy) * 1.03;
        const smash = this.now() - p.smashAt < SMASH_WINDOW;
        if (smash) { speed *= 1.45; b.hot = 0.8; p.smashAt = -1e9; this.events.push({ t: 'smash', side: c.side }); }
        speed = Math.min(speed, 900);
        const ang = off * 1.0; // kut odbijanja
        // smjer "van" od strane, rotiran po kutu
        const inward = [[0, -1], [1, 0], [0, 1], [-1, 0]][c.side];
        const alongAxis = [[1, 0], [0, 1], [1, 0], [0, 1]][c.side];
        b.vx = (inward[0] * Math.cos(ang) + alongAxis[0] * Math.sin(ang)) * speed;
        b.vy = (inward[1] * Math.cos(ang) + alongAxis[1] * Math.sin(ang)) * speed;
        this.events.push({ t: 'hit', side: c.side });
        return false;
      }

      if (c.dist <= BALL_R) {
        if (open) {
          if (c.dist < -BALL_R) { this.goal(p, b); return true; }
        } else {
          // zid ili kut: odbij
          if (c.side === 0 || c.side === 2) b.vy = -b.vy; else b.vx = -b.vx;
          this.events.push({ t: 'wall' });
        }
      }
    }
    return false;
  }

  goal(p, b) {
    this.balls = this.balls.filter(x => x !== b);
    p.lives--;
    this.events.push({ t: 'goal', side: p.side });
    if (p.lives <= 0) {
      p.alive = false;
      p.place = this.alivePlayers().length + 1;
      this.events.push({ t: 'out', side: p.side });
      if (this.alivePlayers().length <= 1) this.finish();
    }
  }

  finish() {
    this.over = true;
    const last = this.alivePlayers()[0];
    if (last) { last.place = 1; }
    this.onEnd && this.onEnd(this);
  }

  botThink(p, dt) {
    const L = BOT_LEVELS[p.level];
    p.botTimer -= dt;
    if (p.botTimer > 0) return;               // bot "razmišlja" samo svakih nekoliko trenutaka
    p.botTimer = L.react[0] + Math.random() * (L.react[1] - L.react[0]);
    p.botErr = (Math.random() - 0.5) * 2 * L.err;
    let best = null, bestT = Infinity;
    for (const b of this.balls) {
      if (b.delay > 0) continue;
      let t, along;
      if (p.side === 0 && b.vy > 0) { t = (SIZE - PADDLE_DEPTH - b.y) / b.vy; along = b.x + b.vx * t; }
      if (p.side === 2 && b.vy < 0) { t = (b.y - PADDLE_DEPTH) / -b.vy; along = b.x + b.vx * t; }
      if (p.side === 1 && b.vx < 0) { t = (b.x - PADDLE_DEPTH) / -b.vx; along = b.y + b.vy * t; }
      if (p.side === 3 && b.vx > 0) { t = (SIZE - PADDLE_DEPTH - b.x) / b.vx; along = b.y + b.vy * t; }
      if (t != null && t >= 0 && t < L.horizon && t < bestT) {
        // zrcaljenje od zidova
        along = ((along % (2 * SIZE)) + 2 * SIZE) % (2 * SIZE);
        if (along > SIZE) along = 2 * SIZE - along;
        bestT = t; best = along;
      }
    }
    p.target = best != null ? best + p.botErr : SIZE / 2;
    if (best != null && bestT < 0.2 + L.react[1] && Math.random() < L.smash) {
      p.smashPlan = this.time + Math.max(0, bestT - 0.1);   // udarac tik pred dolazak loptice
    }
  }

  snapshot() {
    const ev = this.events; this.events = [];
    return {
      t: Math.round(this.time * 100) / 100,
      cd: Math.max(0, Math.ceil(this.countdown)),
      over: this.over,
      b: this.balls.map(b => [b.id, Math.round(b.x * 10) / 10, Math.round(b.y * 10) / 10, b.hot > 0 ? 1 : 0, b.delay > 0 ? 1 : 0]),
      p: this.players.map(p => p && [Math.round(p.pos * 10) / 10, p.lives, p.alive ? 1 : 0, Math.max(0, Math.round(p.smashReady - this.now()))]),
      e: ev,
    };
  }
}

module.exports = { Game, BOT_LEVELS, SIZE, CORNER, PADDLE_LEN, PADDLE_DEPTH, BALL_R, START_LIVES, PADDLE_SPEED, MIN_POS, MAX_POS, COLORS };
