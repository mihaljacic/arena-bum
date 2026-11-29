// 3D prikaz mini-igara (sumo, kristali, vruća bomba, pod koji se ruši, bojanje).
// Koristi isti renderer, kameru i likove kao Obrana; ima vlastitu scenu.
import * as THREE from 'three';
import { buildCharacter, animateCharacter } from './chars3d.js';
import { MODES } from './modes.js';

const SIZE = 600, U = 50, PR = 22;
const W = v => (v - SIZE / 2) / U;
const COLORS = ['#ff5a5f', '#3ec1ff', '#ffd23f', '#6ee36e'];
const TILE_N = 10, PAINT_N = 20;
const FLAG = { dash: 1, air: 2, stun: 4, holder: 8, respawn: 16, safe: 32, falling: 64 };

export class MiniView {
  // ctx: { renderer, camera, chars, room(), mySide(), interp(now), labels, overlay, banner(text,color), beep(...), escapeHtml }
  constructor(ctx, mode) {
    this.ctx = ctx; this.mode = mode;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#14102a');
    this.scene.fog = new THREE.Fog('#14102a', 28, 60);
    this.scene.add(new THREE.HemisphereLight('#c9c2ff', '#2a2152', 1.3));
    const sun = new THREE.DirectionalLight('#ffffff', 2.2);
    sun.position.set(5, 14, 7); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
    sun.shadow.bias = -0.0008; this.scene.add(sun);
    this.players = [];      // po strani: { char, label, ring, x, y, lastX, lastY, rot }
    this.particles = [];
    this.partGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    this.shake = 0;
    this.objects = new Map();   // kristali i sl.: id -> mesh
    this.build();
  }

  // ---------- izgradnja scene ----------
  build() {
    const m = this.mode;
    if (m === 'sumo') this.buildSumo();
    else if (m === 'tiles') this.walls();               // pod su same pločice, ispod je ponor
    else { this.floor(m === 'paint' ? null : '#3a2d7a', true); this.walls(); }
    if (m === 'tiles') this.buildTiles();
    if (m === 'paint') this.buildPaint();
    if (m === 'bomb') this.buildBomb();
    // likovi i oznake
    const room = this.ctx.room();
    for (let s = 0; s < 4; s++) {
      const slot = room.slots[s];
      if (!slot) { this.players[s] = null; continue; }
      const char = buildCharacter(this.ctx.chars[slot.char]);
      this.scene.add(char);
      // obojeni krug ispod lika (da se vidi tko je tko)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(PR / U, 0.05, 8, 40), new THREE.MeshBasicMaterial({ color: COLORS[s] }));
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.04; this.scene.add(ring);
      const label = document.createElement('div'); label.className = 'lbl';
      label.innerHTML = '<div class="n"></div><div class="l"></div>';
      label.querySelector('.n').style.color = COLORS[s];
      label.querySelector('.n').textContent = slot.nickname;
      label.classList.toggle('me', s === this.ctx.mySide());
      this.ctx.labels.appendChild(label);
      this.players[s] = { char, ring, label, rot: 0, lastX: null, lastY: null, y: 0 };
    }
  }

  floor(color, grid) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(17, 1, 17), new THREE.MeshStandardMaterial({ color: '#2a2152', roughness: 0.9 }));
    base.position.y = -0.51; base.receiveShadow = true; this.scene.add(base);
    if (color) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
      f.rotation.x = -Math.PI / 2; f.position.y = 0.001; f.receiveShadow = true; this.scene.add(f);
    }
    if (grid) {
      const g = new THREE.GridHelper(12, 12, '#6a5bbd', '#6a5bbd'); g.material.transparent = true; g.material.opacity = 0.22; g.position.y = 0.01; this.scene.add(g);
    }
  }

  walls() {
    const mat = new THREE.MeshStandardMaterial({ color: '#5b4cab', roughness: 0.6 });
    for (const [x, z, w, d] of [[0, -6.15, 12.6, 0.3], [0, 6.15, 12.6, 0.3], [-6.15, 0, 0.3, 12.6], [6.15, 0, 0.3, 12.6]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), mat); m.position.set(x, 0.25, z); m.castShadow = m.receiveShadow = true; this.scene.add(m);
    }
  }

  buildSumo() {
    // ponor ispod, platforma koja se smanjuje
    const voidM = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: '#07041a' }));
    voidM.rotation.x = -Math.PI / 2; voidM.position.y = -3; this.scene.add(voidM);
    this.platform = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.6, 64), new THREE.MeshStandardMaterial({ color: '#3a2d7a', roughness: 0.7 }));
    this.platform.position.y = -0.3; this.platform.receiveShadow = true; this.scene.add(this.platform);
    this.edge = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 96), new THREE.MeshBasicMaterial({ color: '#ff5a5f' }));
    this.edge.rotation.x = Math.PI / 2; this.edge.position.y = 0.02; this.scene.add(this.edge);
    const mark = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.2, 48), new THREE.MeshBasicMaterial({ color: '#8a7be0', transparent: true, opacity: 0.5 }));
    mark.rotation.x = -Math.PI / 2; mark.position.y = 0.02; this.scene.add(mark);
  }

  buildTiles() {
    this.tiles = [];
    const s = SIZE / TILE_N / U, geo = new THREE.BoxGeometry(s * 0.94, 0.35, s * 0.94);
    for (let k = 0; k < TILE_N * TILE_N; k++) {
      const i = k % TILE_N, j = Math.floor(k / TILE_N);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: (i + j) % 2 ? '#4f3fa0' : '#7464d0', roughness: 0.6 }));
      m.position.set(W((i + 0.5) * SIZE / TILE_N), -0.175, W((j + 0.5) * SIZE / TILE_N));
      m.receiveShadow = true; m.userData = { base: m.material.color.clone(), state: '0', fall: 0 };
      this.scene.add(m); this.tiles.push(m);
    }
    // tamni ponor ispod pločica
    const v = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: '#07041a' }));
    v.rotation.x = -Math.PI / 2; v.position.y = -4; this.scene.add(v);
  }

  buildPaint() {
    // pod je tekstura 20x20: svako polje jedna boja
    this.paintData = new Uint8Array(PAINT_N * PAINT_N * 4);
    this.paintTex = new THREE.DataTexture(this.paintData, PAINT_N, PAINT_N, THREE.RGBAFormat);
    this.paintTex.magFilter = THREE.NearestFilter; this.paintTex.minFilter = THREE.NearestFilter;
    this.paintTex.colorSpace = THREE.SRGBColorSpace;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshStandardMaterial({ map: this.paintTex, roughness: 0.85 }));
    f.rotation.x = -Math.PI / 2; f.position.y = 0.002; f.receiveShadow = true; this.scene.add(f);
    const g = new THREE.GridHelper(12, PAINT_N, '#000000', '#000000'); g.material.transparent = true; g.material.opacity = 0.12; g.position.y = 0.01; this.scene.add(g);
    this.paintColors = ['#3a2d7a', ...COLORS].map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
    this.lastPaint = '';
  }

  buildBomb() {
    this.bomb = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 16), new THREE.MeshStandardMaterial({ color: '#1b1b25', roughness: 0.4, emissive: '#ff3b30', emissiveIntensity: 0 }));
    body.castShadow = true; this.bomb.add(body); this.bombBody = body;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.12, 12), new THREE.MeshStandardMaterial({ color: '#888' }));
    cap.position.y = 0.33; this.bomb.add(cap);
    this.spark = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), new THREE.MeshBasicMaterial({ color: '#ffd23f' }));
    this.spark.position.y = 0.45; this.bomb.add(this.spark);
    this.bomb.visible = false; this.scene.add(this.bomb);
    this.bombLabel = document.createElement('div'); this.bombLabel.className = 'bomb-timer hidden';
    this.ctx.labels.appendChild(this.bombLabel);
  }

  // ---------- događaji ----------
  event(e) {
    const { beep, banner } = this.ctx;
    const pl = e.side != null ? this.players[e.side] : null;
    const name = s => (s === this.ctx.mySide() ? 'Ti' : this.ctx.room().slots[s]?.nickname || '');
    switch (e.t) {
      case 'dash': beep(300, 0.08, 'sawtooth', 0.04); if (pl) this.burst(pl.char.position.clone().setY(0.2), '#ffffff', 6, 1); break;
      case 'bump': beep(110 + (e.f || 0) * 200, 0.06, 'square', 0.03 + (e.f || 0) * 0.06);
        if ((e.f || 0) > 0.5 && (e.a === this.ctx.mySide() || e.b === this.ctx.mySide())) this.shake = Math.max(this.shake, 0.15); break;
      case 'fall': beep(200, 0.4, 'sine', 0.08); setTimeout(() => beep(120, 0.3, 'sine', 0.06), 120);
        if (pl) this.burst(pl.char.position.clone().setY(0.2), COLORS[e.side], 16, 2); break;
      case 'respawn': beep(880, 0.1, 'sine', 0.05); if (pl) this.burst(pl.char.position.clone().setY(0.5), '#ffffff', 14, 3); break;
      case 'out': beep(90, 0.5, 'square', 0.08); if (e.side === this.ctx.mySide()) this.ctx.toast('Ispao si! Gledaj do kraja…'); break;
      case 'pick': beep(e.v > 1 ? 1320 : 990, 0.06, 'sine', 0.06); this.burst(new THREE.Vector3(W(e.x), 0.3, W(e.y)), e.v > 1 ? '#ffd23f' : '#7df9ff', e.v > 1 ? 24 : 8, 2); break;
      case 'gold': banner('💎 Zlatni kristal u sredini! (5 bodova)', '#ffd23f'); break;
      case 'steal': beep(500, 0.12, 'sawtooth', 0.06); if (e.victim === this.ctx.mySide()) this.shake = 0.3;
        if (e.n > 0) banner(`💥 ${name(e.side)} izbija ${e.n} kristala igraču ${name(e.victim)}`, COLORS[e.side]); break;
      case 'bomb': banner(`💣 ${name(e.side)} ${e.side === this.ctx.mySide() ? 'imaš' : 'ima'} bombu!`, '#ff5a5f'); beep(600, 0.1, 'square', 0.06); break;
      case 'pass': beep(700, 0.06, 'square', 0.06); if (pl) this.burst(pl.char.position.clone().setY(1), '#ffb347', 10, 2);
        if (e.side === this.ctx.mySide()) banner('💣 Sad TI imaš bombu! Dodaj je dalje!', '#ff5a5f'); break;
      case 'boom': beep(60, 0.6, 'sawtooth', 0.15); this.burst(new THREE.Vector3(W(e.x), 0.6, W(e.y)), '#ff7b00', 70, 6);
        this.shake = e.side === this.ctx.mySide() ? 0.8 : 0.35; break;
      case 'jump': beep(520, 0.08, 'triangle', 0.05); break;
      case 'tile': if (Math.random() < 0.3) beep(140 + Math.random() * 40, 0.05, 'triangle', 0.02); break;
      case 'splash': beep(240, 0.15, 'sine', 0.08); this.burst(new THREE.Vector3(W(e.x), 0.2, W(e.y)), COLORS[e.side], 30, 3); break;
    }
  }

  // ---------- svaki frame ----------
  update(now, dt) {
    const I = this.ctx.interp(now);
    if (!I) return;
    const { a, b, k, latest, sinceLatest } = I;
    const S = latest.s, me = this.ctx.mySide();
    // položaji igrača: interpolirano; svoj lik s najnovije snimke + malo predviđanja (manje kašnjenja)
    for (let s = 0; s < 4; s++) {
      const v = this.players[s], pb = b.s.p[s], pa = a.s.p[s];
      if (!v || !pb) continue;
      let x, y, vx = pb[2], vy = pb[3];
      if (s === me) {
        const pl = S.p[s], ext = Math.min(0.08, sinceLatest);
        x = pl[0] + pl[2] * ext; y = pl[1] + pl[3] * ext; vx = pl[2]; vy = pl[3];
      } else {
        x = pa ? pa[0] + (pb[0] - pa[0]) * k : pb[0]; y = pa ? pa[1] + (pb[1] - pa[1]) * k : pb[1];
      }
      const cur = S.p[s], alive = !!cur[4], flags = cur[8] || 0;
      const ch = v.char;
      // visina: skok, pad, povratak
      let h = 0;
      if (flags & FLAG.air) { v.air = (v.air || 0) + dt; h = Math.sin(Math.min(1, v.air / 0.5) * Math.PI) * 0.9; } else v.air = 0;
      if (flags & FLAG.falling || flags & FLAG.respawn || (!alive && this.mode !== 'bomb' && this.mode !== 'paint' && this.mode !== 'crystals')) { v.y = Math.max(-6, (v.y || 0) - dt * 9); h = v.y; }
      else v.y = 0;
      ch.position.set(W(x), h, W(y));
      v.ring.position.set(W(x), Math.max(0.04, h + 0.04), W(y));
      v.ring.visible = alive && !(flags & FLAG.respawn) && !(flags & FLAG.falling);
      ch.visible = alive || this.mode === 'sumo' || this.mode === 'tiles' ? ch.position.y > -5.5 : true;
      if (!alive && (this.mode === 'bomb')) ch.visible = false;
      // okret prema smjeru kretanja
      const sp = Math.hypot(vx, vy);
      if (sp > 30) { const tr = Math.atan2(vx, vy); let d = tr - v.rot; d = Math.atan2(Math.sin(d), Math.cos(d)); v.rot += d * Math.min(1, dt * 14); }
      ch.rotation.y = v.rot;
      animateCharacter(ch, dt, Math.min(1, sp / 250) * 0.6);
      ch.userData.body.rotation.x = flags & FLAG.dash ? -0.5 : ch.userData.body.rotation.x;
      if (flags & FLAG.stun) ch.userData.body.rotation.y = Math.sin(now / 60) * 0.6; else ch.userData.body.rotation.y = 0;
      // zaštita nakon povratka (sumo): treperi
      if (flags & FLAG.safe) ch.visible = Math.sin(now / 50) > -0.3;
      // oznaka
      this.placeLabel(v.label, ch.position, s === me);
      v.label.classList.toggle('out', !alive);
      v.label.querySelector('.l').textContent = !alive ? 'ISPAO' : this.scoreText(cur, S);
    }

    // posebni dijelovi svake igre
    if (this.mode === 'sumo') {
      const r = (S.r || 265) / U;
      this.platform.scale.set(r, 1, r); this.edge.scale.set(r, r, 1);
      this.edge.material.color.set(r < 3 ? (Math.sin(now / 120) > 0 ? '#ff5a5f' : '#ffd23f') : '#ff5a5f');
    }
    if (this.mode === 'crystals') this.updateCrystals(b.s.c || [], now);
    if (this.mode === 'bomb') this.updateBomb(S, now);
    if (this.mode === 'tiles') this.updateTiles(S.g || '', dt, now);
    if (this.mode === 'paint') this.updatePaint(S.g || '');

    // čestice
    for (const p of this.particles) {
      const u = p.userData; u.life -= dt; u.v.y -= 12 * dt;
      p.position.addScaledVector(u.v, dt);
      if (p.position.y < 0.04 && this.mode !== 'sumo') { p.position.y = 0.04; u.v.y *= -0.4; u.v.x *= 0.8; u.v.z *= 0.8; }
      p.material.opacity = Math.min(1, u.life * 2);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) if (this.particles[i].userData.life <= 0) { this.scene.remove(this.particles[i]); this.particles[i].material.dispose(); this.particles.splice(i, 1); }

    this.updateOverlay(S, me);
    this.shake = Math.max(0, this.shake - dt * 1.2);
    return this.shake;
  }

  scoreText(p, S) {
    switch (this.mode) {
      case 'sumo': return '❤'.repeat(Math.max(0, p[5]));
      case 'crystals': return '💎 ' + p[5];
      case 'tiles': return '⏱ ' + p[5] + ' s';
      case 'paint': return Math.round(p[5] / (PAINT_N * PAINT_N) * 100) + ' %';
      case 'bomb': return S.h === S.p.indexOf(p) ? '💣' : '';
    }
    return '';
  }

  placeLabel(el, pos, mine) {
    const v = pos.clone().setY(pos.y + 1.9).project(this.ctx.camera);
    const lh = el.offsetHeight || 40, lw = el.offsetWidth || 80;
    let x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
    if (mine) { const w = pos.clone().setY(pos.y + 0.6).project(this.ctx.camera); x = (w.x + 1) / 2 * innerWidth + 45 + lw / 2; y = (1 - w.y) / 2 * innerHeight + lh / 2; }
    el.style.left = Math.max(lw / 2 + 4, Math.min(innerWidth - lw / 2 - 4, x)) + 'px';
    el.style.top = Math.max(lh + 4, Math.min(innerHeight - 4, y)) + 'px';
  }

  updateCrystals(list, now) {
    const seen = new Set();
    for (const [id, x, y, v] of list) {
      seen.add(id);
      let m = this.objects.get(id);
      if (!m) {
        const gold = v > 1;
        m = new THREE.Mesh(new THREE.OctahedronGeometry(gold ? 0.42 : 0.24), new THREE.MeshStandardMaterial({ color: gold ? '#ffd23f' : '#7df9ff', emissive: gold ? '#ffb000' : '#28c2ff', emissiveIntensity: 0.6, roughness: 0.2, metalness: 0.3 }));
        m.castShadow = true; this.scene.add(m); this.objects.set(id, m); m.userData.born = now;
      }
      m.position.set(W(x), 0.45 + Math.sin(now / 300 + id) * 0.08, W(y));
      m.rotation.y = now / 600 + id;
      m.scale.setScalar(Math.min(1, (now - m.userData.born) / 200));
    }
    for (const [id, m] of this.objects) if (!seen.has(id)) { this.scene.remove(m); this.objects.delete(id); }
  }

  updateBomb(S, now) {
    const h = S.h, holder = h >= 0 && this.players[h];
    this.bomb.visible = !!holder;
    this.bombLabel.classList.toggle('hidden', !holder);
    if (!holder) return;
    const pos = holder.char.position;
    this.bomb.position.set(pos.x, pos.y + 1.95, pos.z);
    const left = S.f || 0, frac = left / (S.fm || 10);
    const blink = Math.sin(now / (40 + frac * 200)) > 0;
    this.bombBody.material.emissiveIntensity = blink ? 0.9 : 0.1;
    this.bomb.scale.setScalar(1 + (blink ? 0.08 : 0) * (1 - frac));
    this.spark.scale.setScalar(0.7 + Math.random() * 0.8);
    this.bombLabel.textContent = left.toFixed(1);
    this.bombLabel.style.color = frac < 0.3 ? '#ff5a5f' : '#fff';
    const v = pos.clone().setY(pos.y + 2.6).project(this.ctx.camera);
    this.bombLabel.style.left = (v.x + 1) / 2 * innerWidth + 'px';
    this.bombLabel.style.top = (1 - v.y) / 2 * innerHeight + 'px';
    if (Math.random() < 0.4) this.burst(this.bomb.position.clone().setY(this.bomb.position.y + 0.45), '#ffd23f', 1, 1);
  }

  updateTiles(g, dt, now) {
    for (let k = 0; k < this.tiles.length; k++) {
      const m = this.tiles[k], c = g[k] || '0', u = m.userData;
      if (c === 'x') {
        if (u.state !== 'x') { u.fall = 0; }
        u.fall += dt; m.position.y = -0.175 - u.fall * u.fall * 9; m.visible = m.position.y > -6;
      } else {
        m.visible = true;
        if (u.state === 'x') { m.position.y = -1.5; }                 // vraća se odozdo
        m.position.y += (-0.175 - m.position.y) * Math.min(1, dt * 10);
        if (c === '0') { m.material.color.copy(u.base); m.position.x = W((k % TILE_N + 0.5) * SIZE / TILE_N); }
        else {
          const t = 1 - Number(c) / 9;                                  // 0 = tek napuklo, 1 = pada
          m.material.color.copy(u.base).lerp(new THREE.Color('#ff5a5f'), 0.3 + t * 0.6);
          m.position.x = W((k % TILE_N + 0.5) * SIZE / TILE_N) + Math.sin(now / 25 + k) * 0.03 * t;
        }
      }
      u.state = c;
    }
  }

  updatePaint(g) {
    if (g === this.lastPaint) return;
    this.lastPaint = g;
    for (let k = 0; k < g.length; k++) {
      const c = this.paintColors[+g[k]] || this.paintColors[0];
      // tekstura ide odozdo prema gore, a polja u igri odozgo prema dolje
      const i = k % PAINT_N, j = Math.floor(k / PAINT_N), t = ((PAINT_N - 1 - j) * PAINT_N + i) * 4;
      this.paintData[t] = c[0]; this.paintData[t + 1] = c[1]; this.paintData[t + 2] = c[2]; this.paintData[t + 3] = 255;
    }
    this.paintTex.needsUpdate = true;
  }

  updateOverlay(S, me) {
    const ov = this.ctx.overlay, info = MODES[this.mode];
    const esc = this.ctx.escapeHtml;
    if (S.cd > 0) { ov.classList.remove('hidden'); ov.innerHTML = `${S.cd}<small>${info.icon} ${info.name}: ${esc(info.short)}</small>`; }
    else if (S.over) {
      ov.classList.remove('hidden');
      const w = S.w != null && S.w >= 0 ? S.w : -1;
      const name = w >= 0 ? this.ctx.room().slots[w]?.nickname || '?' : '?';
      ov.innerHTML = w === me ? '🏆 POBJEDA!<small>Bravo, ' + esc(name) + '!</small>' : 'KRAJ<small>Pobjednik: ' + esc(name) + '</small>';
    } else ov.classList.add('hidden');
    const hud = document.getElementById('hud');
    hud.textContent = `${info.icon} ${info.name}` + (S.tl != null && S.cd === 0 ? `  ·  ⏱ ${S.tl}` : '');
  }

  burst(pos, color, n, up = 3) {
    n = Math.min(n, 400 - this.particles.length);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.partGeo, new THREE.MeshBasicMaterial({ color, transparent: true }));
      m.position.copy(pos);
      const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 4;
      m.userData = { v: new THREE.Vector3(Math.cos(a) * v, Math.random() * up + 1, Math.sin(a) * v), life: 0.7 + Math.random() * 0.4 };
      this.scene.add(m); this.particles.push(m);
    }
  }

  stop() {
    for (const v of this.players) if (v) v.label.remove();
    if (this.bombLabel) this.bombLabel.remove();
    document.getElementById('hud').textContent = '';
    this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); });
  }
}
