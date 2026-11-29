// Logika igre: kvadratna arena, svaki igrač brani svoju stranu od loptica.
// Strane: 0 = dolje, 1 = lijevo, 2 = gore, 3 = desno.
const SIZE = 600;
const CORNER = 70;            // kutni blokovi (kvadrati CORNER x CORNER)
const PADDLE_LEN = 96;
const PADDLE_THICK = 14;      // debljina reketa (isto kao u 3D prikazu)
const PADDLE_DEPTH = 22;      // udaljenost sredine reketa od ruba
const PADDLE_SAG = 12;        // koliko je sredina luka izbočena prema areni
const PADDLE_BASE = PADDLE_DEPTH - PADDLE_SAG / 2;   // dubina krajeva luka (sredina je na BASE + SAG)
const MIN_OUT = 0.42;         // nakon udarca loptica ide u arenu pod barem ~25° (nikad uz sam gol)
const WALL_THICK = 15;        // zid na strani igrača koji je ispao
const SHIELD_THICK = 8;       // štit (power-up) na rubu
const PADDLE_SPEED = 760;     // px/s, osnovna brzina botova (težina je množi)
const KEY_SPEED = 1350;       // px/s, igrač s tipkovnicom (cijela strana za ~0,35 s)
const AIM_SPEED = 2600;       // px/s, igrač mišem ili prstom: reket gotovo trenutno prati pokazivač
const MAX_TRANSFER = 600;     // najviše toliko brzine reketa prenese se na lopticu (px/s)
const BALL_R = 10;
const MAX_SPEED = 900;
const MIN_AXIS = 0.25;        // svaka komponenta brzine barem 25 % (da loptica ne zapne paralelno sa zidom)
const START_LIVES = 100;
const MAX_LIVES = 120;
const MAX_BALLS = 18;
const SMASH_WINDOW = 250;     // ms
const SMASH_COOLDOWN = 1000;  // ms

// Težina botova: reakcija (s), greška ciljanja (px), brzina reketa, šansa za udarac, koliko unaprijed gleda (s)
const BOT_LEVELS = {
  easy:   { react: [0.3, 0.5],   err: 75,  speed: 0.75, smash: 0,    horizon: 1.6 },
  medium: { react: [0.22, 0.45], err: 65,  speed: 0.8,  smash: 0.08, horizon: 3 },
  hard:   { react: [0.06, 0.12], err: 16,  speed: 1.0,  smash: 0.35, horizon: 9 },
};

// Power-upovi: pokupi ih igrač čija je loptica (zadnji ju je udario) prošla kroz njih
const POWERUPS = {
  big:    { dur: 8, name: 'Veliki reket' },
  shrink: { dur: 6, name: 'Mali protivnici' },
  shield: { dur: 6, name: 'Štit' },
  heart:  { dur: 0, name: '+5 života' },
  multi:  { dur: 0, name: 'Dodatne loptice' },
  freeze: { dur: 4, name: 'Zamrzavanje' },
  speed:  { dur: 8, name: 'Brzi reket' },
};
const PU_TYPES = Object.keys(POWERUPS);
const PU_R = 18;              // polumjer power-upa
const PU_LIFE = 12;           // koliko dugo stoji u areni (s)
// Zastavice učinaka u snimci stanja
const FX = { big: 1, small: 2, shield: 4, frozen: 8, fast: 16 };

const COLORS = ['#ff5a5f', '#3ec1ff', '#ffd23f', '#6ee36e'];
const INWARD = [[0, -1], [1, 0], [0, 1], [-1, 0]];   // smjer od strane prema sredini

// Sudar kruga i pravokutnika: vraća normalu i dubinu preklapanja ili null
function circleRect(b, r) {
  const px = Math.max(r.x0, Math.min(r.x1, b.x)), py = Math.max(r.y0, Math.min(r.y1, b.y));
  let dx = b.x - px, dy = b.y - py;
  const d2 = dx * dx + dy * dy;
  if (d2 >= BALL_R * BALL_R) return null;
  if (d2 > 1e-9) { const d = Math.sqrt(d2); return { nx: dx / d, ny: dy / d, depth: BALL_R - d }; }
  // središte loptice je unutar pravokutnika: izbaci je najkraćim putem
  const opts = [[b.x - r.x0, -1, 0], [r.x1 - b.x, 1, 0], [b.y - r.y0, 0, -1], [r.y1 - b.y, 0, 1]].sort((a, c) => a[0] - c[0]);
  return { nx: opts[0][1], ny: opts[0][2], depth: opts[0][0] + BALL_R };
}

// Geometrija luka za zadanu duljinu reketa (tetiva = len, izbočenje = PADDLE_SAG)
function arcOf(len) {
  const half = len / 2, Rc = (half * half + PADDLE_SAG * PADDLE_SAG) / (2 * PADDLE_SAG);
  return { half, Rc, a: Math.asin(half / Rc), cy: PADDLE_SAG - Rc };
}

// Sudar kruga i zakrivljenog reketa (luk debljine PADDLE_THICK sa zaobljenim krajevima).
// Lokalne koordinate: u = duž strane (od sredine reketa), w = prema areni (od dubine BASE).
function circleArc(u, w, len) {
  const { half, Rc, a, cy } = arcOf(len);
  const dx = u, dy = w - cy, d = Math.hypot(dx, dy);
  const ang = Math.atan2(dx, dy);
  const reach = PADDLE_THICK / 2 + BALL_R;
  if (Math.abs(ang) <= a) {
    const gap = Math.abs(d - Rc);
    if (gap >= reach || d < 1e-6) return null;
    const sgn = d >= Rc ? 1 : -1;
    return { nu: sgn * dx / d, nw: sgn * dy / d, depth: reach - gap, front: sgn > 0 };
  }
  // zaobljeni kraj luka
  const ex = Math.sign(dx) * half, ey = 0;
  const ux = u - ex, uy = w - ey, e = Math.hypot(ux, uy);
  if (e >= reach) return null;
  if (e < 1e-6) return { nu: Math.sign(dx), nw: 0, depth: reach, front: true };
  // prednja polovica kraja (okrenuta areni ili prema van, ne prema golu) računa se kao udarac
  return { nu: ux / e, nw: uy / e, depth: reach - e, front: uy / e > -0.35 };
}

// Pravokutnik uz stranu: along0..along1 duž strane, d0..d1 udaljenost od ruba prema unutra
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

class Game {
  constructor(slots, onEnd) {
    // slots: [{id, nickname, bot, level}] po stranama 0..3 (null = prazno -> zid)
    this.players = slots.map((s, side) => s && {
      ...s, side, color: COLORS[side], pos: SIZE / 2, dir: 0, target: null,
      lives: START_LIVES, alive: true, place: 0, fx: {},
      level: BOT_LEVELS[s.level] ? s.level : 'medium', smashAt: -1e9, smashReady: 0, botErr: 0, botTimer: 0,
    });
    this.balls = [];
    this.powerups = [];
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
  paddleLen(p) { return PADDLE_LEN * (this.has(p, 'big') ? 1.5 : 1) * (this.has(p, 'small') ? 0.6 : 1); }
  paddleSpeed(p) {
    const base = p.bot ? PADDLE_SPEED * BOT_LEVELS[p.level].speed : p.target != null ? AIM_SPEED : KEY_SPEED;
    return base * (this.has(p, 'fast') ? 1.4 : 1) * (this.has(p, 'frozen') ? 0.45 : 1);
  }

  input(id, msg) {
    const p = this.players.find(p => p && p.id === id);
    if (!p || !p.alive) return;
    if (typeof msg.dir === 'number') { p.dir = Math.max(-1, Math.min(1, msg.dir)); p.target = null; }
    if (typeof msg.target === 'number') { p.target = Math.max(CORNER, Math.min(SIZE - CORNER, msg.target)); }
    if (msg.smash && this.now() >= p.smashReady) {
      p.smashAt = this.now();
      p.smashReady = this.now() + SMASH_COOLDOWN;
    }
  }

  setBot(id, bot, level = 'medium') {
    const p = this.players.find(p => p && p.id === id);
    if (p) { p.bot = bot; p.level = level; }
  }

  addBall(x, y, angle, speed, owner = null, delay = 0.6) {
    const b = { id: this.nextId++, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, hot: 0, delay, owner };
    this.fixAngle(b);
    this.balls.push(b);
    return b;
  }

  spawnBall() {
    const alive = this.alivePlayers();
    const target = alive[Math.floor(Math.random() * alive.length)];
    const base = Math.atan2(-INWARD[target.side][1], -INWARD[target.side][0]);   // prema strani igrača
    // malo raspršeno oko sredine, da se nove loptice ne stvore jedna u drugoj
    const r = Math.random() * 45, t = Math.random() * Math.PI * 2;
    this.addBall(SIZE / 2 + Math.cos(t) * r, SIZE / 2 + Math.sin(t) * r, base + (Math.random() - 0.5) * 1.1, 260 + Math.min(this.time, 150) * 1.8);
  }

  // kaos: kreće s 6 loptica, svakih 8 s jedna više, do 18
  maxBalls() { return Math.min(MAX_BALLS, 6 + Math.floor(this.time / 8)); }

  // spriječi gotovo vodoravno/okomito kretanje (loptica bi zapela između dva zida)
  fixAngle(b) {
    const s = Math.hypot(b.vx, b.vy) || 1;
    let ux = b.vx / s, uy = b.vy / s;
    if (Math.abs(ux) < MIN_AXIS) { ux = Math.sign(ux || 1) * MIN_AXIS; uy = Math.sign(uy || 1) * Math.sqrt(1 - ux * ux); }
    if (Math.abs(uy) < MIN_AXIS) { uy = Math.sign(uy || 1) * MIN_AXIS; ux = Math.sign(ux || 1) * Math.sqrt(1 - uy * uy); }
    b.vx = ux * s; b.vy = uy * s;
  }

  step(dt) {
    if (this.over) return;
    if (this.countdown > 0) { this.countdown -= dt; return; }
    this.time += dt;

    // botovi razmišljaju jednom po ticku
    const movers = [];
    for (const p of this.players) {
      if (!p || !p.alive) continue;
      if (p.bot) {
        this.botThink(p, dt);
        if (p.smashPlan != null && this.time >= p.smashPlan) { p.smashPlan = null; this.input(p.id, { smash: true }); }
      }
      movers.push(p);
    }

    if (this.balls.length < this.maxBalls() && Math.random() < dt * 3) this.spawnBall();
    this.updatePowerups(dt);

    const active = [];
    for (const b of this.balls) { if (b.delay > 0) b.delay -= dt; else active.push(b); }

    // Reketi i loptice miču se zajedno u malim podkoracima (najviše ~4 px loptica, ~12 px reket),
    // tako da ni brz zamah reketa ni brza loptica ne mogu "preskočiti" jedno drugo.
    let fastest = 0;
    for (const b of active) fastest = Math.max(fastest, Math.hypot(b.vx, b.vy) / 4);
    for (const p of movers) fastest = Math.max(fastest, this.paddleSpeed(p) / 12);
    const sub = Math.max(2, Math.ceil(fastest * dt));
    const h = dt / sub;
    for (const p of movers) p.vel = 0;
    for (let i = 0; i < sub; i++) {
      for (const p of movers) {
        const maxStep = this.paddleSpeed(p) * h;
        let move = p.dir * maxStep;
        if (p.target != null) { const d = p.target - p.pos; move = Math.sign(d) * Math.min(Math.abs(d), maxStep); }
        const half = this.paddleLen(p) / 2, before = p.pos;
        p.pos = Math.max(CORNER + half, Math.min(SIZE - CORNER - half, p.pos + move));
        p.vel = (p.pos - before) / h;
      }
      for (const b of active) {
        if (b.gone) continue;
        b.x += b.vx * h; b.y += b.vy * h;
        if (this.collide(b)) b.gone = true;
        if (this.over) return;
      }
    }
    for (const b of active) if (b.hot > 0) b.hot -= dt;
    this.ballBall();
  }

  // vraća true ako je loptica uklonjena (gol)
  collide(b) {
    // kutni blokovi
    for (const r of CORNERS) { const c = circleRect(b, r); if (c) this.bounce(b, c, 'wall'); }

    for (let s = 0; s < 4; s++) {
      const p = this.players[s];
      const open = p && p.alive;
      if (!open) {
        const c = circleRect(b, sideRect(s, CORNER, SIZE - CORNER, -50, WALL_THICK));
        if (c) this.bounce(b, c, 'wall');
        continue;
      }
      // štit
      if (this.has(p, 'shield')) {
        const c = circleRect(b, sideRect(s, CORNER, SIZE - CORNER, -50, SHIELD_THICK));
        if (c) this.bounce(b, c, 'shield', s);
      }
      // reket (luk)
      const len = this.paddleLen(p);
      const along = s % 2 === 0 ? b.x : b.y;
      const dist = [SIZE - b.y, b.x, b.y, SIZE - b.x][s];
      const c = circleArc(along - p.pos, dist - PADDLE_BASE, len);
      if (c) this.hitPaddle(b, p, c);
      // gol: loptica je cijela izašla iz arene kroz otvorenu stranu
      if ([SIZE - b.y, b.x, b.y, SIZE - b.x][s] < -BALL_R) { this.goal(p, b); return true; }
    }
    // kutovi još jednom: ako je reket ugurao lopticu u kut, blok ima prednost
    for (const r of CORNERS) { const c = circleRect(b, r); if (c) this.bounce(b, c, 'wall'); }
    // sigurnosna mreža: loptica nikad ne smije pobjeći kroz kut
    if (b.x < -60 || b.x > SIZE + 60 || b.y < -60 || b.y > SIZE + 60) { this.balls = this.balls.filter(x => x !== b); return true; }
    return false;
  }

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

  // c: normala u lokalnim koordinatama reketa (nu duž strane, nw prema areni)
  hitPaddle(b, p, c) {
    const s = p.side, inward = INWARD[s], axis = s % 2 === 0 ? [1, 0] : [0, 1];
    const nx = c.nu * axis[0] + c.nw * inward[0], ny = c.nu * axis[1] + c.nw * inward[1];
    b.x += nx * c.depth; b.y += ny * c.depth;
    // brzina relativno prema reketu koji se miče
    const pv = Math.max(-MAX_TRANSFER, Math.min(MAX_TRANSFER, p.vel || 0)), pvx = axis[0] * pv, pvy = axis[1] * pv;
    const rx = b.vx - pvx, ry = b.vy - pvy, vn = rx * nx + ry * ny;
    if (!c.front) {
      // stražnja strana reketa (loptica je već iza njega): obično odbijanje
      if (vn < 0) { b.vx -= 2 * vn * nx; b.vy -= 2 * vn * ny; this.fixAngle(b); }
      return;
    }
    if (vn >= 0) return;   // već se udaljava od reketa
    // odbijanje od zakrivljene površine + dio brzine reketa (zamah)
    let vx = rx - 2 * vn * nx + pvx * 0.35, vy = ry - 2 * vn * ny + pvy * 0.35;
    let speed = Math.hypot(b.vx, b.vy) * 1.03;
    if (this.now() - p.smashAt < SMASH_WINDOW) {
      speed *= 1.45; b.hot = 0.8; p.smashAt = -1e9;
      this.events.push({ t: 'smash', side: s });
    }
    speed = Math.min(speed, MAX_SPEED);
    // loptica mora otići u arenu pod barem ~25°: plitki udarci (0-30°) se ne smiju nastaviti prema golu
    const m = Math.hypot(vx, vy) || 1;
    let vIn = (vx * inward[0] + vy * inward[1]) / m, vAl = (vx * axis[0] + vy * axis[1]) / m;
    if (vIn < MIN_OUT) { vIn = MIN_OUT; vAl = Math.sign(vAl || c.nu || 1) * Math.sqrt(1 - MIN_OUT * MIN_OUT); }
    b.vx = (inward[0] * vIn + axis[0] * vAl) * speed;
    b.vy = (inward[1] * vIn + axis[1] * vAl) * speed;
    this.fixAngle(b);
    b.owner = s;
    this.events.push({ t: 'hit', side: s });
  }

  // elastični sudar loptica jednake mase
  ballBall() {
    const bs = this.balls.filter(b => b.delay <= 0);
    const moved = new Set();
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
      const a = bs[i], b = bs[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= BALL_R * 2 || d < 1e-6) continue;
      const nx = dx / d, ny = dy / d, push = (BALL_R * 2 - d) / 2;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      moved.add(a); moved.add(b);
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel > 0) {
        a.vx -= rel * nx; a.vy -= rel * ny; b.vx += rel * nx; b.vy += rel * ny;
        this.fixAngle(a); this.fixAngle(b);
        this.events.push({ t: 'clack' });
      }
    }
    // guranje je moglo utisnuti lopticu u zid ili reket: ponovno razriješi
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
          const type = PU_TYPES[Math.floor(Math.random() * PU_TYPES.length)];
          this.powerups.push({ id: this.nextId++, type, x, y, until: this.time + PU_LIFE });
          this.events.push({ t: 'pu-spawn', type });
          break;
        }
      }
    }
    this.powerups = this.powerups.filter(u => u.until > this.time);
    // loptica s vlasnikom pokupi power-up za svog igrača
    for (const u of [...this.powerups]) {
      for (const b of this.balls) {
        if (b.delay > 0 || b.owner == null) continue;
        if (Math.hypot(b.x - u.x, b.y - u.y) > BALL_R + PU_R) continue;
        const p = this.players[b.owner];
        if (!p || !p.alive) continue;
        this.powerups = this.powerups.filter(x => x !== u);
        this.applyPowerup(p, u.type);
        break;
      }
    }
  }

  applyPowerup(p, type) {
    const until = this.time + POWERUPS[type].dur;
    const others = this.alivePlayers().filter(o => o !== p);
    switch (type) {
      case 'big': p.fx.big = until; break;
      case 'speed': p.fx.fast = until; break;
      case 'shield': p.fx.shield = until; break;
      case 'shrink': for (const o of others) o.fx.small = until; break;
      case 'freeze': for (const o of others) o.fx.frozen = until; break;
      case 'heart': p.lives = Math.min(MAX_LIVES, p.lives + 5); break;
      case 'multi':
        for (let i = 0; i < 4 && others.length; i++) {
          const o = others[Math.floor(Math.random() * others.length)];
          const base = Math.atan2(-INWARD[o.side][1], -INWARD[o.side][0]);
          this.addBall(SIZE / 2, SIZE / 2, base + (Math.random() - 0.5) * 0.6, 300, p.side, 0.3);
        }
        break;
    }
    this.events.push({ t: 'pu', side: p.side, type });
  }

  goal(p, b) {
    this.balls = this.balls.filter(x => x !== b);
    if (this.over || !p.alive) return;
    p.lives--;
    this.events.push({ t: 'goal', side: p.side });
    if (p.lives <= 0) {
      p.alive = false;
      p.place = this.alivePlayers().length + 1;
      p.fx = {};
      this.events.push({ t: 'out', side: p.side });
      if (this.alivePlayers().length <= 1) this.finish();
    }
  }

  finish() {
    if (this.over) return;
    this.over = true;
    const last = this.alivePlayers()[0];
    if (last) last.place = 1;
    this.onEnd && this.onEnd(this);
  }

  botThink(p, dt) {
    const L = BOT_LEVELS[p.level];
    p.botTimer -= dt;
    if (p.botTimer > 0) return;               // bot "razmišlja" samo svakih nekoliko trenutaka
    p.botTimer = L.react[0] + Math.random() * (L.react[1] - L.react[0]);
    p.botErr = (Math.random() - 0.5) * 2 * L.err * (PADDLE_LEN / this.paddleLen(p) > 1 ? 1 : this.paddleLen(p) / PADDLE_LEN);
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
    const r1 = v => Math.round(v * 10) / 10;
    return {
      t: Math.round(this.time * 100) / 100,
      cd: Math.max(0, Math.ceil(this.countdown)),
      over: this.over,
      // [id, x, y, vruća, čeka, vlasnik]
      b: this.balls.map(b => [b.id, r1(b.x), r1(b.y), b.hot > 0 ? 1 : 0, b.delay > 0 ? 1 : 0, b.owner ?? -1]),
      // [položaj, životi, živ, hlađenje udarca (ms), duljina reketa, zastavice učinaka]
      p: this.players.map(p => p && [r1(p.pos), p.lives, p.alive ? 1 : 0, Math.max(0, Math.round(p.smashReady - this.now())), r1(this.paddleLen(p)),
        (this.has(p, 'big') ? FX.big : 0) | (this.has(p, 'small') ? FX.small : 0) | (this.has(p, 'shield') ? FX.shield : 0) |
        (this.has(p, 'frozen') ? FX.frozen : 0) | (this.has(p, 'fast') ? FX.fast : 0)]),
      // [id, vrsta, x, y, ističe uskoro]
      u: this.powerups.map(u => [u.id, u.type, r1(u.x), r1(u.y), u.until - this.time < 3 ? 1 : 0]),
      e: ev,
    };
  }
}

module.exports = { Game, BOT_LEVELS, POWERUPS, SIZE, CORNER, PADDLE_LEN, PADDLE_DEPTH, PADDLE_THICK, PADDLE_SAG, PADDLE_BASE, arcOf, BALL_R, START_LIVES, PADDLE_SPEED, KEY_SPEED, AIM_SPEED, COLORS };
