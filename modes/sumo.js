// 🥋 Sumo: izgurati protivnike s okrugle platforme koja se smanjuje. Svatko ima 3 života.
const { Base2D, CENTER, PR, dist } = require('./base2d');

const R_START = 265, R_MIN = 110, SHRINK_FROM = 15, SHRINK_TO = 75;
const LIVES = 3, RESPAWN = 1.2, SAFE = 1.2;

class Sumo extends Base2D {
  constructor(slots, onEnd) {
    super(slots, onEnd, { bounded: false, knock: 1.7, cooldown: 1.4 });
    this.duration = 120;   // ako nitko ne pobijedi prije, odlučuju životi
    for (const p of this.players) if (p) {
      p.score = LIVES; p.respawnT = 0; p.safeT = 0;
      const a = Math.atan2(p.y - CENTER, p.x - CENTER);
      p.x = CENTER + Math.cos(a) * 160; p.y = CENTER + Math.sin(a) * 160;
    }
  }

  radius() {
    const k = Math.max(0, Math.min(1, (this.time - SHRINK_FROM) / (SHRINK_TO - SHRINK_FROM)));
    return R_START - (R_START - R_MIN) * k;
  }

  ghost(p) { return p.respawnT > 0; }          // dok čeka povratak, nije u igri
  frozen(p) { return p.respawnT > 0; }

  modeStep(dt) {
    const R = this.radius();
    for (const p of this.alivePlayers()) {
      p.safeT = Math.max(0, p.safeT - dt);
      if (p.respawnT > 0) {
        p.respawnT -= dt;
        if (p.respawnT <= 0) {
          // povratak u sredinu, kratko zaštićen
          const a = Math.random() * Math.PI * 2;
          p.x = CENTER + Math.cos(a) * 30; p.y = CENTER + Math.sin(a) * 30; p.vx = p.vy = 0; p.safeT = SAFE;
          this.events.push({ t: 'respawn', side: p.side });
        }
        continue;
      }
      if (dist(p.x, p.y, CENTER, CENTER) > R) {
        p.score--;
        this.events.push({ t: 'fall', side: p.side });
        if (p.score <= 0) this.eliminate(p, 'fall');
        else { p.respawnT = RESPAWN; p.vx = p.vy = 0; }
      }
    }
  }

  // zaštićeni igrač se ne može izgurati
  onBump(a, b) {
    for (const p of [a, b]) if (p.safeT > 0) { p.vx *= 0.2; p.vy *= 0.2; }
  }

  botThink(p, L) {
    const R = this.radius(), dc = dist(p.x, p.y, CENTER, CENTER);
    // preblizu ruba: natrag prema sredini
    if (dc > R - 55) { this.botGo(p, L, CENTER, CENTER); return; }
    const opp = this.alivePlayers().filter(o => o !== p && o.respawnT <= 0)
      .sort((a, b) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y))[0];
    if (!opp) { this.botGo(p, L, CENTER, CENTER); return; }
    // naciljaj protivnika s vanjske strane, da ga guraš prema rubu
    const ox = opp.x - CENTER, oy = opp.y - CENTER, ol = Math.hypot(ox, oy) || 1;
    const tx = opp.x - ox / ol * 25, ty = opp.y - oy / ol * 25;
    this.botGo(p, L, tx, ty);
    if (dist(p.x, p.y, opp.x, opp.y) < 95 && Math.random() < L.action) p.actionReq = true;
  }

  playerFlags(p) { return (p.respawnT > 0 ? 16 : 0) | (p.safeT > 0 ? 32 : 0); }
  modeSnap() { return { r: Math.round(this.radius()) }; }
}

module.exports = { Sumo };
