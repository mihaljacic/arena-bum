// Jednostavna baza podataka u JSON datoteci (bez vanjskih ovisnosti).
const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DATA_DIR, 'db.json');

let data = { players: {}, games: [] };
let saveTimer = null;

function load() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(FILE)) data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    data.players ||= {};
    data.games ||= [];
  } catch (e) {
    console.error('Greška pri učitavanju baze:', e.message);
  }
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
    fs.renameSync(tmp, FILE);
  }, 500);
}

function touchPlayer(id, nickname) {
  let p = data.players[id];
  if (!p) {
    p = data.players[id] = {
      id, nickname, gamesPlayed: 0, wins: 0, points: 0,
      banned: false, createdAt: Date.now(), lastSeen: Date.now(),
    };
  }
  p.nickname = nickname;
  p.lastSeen = Date.now();
  save();
  return p;
}

const POINTS = [10, 6, 3, 1];

function recordGame(game) {
  data.games.push(game);
  for (const gp of game.players) {
    if (gp.bot) continue;
    const p = data.players[gp.id];
    if (!p) continue;
    p.gamesPlayed++;
    if (gp.place === 1) p.wins++;
    p.points += POINTS[gp.place - 1] || 0;
  }
  if (data.games.length > 5000) data.games.splice(0, data.games.length - 5000);
  save();
}

module.exports = {
  load, save, touchPlayer, recordGame,
  get players() { return data.players; },
  get games() { return data.games; },
};
