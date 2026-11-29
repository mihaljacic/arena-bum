// 💎 Lov na kristale: skupi najviše kristala u 60 s. Trzajem u protivnika izbiješ mu kristale.
const { Base2D, SIZE, CENTER, PR, dist } = require('./base2d');

const ON_FIELD = 9, CR = 13, GOLD_EVERY = 12, GOLD_VALUE = 5, STEAL = 3;

class Crystals extends Base2D {
  constructor(slots, onEnd) {
    super(slots, onEnd, { duration: 60, cooldown: 1.6 });
    this.crystals = [];
    this.nextGold = GOLD_EVERY;
    for (let i = 0; i < ON_FIELD; i++) this.spawn();
  }

  spawn(x, y, value = 1, vx = 0, vy = 0) {
    if (x == null) {
      for (let t = 0; t < 20; t++) {
        x = 50 + Math.random() * (SIZE - 100); y = 50 + Math.random() * (SIZE - 100);
        if (!this.alivePlayers().some(p => dist(p.x, p.y, x, y) < 70)) break;
      }
    }
    this.crystals.push({ id: this.nextId++, x, y, value, vx, vy, born: this.time });
  }

  modeStep(dt) {
    // izbijeni kristali kratko lete
    for (const c of this.crystals) {
      if (!c.vx && !c.vy) continue;
      c.x = Math.max(20, Math.min(SIZE - 20, c.x + c.vx * dt)); c.y = Math.max(20, Math.min(SIZE - 20, c.y + c.vy * dt));
      c.vx *= 0.9; c.vy *= 0.9; if (Math.hypot(c.vx, c.vy) < 5) c.vx = c.vy = 0;
    }
    // skupljanje (izbijeni kristal se može pokupiti tek nakon 0,3 s)
    for (const p of this.alivePlayers()) {
      for (const c of [...this.crystals]) {
        if (this.time - c.born < 0.3) continue;
        if (dist(p.x, p.y, c.x, c.y) < PR + CR) {
          p.score += c.value;
          this.crystals = this.crystals.filter(x => x !== c);
          this.events.push({ t: 'pick', side: p.side, v: c.value, x: Math.round(c.x), y: Math.round(c.y) });
        }
      }
    }
    if (this.crystals.filter(c => c.value === 1).length < ON_FIELD && Math.random() < dt * 4) this.spawn();
    if (this.time >= this.nextGold) { this.nextGold += GOLD_EVERY; this.spawn(CENTER, CENTER, GOLD_VALUE); this.events.push({ t: 'gold' }); }
  }

  // trzaj u protivnika: izbije mu do 3 kristala i kratko ga ošamuti
  onBump(a, b) {
    for (const [hitter, victim] of [[a, b], [b, a]]) {
      if (hitter.dashT <= 0 || victim.stunT > 0) continue;
      const n = Math.min(STEAL, victim.score);
      victim.score -= n; victim.stunT = 0.6;
      for (let i = 0; i < n; i++) {
        const ang = Math.random() * Math.PI * 2;
        this.spawn(victim.x, victim.y, 1, Math.cos(ang) * 260, Math.sin(ang) * 260);
      }
      this.events.push({ t: 'steal', side: hitter.side, victim: victim.side, n });
    }
  }

  botThink(p, L) {
    // napad: blizu je protivnik s puno kristala
    const rich = this.alivePlayers().filter(o => o !== p && o.score >= 4 && o.stunT <= 0)
      .sort((a, b) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y))[0];
    if (rich && p.cd <= 0 && dist(p.x, p.y, rich.x, rich.y) < 110 && Math.random() < L.action) {
      p.aim = [rich.x, rich.y]; p.mx = (rich.x - p.x); p.my = (rich.y - p.y);
      const l = Math.hypot(p.mx, p.my) || 1; p.vx = p.mx / l * 200; p.vy = p.my / l * 200;   // okreni se prema njemu
      p.actionReq = true; return;
    }
    // inače najisplativiji kristal (vrijednost / udaljenost)
    let best = null, bestS = -1;
    for (const c of this.crystals) {
      const d = dist(p.x, p.y, c.x, c.y) + 30;
      const others = this.alivePlayers().some(o => o !== p && dist(o.x, o.y, c.x, c.y) < d * 0.6);
      const s = c.value / d * (others ? 0.4 : 1);
      if (s > bestS) { bestS = s; best = c; }
    }
    if (best) this.botGo(p, L, best.x, best.y); else this.botGo(p, L, CENTER, CENTER);
  }

  modeSnap() { return { c: this.crystals.map(c => [c.id, Math.round(c.x), Math.round(c.y), c.value]) }; }
}

module.exports = { Crystals };
