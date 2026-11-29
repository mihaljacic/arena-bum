// 💣 Vruća bomba: bomba prelazi dodirom. Kad eksplodira, njezin držač ispada. Zadnji preživjeli pobjeđuje.
const { Base2D, SIZE, CENTER, PR, dist } = require('./base2d');

const PASS_IMMUNE = 0.7, NEXT_BOMB = 1.6, BLAST = 110;

class HotBomb extends Base2D {
  constructor(slots, onEnd) {
    super(slots, onEnd, { cooldown: 1.5, knock: 1.1 });
    this.holder = null; this.fuse = 0; this.fuseMax = 1; this.nextBomb = 1.2; this.passCd = 0;
  }

  speedMul(p) { return p === this.holder ? 1.12 : 1; }   // držač je malo brži, da može loviti

  giveBomb() {
    const alive = this.alivePlayers();
    if (alive.length < 2) return;
    this.holder = this.pick(alive);
    // što manje igrača, to kraći fitilj
    this.fuseMax = this.fuse = (alive.length >= 4 ? 10 : alive.length === 3 ? 8.5 : 7) + Math.random() * 2;
    this.passCd = 0.5;
    this.events.push({ t: 'bomb', side: this.holder.side });
  }

  modeStep(dt) {
    if (!this.holder) {
      this.nextBomb -= dt;
      if (this.nextBomb <= 0) this.giveBomb();
      return;
    }
    this.passCd = Math.max(0, this.passCd - dt);
    this.fuse -= dt;
    if (this.fuse <= 0) {
      const h = this.holder; this.holder = null; this.nextBomb = NEXT_BOMB;
      this.events.push({ t: 'boom', side: h.side, x: Math.round(h.x), y: Math.round(h.y) });
      // eksplozija odbaci sve u blizini
      for (const o of this.alivePlayers()) {
        if (o === h) continue;
        const d = dist(o.x, o.y, h.x, h.y);
        if (d < BLAST && d > 1) { o.vx += (o.x - h.x) / d * 500; o.vy += (o.y - h.y) / d * 500; o.dashT = 0.12; }
      }
      this.eliminate(h, 'boom');
    }
  }

  // dodir s držačem prenosi bombu
  onBump(a, b) {
    if (!this.holder || this.passCd > 0) return;
    let to = null;
    if (a === this.holder) to = b; else if (b === this.holder) to = a;
    if (!to) return;
    const from = this.holder;
    this.holder = to; this.passCd = PASS_IMMUNE;
    this.events.push({ t: 'pass', side: to.side, from: from.side });
  }

  botThink(p, L) {
    const h = this.holder;
    if (p === h) {
      // lovi najbližeg (s malo predviđanja kretanja)
      const t = this.alivePlayers().filter(o => o !== p).sort((a, b) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y))[0];
      if (!t) return;
      this.botGo(p, L, t.x + t.vx * 0.25, t.y + t.vy * 0.25);
      if (dist(p.x, p.y, t.x, t.y) < 110 && this.passCd <= 0 && Math.random() < L.action) p.actionReq = true;
      return;
    }
    if (!h) { this.botGo(p, L, CENTER + (Math.random() - 0.5) * 200, CENTER + (Math.random() - 0.5) * 200); return; }
    // bježi od držača, ali ne u kut: odmakni se i lagano skreni prema sredini
    const dx = p.x - h.x, dy = p.y - h.y, d = Math.hypot(dx, dy) || 1;
    let tx = p.x + dx / d * 160, ty = p.y + dy / d * 160;
    tx += (CENTER - tx) * 0.35; ty += (CENTER - ty) * 0.35;
    if (Math.min(p.x, p.y, SIZE - p.x, SIZE - p.y) < 70) { tx = p.x - dy / d * 160 + (CENTER - p.x) * 0.5; ty = p.y + dx / d * 160 + (CENTER - p.y) * 0.5; }
    this.botGo(p, L, tx, ty);
    if (d < 85 && Math.random() < L.action) p.actionReq = true;
  }

  playerFlags(p) { return p === this.holder ? 8 : 0; }
  modeSnap() {
    return { h: this.holder ? this.holder.side : -1, f: Math.round(this.fuse * 10) / 10, fm: Math.round(this.fuseMax * 10) / 10 };
  }
}

module.exports = { HotBomb };
