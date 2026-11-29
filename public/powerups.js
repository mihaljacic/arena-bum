// Power-upovi: ikona, boja, naziv i opis. Ključevi i popisi učinaka moraju odgovarati game.js na poslužitelju.
// to: self = dobiješ ti, others = pogađa protivnike, global = cijelu arenu, instant = odmah
export const PU = {
  // --- osnovni ---
  big:         { icon: '📏', color: '#3ec1ff', to: 'self',    name: 'Veliki prsten',     desc: 'tvoj prsten je 40 % veći (8 s)' },
  speed:       { icon: '⚡', color: '#ffb347', to: 'self',    name: 'Brzi prsten',       desc: 'tvoj prsten se miče brže (8 s)' },
  shield:      { icon: '🛡️', color: '#6ee36e', to: 'self',    name: 'Štit',              desc: 'zid preko tvog gola (6 s)' },
  shrink:      { icon: '🔻', color: '#ff7aa8', to: 'others',  name: 'Mali protivnici',   desc: 'prstenovi protivnika se smanje (6 s)' },
  freeze:      { icon: '❄️', color: '#a8e8ff', to: 'others',  name: 'Zamrzavanje',       desc: 'protivnici su upola sporiji (4 s)' },
  heart:       { icon: '❤️', color: '#ff5a5f', to: 'instant', name: '+5 života',         desc: 'odmah dobiješ 5 života' },
  multi:       { icon: '✨', color: '#ffd23f', to: 'instant', name: 'Dodatne loptice',   desc: 'četiri nove loptice prema protivnicima' },
  // --- 30 novih ---
  magnet:      { icon: '🧲', color: '#ff4d6d', to: 'self',    name: 'Magnet',            desc: 'loptice koje idu u tvoj gol skreću prema prstenu (7 s)' },
  twin:        { icon: '👯', color: '#c77dff', to: 'self',    name: 'Dvostruki prsten',  desc: 'dobiješ drugi prsten (8 s)' },
  sticky:      { icon: '🍯', color: '#f4a300', to: 'self',    name: 'Ljepilo',           desc: 'loptica se zalijepi za prsten i poleti prema protivniku (8 s)' },
  sniper:      { icon: '🎯', color: '#ef233c', to: 'self',    name: 'Snajper',           desc: 'svaka tvoja odbijena loptica ide ravno u gol vođe (8 s)' },
  bigheart:    { icon: '💖', color: '#ff6fb5', to: 'instant', name: 'Veliko srce',       desc: 'odmah dobiješ 15 života' },
  vampire:     { icon: '🧛', color: '#9d0208', to: 'self',    name: 'Vampir',            desc: 'svaki gol tvojom lopticom tebi vraća život (10 s)' },
  overcharge:  { icon: '🔋', color: '#80ed99', to: 'self',    name: 'Nabijač',           desc: 'udarni val se puni 3x brže (6 s)' },
  pillars:     { icon: '🏛️', color: '#e9d8a6', to: 'self',    name: 'Stupovi',           desc: 'dva stupa čuvaju tvoj gol (8 s)' },
  turtle:      { icon: '🐢', color: '#52b788', to: 'self',    name: 'Kornjača',          desc: 'loptice blizu tvog gola su upola sporije (7 s)' },
  volley:      { icon: '🎆', color: '#ffbe0b', to: 'instant', name: 'Rafal',             desc: 'tri vruće loptice iz tvog prstena prema protivnicima' },
  autopilot:   { icon: '🤖', color: '#90e0ef', to: 'self',    name: 'Autopilot',         desc: 'prsten brani sam (5 s)' },
  portal:      { icon: '🌀', color: '#7b2ff7', to: 'self',    name: 'Portal',            desc: 'loptice iz tvog gola izlaze iz sredine prema protivniku (5 s)' },
  ghost:       { icon: '👻', color: '#e0e1dd', to: 'self',    name: 'Nevidljive loptice', desc: 'protivnici ne vide tvoje loptice (6 s)' },
  invert:      { icon: '🔄', color: '#f15bb5', to: 'others',  name: 'Obrnute kontrole',  desc: 'protivnicima lijevo je desno (5 s)' },
  stun:        { icon: '😵', color: '#fee440', to: 'others',  name: 'Ošamućenost',       desc: 'protivnici se ne mogu micati (1,5 s)' },
  dark:        { icon: '🌑', color: '#6c757d', to: 'others',  name: 'Mrak',              desc: 'protivnicima se smrači ekran (5 s)' },
  heavy:       { icon: '🏋️', color: '#adb5bd', to: 'others',  name: 'Teški prsten',      desc: 'prstenovi protivnika sporo kreću i koče (6 s)' },
  crazy:       { icon: '🎲', color: '#00bbf9', to: 'others',  name: 'Ludi odskoci',      desc: 'od prstenova protivnika loptica odskače nasumično (6 s)' },
  bomb:        { icon: '💣', color: '#495057', to: 'instant', name: 'Bomba',             desc: 'velika loptica prema protivniku, gol = −5 života' },
  thief:       { icon: '🦹', color: '#8338ec', to: 'instant', name: 'Lopov',             desc: 'ukradeš 3 života vođi' },
  giant:       { icon: '🏐', color: '#ffd6a5', to: 'global',  name: 'Divovske loptice',  desc: 'sve loptice su velike (8 s)' },
  tiny:        { icon: '🔹', color: '#4cc9f0', to: 'global',  name: 'Mini loptice',      desc: 'sve loptice su sitne (8 s)' },
  turbo:       { icon: '🚀', color: '#ff006e', to: 'global',  name: 'Turbo',             desc: 'sve loptice 50 % brže (6 s)' },
  slowmo:      { icon: '⏳', color: '#bde0fe', to: 'global',  name: 'Usporeno vrijeme',  desc: 'sve loptice su sporije (6 s)' },
  blackhole:   { icon: '🕳️', color: '#3c096c', to: 'global',  name: 'Crna rupa',         desc: 'sredina arene privlači loptice (6 s)' },
  wind:        { icon: '🌬️', color: '#caf0f8', to: 'global',  name: 'Vjetar',            desc: 'vjetar gura loptice prema golu protivnika (6 s)' },
  rain:        { icon: '🌧️', color: '#48cae4', to: 'instant', name: 'Kiša loptica',      desc: 'šest novih loptica odjednom' },
  bumpers:     { icon: '🔵', color: '#4361ee', to: 'global',  name: 'Odbojnici',         desc: 'tri odbojnika u areni ubrzavaju loptice (10 s)' },
  sweep:       { icon: '🧹', color: '#b5838d', to: 'instant', name: 'Čišćenje',          desc: 'nestanu loptice na tvojoj polovici koje idu prema tebi' },
  freezeballs: { icon: '🧊', color: '#a2d2ff', to: 'global',  name: 'Stani!',            desc: 'sve loptice stanu na trenutak (1,2 s)' },
};

// Redoslijed bitova u snimci stanja (isto kao FX_LIST i GFX_LIST u game.js)
export const FX_LIST = ['big', 'small', 'shield', 'frozen', 'fast', 'magnet', 'twin', 'sticky', 'sniper', 'vampire', 'overcharge',
  'pillars', 'turtle', 'autopilot', 'portal', 'ghost', 'invert', 'stun', 'dark', 'heavy', 'crazy'];
export const GFX_LIST = ['giant', 'tiny', 'turbo', 'slowmo', 'blackhole', 'wind', 'freezeballs', 'bumpers'];
export const FX = Object.fromEntries(FX_LIST.map((f, i) => [f, 1 << i]));
export const GFX = Object.fromEntries(GFX_LIST.map((f, i) => [f, 1 << i]));

// ikona za svaki učinak (prikazuje se ispod imena igrača)
const FX_SOURCE = { big: 'big', small: 'shrink', shield: 'shield', frozen: 'freeze', fast: 'speed' };
export const FX_ICON = Object.fromEntries(FX_LIST.map(f => [f, PU[FX_SOURCE[f] || f].icon]));
export const GFX_ICON = Object.fromEntries(GFX_LIST.map(f => [f, PU[f].icon]));
