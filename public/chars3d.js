// Gradnja 3D likova od jednostavnih oblika. Lik gleda prema +Z, stopala su na y = 0.
import * as THREE from 'three';

const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...opts }));
  return matCache.get(key);
}
function mesh(geo, color, opts) { const m = new THREE.Mesh(geo, mat(color, opts)); m.castShadow = true; return m; }
const sphere = (r, c, o) => mesh(new THREE.SphereGeometry(r, 24, 16), c, o);
const box = (x, y, z, c, o) => mesh(new THREE.BoxGeometry(x, y, z), c, o);
const cyl = (rt, rb, h, c, o, seg = 20) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), c, o);
const cone = (r, h, c, o) => mesh(new THREE.ConeGeometry(r, h, 20), c, o);
function at(m, x, y, z) { m.position.set(x, y, z); return m; }
function darker(hex, k = 0.75) { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); }

// točka na površini sfere (glava) prema kutovima
function onHead(h, ax, ay, extra = 0) {
  const r = h.r + extra;
  return new THREE.Vector3(h.x + Math.sin(ax) * Math.cos(ay) * r * (h.sx || 1), h.y + Math.sin(ay) * r * (h.sy || 1), h.z + Math.cos(ax) * Math.cos(ay) * r * (h.sz || 1));
}

export function buildCharacter(def) {
  const root = new THREE.Group();     // položaj u svijetu
  const body = new THREE.Group();     // animacija (poskakivanje, naginjanje)
  root.add(body);
  const C = def.color, B = def.belly || C;
  let head, shoulderY = 0.55, shoulderX = 0.45, floating = false;

  switch (def.body) {
    case 'round': {
      const s = at(sphere(0.5, C), 0, 0.55, 0); s.scale.set(1, 0.95, 1); body.add(s);
      const b = at(sphere(0.36, B), 0, 0.45, 0.2); b.scale.set(1, 1, 0.6); body.add(b);
      head = { x: 0, y: 0.55, z: 0, r: 0.5 }; shoulderY = 0.5; shoulderX = 0.46;
      break;
    }
    case 'egg': {
      const s = at(sphere(0.45, C), 0, 0.6, 0); s.scale.set(1, 1.25, 1); body.add(s);
      const b = at(sphere(0.32, B), 0, 0.45, 0.2); b.scale.set(1, 1.15, 0.6); body.add(b);
      head = { x: 0, y: 0.72, z: 0, r: 0.45, sy: 1.1 }; shoulderY = 0.55; shoulderX = 0.42;
      break;
    }
    case 'tall': {
      body.add(at(cyl(0.3, 0.45, 0.8, C), 0, 0.42, 0));
      body.add(at(cyl(0.22, 0.34, 0.6, B), 0, 0.38, 0.12));
      body.add(at(sphere(0.33, '#f3d2b3'), 0, 1.08, 0));
      head = { x: 0, y: 1.08, z: 0, r: 0.33 }; shoulderY = 0.72; shoulderX = 0.32;
      break;
    }
    case 'cube': {
      body.add(at(box(0.8, 0.7, 0.6, C), 0, 0.45, 0));
      body.add(at(box(0.5, 0.35, 0.05, B), 0, 0.45, 0.31));
      body.add(at(box(0.62, 0.5, 0.55, C), 0, 1.08, 0));
      head = { x: 0, y: 1.08, z: 0, r: 0.3, cube: true }; shoulderY = 0.65; shoulderX = 0.45;
      break;
    }
    case 'ghost': {
      body.add(at(sphere(0.45, C, { transparent: true, opacity: 0.88 }), 0, 0.85, 0));
      const skirt = at(cyl(0.45, 0.52, 0.55, C, { transparent: true, opacity: 0.88 }), 0, 0.55, 0); body.add(skirt);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; body.add(at(sphere(0.12, C, { transparent: true, opacity: 0.88 }), Math.sin(a) * 0.42, 0.28, Math.cos(a) * 0.42)); }
      head = { x: 0, y: 0.85, z: 0, r: 0.45 }; shoulderY = 0.7; shoulderX = 0.45; floating = true;
      break;
    }
    case 'snow': {
      body.add(at(sphere(0.45, C), 0, 0.45, 0));
      body.add(at(sphere(0.33, C), 0, 1.05, 0));
      for (const y of [0.35, 0.55, 0.72]) body.add(at(sphere(0.045, '#222'), 0, y, 0.43 - Math.abs(y - 0.45) * 0.4));
      const scarf = at(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 10, 24), mat(B)), 0, 0.8, 0); scarf.rotation.x = Math.PI / 2; body.add(scarf);
      head = { x: 0, y: 1.05, z: 0, r: 0.33 }; shoulderY = 0.6; shoulderX = 0.42;
      break;
    }
    case 'cactus': {
      body.add(at(cyl(0.3, 0.32, 0.9, C), 0, 0.5, 0));
      body.add(at(sphere(0.3, C), 0, 0.95, 0));
      body.add(at(cyl(0.3, 0.25, 0.25, '#c96b3c'), 0, 0.08, 0));
      for (let i = 0; i < 14; i++) { const a = i * 2.4, y = 0.25 + (i % 7) * 0.11; const sp = at(cone(0.025, 0.1, '#fff8d6'), Math.sin(a) * 0.31, y, Math.cos(a) * 0.31); sp.rotation.set(Math.cos(a) * 1.5, 0, -Math.sin(a) * 1.5); body.add(sp); }
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; body.add(at(sphere(0.07, B), Math.sin(a) * 0.08, 1.25, Math.cos(a) * 0.08)); }
      body.add(at(sphere(0.06, '#ffe14d'), 0, 1.28, 0));
      head = { x: 0, y: 0.85, z: 0, r: 0.3 }; shoulderY = 0.6; shoulderX = 0.3;
      break;
    }
    case 'mushroom': {
      body.add(at(cyl(0.28, 0.33, 0.75, C), 0, 0.38, 0));
      const cap = at(mesh(new THREE.SphereGeometry(0.6, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), B), 0, 0.72, 0); cap.scale.y = 0.75; body.add(cap);
      for (let i = 0; i < 7; i++) { const a = i * 2.1, e = 0.4 + (i % 3) * 0.25; const d = at(sphere(0.08, '#ffffff'), Math.sin(a) * Math.sin(e) * 0.6, 0.72 + Math.cos(e) * 0.45, Math.cos(a) * Math.sin(e) * 0.6); d.scale.y = 0.5; body.add(d); }
      head = { x: 0, y: 0.45, z: 0, r: 0.3 }; shoulderY = 0.4; shoulderX = 0.3;
      break;
    }
  }

  // ---- lice ----
  const eyeA = 0.32, eyeY = 0.18;
  function eye(x, scale = 1, ax = x > 0 ? eyeA : -eyeA, ay = eyeY) {
    const p = onHead(head, ax, ay);
    const w = at(sphere(0.1 * scale, '#ffffff'), p.x, p.y, p.z); body.add(w);
    const q = onHead(head, ax * 0.95, ay, 0.07 * scale);
    body.add(at(sphere(0.055 * scale, '#1a1a2e'), q.x, q.y, q.z));
  }
  if (head.cube) {
    if (def.eyes === 'visor') {
      body.add(at(box(0.5, 0.14, 0.04, '#0ff', { emissive: '#08c8d8', emissiveIntensity: 1.2 }), 0, head.y + 0.05, 0.28));
    }
  } else if (def.eyes === 'top') {
    for (const s of [-1, 1]) {
      const p = onHead(head, s * 0.35, 0.65);
      body.add(at(sphere(0.15, C), p.x, p.y, p.z));
      body.add(at(sphere(0.1, '#fff'), p.x, p.y + 0.02, p.z + 0.09));
      body.add(at(sphere(0.055, '#1a1a2e'), p.x, p.y + 0.03, p.z + 0.17));
    }
  } else if (def.eyes === 'one') {
    eye(0, 1.6, 0, 0.2);
  } else if (def.eyes === 'big') {
    for (const s of [-1, 1]) { const p = onHead(head, s * 0.3, 0.15); const e = at(sphere(0.1, '#1a1a2e'), p.x, p.y, p.z); e.scale.y = 1.5; body.add(e); }
  } else if (def.eyes === 'panda') {
    for (const s of [-1, 1]) { const p = onHead(head, s * 0.33, 0.15); const pt = at(sphere(0.13, '#222'), p.x, p.y, p.z); pt.scale.set(1, 1.3, 0.5); body.add(pt); }
    eye(-1, 0.7); eye(1, 0.7);
  } else if (def.eyes === 'patch') {
    eye(1);
    const p = onHead(head, -eyeA, eyeY, 0.01); const pt = at(sphere(0.11, '#111'), p.x, p.y, p.z); pt.scale.z = 0.4; body.add(pt);
    const band = at(new THREE.Mesh(new THREE.TorusGeometry(head.r + 0.01, 0.015, 6, 32), mat('#111')), head.x, head.y + 0.12, head.z); band.rotation.set(0.3, 0, 0.35); body.add(band);
  } else {
    eye(-1); eye(1);
  }
  // usta i nos
  if (!head.cube) {
    if (def.mouth === 'wide') { const p = onHead(head, 0, -0.15); const m = at(new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 20, Math.PI), mat('#2b1a1a')), p.x, p.y, p.z); m.rotation.z = Math.PI; body.add(m); }
    else if (def.mouth === 'o') { const p = onHead(head, 0, -0.12); body.add(at(sphere(0.06, '#2b1a1a'), p.x, p.y, p.z)); }
    else if (def.body !== 'cactus' && def.body !== 'mushroom' || true) {
      const p = onHead(head, 0, -0.2); const m = at(new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 8, 16, Math.PI), mat('#2b1a1a')), p.x, p.y, p.z); m.rotation.z = Math.PI; body.add(m);
    }
  }
  if (def.nose === 'beak') { const p = onHead(head, 0, -0.02, 0.05); const n = at(cone(0.09, 0.2, '#ff9f1c'), p.x, p.y, p.z); n.rotation.x = Math.PI / 2; body.add(n); }
  if (def.nose === 'carrot') { const p = onHead(head, 0, 0, 0.1); const n = at(cone(0.06, 0.3, '#ff7b00'), p.x, p.y, p.z); n.rotation.x = Math.PI / 2; body.add(n); }
  if (def.nose === 'pink') { const p = onHead(head, 0, 0.02, 0.01); body.add(at(sphere(0.05, '#ff7aa8'), p.x, p.y, p.z)); }
  if (def.nose === 'snout') { const p = onHead(head, 0, -0.05, -0.02); const s = at(sphere(0.13, def.belly || '#fff'), p.x, p.y, p.z); s.scale.z = 0.6; body.add(s); const q = onHead(head, 0, 0.0, 0.05); body.add(at(sphere(0.05, '#222'), q.x, q.y, q.z)); }
  if (def.mustache) { for (const s of [-1, 1]) { const p = onHead(head, s * 0.12, -0.08, 0.01); const m = at(sphere(0.08, '#3b2a20'), p.x, p.y, p.z); m.scale.set(1.6, 0.6, 0.6); m.rotation.z = s * 0.3; body.add(m); } }
  if (def.beard) { const p = onHead(head, 0, -0.45, -0.05); const b = at(cone(0.22, 0.45, def.hat === 'wizard' ? '#f0f0f0' : '#6b3e1f'), p.x, p.y - 0.12, p.z); b.rotation.x = Math.PI; body.add(b); }

  // ---- uši / rogovi ----
  const topY = head.y + head.r * (head.sy || 1);
  const ear = (ax, ay, make) => { const p = onHead(head, ax, ay, -0.04); const e = make(); e.position.copy(p); body.add(e); return e; };
  switch (def.ears) {
    case 'cat': case 'fox':
      for (const s of [-1, 1]) { const e = ear(s * 0.5, 0.95, () => cone(0.15, 0.3, C)); e.rotation.z = -s * 0.35; if (def.ears === 'fox') { e.scale.set(1, 1.3, 0.8); const t = at(cone(0.06, 0.12, '#222'), 0, 0.12, 0); e.add(t); } }
      break;
    case 'bunny':
      for (const s of [-1, 1]) { const e = ear(s * 0.25, 1.1, () => sphere(0.1, C)); e.scale.set(0.9, 4, 0.6); e.position.y += 0.3; e.rotation.z = -s * 0.15; }
      break;
    case 'round': case 'round-dark':
      for (const s of [-1, 1]) { const e = ear(s * 0.7, 0.9, () => sphere(0.15, def.ears === 'round-dark' ? '#222' : C)); e.scale.z = 0.6; }
      break;
    case 'horns':
      for (const s of [-1, 1]) { const e = ear(s * 0.45, 1.0, () => cone(0.08, 0.28, def.body === 'egg' ? '#f6c945' : '#fff1dc')); e.rotation.z = -s * 0.4; }
      break;
    case 'antenna': {
      const a = at(cyl(0.02, 0.02, 0.35, '#555'), 0, head.y + 0.42, 0); body.add(a);
      body.add(at(sphere(0.07, '#ff3b3b', { emissive: '#ff0000', emissiveIntensity: 0.8 }), 0, head.y + 0.62, 0));
      break;
    }
    case 'alien':
      for (const s of [-1, 1]) { const a = at(cyl(0.02, 0.02, 0.4, C), s * 0.15, topY + 0.15, 0); a.rotation.z = -s * 0.4; body.add(a); body.add(at(sphere(0.07, '#ffe14d', { emissive: '#ffd000', emissiveIntensity: 0.6 }), s * 0.24, topY + 0.34, 0)); }
      break;
  }

  // ---- šeširi ----
  switch (def.hat) {
    case 'crown': {
      const c = at(cyl(0.2, 0.2, 0.15, '#ffd23f', { metalness: 0.6, roughness: 0.3 }, 10), 0, topY + 0.04, 0); body.add(c);
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; body.add(at(cone(0.05, 0.14, '#ffd23f', { metalness: 0.6, roughness: 0.3 }), Math.sin(a) * 0.17, topY + 0.18, Math.cos(a) * 0.17)); }
      body.add(at(sphere(0.04, '#e63946'), 0, topY + 0.05, 0.2));
      break;
    }
    case 'wizard': {
      body.add(at(cyl(0.45, 0.45, 0.04, '#26306b'), 0, topY - 0.06, 0));
      const h = at(cone(0.28, 0.7, '#26306b'), 0, topY + 0.3, 0); h.rotation.z = 0.12; body.add(h);
      for (const [x, y] of [[0.1, 0.2], [-0.08, 0.38], [0.05, 0.05]]) body.add(at(sphere(0.035, '#ffd23f', { emissive: '#ffd23f', emissiveIntensity: 0.6 }), x, topY + y, 0.2 - y * 0.25));
      break;
    }
    case 'top':
      body.add(at(cyl(0.32, 0.32, 0.03, '#1b1b25'), 0, topY - 0.03, 0));
      body.add(at(cyl(0.2, 0.2, 0.36, '#1b1b25'), 0, topY + 0.15, 0));
      body.add(at(cyl(0.205, 0.205, 0.06, def.belly === '#d6304e' ? '#d6304e' : '#8e2b3a'), 0, topY + 0.02, 0));
      break;
    case 'bandana': {
      const b = at(mesh(new THREE.SphereGeometry(head.r + 0.03, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2.6), '#d6304e'), head.x, head.y, head.z); body.add(b);
      for (let i = 0; i < 5; i++) { const a = i * 1.3; body.add(at(sphere(0.035, '#fff'), Math.sin(a) * 0.3, head.y + 0.35, Math.cos(a) * 0.3)); }
      break;
    }
    case 'bubble':
      body.add(at(sphere(head.r * 1.35, '#bfefff', { transparent: true, opacity: 0.25, roughness: 0.05 }), head.x, head.y + 0.05, head.z));
      break;
    case 'tuft':
      for (let i = -1; i <= 1; i++) { const t = at(sphere(0.06, C), i * 0.07, topY + 0.05, 0); t.scale.y = 2; t.rotation.z = -i * 0.4; body.add(t); }
      break;
  }

  // ---- rep, krila, plašt ----
  if (def.tail === 'long') { const t = at(cyl(0.04, 0.05, 0.6, C), 0, 0.45, -0.5); t.rotation.x = -0.9; body.add(t); body.add(at(sphere(0.07, C), 0, 0.68, -0.72)); }
  if (def.tail === 'puff') body.add(at(sphere(0.13, '#fff'), 0, 0.3, -0.45));
  if (def.tail === 'fox') { const t = at(sphere(0.2, C), 0, 0.35, -0.55); t.scale.set(0.8, 0.8, 1.8); t.rotation.x = 0.5; body.add(t); body.add(at(sphere(0.12, '#fff'), 0, 0.5, -0.85)); }
  if (def.tail === 'devil') { const t = at(cyl(0.025, 0.035, 0.6, C), 0, 0.35, -0.5); t.rotation.x = -1.1; body.add(t); const tip = at(cone(0.08, 0.15, C), 0, 0.5, -0.8); tip.rotation.x = -1.1; body.add(tip); }
  if (def.tail === 'dragon') { for (let i = 0; i < 4; i++) body.add(at(sphere(0.16 - i * 0.03, C), 0, 0.25 + i * 0.03, -0.45 - i * 0.17)); body.add(at(cone(0.06, 0.15, def.belly), 0, 0.42, -1.05)); }
  if (def.wings) for (const s of [-1, 1]) { const w = at(box(0.5, 0.35, 0.03, darker(C, 0.8)), s * 0.4, 0.85, -0.3); w.rotation.set(0.2, s * 0.6, s * 0.4); body.add(w); }
  if (def.cape) { const c = at(box(0.7, 0.85, 0.04, def.cape), 0, 0.5, -0.33); c.rotation.x = 0.12; body.add(c); }

  // ---- ruke (za udarac) ----
  const arms = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(s * shoulderX, shoulderY, 0.05);
    const arm = at(cyl(0.06, 0.07, 0.35, def.body === 'tall' ? C : C), s * 0.06, -0.15, 0); arm.rotation.z = s * 0.35; pivot.add(arm);
    pivot.add(at(sphere(0.1, def.body === 'tall' || def.body === 'mushroom' ? '#f3d2b3' : C), s * 0.12, -0.32, 0));
    body.add(pivot); arms.push(pivot);
  }
  // ---- stopala ----
  if (!floating) for (const s of [-1, 1]) {
    const f = at(sphere(0.13, def.feet === 'orange' ? '#ff9f1c' : darker(def.body === 'tall' || def.body === 'cube' ? '#333344' : C, 0.7)), s * 0.2, 0.06, 0.1);
    f.scale.set(1, 0.55, 1.4); root.add(f);
  }

  root.userData = { body, arms, floating, def, swing: 0, hurt: 0, out: false, t: Math.random() * 10 };
  return root;
}

// Animacija svaki frame. vel: brzina kretanja (-1..1)
export function animateCharacter(ch, dt, vel = 0) {
  const u = ch.userData; u.t += dt;
  const b = u.body;
  if (u.out) {
    b.rotation.x += (-1.4 - b.rotation.x) * Math.min(1, dt * 6);
    b.position.y += (-0.1 - b.position.y) * Math.min(1, dt * 6);
    return;
  }
  const walk = Math.min(1, Math.abs(vel));
  b.position.y = (u.floating ? 0.15 + Math.sin(u.t * 2.5) * 0.08 : 0) + Math.abs(Math.sin(u.t * (walk > 0.1 ? 14 : 3))) * (walk > 0.1 ? 0.12 : 0.03);
  b.rotation.z += (-vel * 0.25 - b.rotation.z) * Math.min(1, dt * 10);
  u.swing = Math.max(0, u.swing - dt * 4);
  u.hurt = Math.max(0, u.hurt - dt * 2.5);
  const sw = Math.sin(u.swing * Math.PI);
  u.arms.forEach((a, i) => { a.rotation.x = -sw * 2.2 + Math.sin(u.t * 3 + i * Math.PI) * 0.15 * (1 - walk) + Math.sin(u.t * 14 + i * Math.PI) * 0.5 * walk; });
  const sq = Math.sin(u.hurt * Math.PI) * 0.25;
  b.scale.set(1 + sq, 1 - sq, 1 + sq);
  b.rotation.x = -u.hurt * 0.3;
}

// Sličice za izbornik
export function renderThumbnails(defs, size = 160) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(size, size); r.setPixelRatio(1);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#554488', 1.6));
  const dl = new THREE.DirectionalLight('#ffffff', 1.6); dl.position.set(2, 4, 5); scene.add(dl);
  const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  cam.position.set(1.4, 1.6, 3.6); cam.lookAt(0, 0.75, 0);
  const urls = defs.map(d => {
    const c = buildCharacter(d); c.rotation.y = 0.35; scene.add(c);
    r.render(scene, cam);
    const url = r.domElement.toDataURL('image/png');
    scene.remove(c);
    return url;
  });
  r.dispose();
  return urls;
}
