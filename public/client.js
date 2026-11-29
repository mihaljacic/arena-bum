(() => {
  'use strict';
  const SIZE = 600, CORNER = 70, PADDLE_LEN = 96, PADDLE_DEPTH = 22, BALL_R = 10, PADDLE_SPEED = 560;
  const MIN_POS = CORNER + PADDLE_LEN / 2, MAX_POS = SIZE - CORNER - PADDLE_LEN / 2, START_LIVES = 10;
  const COLORS = ['#ff5a5f', '#3ec1ff', '#ffd23f', '#6ee36e'];
  const SIDE_NAMES = ['dolje', 'lijevo', 'gore', 'desno'];
  const ROT = [0, -Math.PI / 2, Math.PI, Math.PI / 2]; // rotacija da je moja strana uvijek dolje
  const SIGN = [1, 1, -1, -1];

  const $ = id => document.getElementById(id);
  const screens = ['scr-nick', 'scr-menu', 'scr-lobby', 'scr-game'];
  function show(id) { screens.forEach(s => $(s).classList.toggle('hidden', s !== id)); }
  function toast(msg, ms = 2500) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.add('hidden'), ms); }
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };

  let clientId = store.get('ab_id');
  if (!clientId) { clientId = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)); store.set('ab_id', clientId); }
  let nickname = store.get('ab_nick') || '';
  const urlRoom = new URLSearchParams(location.search).get('room');

  const socket = io({ transports: ['websocket', 'polling'] });
  let room = null, mySide = -1, ready = false;

  // ---------- Izbornik ----------
  $('nick').value = nickname;
  $('nick-form').onsubmit = e => { e.preventDefault(); hello($('nick').value.trim()); };
  $('change-nick').onclick = e => { e.preventDefault(); show('scr-nick'); $('nick').focus(); };

  function hello(n) {
    socket.emit('hello', { clientId, nickname: n }, res => {
      if (res.error) { $('nick-err').textContent = res.error; show('scr-nick'); return; }
      nickname = n; store.set('ab_nick', n); ready = true;
      $('me-name').textContent = n; $('nick-err').textContent = '';
      if (urlRoom && !room) { join(urlRoom); history.replaceState(null, '', location.pathname); }
      else if (room) { /* ponovno spajanje */ }
      else { show('scr-menu'); loadBoard(); }
    });
  }

  socket.on('connect', () => { if (nickname) hello(nickname); else show('scr-nick'); if (room) { room = null; show('scr-menu'); } });
  socket.on('disconnect', () => { toast('Veza prekinuta, ponovno spajanje…'); });
  socket.on('kicked', msg => { room = null; show('scr-menu'); toast(msg, 4000); loadBoard(); });

  function onJoin(res, errEl) {
    if (res.error) { $(errEl).textContent = res.error; return; }
    $(errEl).textContent = '';
  }
  $('btn-quick').onclick = () => socket.emit('quickPlay', null, r => onJoin(r, 'menu-err'));
  $('btn-create').onclick = () => socket.emit('createRoom', null, r => onJoin(r, 'menu-err'));
  $('join-form').onsubmit = e => { e.preventDefault(); join($('join-code').value); };
  function join(code) { socket.emit('joinRoom', { code }, r => { onJoin(r, 'menu-err'); if (r.error) show('scr-menu'); }); }

  async function loadBoard() {
    try {
      const list = await (await fetch('/api/leaderboard')).json();
      const ol = $('leaderboard'); ol.innerHTML = '';
      if (!list.length) { ol.innerHTML = '<li class="muted">Još nema rezultata. Budi prvi!</li>'; return; }
      for (const p of list) {
        const li = document.createElement('li');
        li.textContent = p.nickname;
        const s = document.createElement('span'); s.textContent = `${p.points} bod. · ${p.wins} pob.`;
        li.appendChild(s); ol.appendChild(li);
      }
    } catch {}
  }

  // ---------- Soba ----------
  $('btn-leave').onclick = () => { socket.emit('leaveRoom'); room = null; show('scr-menu'); loadBoard(); };
  $('btn-addbot').onclick = () => socket.emit('addBot');
  $('btn-start').onclick = () => socket.emit('start', null, r => { $('lobby-err').textContent = r.error || ''; });
  $('btn-copy').onclick = async () => {
    const url = location.origin + location.pathname + '?room=' + room.code;
    try { await navigator.clipboard.writeText(url); toast('Poveznica kopirana. Pošalji je prijateljima!'); }
    catch { prompt('Kopiraj poveznicu:', url); }
  };

  let endTimer = null;
  socket.on('room', r => {
    const prev = room;
    room = r;
    mySide = r.slots.findIndex(s => s && s.id === clientId);
    if (r.state === 'playing') {
      if (!prev || prev.state !== 'playing') startGameView();
      return;
    }
    if (prev && prev.state === 'playing' && !$('scr-game').classList.contains('hidden')) {
      clearTimeout(endTimer);
      endTimer = setTimeout(() => { if (room && room.state === 'lobby') renderLobby(); }, 3000);
      return;
    }
    renderLobby();
  });

  function renderLobby() {
    stopGameView();
    show('scr-lobby');
    const r = room, isHost = r.hostId === clientId;
    $('lobby-code').textContent = r.code;
    $('lobby-type').textContent = r.public ? 'Javna soba' : 'Privatna soba';
    const ul = $('slots'); ul.innerHTML = '';
    r.slots.forEach((s, i) => {
      const li = document.createElement('li');
      const dot = document.createElement('span'); dot.className = 'dot'; dot.style.background = COLORS[i];
      const name = document.createElement('span'); name.className = 'name';
      const tag = document.createElement('span'); tag.className = 'tag'; tag.textContent = SIDE_NAMES[i];
      if (s) {
        name.textContent = s.nickname + (s.id === clientId ? ' (ti)' : '') + (s.id === r.hostId ? ' 👑' : '');
        if (s.bot) tag.textContent = 'bot · ' + SIDE_NAMES[i];
      } else { name.innerHTML = '<span class="empty">prazno mjesto</span>'; }
      li.append(dot, name, tag);
      if (s && s.bot && isHost) {
        const b = document.createElement('button'); b.textContent = '✕'; b.title = 'Makni bota';
        b.onclick = () => socket.emit('removeBot', { side: i }); li.appendChild(b);
      }
      ul.appendChild(li);
    });
    const n = r.slots.filter(Boolean).length;
    $('btn-addbot').style.display = isHost ? '' : 'none';
    $('btn-start').style.display = isHost ? '' : 'none';
    $('btn-addbot').disabled = n >= 4;
    $('btn-start').disabled = n < 2;
    $('lobby-hint').textContent = isHost
      ? (n < 2 ? 'Pričekaj prijatelje ili dodaj bota.' : 'Spremno! Pokreni igru kad želiš.')
      : 'Čekamo da domaćin pokrene igru…';
    const res = $('results');
    if (r.results) {
      res.classList.remove('hidden');
      res.innerHTML = '<h4>🏆 Rezultati zadnje igre</h4>';
      const ol = document.createElement('ol');
      for (const p of r.results) { const li = document.createElement('li'); li.textContent = p.nickname + (p.bot ? ' (bot)' : ''); ol.appendChild(li); }
      res.appendChild(ol);
    } else res.classList.add('hidden');
  }

  // ---------- Zvuk ----------
  let actx = null;
  function beep(freq, dur = 0.06, type = 'square', vol = 0.06) {
    try {
      actx ||= new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type; o.frequency.value = freq; g.gain.value = vol;
      g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
      o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
    } catch {}
  }

  // ---------- Igra ----------
  const cv = $('cv'), ctx = cv.getContext('2d');
  let snaps = [], running = false, localPos = SIZE / 2, keys = { l: 0, r: 0 }, sentDir = 0, target = null, lastTargetSent = 0;
  let particles = [], shake = 0, last = performance.now(), view = { scale: 1, ox: 0, oy: 0 };

  function startGameView() {
    clearTimeout(endTimer);
    snaps = []; particles = []; localPos = SIZE / 2; target = null; sentDir = 0;
    show('scr-game'); resize();
    if (!running) { running = true; requestAnimationFrame(frame); }
  }
  function stopGameView() { running = false; $('overlay').classList.add('hidden'); }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth, h = window.innerHeight;
    const s = Math.min(w, h) - 8;
    cv.style.width = s + 'px'; cv.style.height = s + 'px';
    cv.width = s * dpr; cv.height = s * dpr;
    view.scale = (s * dpr) / SIZE; view.dpr = dpr; view.css = s;
  }
  window.addEventListener('resize', resize);

  socket.on('state', s => {
    snaps.push({ at: performance.now(), s });
    if (snaps.length > 30) snaps.shift();
    for (const e of s.e) handleEvent(e);
  });

  function sidePoint(side, along, depth) {
    return [[along, SIZE - depth], [depth, along], [along, depth], [SIZE - depth, along]][side];
  }

  function handleEvent(e) {
    if (e.t === 'hit') beep(520 + Math.random() * 80);
    if (e.t === 'wall') beep(260, 0.04, 'triangle', 0.04);
    if (e.t === 'smash') { beep(880, 0.12, 'sawtooth', 0.07); }
    if (e.t === 'goal') {
      beep(140, 0.25, 'sawtooth', 0.08);
      const [x, y] = sidePoint(e.side, SIZE / 2, 10);
      burst(x, y, COLORS[e.side], 26);
      if (e.side === mySide) { shake = 12; navigator.vibrate && navigator.vibrate(80); }
    }
    if (e.t === 'out') { beep(90, 0.5, 'square', 0.08); if (e.side === mySide) toast('Ispao si! Gledaj do kraja…'); }
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 240;
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6 + Math.random() * 0.4, color });
    }
  }

  // Interpolirano stanje
  function getState(now) {
    if (!snaps.length) return null;
    const rt = now - 80;
    let a = snaps[0], b = snaps[snaps.length - 1];
    for (let i = snaps.length - 1; i > 0; i--) { if (snaps[i - 1].at <= rt) { a = snaps[i - 1]; b = snaps[i]; break; } }
    const span = b.at - a.at;
    const k = span > 0 ? Math.max(0, Math.min(1, (rt - a.at) / span)) : 1;
    const amap = new Map(a.s.b.map(x => [x[0], x]));
    const balls = b.s.b.map(x => { const p = amap.get(x[0]); return p ? [p[1] + (x[1] - p[1]) * k, p[2] + (x[2] - p[2]) * k, x[3], x[4]] : [x[1], x[2], x[3], x[4]]; });
    const players = b.s.p.map((p, i) => p && { pos: a.s.p[i] ? a.s.p[i][0] + (p[0] - a.s.p[i][0]) * k : p[0], lives: p[1], alive: !!p[2], cool: p[3] });
    const latest = snaps[snaps.length - 1].s;
    return { balls, players, cd: latest.cd, over: latest.over, t: latest.t, serverMe: mySide >= 0 && latest.p[mySide] ? latest.p[mySide][0] : null };
  }

  // ---------- Kontrole ----------
  function sendDir() {
    const d = (keys.r - keys.l) * (mySide >= 0 ? SIGN[mySide] : 1);
    if (d !== sentDir) { sentDir = d; target = null; socket.emit('input', { dir: d }); }
  }
  window.addEventListener('keydown', e => {
    if ($('scr-game').classList.contains('hidden')) return;
    if (['ArrowLeft', 'KeyA'].includes(e.code)) { keys.l = 1; sendDir(); e.preventDefault(); }
    if (['ArrowRight', 'KeyD'].includes(e.code)) { keys.r = 1; sendDir(); e.preventDefault(); }
    if (e.code === 'Space') { smash(); e.preventDefault(); }
  });
  window.addEventListener('keyup', e => {
    if (['ArrowLeft', 'KeyA'].includes(e.code)) { keys.l = 0; sendDir(); }
    if (['ArrowRight', 'KeyD'].includes(e.code)) { keys.r = 0; sendDir(); }
  });
  function smash() { socket.emit('input', { smash: true }); }
  $('btn-smash').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); smash(); });
  $('btn-quit').onclick = () => { if (confirm('Izaći iz igre? Bot će igrati umjesto tebe.')) { socket.emit('leaveRoom'); room = null; stopGameView(); show('scr-menu'); loadBoard(); } };

  function pointerToAlong(e) {
    if (mySide < 0) return null;
    const r = cv.getBoundingClientRect();
    const sx = (e.clientX - r.left) / r.width * SIZE; // položaj u rotiranom pogledu
    // u pogledu je moja strana dolje: lijevo-desno na ekranu = duž moje strane
    const along = SIGN[mySide] === 1 ? sx : SIZE - sx;
    return Math.max(MIN_POS, Math.min(MAX_POS, along));
  }
  let dragging = false;
  cv.addEventListener('pointerdown', e => { dragging = true; cv.setPointerCapture(e.pointerId); moveTo(e); });
  cv.addEventListener('pointermove', e => { if (dragging || e.pointerType === 'mouse') moveTo(e); });
  cv.addEventListener('pointerup', () => { dragging = false; });
  function moveTo(e) {
    const a = pointerToAlong(e); if (a == null) return;
    target = a; sentDir = 0;
    const now = performance.now();
    if (now - lastTargetSent > 30) { lastTargetSent = now; socket.emit('input', { target: a }); }
  }

  // ---------- Crtanje ----------
  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const st = getState(now);
    draw(st, dt);
    requestAnimationFrame(frame);
  }

  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }

  function draw(st, dt) {
    const S = view.scale;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (!st) return;

    // predviđanje vlastitog reketa
    const me = mySide >= 0 ? st.players[mySide] : null;
    if (me && me.alive && st.cd === 0) {
      if (target != null) { const d = target - localPos; localPos += Math.sign(d) * Math.min(Math.abs(d), PADDLE_SPEED * dt); }
      else localPos += sentDir * PADDLE_SPEED * dt;
      localPos = Math.max(MIN_POS, Math.min(MAX_POS, localPos));
      if (st.serverMe != null) {
        const diff = st.serverMe - localPos;
        if (Math.abs(diff) > 80) localPos = st.serverMe;
        else if (target == null && sentDir === 0) localPos += diff * 0.1;
      }
    } else if (st.serverMe != null) localPos = st.serverMe;

    let sx = 0, sy = 0;
    if (shake > 0) { sx = (Math.random() - 0.5) * shake; sy = (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt * 40); }
    const rot = mySide >= 0 ? ROT[mySide] : 0;
    const m = new DOMMatrix().translate(cv.width / 2 + sx * S, cv.height / 2 + sy * S).rotate(rot * 180 / Math.PI).scale(S).translate(-SIZE / 2, -SIZE / 2);
    ctx.setTransform(m);

    // pod
    const g = ctx.createRadialGradient(300, 300, 50, 300, 300, 420);
    g.addColorStop(0, '#3a2d7a'); g.addColorStop(1, '#1b1540');
    ctx.fillStyle = g; ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.strokeStyle = '#ffffff10'; ctx.lineWidth = 1;
    for (let i = 50; i < SIZE; i += 50) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, SIZE); ctx.moveTo(0, i); ctx.lineTo(SIZE, i); ctx.stroke(); }
    ctx.strokeStyle = '#ffffff22'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(300, 300, 60, 0, Math.PI * 2); ctx.stroke();

    // strane: gol ili zid
    for (let s = 0; s < 4; s++) {
      const p = st.players[s];
      const open = p && p.alive;
      ctx.fillStyle = open ? COLORS[s] + '55' : '#6b5fa8';
      const t = open ? 8 : 14;
      if (s === 0) ctx.fillRect(CORNER, SIZE - t, SIZE - 2 * CORNER, t);
      if (s === 2) ctx.fillRect(CORNER, 0, SIZE - 2 * CORNER, t);
      if (s === 1) ctx.fillRect(0, CORNER, t, SIZE - 2 * CORNER);
      if (s === 3) ctx.fillRect(SIZE - t, CORNER, t, SIZE - 2 * CORNER);
    }
    // kutovi
    ctx.fillStyle = '#4b3f8f';
    for (const [x, y] of [[0, 0], [SIZE - CORNER, 0], [0, SIZE - CORNER], [SIZE - CORNER, SIZE - CORNER]]) {
      roundRect(x, y, CORNER, CORNER, 10); ctx.fill();
      ctx.fillStyle = '#ffffff14'; roundRect(x + 8, y + 8, CORNER - 16, CORNER - 16, 8); ctx.fill(); ctx.fillStyle = '#4b3f8f';
    }

    // reketi
    for (let s = 0; s < 4; s++) {
      const p = st.players[s]; if (!p || !p.alive) continue;
      const pos = s === mySide ? localPos : p.pos;
      const th = 14;
      const [cx, cy] = sidePoint(s, pos, PADDLE_DEPTH);
      const w = s % 2 === 0 ? PADDLE_LEN : th, h = s % 2 === 0 ? th : PADDLE_LEN;
      ctx.shadowColor = COLORS[s]; ctx.shadowBlur = s === mySide ? 18 : 8;
      ctx.fillStyle = COLORS[s];
      roundRect(cx - w / 2, cy - h / 2, w, h, 7); ctx.fill();
      ctx.shadowBlur = 0;
      if (p.cool === 0) { ctx.fillStyle = '#ffffffaa'; roundRect(cx - w / 2 + 4, cy - h / 2 + 4, w - 8, h - 8, 4); ctx.fill(); }
    }

    // loptice
    for (const [x, y, hot, wait] of st.balls) {
      if (wait) { ctx.globalAlpha = 0.4 + 0.3 * Math.sin(performance.now() / 80); }
      ctx.shadowColor = hot ? '#ff7b00' : '#fff'; ctx.shadowBlur = hot ? 22 : 10;
      ctx.fillStyle = hot ? '#ffb347' : '#ffffff';
      ctx.beginPath(); ctx.arc(x, y, BALL_R, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      if (hot && Math.random() < 0.5) particles.push({ x, y, vx: (Math.random() - .5) * 40, vy: (Math.random() - .5) * 40, life: 0.3, color: '#ff9a3c' });
    }

    // čestice
    for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; p.life -= dt; }
    particles = particles.filter(p => p.life > 0);
    for (const p of particles) { ctx.globalAlpha = Math.min(1, p.life * 2); ctx.fillStyle = p.color; ctx.fillRect(p.x - 3, p.y - 3, 6, 6); }
    ctx.globalAlpha = 1;

    // oznake (nerotirani tekst)
    const fs = Math.max(11, 14 * S);
    for (let s = 0; s < 4; s++) {
      const p = st.players[s], slot = room && room.slots[s];
      if (!p || !slot) continue;
      const [lx, ly] = sidePoint(s, SIZE / 2, 62);
      const pt = m.transformPoint(new DOMPoint(lx, ly));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `700 ${fs}px system-ui, sans-serif`;
      ctx.fillStyle = p.alive ? COLORS[s] : '#8c82c0';
      ctx.fillText((s === mySide ? '★ ' : '') + slot.nickname, pt.x, pt.y - fs * 0.7);
      ctx.font = `900 ${fs * 1.5}px system-ui, sans-serif`;
      ctx.fillStyle = p.alive ? '#fff' : '#8c82c0';
      ctx.fillText(p.alive ? String(p.lives) : 'ISPAO', pt.x, pt.y + fs * 0.7);
      ctx.setTransform(m);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // overlay
    const ov = $('overlay');
    if (st.cd > 0) { ov.classList.remove('hidden'); ov.innerHTML = `${st.cd}<small>${mySide >= 0 ? 'Tvoja strana je dolje' : 'Gledaš igru'}</small>`; }
    else if (st.over) {
      ov.classList.remove('hidden');
      const winSide = st.players.findIndex(p => p && p.alive);
      const name = winSide >= 0 && room && room.slots[winSide] ? room.slots[winSide].nickname : '?';
      if (winSide === mySide) { ov.innerHTML = '🏆 POBJEDA!<small>Bravo, ' + escapeHtml(name) + '!</small>'; }
      else ov.innerHTML = 'KRAJ<small>Pobjednik: ' + escapeHtml(name) + '</small>';
    } else ov.classList.add('hidden');

    $('btn-smash').classList.toggle('cool', !!(me && me.cool > 0));
    $('btn-smash').style.display = me && me.alive ? '' : 'none';
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  if (!nickname) show('scr-nick');
})();
