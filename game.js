// Logika igre: kvadratna arena, svaki igrač brani svoju stranu od loptica.
// Strane: 0 = dolje, 1 = lijevo, 2 = gore, 3 = desno.
const SIZE = 600;
const CENTER = SIZE / 2;
const CORNER = 70;            // kutni blokovi (kvadrati CORNER x CORNER)
// Igrač je okružen okruglim prstenom ("reket"). Sudar loptice s krugom je uvijek jednoznačan:
// nema rubova, krajeva ni stražnje strane.
const RING_D = 92;            // promjer prstena (power-upovi ga mijenjaju)
const RING_DEPTH = 22;        // udaljenost središta prstena od ruba (dio prstena viri iza linije gola)
const PADDLE_LEN = RING_D;    // zbog kompatibilnosti: "duljina reketa" = promjer prstena
const MIN_OUT = 0.42;         // nakon udarca loptica ide u arenu pod barem ~25° (nikad uz sam gol)
// Fizika udarca: elastičan sudar s prstenom koji se miče + trenje (brz zamah zakrene i ubrza lopticu)
const RESTITUTION = 1.02;     // malo "živahniji" od savršeno elastičnog
const FRICTION = 0.35;        // koliko loptica poprimi bočnu brzinu prstena
const MAX_TRANSFER = 550;     // najviše toliko brzine prstena ulazi u sudar (px/s)
// Udarni val (nova mehanika umjesto udarca)
const WAVE_R = 150;           // domet vala od središta prstena
const WAVE_SPEED = 520;       // najmanja brzina odbačene loptice
const ENERGY_REGEN = 22;      // energija po sekundi (puna = 100, oko 4,5 s)
const ENERGY_PER_HIT = 7;     // svako odbijanje puni energiju
const WALL_THICK = 15;        // zid na strani igrača koji je ispao
const SHIELD_THICK = 8;       // štit (power-up) na rubu
const PADDLE_SPEED = 760;     // px/s, osnovna brzina botova (težina je množi)
const KEY_SPEED = 1350;       // px/s, igrač s tipkovnicom
const AIM_SPEED = 2600;       // px/s, igrač mišem ili prstom
const HEAVY_ACCEL = 2200;     // px/s², "teški reket"
const BALL_R = 10;
const MIN_SPEED = 160;
const MAX_SPEED = 880;
const MIN_AXIS = 0.25;        // svaka komponenta brzine barem 25 % (da loptica ne zapne paralelno sa zidom)
const START_LIVES = 100;
const MAX_LIVES = 120;
const MAX_BALLS = 18;
const PILLAR_R = 16, BUMPER_R = 22;

// Težina botova: reakcija (s), greška ciljanja (px), brzina prstena, kad koristi val, koliko unaprijed gleda (s)
const BOT_LEVELS = {
  // wave: koliko opasnih loptica oko sebe bot treba vidjeti da ispali val (0 = nikad)
  easy:   { react: [0.3, 0.5],   err: 75,  speed: 0.75, wave: 0, horizon: 1.6 },
  medium: { react: [0.22, 0.45], err: 65,  speed: 0.8,  wave: 3, horizon: 3 },
  hard:   { react: [0.06, 0.12], err: 16,  speed: 1.0,  wave: 2, horizon: 9 },
};

// Učinci na igraču (bit u snimci stanja = indeks u popisu)
const FX_LIST = ['big', 'small', 'shield', 'frozen', 'fast', 'magnet', 'twin', 'sticky', 'sniper', 'vampire', 'overcharge',
  'pillars', 'turtle', 'autopilot', 'portal', 'ghost', 'invert', 'stun', 'dark', 'heavy', 'crazy'];
// Učinci na cijeloj areni
const GFX_LIST = ['giant', 'tiny', 'turbo', 'slowmo', 'blackhole', 'wind', 'freezeballs', 'bumpers'];

// Power-upovi. Dobiva ih igrač čija je loptica (zadnji ju je udario) prošla kroz njih.
//   to: self = tebi, others = protivnicima, global = cijeloj areni, instant = odmah
//   w:  koliko se često pojavljuje (relativno)
const POWERUPS = {
  // --- osnovnih 7 ---
  big:         { to: 'self',    fx: 'big',       dur: 8 },
  speed:       { to: 'self',    fx: 'fast',      dur: 8 },
  shield:      { to: 'self',    fx: 'shield',    dur: 6 },
  shrink:      { to: 'others',  fx: 'small',     dur: 6 },
  freeze:      { to: 'others',  fx: 'frozen',    dur: 4 },
  heart:       { to: 'instant' },
  multi:       { to: 'instant' },
  // --- 30 novih ---
  magnet:      { to: 'self',    fx: 'magnet',    dur: 7 },
  twin:        { to: 'self',    fx: 'twin',      dur: 8 },
  sticky:      { to: 'self',    fx: 'sticky',    dur: 8 },
  sniper:      { to: 'self',    fx: 'sniper',    dur: 8 },
  bigheart:    { to: 'instant', w: 0.5 },
  vampire:     { to: 'self',    fx: 'vampire',   dur: 10 },
  overcharge:  { to: 'self',    fx: 'overcharge', dur: 6 },
  pillars:     { to: 'self',    fx: 'pillars',   dur: 8 },
  turtle:      { to: 'self',    fx: 'turtle',    dur: 7 },
  volley:      { to: 'instant' },
  autopilot:   { to: 'self',    fx: 'autopilot', dur: 5, w: 0.6 },
  portal:      { to: 'self',    fx: 'portal',    dur: 5, w: 0.6 },
  ghost:       { to: 'self',    fx: 'ghost',     dur: 6 },
  invert:      { to: 'others',  fx: 'invert',    dur: 5 },
  stun:        { to: 'others',  fx: 'stun',      dur: 1.5 },
  dark:        { to: 'others',  fx: 'dark',      dur: 5 },
  heavy:       { to: 'others',  fx: 'heavy',     dur: 6 },
  crazy:       { to: 'others',  fx: 'crazy',     dur: 6 },
  bomb:        { to: 'instant', w: 0.7 },
  thief:       { to: 'instant', w: 0.6 },
  giant:       { to: 'global',  gfx: 'giant',    dur: 8 },
  tiny:        { to: 'global',  gfx: 'tiny',     dur: 8 },
  turbo:       { to: 'global',  gfx: 'turbo',    dur: 6 },
  slowmo:      { to: 'global',  gfx: 'slowmo',   dur: 6 },
  blackhole:   { to: 'global',  gfx: 'blackhole', dur: 6 },
  wind:        { to: 'global',  gfx: 'wind',     dur: 6 },
  rain:        { to: 'instant', w: 0.7 },
  bumpers:     { to: 'global',  gfx: 'bumpers',  dur: 10 },
  sweep:       { to: 'instant' },
  freezeballs: { to: 'global',  gfx: 'freezeballs', dur: 1.2 },
};
const PU_TYPES = Object.keys(POWERUPS);
const PU_WEIGHT_SUM = PU_TYPES.reduce((s, t) => s + (POWERUPS[t].w ?? 1), 0);
function randomPowerup() {
  let r = Math.random() * PU_WEIGHT_SUM;
  for (const t of PU_TYPES) { r -= POWERUPS[t].w ?? 1; if (r <= 0) return t; }
  return PU_TYPES[0];
}
const PU_R = 18;              // polumjer power-upa
const PU_LIFE = 12;           // koliko dugo stoji u areni (s)

const COLORS = ['#ff5a5f', '#3ec1ff', '#ffd23f', '#6ee36e'];
const INWARD = [[0, -1], [1, 0], [0, 1], [-1, 0]];   // smjer od strane prema sredini
const AXIS = [[1, 0], [0, 1], [1, 0], [0, 1]];       // smjer "duž strane"

// točka uz stranu: along duž strane, depth udaljenost od ruba prema unutra
function sidePoint(side, along, depth) {
  return [[along, SIZE - depth], [depth, along], [along, depth], [SIZE - depth, along]][side];
}
const distToSide = (b, s) => [SIZE - b.y, b.x, b.y, SIZE - b.x][s];
const alongOf = (b, s) => (s % 2 === 0 ? b.x : b.y);

// Sudar kruga i pravokutnika: vraća normalu i dubinu preklapanja ili null
function circleRect(b, r) {
  const px = Math.max(r.x0, Math.min(r.x1, b.x)), py = Math.max(r.y0, Math.min(r.y1, b.y));
  const dx = b.x - px, dy = b.y - py, d2 = dx * dx + dy * dy;
  if (d2 >= b.r * b.r) return null;
  if (d2 > 1e-9) { const d = Math.sqrt(d2); return { nx: dx / d, ny: dy / d, depth: b.r - d }; }
  const opts = [[b.x - r.x0, -1, 0], [r.x1 - b.x, 1, 0], [b.y - r.y0, 0, -1], [r.y1 - b.y, 0, 1]].sort((a, c) => a[0] - c[0]);
  return { nx: opts[0][1], ny: opts[0][2], depth: opts[0][0] + b.r };
}

// Sudar kruga i kruga (stup, odbojnik)
function circleCircle(b, cx, cy, cr) {
  const dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
  if (d >= b.r + cr) return null;
  if (d < 1e-6) return { nx: 1, ny: 0, depth: b.r + cr };
  return { nx: dx / d, ny: dy / d, depth: b.r + cr - d };
}

function sideRect(side, along0, along1, d0, d1) {
  switch (side) {
    case 0: return { x0: along0, x1: along1, y0: SIZE - d1, y1: SIZE - d0 };
    case 1: return { x0: d0, x1: d1, y0: along0, y1: along1 };
    case 2: return { x0: along0, x1: along1, y0: d0, y1: d1 };
    default: return { x0: SIZE - d1, x1: SIZE - d0, y0: along0, y1: along1 };
  }
}

const CORNERS = [
  { x0: 0, x1: CORNER, y0: 0, y1: CORNER }, { x0: SIZE - CORNER, x1: SIZE, y0: 0, y1: CORNER },
  { x0: 0, x1: CORNER, y0: SIZE - CORNER, y1: SIZE }, { x0: SIZE - CORNER, x1: SIZE, y0: SIZE - CORNER, y1: SIZE },
];

// Stupovi (power-up) ispred gola: isti položaji crtaju se i u pregledniku
function pillarPoints(side) { return [-120, 120].map(o => sidePoint(side, CENTER + o, 100)); }
// Drugi prsten ("dvostruki reket"): zrcalno preko sredine strane, ali ne preko prvog. len = promjer.
function twinPos(pos, len) {
  let m = SIZE - pos;
  if (Math.abs(m - pos) < len + 6) m = pos + (pos <= CENTER ? 1 : -1) * (len + 6);
  return Math.max(CORNER + len / 2, Math.min(SIZE - CORNER - len / 2, m));
}

class Game {
  constructor(slots, onEnd) {
    // slots: [{id, nickname, bot, level}] po stranama 0..3 (null = prazno -> zid)
    this.players = slots.map((s, side) => s && {
      ...s, side, color: COLORS[side], pos: CENTER, dir: 0, target: null, vcur: 0, vel: 0,
      lives: START_LIVES, alive: true, place: 0, fx: {},
      level: BOT_LEVELS[s.level] ? s.level : 'medium', energy: 50, botErr: 0, botTimer: 0,
    });
    this.balls = [];
    this.powerups = [];
    this.gfx = {};              // globalni učinci: naziv -> vrijeme isteka
    this.windDir = [0, 0]; this.windSide = -1;
    this.bumpers = [];
    this.time = 0;
    this.countdown = 3;
    this.over = false;
    this.onEnd = onEnd;
    this.events = [];
    this.nextId = 1;
    this.nextPowerup = 4 + Math.random() * 2;
    this.startedAt = Date.now();
  }

  alivePlayers() { return this.players.filter(p => p && p.alive); }
  now() { return this.time * 1000; }
  has(p, fx) { return (p.fx[fx] || 0) > this.time; }
  g(name) { return (this.gfx[name] || 0) > this.time; }
  paddleLen(p) { return RING_D * (this.has(p, 'big') ? 1.4 : 1) * (this.has(p, 'small') ? 0.65 : 1); }   // promjer prstena
  ringCenter(p, pos = p.pos) { return sidePoint(p.side, pos, RING_DEPTH); }
  paddleSpeed(p) {
    if (this.has(p, 'stun')) return 0;
    const auto = p.bot || this.has(p, 'autopilot');
    const base = auto ? PADDLE_SPEED * BOT_LEVELS[p.bot ? p.level : 'hard'].speed : p.target != null ? AIM_SPEED : KEY_SPEED;
    return base * (this.has(p, 'fast') ? 1.4 : 1) * (this.has(p, 'frozen') ? 0.45 : 1);
  }
  ballRadius(b) {
    if (b.kind === 'bomb') return 16;
    return this.g('giant') ? 18 : this.g('tiny') ? 6 : BALL_R;
  }
  opponents(p) { return this.alivePlayers().filter(o => o !== p); }
  pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  angleTo(x, y, side) {   // smjer od (x,y) prema sredini gola zadane strane
    const [tx, ty] = sidePoint(side, CENTER + (Math.random() - 0.5) * 160, 0);
    return Math.atan2(ty - y, tx - x);
  }

  input(id, msg) {
    const p = this.players.find(p => p && p.id === id);
    if (!p || !p.alive) return;
    if (Number.isInteger(msg.q)) p.ack = msg.q;   // redni broj zadnje naredbe (preglednik po njemu zna je li poslužitelj sustigao)
    if (typeof msg.dir === 'number') { p.dir = Math.max(-1, Math.min(1, msg.dir)); p.target = null; }
    if (typeof msg.target === 'number') { p.target = Math.max(CORNER, Math.min(SIZE - CORNER, msg.target)); }
    if ((msg.wave || msg.smash) && p.energy >= 100) this.wave(p);
  }

  setBot(id, bot, level = 'medium') {
    const p = this.players.find(p => p && p.id === id);
    if (p) { p.bot = bot; p.level = level; }
  }

  addBall(x, y, angle, speed, owner = null, delay = 0.6, kind = 'normal') {
    const b = { id: this.nextId++, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, hot: 0, delay, owner, kind, r: BALL_R };
    b.r = this.ballRadius(b);
    this.fixAngle(b);
    this.balls.push(b);
    return b;
  }

  spawnBall() {
    const target = this.pick(this.alivePlayers());
    const base = Math.atan2(-INWARD[target.side][1], -INWARD[target.side][0]);   // prema strani igrača
    const r = Math.random() * 45, t = Math.random() * Math.PI * 2;
    this.addBall(CENTER + Math.cos(t) * r, CENTER + Math.sin(t) * r, base + (Math.random() - 0.5) * 1.1, 260 + Math.min(this.time, 150) * 1.8);
  }

  // kaos: kreće s 6 loptica, svakih 8 s jedna više, do 18
  maxBalls() { return Math.min(MAX_BALLS, 6 + Math.floor(this.time / 8)); }

  // spriječi gotovo vodoravno/okomito kretanje (loptica bi zapela između dva zida)
  fixAngle(b) {
    const s = Math.hypot(b.vx, b.vy) || 1;
    let ux = b.vx / s, uy = b.vy / s;
    if (Math.abs(ux) < MIN_AXIS) { ux = Math.sign(ux || 1) * MIN_AXIS; uy = Math.sign(uy || 1) * Math.sqrt(1 - ux * ux); }
    if (Math.abs(uy) < MIN_AXIS) { uy = Math.sign(uy || 1) * MIN_AXIS; ux = Math.sign(ux || 1) * Math.sqrt(1 - uy * uy); }
    const sp = Math.max(MIN_SPEED, Math.min(MAX_SPEED, s));
    b.vx = ux * sp; b.vy = uy * sp;
  }

  // koliko brzo se loptica trenutno kreće (usporeno vrijeme, turbo, kornjača...)
  ballFactor(b) {
    if (this.g('freezeballs')) return 0;
    let f = this.g('turbo') ? 1.5 : this.g('slowmo') ? 0.55 : 1;
    for (const p of this.players) {
      if (!p || !p.alive || !this.has(p, 'turtle')) continue;
      const vin = b.vx * INWARD[p.side][0] + b.vy * INWARD[p.side][1];
      if (vin < 0 && distToSide(b, p.side) < 220) f *= 0.5;
    }
    return f;
  }

  step(dt) {
    if (this.over) return;
    if (this.countdown > 0) { this.countdown -= dt; return; }
    this.time += dt;

    const movers = [];
    for (const p of this.players) {
      if (!p || !p.alive) continue;
      if (p.bot || this.has(p, 'autopilot')) {
        this.botThink(p, dt, p.bot ? p.level : 'hard');
        this.botWave(p);
      }
      p.energy = Math.min(100, p.energy + ENERGY_REGEN * (this.has(p, 'overcharge') ? 3 : 1) * dt);
      movers.push(p);
    }

    if (this.balls.length < this.maxBalls() && Math.random() < dt * 3) this.spawnBall();
    this.updatePowerups(dt);

    const active = [];
    for (const b of this.balls) {
      b.r = this.ballRadius(b);
      if (b.delay > 0) b.delay -= dt; else active.push(b);
    }
    this.applyForces(active, dt);

    // Reketi i loptice miču se zajedno u malim podkoracima, pa ni brz zamah ni brza loptica ne "preskaču"
    let fastest = 0;
    for (const b of active) fastest = Math.max(fastest, Math.hypot(b.vx, b.vy) * 1.5 / 4);
    for (const p of movers) fastest = Math.max(fastest, this.paddleSpeed(p) / 12);
    const sub = Math.max(2, Math.ceil(fastest * dt));
    const h = dt / sub;
    const factors = new Map(active.map(b => [b, this.ballFactor(b)]));
    for (let i = 0; i < sub; i++) {
      for (const p of movers) this.movePaddle(p, h);
      for (const b of active) {
        if (b.gone) continue;
        if (b.stuck) { this.holdStuck(b); continue; }
        const f = factors.get(b);
        b.x += b.vx * h * f; b.y += b.vy * h * f;
        if (this.collide(b)) b.gone = true;
        if (this.over) return;
      }
    }
    for (const b of active) if (b.hot > 0) b.hot -= dt;
    this.ballBall();
  }

  movePaddle(p, h) {
    const inv = this.has(p, 'invert');
    const dir = inv ? -p.dir : p.dir;
    const target = p.target == null ? null : inv && !this.has(p, 'autopilot') ? SIZE - p.target : p.target;
    const maxStep = this.paddleSpeed(p) * h;
    let move = dir * maxStep;
    if (target != null) { const d = target - p.pos; move = Math.sign(d) * Math.min(Math.abs(d), maxStep); }
    if (this.has(p, 'heavy')) {
      // teški reket: brzina se mijenja postupno
      const want = move / h, dv = Math.max(-HEAVY_ACCEL * h, Math.min(HEAVY_ACCEL * h, want - p.vcur));
      p.vcur += dv; move = p.vcur * h;
    } else p.vcur = move / h;
    const half = this.paddleLen(p) / 2, before = p.pos;
    p.pos = Math.max(CORNER + half, Math.min(SIZE - CORNER - half, p.pos + move));
    if (p.pos === before) p.vcur = 0;
    p.vel = (p.pos - before) / h;
  }

  // sile: crna rupa, vjetar, magnet (jednom po ticku)
  applyForces(balls, dt) {
    const hole = this.g('blackhole'), wind = this.g('wind');
    const magnets = this.alivePlayers().filter(p => this.has(p, 'magnet'));
    if (!hole && !wind && !magnets.length) return;
    for (const b of balls) {
      if (b.stuck) continue;
      if (hole) {
        const dx = CENTER - b.x, dy = CENTER - b.y, d = Math.hypot(dx, dy);
        if (d > 25) { const a = Math.min(900, 160000 / d) * dt; b.vx += dx / d * a; b.vy += dy / d * a; }
      }
      if (wind) { b.vx += this.windDir[0] * 320 * dt; b.vy += this.windDir[1] * 320 * dt; }
      for (const p of magnets) {
        const vin = b.vx * INWARD[p.side][0] + b.vy * INWARD[p.side][1];
        if (vin >= 0 || distToSide(b, p.side) > 240) continue;
        const ax = AXIS[p.side], d = p.pos - alongOf(b, p.side);
        const a = Math.sign(d) * Math.min(1400, Math.abs(d) * 25) * dt;
        b.vx += ax[0] * a; b.vy += ax[1] * a;
      }
      this.fixAngle(b);
    }
  }

  // vraća true ako je loptica uklonjena (gol)
  collide(b) {
    for (const r of CORNERS) { const c = circleRect(b, r); if (c) this.bounce(b, c, 'wall'); }
    // odbojnici i stupovi
    if (this.g('bumpers')) for (const [x, y] of this.bumpers) {
      const c = circleCircle(b, x, y, BUMPER_R);
      if (c) { this.bounce(b, c, 'bumper'); b.vx *= 1.08; b.vy *= 1.08; this.fixAngle(b); }
    }
    for (const p of this.players) {
      if (!p || !p.alive || !this.has(p, 'pillars')) continue;
      for (const [x, y] of pillarPoints(p.side)) { const c = circleCircle(b, x, y, PILLAR_R); if (c) this.bounce(b, c, 'wall'); }
    }

    for (let s = 0; s < 4; s++) {
      const p = this.players[s];
      if (!(p && p.alive)) {
        const c = circleRect(b, sideRect(s, CORNER, SIZE - CORNER, -50, WALL_THICK));
        if (c) this.bounce(b, c, 'wall');
        continue;
      }
      if (this.has(p, 'shield')) {
        const c = circleRect(b, sideRect(s, CORNER, SIZE - CORNER, -50, SHIELD_THICK));
        if (c) this.bounce(b, c, 'shield', s);
      }
      // prsten i po potrebi drugi prsten
      const diam = this.paddleLen(p);
      this.hitRing(b, p, this.ringCenter(p), diam / 2, p.vel);
      if (this.has(p, 'twin')) this.hitRing(b, p, this.ringCenter(p, twinPos(p.pos, diam)), diam / 2, -p.vel);
      if (b.stuck) return false;
      // gol: loptica je cijela izašla iz arene kroz otvorenu stranu
      if (distToSide(b, s) < -b.r) return this.goal(p, b);
    }
    for (const r of CORNERS) { const c = circleRect(b, r); if (c) this.bounce(b, c, 'wall'); }
    if (b.x < -80 || b.x > SIZE + 80 || b.y < -80 || b.y > SIZE + 80) { this.removeBall(b); return true; }
    return false;
  }

  removeBall(b) { this.balls = this.balls.filter(x => x !== b); }

  // odbijanje od nepomične prepreke: izgura lopticu van i zrcali brzinu po normali
  bounce(b, c, kind, side) {
    b.x += c.nx * c.depth; b.y += c.ny * c.depth;
    const vn = b.vx * c.nx + b.vy * c.ny;
    if (vn < 0) {
      b.vx -= 2 * vn * c.nx; b.vy -= 2 * vn * c.ny;
      this.fixAngle(b);
      this.events.push({ t: kind, side });
    }
  }

  // Sudar loptice s prstenom (krug) koji se miče duž strane brzinom ringVel.
  // Impulsni model: odbijanje relativne brzine po normali (elastično) + trenje po tangenti.
  // Zato brz zamah mijenja i izlazni kut i brzinu loptice, ovisno o tome gdje i kako je pogođena.
  hitRing(b, p, [cx, cy], R, ringVel) {
    const dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy), reach = R + b.r;
    if (d >= reach) return;
    const s = p.side, inward = INWARD[s], axis = AXIS[s];
    let nx, ny;
    if (d > 1e-6) { nx = dx / d; ny = dy / d; } else { nx = inward[0]; ny = inward[1]; }
    b.x = cx + nx * reach; b.y = cy + ny * reach;                 // izgurati lopticu iz prstena
    // Ako je loptica zaglavljena između prstena i kutnog bloka, kliže po obodu prstena prema areni dok ne izađe.
    if (CORNERS.some(r => circleRect(b, r))) {
      const iang = Math.atan2(inward[1], inward[0]);
      let ang = Math.atan2(ny, nx);
      for (let k = 0; k < 18 && CORNERS.some(r => circleRect(b, r)); k++) {
        let diff = iang - ang; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        ang += Math.sign(diff) * Math.min(Math.abs(diff), 0.12);
        nx = Math.cos(ang); ny = Math.sin(ang);
        b.x = cx + nx * reach; b.y = cy + ny * reach;
      }
    }
    const pv = Math.max(-MAX_TRANSFER, Math.min(MAX_TRANSFER, ringVel || 0));
    const pvx = axis[0] * pv, pvy = axis[1] * pv;
    const rx = b.vx - pvx, ry = b.vy - pvy;                       // brzina loptice relativno prema prstenu
    const vn = rx * nx + ry * ny;
    if (vn >= 0) return;                                          // već se razilaze
    const tx = rx - vn * nx, ty = ry - vn * ny;                   // tangencijalni dio
    // nova relativna brzina: normala se odbije, tangenta izgubi dio (trenje) -> loptica poprimi dio zamaha prstena
    let vx = -RESTITUTION * vn * nx + (1 - FRICTION) * tx + pvx;
    let vy = -RESTITUTION * vn * ny + (1 - FRICTION) * ty + pvy;
    let speed = Math.max(300, Math.min(MAX_SPEED, Math.hypot(vx, vy)));
    // loptica uvijek ide u arenu pod barem ~25°
    const m = Math.hypot(vx, vy) || 1;
    let vIn = (vx * inward[0] + vy * inward[1]) / m, vAl = (vx * axis[0] + vy * axis[1]) / m;
    if (this.has(p, 'crazy')) { const a = (Math.random() - 0.5) * 2.4; vIn = Math.cos(a); vAl = Math.sin(a); }
    if (vIn < MIN_OUT) { vIn = MIN_OUT; vAl = Math.sign(vAl || nx * axis[0] + ny * axis[1] || 1) * Math.sqrt(1 - MIN_OUT * MIN_OUT); }
    b.vx = (inward[0] * vIn + axis[0] * vAl) * speed;
    b.vy = (inward[1] * vIn + axis[1] * vAl) * speed;
    b.owner = s;
    if (this.has(p, 'sniper')) {
      const opp = this.opponents(p).sort((a, c2) => c2.lives - a.lives)[0];
      if (opp) { const a = this.angleTo(b.x, b.y, opp.side); b.vx = Math.cos(a) * speed; b.vy = Math.sin(a) * speed; }
    }
    if (this.has(p, 'sticky')) {
      b.stuck = { side: s, ang: Math.atan2(ny, nx), until: this.time + 0.35, speed: Math.max(speed, 420), twin: Math.hypot(cx - this.ringCenter(p)[0], cy - this.ringCenter(p)[1]) > 1 };
    }
    this.fixAngle(b);
    p.energy = Math.min(100, p.energy + ENERGY_PER_HIT);
    // jačina udarca (za zvuk i efekte): brzina sudara
    this.events.push({ t: 'hit', side: s, f: Math.round(Math.min(1, -vn / 800) * 100) / 100 });
  }

  // Udarni val: sve loptice u dometu odlete od tvog prstena, postanu tvoje i vruće
  wave(p) {
    p.energy = 0;
    const [cx, cy] = this.ringCenter(p), inward = INWARD[p.side], axis = AXIS[p.side];
    let n = 0;
    for (const b of this.balls) {
      if (b.delay > 0 || b.stuck) continue;
      const dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
      if (d > WAVE_R + b.r) continue;
      let ux = d > 1e-6 ? dx / d : inward[0], uy = d > 1e-6 ? dy / d : inward[1];
      // nikad prema vlastitom golu
      let vIn = ux * inward[0] + uy * inward[1], vAl = ux * axis[0] + uy * axis[1];
      if (vIn < 0.5) { vIn = 0.5; vAl = Math.sign(vAl || 1) * Math.sqrt(0.75); }
      const sp = Math.min(MAX_SPEED, Math.max(WAVE_SPEED, Math.hypot(b.vx, b.vy) * 1.25));
      b.vx = (inward[0] * vIn + axis[0] * vAl) * sp; b.vy = (inward[1] * vIn + axis[1] * vAl) * sp;
      b.owner = p.side; b.hot = 0.7; this.fixAngle(b); n++;
    }
    this.events.push({ t: 'wave', side: p.side, n });
  }

  // bot ispali val kad je puno opasnih loptica blizu
  botWave(p) {
    const L = BOT_LEVELS[p.bot ? p.level : 'hard'];
    if (!L.wave || p.energy < 100) return;
    const [cx, cy] = this.ringCenter(p);
    let danger = 0;
    for (const b of this.balls) {
      const vin = b.vx * INWARD[p.side][0] + b.vy * INWARD[p.side][1];
      if (vin < 0 && Math.hypot(b.x - cx, b.y - cy) < WAVE_R) danger++;
    }
    if (danger >= L.wave) this.wave(p);
  }

  holdStuck(b) {
    const st = b.stuck, p = this.players[st.side];
    if (!p || !p.alive || this.time >= st.until) {
      const opp = p ? this.opponents(p) : [];
      const a = opp.length ? this.angleTo(b.x, b.y, this.pick(opp).side) : Math.random() * Math.PI * 2;
      b.vx = Math.cos(a) * st.speed; b.vy = Math.sin(a) * st.speed;
      b.stuck = null; this.fixAngle(b);
      this.events.push({ t: 'launch', side: st.side });
      return;
    }
    const diam = this.paddleLen(p);
    const [cx, cy] = this.ringCenter(p, st.twin && this.has(p, 'twin') ? twinPos(p.pos, diam) : p.pos);
    b.x = cx + Math.cos(st.ang) * (diam / 2 + b.r + 1); b.y = cy + Math.sin(st.ang) * (diam / 2 + b.r + 1);
  }

  // elastični sudar loptica jednake mase
  ballBall() {
    const bs = this.balls.filter(b => b.delay <= 0 && !b.stuck);
    const moved = new Set();
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
      const a = bs[i], b = bs[j], rr = a.r + b.r;
      const dx = b.x - a.x, dy = b.y - a.y;
      if (Math.abs(dx) >= rr || Math.abs(dy) >= rr) continue;
      const d = Math.hypot(dx, dy);
      if (d >= rr || d < 1e-6) continue;
      const nx = dx / d, ny = dy / d, push = (rr - d) / 2;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      moved.add(a); moved.add(b);
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel > 0) {
        a.vx -= rel * nx; a.vy -= rel * ny; b.vx += rel * nx; b.vy += rel * ny;
        this.fixAngle(a); this.fixAngle(b);
        this.events.push({ t: 'clack' });
      }
    }
    for (const b of moved) if (this.balls.includes(b)) this.collide(b);
  }

  // ---------- Power-upovi ----------
  updatePowerups(dt) {
    if (this.time >= this.nextPowerup) {
      this.nextPowerup = this.time + 3 + Math.random() * 3;
      if (this.powerups.length < 4) {
        for (let tries = 0; tries < 10; tries++) {
          const x = 170 + Math.random() * 260, y = 170 + Math.random() * 260;
          if (this.powerups.some(u => Math.hypot(u.x - x, u.y - y) < 90)) continue;
          if (this.g('bumpers') && this.bumpers.some(([bx, by]) => Math.hypot(bx - x, by - y) < 60)) continue;
          const type = randomPowerup();
          this.powerups.push({ id: this.nextId++, type, x, y, until: this.time + PU_LIFE });
          this.events.push({ t: 'pu-spawn', type });
          break;
        }
      }
    }
    this.powerups = this.powerups.filter(u => u.until > this.time);
    if (!this.g('bumpers')) this.bumpers = [];
    if (!this.g('wind')) this.windSide = -1;
    for (const u of [...this.powerups]) {
      for (const b of this.balls) {
        if (b.delay > 0 || b.owner == null) continue;
        if (Math.hypot(b.x - u.x, b.y - u.y) > b.r + PU_R) continue;
        const p = this.players[b.owner];
        if (!p || !p.alive) continue;
        this.powerups = this.powerups.filter(x => x !== u);
        this.applyPowerup(p, u.type);
        break;
      }
    }
  }

  applyPowerup(p, type) {
    const def = POWERUPS[type], until = this.time + (def.dur || 0);
    const others = this.opponents(p);
    if (def.to === 'self') p.fx[def.fx] = until;
    else if (def.to === 'others') for (const o of others) o.fx[def.fx] = until;
    else if (def.to === 'global') {
      this.gfx[def.gfx] = until;
      if (def.gfx === 'giant') this.gfx.tiny = 0;
      if (def.gfx === 'tiny') this.gfx.giant = 0;
      if (def.gfx === 'turbo') this.gfx.slowmo = 0;
      if (def.gfx === 'slowmo') this.gfx.turbo = 0;
      if (def.gfx === 'wind' && others.length) {
        // vjetar puše prema golu nekog protivnika
        const o = this.pick(others); this.windSide = o.side;
        this.windDir = [-INWARD[o.side][0], -INWARD[o.side][1]];
      } else if (def.gfx === 'wind') this.gfx.wind = 0;
      if (def.gfx === 'bumpers') {
        this.bumpers = [];
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * Math.PI * 2 / 3 + i * Math.PI * 2 / 3, r = 90 + Math.random() * 50;
          this.bumpers.push([CENTER + Math.cos(a) * r, CENTER + Math.sin(a) * r]);
        }
      }
    } else {
      switch (type) {
        case 'heart': p.lives = Math.min(MAX_LIVES, p.lives + 5); break;
        case 'bigheart': p.lives = Math.min(MAX_LIVES, p.lives + 15); break;
        case 'multi':
          for (let i = 0; i < 4 && others.length; i++) this.addBall(CENTER, CENTER, this.angleTo(CENTER, CENTER, this.pick(others).side), 300, p.side, 0.3);
          break;
        case 'volley': {
          // rafal: tri vruće loptice iz tvog reketa prema protivnicima
          for (let i = 0; i < 3 && others.length; i++) {
            const [x, y] = sidePoint(p.side, p.pos + (i - 1) * 30, RING_DEPTH + this.paddleLen(p) / 2 + 22);
            const b = this.addBall(x, y, this.angleTo(x, y, this.pick(others).side), 560, p.side, 0);
            b.hot = 1;
          }
          break;
        }
        case 'bomb':
          if (others.length) this.addBall(CENTER, CENTER, this.angleTo(CENTER, CENTER, this.pick(others).side), 300, p.side, 0.5, 'bomb');
          break;
        case 'thief': {
          const v = others.sort((a, b) => b.lives - a.lives)[0];
          if (v) { const n = Math.min(3, v.lives - 1); v.lives -= n; p.lives = Math.min(MAX_LIVES, p.lives + n); }
          break;
        }
        case 'rain':
          for (let i = 0; i < 6; i++) {
            const a = Math.random() * Math.PI * 2, r = Math.random() * 80;
            this.addBall(CENTER + Math.cos(a) * r, CENTER + Math.sin(a) * r, Math.random() * Math.PI * 2, 280, null, 0.4);
          }
          break;
        case 'sweep':
          // čišćenje: nestanu sve loptice na tvojoj polovici koje idu prema tebi
          for (const b of [...this.balls]) {
            const vin = b.vx * INWARD[p.side][0] + b.vy * INWARD[p.side][1];
            if (vin < 0 && distToSide(b, p.side) < CENTER && !b.stuck) {
              this.removeBall(b); this.events.push({ t: 'poof', x: Math.round(b.x), y: Math.round(b.y) });
            }
          }
          break;
      }
    }
    this.events.push({ t: 'pu', side: p.side, type });
  }

  goal(p, b) {
    if (this.over || !p.alive) { this.removeBall(b); return true; }
    if (this.has(p, 'portal')) {
      // portal: loptica izlazi iz sredine prema protivniku
      const opp = this.opponents(p);
      b.x = CENTER; b.y = CENTER; b.owner = p.side;
      const a = opp.length ? this.angleTo(CENTER, CENTER, this.pick(opp).side) : Math.random() * 6.28;
      const sp = Math.max(350, Math.hypot(b.vx, b.vy));
      b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp; this.fixAngle(b);
      this.events.push({ t: 'portal', side: p.side });
      return false;
    }
    this.removeBall(b);
    const dmg = b.kind === 'bomb' ? 5 : 1;
    p.lives -= dmg;
    this.events.push({ t: b.kind === 'bomb' ? 'boom' : 'goal', side: p.side });
    const o = b.owner != null ? this.players[b.owner] : null;
    if (o && o !== p && o.alive && this.has(o, 'vampire')) o.lives = Math.min(MAX_LIVES, o.lives + dmg);
    if (p.lives <= 0) {
      p.lives = 0;
      p.alive = false;
      p.place = this.alivePlayers().length + 1;
      p.fx = {};
      this.events.push({ t: 'out', side: p.side });
      if (this.alivePlayers().length <= 1) this.finish();
    }
    return true;
  }

  finish() {
    if (this.over) return;
    this.over = true;
    const last = this.alivePlayers()[0];
    if (last) last.place = 1;
    this.onEnd && this.onEnd(this);
  }

  botThink(p, dt, level) {
    const L = BOT_LEVELS[level];
    p.botTimer -= dt;
    if (p.botTimer > 0) return;
    p.botTimer = L.react[0] + Math.random() * (L.react[1] - L.react[0]);
    p.botErr = (Math.random() - 0.5) * 2 * L.err * Math.min(1, this.paddleLen(p) / PADDLE_LEN);
    let best = null, bestT = Infinity;
    for (const b of this.balls) {
      if (b.delay > 0 || b.stuck) continue;
      let t, along;
      const D = RING_DEPTH + 10;
      if (p.side === 0 && b.vy > 0) { t = (SIZE - D - b.y) / b.vy; along = b.x + b.vx * t; }
      if (p.side === 2 && b.vy < 0) { t = (b.y - D) / -b.vy; along = b.x + b.vx * t; }
      if (p.side === 1 && b.vx < 0) { t = (b.x - D) / -b.vx; along = b.y + b.vy * t; }
      if (p.side === 3 && b.vx > 0) { t = (SIZE - D - b.x) / b.vx; along = b.y + b.vy * t; }
      if (t != null && t >= 0 && t < L.horizon && t < bestT) {
        along = ((along % (2 * SIZE)) + 2 * SIZE) % (2 * SIZE);
        if (along > SIZE) along = 2 * SIZE - along;
        bestT = t; best = along;
      }
    }
    p.dir = 0;
    p.target = best != null ? best + p.botErr : CENTER;
  }

  snapshot() {
    const ev = this.events; this.events = [];
    const r1 = v => Math.round(v * 10) / 10;
    const fxMask = p => FX_LIST.reduce((m, f, i) => (this.has(p, f) ? m | (1 << i) : m), 0);
    const gMask = GFX_LIST.reduce((m, f, i) => (this.g(f) ? m | (1 << i) : m), 0);
    return {
      t: Math.round(this.time * 1000) / 1000,
      cd: Math.max(0, Math.ceil(this.countdown)),
      over: this.over,
      // [id, x, y, vruća, čeka, vlasnik, vrsta (0 obična, 1 bomba, 2 nevidljiva), polumjer]
      b: this.balls.map(b => [b.id, r1(b.x), r1(b.y), b.hot > 0 ? 1 : 0, b.delay > 0 ? 1 : 0, b.owner ?? -1,
        b.kind === 'bomb' ? 1 : (b.owner != null && this.players[b.owner] && this.has(this.players[b.owner], 'ghost') ? 2 : 0), b.r]),
      // [položaj, životi, živ, energija vala (0-100), promjer prstena, zastavice učinaka (FX_LIST), zadnja obrađena naredba]
      p: this.players.map(p => p && [r1(p.pos), p.lives, p.alive ? 1 : 0, Math.floor(p.energy), r1(this.paddleLen(p)), fxMask(p), p.ack ?? 0]),
      // [id, vrsta, x, y, ističe uskoro]
      u: this.powerups.map(u => [u.id, u.type, r1(u.x), r1(u.y), u.until - this.time < 3 ? 1 : 0]),
      g: gMask, w: this.windSide, k: this.bumpers.map(([x, y]) => [r1(x), r1(y)]),
      e: ev,
    };
  }
}

module.exports = {
  Game, BOT_LEVELS, POWERUPS, FX_LIST, GFX_LIST, SIZE, CORNER, RING_D, RING_DEPTH, PADDLE_LEN, WAVE_R,
  twinPos, pillarPoints, BALL_R, START_LIVES, PADDLE_SPEED, KEY_SPEED, AIM_SPEED, COLORS, MAX_SPEED,
};
