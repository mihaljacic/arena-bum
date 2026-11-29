const express = require('express');
const http = require('http');
const crypto = require('crypto');
const path = require('path');
const { Server } = require('socket.io');
const db = require('./db');
const { BOT_LEVELS } = require('./game');
const { MODES, MODE_IDS } = require('./modes');
const CHARS = require('./public/characters.json');

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
if (!process.env.ADMIN_PASSWORD) console.warn('UPOZORENJE: ADMIN_PASSWORD nije postavljen, koristi se "admin123". Postavi ga prije objave!');

db.load();
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules', 'three', 'build'), { maxAge: '7d' }));
const server = http.createServer(app);
const io = new Server(server);

// ---------- Sobe ----------
const rooms = new Map();     // code -> room
const online = new Map();    // socket.id -> { clientId, nickname, room }
const startedServer = Date.now();

function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c;
  do { c = Array.from({ length: 4 }, () => A[crypto.randomInt(A.length)]).join(''); } while (rooms.has(c));
  return c;
}

function cleanNick(n) {
  n = String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);
  return n.length >= 2 ? n : null;
}

function validChar(c) { return Number.isInteger(c) && c >= 0 && c < CHARS.length; }
// vrati slobodan lik u sobi (preferirani ako je slobodan, inače nasumični)
function pickChar(room, pref, exceptSide = -1) {
  const taken = new Set(room.slots.filter((s, i) => s && i !== exceptSide).map(s => s.char));
  if (validChar(pref) && !taken.has(pref)) return pref;
  const free = CHARS.map((_, i) => i).filter(i => !taken.has(i));
  return free[crypto.randomInt(free.length)];
}

function createRoom(isPublic) {
  // mode: odabrana igra ('random' = svaki put druga); current: igra koja se trenutno igra
  const room = { code: makeCode(), public: isPublic, hostId: null, slots: [null, null, null, null], state: 'lobby', game: null, results: null,
    mode: isPublic ? 'random' : 'defense', current: null, createdAt: Date.now() };
  rooms.set(room.code, room);
  return room;
}

function roomView(room) {
  return {
    code: room.code, public: room.public, hostId: room.hostId, state: room.state, results: room.results, mode: room.mode, current: room.current,
    slots: room.slots.map(s => s && { id: s.id, nickname: s.nickname, bot: !!s.bot, level: s.level, char: s.char, online: !!s.socketId || s.bot }),
  };
}

function broadcastRoom(room) { io.to('room:' + room.code).emit('room', roomView(room)); }

function humans(room) { return room.slots.filter(s => s && !s.bot); }

function joinRoom(socket, room) {
  const me = online.get(socket.id);
  if (!me) return { error: 'Najprije upiši nadimak.' };
  if (me.room) leaveRoom(socket);
  if (room.state !== 'lobby') return { error: 'Igra u toj sobi je već u tijeku.' };
  let side = room.slots.findIndex(s => !s);
  if (side < 0) {
    // zamijeni bota ako ga ima
    side = room.slots.findIndex(s => s && s.bot);
    if (side < 0) return { error: 'Soba je puna (4/4).' };
  }
  room.slots[side] = { id: me.clientId, nickname: me.nickname, bot: false, socketId: socket.id, char: pickChar(room, me.char, side) };
  if (!room.hostId || !humans(room).some(h => h.id === room.hostId)) room.hostId = me.clientId;
  me.room = room.code;
  socket.join('room:' + room.code);
  broadcastRoom(room);
  return { ok: true, code: room.code, side };
}

function leaveRoom(socket) {
  const me = online.get(socket.id);
  if (!me || !me.room) return;
  const room = rooms.get(me.room);
  me.room = null;
  socket.leave('room:' + (room && room.code));
  if (!room) return;
  const side = room.slots.findIndex(s => s && s.socketId === socket.id);
  if (side >= 0) {
    if (room.state === 'playing') {
      // tijekom igre bot preuzima
      room.slots[side].socketId = null;
      room.slots[side].left = true;
      room.game.setBot(room.slots[side].id, true, 'medium');
    } else {
      room.slots[side] = null;
    }
  }
  const hs = humans(room).filter(h => h.socketId);
  if (hs.length === 0) { rooms.delete(room.code); return; }
  if (!hs.some(h => h.id === room.hostId)) room.hostId = hs[0].id;
  broadcastRoom(room);
}

function startGame(room) {
  const n = room.slots.filter(Boolean).length;
  if (n < 2) return 'Potrebna su barem 2 igrača (dodaj bota).';
  room.state = 'playing';
  room.results = null;
  // nasumično: druga igra nego prošli put
  let mode = room.mode;
  if (mode === 'random') { const opts = MODE_IDS.filter(m => m !== room.current); mode = opts[crypto.randomInt(opts.length)]; }
  room.current = mode;
  room.game = new MODES[mode].Game(room.slots.map(s => s && { id: s.id, nickname: s.nickname, bot: !!s.bot, level: s.level }), g => endGame(room, g));
  room.game.mode = mode;
  broadcastRoom(room);
  return null;
}

function endGame(room, g) {
  const players = g.players.filter(Boolean).map(p => ({
    id: p.id, nickname: p.nickname, bot: !!(room.slots[p.side] && room.slots[p.side].isBot),
    side: p.side, place: p.place, lives: p.lives, score: p.score, char: room.slots[p.side] ? room.slots[p.side].char : null,
  }));
  players.sort((a, b) => a.place - b.place);
  const record = {
    id: crypto.randomUUID(), room: room.code, public: room.public, mode: room.current,
    startedAt: g.startedAt, endedAt: Date.now(), duration: Math.round(g.time),
    players, winner: players[0] && players[0].nickname,
  };
  if (players.some(p => !p.bot)) db.recordGame(record);
  room.results = players;
  setTimeout(() => {
    if (!rooms.has(room.code)) return;
    room.state = 'lobby';
    room.game = null;
    // makni igrače koji su otišli
    room.slots = room.slots.map(s => (s && s.left ? null : s));
    broadcastRoom(room);
  }, 300);
}

// ---------- Socket.IO ----------
io.on('connection', socket => {
  socket.on('hello', (msg, ack) => {
    ack = typeof ack === 'function' ? ack : () => {};
    const nickname = cleanNick(msg && msg.nickname);
    const clientId = String((msg && msg.clientId) || '').slice(0, 64);
    if (!nickname) return ack({ error: 'Nadimak mora imati 2-16 znakova.' });
    if (!/^[a-zA-Z0-9-]{8,64}$/.test(clientId)) return ack({ error: 'Neispravan ID.' });
    const char = Number(msg && msg.char);
    const p = db.touchPlayer(clientId, nickname);
    if (p.banned) return ack({ error: 'Tvoj račun je blokiran.' });
    if (validChar(char)) p.lastChar = char;
    const prev = online.get(socket.id);
    online.set(socket.id, { clientId, nickname, room: prev ? prev.room : null, socket, char: validChar(char) ? char : -1 });
    ack({ ok: true });
  });

  socket.on('quickPlay', (_, ack) => {
    ack = typeof ack === 'function' ? ack : () => {};
    let room = [...rooms.values()].find(r => r.public && r.state === 'lobby' && humans(r).length < 4);
    if (!room) room = createRoom(true);
    ack(joinRoom(socket, room));
  });

  socket.on('createRoom', (_, ack) => {
    ack = typeof ack === 'function' ? ack : () => {};
    if (!online.get(socket.id)) return ack({ error: 'Najprije upiši nadimak.' });
    ack(joinRoom(socket, createRoom(false)));
  });

  socket.on('joinRoom', (msg, ack) => {
    ack = typeof ack === 'function' ? ack : () => {};
    const room = rooms.get(String((msg && msg.code) || '').toUpperCase().trim());
    if (!room) return ack({ error: 'Soba s tim kodom ne postoji.' });
    ack(joinRoom(socket, room));
  });

  socket.on('leaveRoom', () => leaveRoom(socket));

  socket.on('setChar', (msg, ack) => {
    ack = typeof ack === 'function' ? ack : () => {};
    const me = online.get(socket.id); if (!me) return ack({ error: 'Najprije upiši nadimak.' });
    let c = Number(msg && msg.char);
    const random = c === -1;
    if (!random && !validChar(c)) return ack({ error: 'Nepoznat lik.' });
    const room = me.room && rooms.get(me.room);
    if (room) {
      if (room.state !== 'lobby') return ack({ error: 'Lik se ne može mijenjati tijekom igre.' });
      const side = room.slots.findIndex(s => s && s.socketId === socket.id);
      if (side >= 0) {
        if (random) c = pickChar(room, -1, side);
        else if (room.slots.some((s, i) => s && i !== side && s.char === c)) return ack({ error: 'Taj lik je već zauzet u ovoj sobi.' });
        room.slots[side].char = c;
        broadcastRoom(room);
      }
    } else if (random) c = crypto.randomInt(CHARS.length);
    me.char = c;
    if (db.players[me.clientId]) { db.players[me.clientId].lastChar = c; db.save(); }
    ack({ ok: true, char: c });
  });

  function hostRoom() {
    const me = online.get(socket.id);
    const room = me && me.room && rooms.get(me.room);
    return room && room.hostId === me.clientId && room.state === 'lobby' ? room : null;
  }

  socket.on('addBot', msg => {
    const room = hostRoom(); if (!room) return;
    const side = room.slots.findIndex(s => !s); if (side < 0) return;
    const level = BOT_LEVELS[msg && msg.level] ? msg.level : 'medium';
    const char = pickChar(room, -1);
    room.slots[side] = { id: 'bot-' + crypto.randomUUID(), nickname: 'Bot ' + CHARS[char].name, bot: true, isBot: true, char, level };
    broadcastRoom(room);
  });

  socket.on('setMode', msg => {
    const room = hostRoom(); if (!room || !msg) return;
    if (msg.mode === 'random' || MODE_IDS.includes(msg.mode)) { room.mode = msg.mode; broadcastRoom(room); }
  });

  socket.on('setBotLevel', msg => {
    const room = hostRoom(); if (!room || !msg) return;
    const s = room.slots[Number(msg.side)];
    if (s && s.bot && BOT_LEVELS[msg.level]) { s.level = msg.level; broadcastRoom(room); }
  });

  socket.on('removeBot', msg => {
    const room = hostRoom(); if (!room) return;
    const side = Number(msg && msg.side);
    if (room.slots[side] && room.slots[side].bot) { room.slots[side] = null; broadcastRoom(room); }
  });

  socket.on('start', (_, ack) => {
    ack = typeof ack === 'function' ? ack : () => {};
    const room = hostRoom(); if (!room) return ack({ error: 'Samo domaćin može pokrenuti igru.' });
    const err = startGame(room);
    ack(err ? { error: err } : { ok: true });
  });

  socket.on('input', msg => {
    const me = online.get(socket.id);
    const room = me && me.room && rooms.get(me.room);
    if (!room || !room.game || !msg || typeof msg !== 'object') return;
    const clean = {};
    if (Number.isFinite(msg.dir)) clean.dir = msg.dir;
    if (Number.isFinite(msg.target)) clean.target = msg.target;
    // mini-igre: smjer kretanja (tipke) ili točka u areni (miš/prst) i akcija
    const pair = v => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) ? [v[0], v[1]] : null;
    if (pair(msg.move)) clean.move = pair(msg.move);
    if (pair(msg.aim)) clean.aim = pair(msg.aim);
    if (msg.action === true) clean.action = true;
    if (msg.wave === true || msg.smash === true) clean.wave = true;
    if (Number.isInteger(msg.q) && msg.q >= 0) clean.q = msg.q;
    room.game.input(me.clientId, clean);
  });

  socket.on('disconnect', () => { leaveRoom(socket); online.delete(socket.id); });
});

// ---------- Petlja igre ----------
// Fiksni korak od 1/60 s, ali broj koraka ovisi o stvarno proteklom vremenu:
// ako tajmer zakasni (spor poslužitelj), igra nadoknadi korake umjesto da uspori i trza.
const TICK = 1 / 60;
let lastLoop = performance.now(), acc = 0;
setInterval(() => {
  const now = performance.now();
  acc = Math.min(acc + (now - lastLoop) / 1000, TICK * 5);   // najviše 5 koraka odjednom
  lastLoop = now;
  let steps = 0;
  while (acc >= TICK) { acc -= TICK; steps++; }
  if (!steps) return;
  for (const room of rooms.values()) {
    if (room.state !== 'playing' || !room.game) continue;
    for (let i = 0; i < steps; i++) room.game.step(TICK);
    io.to('room:' + room.code).volatile.emit('state', room.game.snapshot());
  }
}, 1000 / 120);

// ---------- Javni API ----------
app.get('/api/leaderboard', (req, res) => {
  const top = Object.values(db.players).filter(p => !p.banned && p.gamesPlayed > 0)
    .sort((a, b) => b.points - a.points || b.wins - a.wins).slice(0, 20)
    .map(p => ({ nickname: p.nickname, points: p.points, wins: p.wins, gamesPlayed: p.gamesPlayed }));
  res.json(top);
});

app.get('/api/rooms', (req, res) => {
  res.json([...rooms.values()].filter(r => r.public).map(r => ({ code: r.code, state: r.state, players: r.slots.filter(Boolean).length })));
});

// ---------- Admin API ----------
const adminTokens = new Map(); // token -> expiry
function auth(req, res, next) {
  const t = (req.headers.authorization || '').replace('Bearer ', '');
  const exp = adminTokens.get(t);
  if (!exp || exp < Date.now()) return res.status(401).json({ error: 'Nisi prijavljen.' });
  next();
}

let failed = 0, lockUntil = 0;
app.post('/api/admin/login', (req, res) => {
  if (Date.now() < lockUntil) return res.status(429).json({ error: 'Previše pokušaja, pričekaj minutu.' });
  const pw = String((req.body && req.body.password) || '');
  const a = crypto.createHash('sha256').update(pw).digest();
  const b = crypto.createHash('sha256').update(ADMIN_PASSWORD).digest();
  if (!crypto.timingSafeEqual(a, b)) {
    if (++failed >= 5) { failed = 0; lockUntil = Date.now() + 60_000; }
    return res.status(401).json({ error: 'Pogrešna lozinka.' });
  }
  failed = 0;
  const token = crypto.randomBytes(24).toString('hex');
  adminTokens.set(token, Date.now() + 12 * 3600_000);
  res.json({ token });
});

app.get('/api/admin/stats', auth, (req, res) => {
  const players = Object.values(db.players);
  const games = db.games;
  const day = 24 * 3600_000, now = Date.now();
  const perDay = [];
  for (let i = 13; i >= 0; i--) {
    const start = new Date(now - i * day); start.setHours(0, 0, 0, 0);
    const end = start.getTime() + day;
    perDay.push({ date: start.toISOString().slice(0, 10), games: games.filter(g => g.endedAt >= start.getTime() && g.endedAt < end).length });
  }
  res.json({
    totalPlayers: players.length,
    bannedPlayers: players.filter(p => p.banned).length,
    totalGames: games.length,
    gamesToday: perDay[perDay.length - 1].games,
    activeToday: players.filter(p => now - p.lastSeen < day).length,
    online: online.size,
    activeRooms: rooms.size,
    playingRooms: [...rooms.values()].filter(r => r.state === 'playing').length,
    avgDuration: games.length ? Math.round(games.reduce((s, g) => s + g.duration, 0) / games.length) : 0,
    uptime: Math.round((now - startedServer) / 1000),
    perDay,
  });
});

app.get('/api/admin/players', auth, (req, res) => {
  const onlineIds = new Set([...online.values()].map(o => o.clientId));
  res.json(Object.values(db.players).map(p => ({ ...p, online: onlineIds.has(p.id) })).sort((a, b) => b.lastSeen - a.lastSeen));
});

app.patch('/api/admin/players/:id', auth, (req, res) => {
  const p = db.players[req.params.id];
  if (!p) return res.status(404).json({ error: 'Igrač ne postoji.' });
  const b = req.body || {};
  if (b.nickname !== undefined) { const n = cleanNick(b.nickname); if (!n) return res.status(400).json({ error: 'Neispravan nadimak.' }); p.nickname = n; }
  for (const k of ['wins', 'points', 'gamesPlayed']) if (b[k] !== undefined) {
    const v = Number(b[k]); if (!Number.isInteger(v) || v < 0) return res.status(400).json({ error: 'Neispravna vrijednost: ' + k }); p[k] = v;
  }
  if (b.banned !== undefined) {
    p.banned = !!b.banned;
    if (p.banned) for (const [sid, o] of online) if (o.clientId === p.id) { o.socket.emit('kicked', 'Blokiran si.'); o.socket.disconnect(true); }
  }
  db.save();
  res.json(p);
});

app.delete('/api/admin/players/:id', auth, (req, res) => {
  delete db.players[req.params.id];
  db.save();
  res.json({ ok: true });
});

app.get('/api/admin/games', auth, (req, res) => {
  res.json(db.games.slice(-300).reverse());
});

app.delete('/api/admin/games/:id', auth, (req, res) => {
  const i = db.games.findIndex(g => g.id === req.params.id);
  if (i >= 0) db.games.splice(i, 1);
  db.save();
  res.json({ ok: true });
});

app.get('/api/admin/rooms', auth, (req, res) => {
  res.json([...rooms.values()].map(r => ({ ...roomView(r), createdAt: r.createdAt, time: r.game ? Math.round(r.game.time) : 0 })));
});

app.post('/api/admin/rooms/:code/close', auth, (req, res) => {
  const room = rooms.get(req.params.code);
  if (!room) return res.status(404).json({ error: 'Soba ne postoji.' });
  io.to('room:' + room.code).emit('kicked', 'Administrator je zatvorio sobu.');
  for (const o of online.values()) if (o.room === room.code) { o.room = null; o.socket.leave('room:' + room.code); }
  rooms.delete(room.code);
  res.json({ ok: true });
});

app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

server.listen(PORT, () => console.log(`Arena Bum radi na http://localhost:${PORT}  (admin: /admin)`));
