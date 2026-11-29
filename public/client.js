import * as THREE from 'three';
import { buildCharacter, animateCharacter, renderThumbnails } from './chars3d.js';

const SIZE = 600, CORNER = 70, PADDLE_LEN = 96, PADDLE_DEPTH = 22, BALL_R = 10, PADDLE_SPEED = 760;
// Power-upovi: ikona, boja i naziv (moraju odgovarati game.js na poslužitelju)
const PU = {
  big:    { icon: '📏', color: '#3ec1ff', name: 'Veliki reket' },
  shrink: { icon: '🔻', color: '#ff7aa8', name: 'Mali protivnici' },
  shield: { icon: '🛡️', color: '#6ee36e', name: 'Štit' },
  heart:  { icon: '❤️', color: '#ff5a5f', name: '+5 života' },
  multi:  { icon: '✨', color: '#ffd23f', name: 'Dodatne loptice' },
  freeze: { icon: '❄️', color: '#a8e8ff', name: 'Zamrzavanje' },
  speed:  { icon: '⚡', color: '#ffb347', name: 'Brzi reket' },
};
const FX = { big: 1, small: 2, shield: 4, frozen: 8, fast: 16 };
const FX_ICONS = [[FX.big, '📏'], [FX.small, '🔻'], [FX.shield, '🛡️'], [FX.frozen, '❄️'], [FX.fast, '⚡']];
const SHIELD_THICK = 8, PU_R = 18;
const PADDLE_THICK = 14, PADDLE_SAG = 12, PADDLE_BASE = PADDLE_DEPTH - PADDLE_SAG / 2;   // isto kao game.js
const MAX_PARTICLES = 450;
const KEY_SPEED = 1350, AIM_SPEED = 2600;   // brzina igračevog reketa: tipkovnica / miš i prst (isto kao game.js)
let myLen = PADDLE_LEN, mySpeed = PADDLE_SPEED;
const clampPos = (v, len) => Math.max(CORNER + len / 2, Math.min(SIZE - CORNER - len / 2, v));
const COLORS = ['#ff5a5f', '#3ec1ff', '#ffd23f', '#6ee36e'];
const SIDE_NAMES = ['dolje', 'lijevo', 'gore', 'desno'];
const SIGN = [1, 1, -1, -1];                                  // smjer "desno na ekranu" za svaku stranu
const CAM_ANGLE = [0, -Math.PI / 2, Math.PI, Math.PI / 2];    // kamera iza moje strane
const U = 50;                                                 // 50 jedinica igre = 1 jedinica 3D
const W = v => (v - SIZE / 2) / U;
const LEVELS = ['easy', 'medium', 'hard'];
const LEVEL_NAMES = { easy: 'Lagan', medium: 'Srednji', hard: 'Težak' };

const $ = id => document.getElementById(id);
const screens = ['scr-nick', 'scr-menu', 'scr-lobby', 'scr-game'];
function show(id) { screens.forEach(s => $(s).classList.toggle('hidden', s !== id)); }
function toast(msg, ms = 2500) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.add('hidden'), ms); }
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };

// ---------- Likovi ----------
const CHARS = await (await fetch('/characters.json')).json();
let thumbs;
try { thumbs = renderThumbnails(CHARS); }
catch { thumbs = CHARS.map(c => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="${c.color}"/></svg>`)}`); }
let myChar = Number(store.get('ab_char'));
if (!(myChar >= 0 && myChar < CHARS.length)) { myChar = Math.floor(Math.random() * CHARS.length); store.set('ab_char', myChar); }
const charLabel = i => `${CHARS[i].title} ${CHARS[i].name}`;

function updateMyChar() {
  $('mychar-img').src = thumbs[myChar];
  $('mychar-name').textContent = charLabel(myChar);
}

function openPicker() {
  const grid = $('char-grid'); grid.innerHTML = ''; $('pick-err').textContent = '';
  const taken = new Set(room ? room.slots.filter(s => s && s.id !== clientId).map(s => s.char) : []);
  CHARS.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'char' + (i === myChar ? ' sel' : '') + (taken.has(i) ? ' taken' : '');
    b.innerHTML = `<img alt=""><b></b><small></small>`;
    b.querySelector('img').src = thumbs[i];
    b.querySelector('b').textContent = c.name;
    b.querySelector('small').textContent = taken.has(i) ? 'zauzet' : c.title;
    b.onclick = () => { if (!taken.has(i)) chooseChar(i); };
    grid.appendChild(b);
  });
  $('picker').classList.remove('hidden');
}
function chooseChar(i) {
  socket.emit('setChar', { char: i }, r => {
    if (r.error) { $('pick-err').textContent = r.error; return; }
    myChar = r.char; store.set('ab_char', myChar); updateMyChar();
    $('picker').classList.add('hidden');
  });
}
$('btn-pick').onclick = openPicker;
$('btn-pick2').onclick = openPicker;
$('pick-close').onclick = () => $('picker').classList.add('hidden');
$('pick-random').onclick = () => chooseChar(-1);
$('picker').onclick = e => { if (e.target.id === 'picker') $('picker').classList.add('hidden'); };
updateMyChar();

// ---------- Mreža i izbornik ----------
let clientId = store.get('ab_id');
if (!clientId) { clientId = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)); store.set('ab_id', clientId); }
let nickname = store.get('ab_nick') || '';
const urlRoom = new URLSearchParams(location.search).get('room');

const socket = io({ transports: ['websocket', 'polling'] });
let room = null, mySide = -1;

$('nick').value = nickname;
$('nick-form').onsubmit = e => { e.preventDefault(); hello($('nick').value.trim()); };
$('change-nick').onclick = e => { e.preventDefault(); show('scr-nick'); $('nick').focus(); };

function hello(n) {
  socket.emit('hello', { clientId, nickname: n, char: myChar }, res => {
    if (res.error) { $('nick-err').textContent = res.error; show('scr-nick'); return; }
    nickname = n; store.set('ab_nick', n);
    $('me-name').textContent = n; $('nick-err').textContent = '';
    if (urlRoom && !room) { join(urlRoom); history.replaceState(null, '', location.pathname); }
    else if (!room) { show('scr-menu'); loadBoard(); }
  });
}

socket.on('connect', () => { if (room) { room = null; stopGameView(); } if (nickname) hello(nickname); else show('scr-nick'); });
socket.on('disconnect', () => toast('Veza prekinuta, ponovno spajanje…'));
socket.on('kicked', msg => { room = null; stopGameView(); show('scr-menu'); toast(msg, 4000); loadBoard(); });

function onJoin(res) { $('menu-err').textContent = res.error || ''; }
$('btn-quick').onclick = () => socket.emit('quickPlay', null, onJoin);
$('btn-create').onclick = () => socket.emit('createRoom', null, onJoin);
$('join-form').onsubmit = e => { e.preventDefault(); join($('join-code').value); };
function join(code) { socket.emit('joinRoom', { code }, r => { onJoin(r); if (r.error) show('scr-menu'); }); }

async function loadBoard() {
  try {
    const list = await (await fetch('/api/leaderboard')).json();
    const ol = $('leaderboard'); ol.innerHTML = '';
    if (!list.length) { ol.innerHTML = '<li class="muted">Još nema rezultata. Budi prvi!</li>'; return; }
    for (const p of list) {
      const li = document.createElement('li'); li.textContent = p.nickname;
      const s = document.createElement('span'); s.textContent = `${p.points} bod. · ${p.wins} pob.`;
      li.appendChild(s); ol.appendChild(li);
    }
  } catch {}
}

// ---------- Soba ----------
$('btn-leave').onclick = () => { socket.emit('leaveRoom'); room = null; show('scr-menu'); loadBoard(); };
let botLevel = LEVELS.includes(store.get('ab_botlevel')) ? store.get('ab_botlevel') : 'medium';
function updateLevelButtons() { document.querySelectorAll('#bot-levels [data-lv]').forEach(b => b.classList.toggle('on', b.dataset.lv === botLevel)); }
document.querySelectorAll('#bot-levels [data-lv]').forEach(b => b.onclick = () => { botLevel = b.dataset.lv; store.set('ab_botlevel', botLevel); updateLevelButtons(); });
updateLevelButtons();
$('btn-addbot').onclick = () => socket.emit('addBot', { level: botLevel });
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
  if (mySide >= 0 && r.slots[mySide].char !== myChar) { myChar = r.slots[mySide].char; store.set('ab_char', myChar); updateMyChar(); }
  if (r.state === 'playing') { if (!prev || prev.state !== 'playing') startGameView(); return; }
  if (prev && prev.state === 'playing' && running) {
    clearTimeout(endTimer);
    endTimer = setTimeout(() => { if (room && room.state === 'lobby') renderLobby(); }, 3500);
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
    li.append(dot);
    if (s) {
      const img = document.createElement('img'); img.src = thumbs[s.char] || ''; img.title = charLabel(s.char); li.append(img);
      name.textContent = s.nickname + (s.id === clientId ? ' (ti)' : '') + (s.id === r.hostId ? ' 👑' : '');
      tag.textContent = CHARS[s.char].name;
    } else name.innerHTML = '<span class="empty">prazno mjesto</span>';
    li.append(name, tag);
    if (s && s.bot) {
      // oznaka težine; domaćin je mijenja klikom
      const lv = document.createElement(isHost ? 'button' : 'span');
      lv.className = 'lvl lvl-' + (s.level || 'medium');
      lv.textContent = LEVEL_NAMES[s.level || 'medium'];
      if (isHost) {
        lv.title = 'Klikni za promjenu težine';
        lv.onclick = () => socket.emit('setBotLevel', { side: i, level: LEVELS[(LEVELS.indexOf(s.level || 'medium') + 1) % 3] });
      }
      li.appendChild(lv);
    }
    if (s && s.bot && isHost) {
      const b = document.createElement('button'); b.className = 'x'; b.textContent = '✕'; b.title = 'Makni bota';
      b.onclick = () => socket.emit('removeBot', { side: i }); li.appendChild(b);
    }
    ul.appendChild(li);
  });
  const n = r.slots.filter(Boolean).length;
  $('btn-addbot').style.display = isHost ? '' : 'none';
  $('bot-levels').style.display = isHost && n < 4 ? '' : 'none';
  $('btn-start').style.display = isHost ? '' : 'none';
  $('btn-addbot').disabled = n >= 4;
  $('btn-start').disabled = n < 2;
  $('lobby-hint').textContent = isHost ? (n < 2 ? 'Pričekaj prijatelje ili dodaj bota.' : 'Spremno! Pokreni igru kad želiš.') : 'Čekamo da domaćin pokrene igru…';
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

// ---------- 3D scena ----------
let renderer, scene, camera, camBase = new THREE.Vector3(), camTarget = new THREE.Vector3();
const sideObj = [];   // po strani: { paddle, goal, wall, char, label }
const balls = [], particles = [];
let ballGeo, partGeo, paddleGeo;

function initScene() {
  if (renderer) return true;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch { toast('Tvoj preglednik ne podržava 3D (WebGL).', 5000); return false; }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  $('stage').appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color('#14102a');
  scene.fog = new THREE.Fog('#14102a', 28, 60);
  camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);

  scene.add(new THREE.HemisphereLight('#c9c2ff', '#2a2152', 1.3));
  const sun = new THREE.DirectionalLight('#ffffff', 2.2);
  sun.position.set(5, 14, 7); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
  sun.shadow.bias = -0.0008;
  scene.add(sun);

  // postolje i pod
  const base = new THREE.Mesh(new THREE.BoxGeometry(17, 1, 17), new THREE.MeshStandardMaterial({ color: '#2a2152', roughness: 0.9 }));
  base.position.y = -0.51; base.receiveShadow = true; scene.add(base);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshStandardMaterial({ color: '#3a2d7a', roughness: 0.8 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const grid = new THREE.GridHelper(12, 12, '#6a5bbd', '#6a5bbd'); grid.material.transparent = true; grid.material.opacity = 0.25; grid.position.y = 0.005; scene.add(grid);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.25, 48), new THREE.MeshBasicMaterial({ color: '#8a7be0', transparent: true, opacity: 0.5 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; scene.add(ring);

  // kutni blokovi
  const cornerMat = new THREE.MeshStandardMaterial({ color: '#5b4cab', roughness: 0.6 });
  const cs = CORNER / U;
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(cs, 0.9, cs), cornerMat);
    c.position.set(x * (6 - cs / 2), 0.45, z * (6 - cs / 2)); c.castShadow = c.receiveShadow = true; scene.add(c);
    const top = new THREE.Mesh(new THREE.BoxGeometry(cs * 0.7, 0.08, cs * 0.7), new THREE.MeshStandardMaterial({ color: '#7d6dd6' }));
    top.position.set(c.position.x, 0.94, c.position.z); scene.add(top);
  }

  // strane
  const goalLen = (SIZE - 2 * CORNER) / U;
  for (let s = 0; s < 4; s++) {
    const horiz = s % 2 === 0;
    const goal = new THREE.Mesh(new THREE.PlaneGeometry(horiz ? goalLen : 0.35, horiz ? 0.35 : goalLen),
      new THREE.MeshBasicMaterial({ color: COLORS[s], transparent: true, opacity: 0.55 }));
    goal.rotation.x = -Math.PI / 2;
    const gp = sidePoint3(s, SIZE / 2, 0.175 * U); goal.position.set(gp.x, 0.02, gp.z); scene.add(goal);

    const wall = new THREE.Mesh(new THREE.BoxGeometry(horiz ? goalLen : 0.3, 0.6, horiz ? 0.3 : goalLen), new THREE.MeshStandardMaterial({ color: '#6b5fa8', roughness: 0.7 }));
    const wp = sidePoint3(s, SIZE / 2, 0.15 * U); wall.position.set(wp.x, 0.3, wp.z); wall.castShadow = wall.receiveShadow = true; scene.add(wall);

    const paddle = new THREE.Mesh(paddleGeo || (paddleGeo = paddleGeometry()),
      new THREE.MeshStandardMaterial({ color: COLORS[s], emissive: COLORS[s], emissiveIntensity: 0.35, roughness: 0.3 }));
    paddle.rotation.y = CAM_ANGLE[s];   // lokalni -z (prema areni) okrenut prema sredini
    paddle.castShadow = true; scene.add(paddle);

    const label = document.createElement('div'); label.className = 'lbl'; label.innerHTML = '<div class="n"></div><div class="l"></div><div class="f"></div>';
    label.querySelector('.n').style.color = COLORS[s];
    $('labels').appendChild(label);
    // štit (power-up): prozirni zid preko gola
    const shield = new THREE.Mesh(new THREE.BoxGeometry(horiz ? goalLen : SHIELD_THICK / U, 0.5, horiz ? SHIELD_THICK / U : goalLen),
      new THREE.MeshStandardMaterial({ color: '#6ee36e', emissive: '#6ee36e', emissiveIntensity: 0.8, transparent: true, opacity: 0.4 }));
    const shp = sidePoint3(s, SIZE / 2, SHIELD_THICK / 2); shield.position.set(shp.x, 0.25, shp.z); shield.visible = false; scene.add(shield);
    sideObj[s] = { goal, wall, paddle, shield, label, char: null, charIdx: -1, lastPos: SIZE / 2, vel: 0 };
  }

  ballGeo = new THREE.SphereGeometry(BALL_R / U, 20, 14);
  partGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
  window.addEventListener('resize', resize);
  return true;
}

// Zakrivljeni reket: luk (tetiva PADDLE_LEN, izbočenje PADDLE_SAG) debljine PADDLE_THICK sa zaobljenim krajevima.
// Oblik se crta u ravnini (x = duž strane, y = prema areni), izvuče u visinu i okrene tako da y gleda u arenu.
function paddleGeometry() {
  const half = PADDLE_LEN / 2, Rc = (half * half + PADDLE_SAG * PADDLE_SAG) / (2 * PADDLE_SAG);
  const a = Math.asin(half / Rc), cy = PADDLE_SAG - Rc, t = PADDLE_THICK / 2;
  const k = 1 / U, top = Math.PI / 2;
  const sh = new THREE.Shape();
  sh.absarc(0, cy * k, (Rc + t) * k, top + a, top - a, true);                       // prednja strana (prema areni)
  sh.absarc(half * k, 0, t * k, top - a, top - a - Math.PI, true);                   // desni zaobljeni kraj
  sh.absarc(0, cy * k, (Rc - t) * k, top - a, top + a, false);                      // stražnja strana
  sh.absarc(-half * k, 0, t * k, top + a + Math.PI, top + a, true);                  // lijevi zaobljeni kraj
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 3, curveSegments: 24 });
  g.rotateX(-Math.PI / 2);          // izvlačenje ide u visinu, oblik "prema areni" postaje -z
  return g;
}

// točka uz stranu: along = položaj duž strane, depth = udaljenost od ruba prema unutra (jedinice igre)
function sidePoint3(side, along, depth) {
  const p = [[along, SIZE - depth], [depth, along], [along, depth], [SIZE - depth, along]][side];
  return { x: W(p[0]), z: W(p[1]) };
}

function resize() {
  if (!renderer) return;
  const w = window.innerWidth, h = window.innerHeight, a = w / h;
  renderer.setSize(w, h);
  camera.aspect = a;
  camera.fov = a < 1 ? 55 : 45;
  camera.updateProjectionMatrix();
  // udaljenost da arena stane u širinu ekrana
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * a;
  const portrait = a < 1;
  const elev = portrait ? 1.15 : 0.95;              // portret: više odozgo
  const dist = Math.max(portrait ? 16 : 15.5, 8.6 / tanH * (portrait ? 1.08 : 0.9));
  const ang = CAM_ANGLE[mySide >= 0 ? mySide : 0];
  const shift = portrait ? 1.3 : 1.7;               // pomak pogleda prema mojoj strani
  camTarget.set(Math.sin(ang) * shift, 0, Math.cos(ang) * shift);
  camBase.set(camTarget.x + Math.sin(ang) * Math.cos(elev) * dist, Math.sin(elev) * dist, camTarget.z + Math.cos(ang) * Math.cos(elev) * dist);
}

function setupSides() {
  for (let s = 0; s < 4; s++) {
    const o = sideObj[s], slot = room.slots[s];
    if (o.char && (!slot || o.charIdx !== slot.char)) { scene.remove(o.char); o.char = null; }
    if (slot && !o.char) {
      o.char = buildCharacter(CHARS[slot.char]); o.charIdx = slot.char;
      o.char.rotation.y = CAM_ANGLE[s] + Math.PI;
      scene.add(o.char);
    }
    if (o.char) { o.char.userData.out = false; o.char.userData.body.rotation.set(0, 0, 0); o.char.userData.body.position.set(0, 0, 0); o.char.visible = true; }
    o.label.style.display = slot ? '' : 'none';
    o.label.classList.toggle('me', s === mySide);
    if (slot) o.label.querySelector('.n').textContent = slot.nickname;
  }
}

function getBall(i) {
  while (balls.length <= i) {
    const m = new THREE.Mesh(ballGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.25, roughness: 0.2, transparent: true }));
    m.castShadow = true; scene.add(m); balls.push(m);
  }
  return balls[i];
}

function burst(pos, color, n, up = 3) {
  n = Math.min(n, MAX_PARTICLES - particles.length);   // puno loptica = puno čestica, čuvamo brzinu
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(partGeo, new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.position.copy(pos);
    const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 4;
    m.userData = { v: new THREE.Vector3(Math.cos(a) * v, Math.random() * up + 1, Math.sin(a) * v), life: 0.7 + Math.random() * 0.4 };
    scene.add(m); particles.push(m);
  }
}

function tint(hex) { return '#' + new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.55).getHexString(); }

// ---------- Power-upovi u areni ----------
const puMeshes = new Map();   // id -> grupa
const puTextures = {};
function puTexture(type) {
  if (puTextures[type]) return puTextures[type];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = PU[type].color; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(64, 64, 48, 0, Math.PI * 2); g.fill();
  g.font = '60px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(PU[type].icon, 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (puTextures[type] = t);
}
function updatePowerups(list, now) {
  const seen = new Set();
  for (const [id, type, x, y, blink] of list) {
    seen.add(id);
    let g = puMeshes.get(id);
    if (!g) {
      g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(PU_R / U + 0.06, 0.04, 8, 32), new THREE.MeshBasicMaterial({ color: PU[type].color }));
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.03; g.add(ring);
      const glow = new THREE.Mesh(new THREE.CircleGeometry(PU_R / U + 0.05, 32), new THREE.MeshBasicMaterial({ color: PU[type].color, transparent: true, opacity: 0.25 }));
      glow.rotation.x = -Math.PI / 2; glow.position.y = 0.02; g.add(glow);
      const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: puTexture(type), transparent: true }));
      icon.scale.set(0.95, 0.95, 1); g.add(icon); g.userData.icon = icon; g.userData.born = now;
      g.position.set(W(x), 0, W(y));
      scene.add(g); puMeshes.set(id, g);
      burst(g.position.clone().setY(0.3), PU[type].color, 12, 3);
    }
    const t = (now - g.userData.born) / 1000;
    const pop = Math.min(1, t * 4);
    g.userData.icon.position.y = 0.55 + Math.sin(now / 300) * 0.1;
    g.userData.icon.scale.setScalar(0.95 * pop);
    g.children[0].rotation.z = now / 400;
    g.visible = !blink || Math.sin(now / 70) > -0.3;
  }
  for (const [id, g] of puMeshes) if (!seen.has(id)) { scene.remove(g); puMeshes.delete(id); }
}
function clearPowerups() { for (const g of puMeshes.values()) scene.remove(g); puMeshes.clear(); }

let bannerTimer = null;
function banner(text, color) {
  const b = $('banner'); b.textContent = text; b.style.borderColor = color; b.classList.remove('hidden');
  b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  clearTimeout(bannerTimer); bannerTimer = setTimeout(() => b.classList.add('hidden'), 2200);
}

// ---------- Igra ----------
let snaps = [], running = false, localPos = SIZE / 2, keys = { l: 0, r: 0 }, sentDir = 0, target = null, sentTarget = null, lastTargetSent = 0;
let shake = 0, last = performance.now();

function startGameView() {
  clearTimeout(endTimer);
  $('picker').classList.add('hidden');
  if (!initScene()) return;
  snaps = []; localPos = SIZE / 2; target = null; sentTarget = null; sentDir = 0;
  for (const p of particles) scene.remove(p); particles.length = 0;
  clearPowerups();
  show('scr-game');
  setupSides(); resize();
  if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
}
function stopGameView() { running = false; $('overlay').classList.add('hidden'); }

socket.on('state', s => {
  snaps.push({ at: performance.now(), s });
  if (snaps.length > 30) snaps.shift();
  for (const e of s.e) handleEvent(e);
});

function charPos(s) { const o = sideObj[s]; return o && o.char ? o.char.position.clone().add(new THREE.Vector3(0, 0.8, 0)) : new THREE.Vector3(); }

function handleEvent(e) {
  if (!renderer) return;
  const o = sideObj[e.side] || sideObj[0];
  if (e.t === 'hit') { beep(520 + Math.random() * 80); if (o.char) o.char.userData.swing = 1; }
  if (e.t === 'wall') beep(260, 0.04, 'triangle', 0.04);
  if (e.t === 'clack') beep(700, 0.03, 'triangle', 0.05);
  if (e.t === 'shield') { beep(400, 0.08, 'sine', 0.07); burst(o.shield.position, '#6ee36e', 10, 1.5); }
  if (e.t === 'pu-spawn') beep(980, 0.1, 'sine', 0.05);
  if (e.t === 'pu') {
    const info = PU[e.type], who = room && room.slots[e.side] ? room.slots[e.side].nickname : '';
    beep(660, 0.08, 'sine', 0.08); setTimeout(() => beep(990, 0.12, 'sine', 0.08), 90);
    burst(charPos(e.side), info.color, 22, 4);
    banner(`${info.icon} ${e.side === mySide ? 'Ti' : who}: ${info.name}`, info.color);
  }
  if (e.t === 'smash') { beep(880, 0.12, 'sawtooth', 0.07); if (o.char) o.char.userData.swing = 1; burst(o.paddle.position, '#ffb347', 14, 2); }
  if (e.t === 'goal') {
    beep(140, 0.25, 'sawtooth', 0.08);
    burst(o.goal.position.clone().setY(0.3), COLORS[e.side], 24);
    if (o.char) o.char.userData.hurt = 1;
    if (e.side === mySide) { shake = 0.35; navigator.vibrate && navigator.vibrate(80); }
  }
  if (e.t === 'out') {
    beep(90, 0.5, 'square', 0.08);
    if (o.char) { o.char.userData.out = true; burst(charPos(e.side), '#ffffff', 30, 5); }
    if (e.side === mySide) toast('Ispao si! Gledaj do kraja…');
  }
}

function getState(now) {
  if (!snaps.length) return null;
  const rt = now - 50;   // stanje stiže 60x u sekundi, pa je dovoljno kratko kašnjenje
  let a = snaps[0], b = snaps[snaps.length - 1];
  for (let i = snaps.length - 1; i > 0; i--) { if (snaps[i - 1].at <= rt) { a = snaps[i - 1]; b = snaps[i]; break; } }
  const span = b.at - a.at;
  const k = span > 0 ? Math.max(0, Math.min(1, (rt - a.at) / span)) : 1;
  const amap = new Map(a.s.b.map(x => [x[0], x]));
  const bl = b.s.b.map(x => { const p = amap.get(x[0]); return p ? [p[1] + (x[1] - p[1]) * k, p[2] + (x[2] - p[2]) * k, x[3], x[4], x[5]] : [x[1], x[2], x[3], x[4], x[5]]; });
  const players = b.s.p.map((p, i) => p && {
    pos: a.s.p[i] ? a.s.p[i][0] + (p[0] - a.s.p[i][0]) * k : p[0], lives: p[1], alive: !!p[2], cool: p[3],
    len: a.s.p[i] ? a.s.p[i][4] + (p[4] - a.s.p[i][4]) * k : p[4], fx: p[5] || 0,
  });
  const latest = snaps[snaps.length - 1].s;
  const lm = mySide >= 0 && latest.p[mySide];
  return { balls: bl, players, pus: b.s.u || [], cd: latest.cd, over: latest.over, serverMe: lm ? lm[0] : null, meLen: lm ? lm[4] : PADDLE_LEN, meFx: lm ? lm[5] : 0 };
}

// ---------- Kontrole ----------
function sendDir() {
  const d = (keys.r - keys.l) * (mySide >= 0 ? SIGN[mySide] : 1);
  if (d !== sentDir) { sentDir = d; target = null; sentTarget = null; socket.emit('input', { dir: d }); }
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

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
function pointerToAlong(e) {
  if (mySide < 0 || !renderer) return null;
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (!ray.ray.intersectPlane(floorPlane, hit)) return null;
  const gx = hit.x * U + SIZE / 2, gy = hit.z * U + SIZE / 2;
  return clampPos(mySide % 2 === 0 ? gx : gy, myLen);
}
let dragging = false;
const stage = $('stage');
stage.addEventListener('pointerdown', e => { dragging = true; stage.setPointerCapture(e.pointerId); moveTo(e); });
stage.addEventListener('pointermove', e => { if (dragging || e.pointerType === 'mouse') moveTo(e); });
stage.addEventListener('pointerup', () => { dragging = false; });
// Pokret miša samo zapamti cilj; šalje se jednom po frameu (uvijek zadnji položaj, ništa se ne gubi)
function moveTo(e) {
  const a = pointerToAlong(e); if (a == null) return;
  target = a; sentDir = 0;
  flushTarget(performance.now());   // pošalji odmah, bez čekanja na sljedeći frame
}
function flushTarget(now) {
  if (target == null || target === sentTarget || now - lastTargetSent < 8) return;
  sentTarget = target; lastTargetSent = now;
  socket.emit('input', { target: Math.round(target * 10) / 10 });
}

// ---------- Petlja crtanja ----------
const tmpV = new THREE.Vector3();
function frame(now) {
  if (!running) return;
  const realDt = Math.min(0.25, (now - last) / 1000); last = now;
  flushTarget(now);
  const st = getState(now);
  if (st) update(st, Math.min(0.05, realDt), now, realDt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

function update(st, dt, now, realDt = dt) {
  // predviđanje vlastitog reketa
  const me = mySide >= 0 ? st.players[mySide] : null;
  myLen = st.meLen;
  mySpeed = (target != null ? AIM_SPEED : KEY_SPEED) * (st.meFx & FX.fast ? 1.4 : 1) * (st.meFx & FX.frozen ? 0.45 : 1);
  if (me && me.alive && st.cd === 0) {
    // predviđanje koristi stvarno proteklo vrijeme, da prikaz ne zaostaje na sporijim uređajima
    if (target != null) { target = clampPos(target, myLen); const d = target - localPos; localPos += Math.sign(d) * Math.min(Math.abs(d), mySpeed * realDt); }
    else localPos += sentDir * mySpeed * realDt;
    localPos = clampPos(localPos, myLen);
    // Ispravak prema poslužitelju samo kad reket miruje. Dok se miče, poslužitelj kasni za mrežno kašnjenje,
    // pa bi ispravak "vukao" reket unatrag i usporio reakciju.
    if (st.serverMe != null) {
      const diff = st.serverMe - localPos;
      const settled = target != null ? Math.abs(target - localPos) < 1 : sentDir === 0;
      if (settled) localPos += Math.abs(diff) > 140 ? diff : diff * Math.min(1, dt * 10);
    }
  } else if (st.serverMe != null) localPos = st.serverMe;

  // strane, reketi, likovi
  for (let s = 0; s < 4; s++) {
    const o = sideObj[s], p = st.players[s];
    const open = !!(p && p.alive);
    o.goal.visible = open; o.wall.visible = !open; o.paddle.visible = open;
    o.shield.visible = open && !!(p.fx & FX.shield);
    if (o.shield.visible) o.shield.material.opacity = 0.35 + Math.sin(now / 120) * 0.12;
    if (!p) { if (o.char) o.char.visible = false; continue; }
    const pos = s === mySide ? localPos : p.pos;
    const pp = sidePoint3(s, pos, PADDLE_BASE);
    o.paddle.position.set(pp.x, 0.04, pp.z);
    // duljina reketa (power-up): luk je napravljen za osnovnu duljinu, pa ga rastegnemo duž strane (lokalni x)
    o.paddle.scale.x = (s === mySide ? myLen : p.len) / PADDLE_LEN;
    const frozen = p.fx & FX.frozen, fast = p.fx & FX.fast;
    o.paddle.material.color.set(frozen ? '#bfefff' : COLORS[s]);
    o.paddle.material.emissive.set(frozen ? '#7fd8ff' : fast ? '#ffb347' : COLORS[s]);
    o.paddle.material.emissiveIntensity = fast ? 0.6 + Math.sin(now / 60) * 0.3 : p.cool === 0 ? 0.6 + Math.sin(now / 150) * 0.15 : 0.2;
    if (o.char) {
      const cp = sidePoint3(s, pos, -0.75 * U);
      if (!o.char.userData.out) o.char.position.set(cp.x, 0, cp.z);
      const v = Math.max(-1.5, Math.min(1.5, (pos - o.lastPos) / Math.max(dt, 0.001) / PADDLE_SPEED)) * SIGN[s];
      o.vel += (v - o.vel) * Math.min(1, dt * 12); o.lastPos = pos;
      animateCharacter(o.char, dt, o.vel);
    }
    // oznaka iznad lika
    if (o.char) {
      // oznaka iznad lika; za mene (i kad nema mjesta iznad) pokraj lika
      const lh = o.label.offsetHeight || 40, lw = o.label.offsetWidth || 80;
      tmpV.copy(o.char.position).setY(2.05).project(camera);
      let x = (tmpV.x + 1) / 2 * window.innerWidth, y = (1 - tmpV.y) / 2 * window.innerHeight;
      if (s === mySide || y - lh < 4) {
        tmpV.copy(o.char.position).setY(0.6).project(camera);
        x = (tmpV.x + 1) / 2 * window.innerWidth + 40 + lw / 2;
        y = (1 - tmpV.y) / 2 * window.innerHeight + lh / 2;
      }
      o.label.style.left = Math.max(lw / 2 + 4, Math.min(window.innerWidth - lw / 2 - 4, x)) + 'px';
      o.label.style.top = Math.max(lh + 4, Math.min(window.innerHeight - 4, y)) + 'px';
    }
    o.label.classList.toggle('out', !open);
    o.label.querySelector('.l').textContent = open ? '❤ ' + p.lives : 'ISPAO';
    o.label.querySelector('.f').textContent = open ? FX_ICONS.filter(([f]) => p.fx & f).map(([, i]) => i).join(' ') : '';
  }

  // loptice
  st.balls.forEach(([x, y, hot, wait, owner], i) => {
    const m = getBall(i); m.visible = true;
    m.position.set(W(x), BALL_R / U + 0.02, W(y));
    // loptica poprimi boju igrača koji ju je zadnji udario (njemu ide power-up koji pogodi)
    const oc = owner >= 0 ? COLORS[owner] : null;
    m.material.color.set(hot ? '#ffb347' : oc ? tint(oc) : '#ffffff');
    m.material.emissive.set(hot ? '#ff7b00' : oc || '#ffffff');
    m.material.emissiveIntensity = hot ? 1.2 : oc ? 0.45 : 0.25;
    m.material.opacity = wait ? 0.45 + 0.3 * Math.sin(now / 80) : 1;
    m.scale.setScalar(hot ? 1.2 : 1);
    if (hot && Math.random() < 0.4) burst(m.position, '#ff9a3c', 1, 0.5);
  });
  for (let i = st.balls.length; i < balls.length; i++) balls[i].visible = false;
  updatePowerups(st.pus, now);

  // čestice
  for (const p of particles) {
    const u = p.userData; u.life -= dt; u.v.y -= 12 * dt;
    p.position.addScaledVector(u.v, dt);
    if (p.position.y < 0.04) { p.position.y = 0.04; u.v.y *= -0.4; u.v.x *= 0.8; u.v.z *= 0.8; }
    p.material.opacity = Math.min(1, u.life * 2);
  }
  for (let i = particles.length - 1; i >= 0; i--) if (particles[i].userData.life <= 0) { scene.remove(particles[i]); particles[i].material.dispose(); particles.splice(i, 1); }

  // kamera
  camera.position.copy(camBase);
  if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt * 1.2); }
  camera.lookAt(camTarget);

  // natpisi
  const ov = $('overlay');
  if (st.cd > 0) { ov.classList.remove('hidden'); ov.innerHTML = `${st.cd}<small>${mySide >= 0 ? 'Ti si ' + escapeHtml(CHARS[room.slots[mySide].char].name) + ', najbliže tebi' : 'Gledaš igru'}</small>`; }
  else if (st.over) {
    ov.classList.remove('hidden');
    const winSide = st.players.findIndex(p => p && p.alive);
    const name = winSide >= 0 && room && room.slots[winSide] ? room.slots[winSide].nickname : '?';
    ov.innerHTML = winSide === mySide ? '🏆 POBJEDA!<small>Bravo, ' + escapeHtml(name) + '!</small>' : 'KRAJ<small>Pobjednik: ' + escapeHtml(name) + '</small>';
    const w = sideObj[winSide];
    if (w && w.char) w.char.userData.swing = w.char.userData.swing > 0.2 ? w.char.userData.swing : 1;  // slavlje
  } else ov.classList.add('hidden');

  $('btn-smash').classList.toggle('cool', !!(me && me.cool > 0));
  $('btn-smash').style.display = me && me.alive ? '' : 'none';
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

if (!nickname) show("scr-nick");
