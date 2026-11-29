// Opisi igara za izbornik, sobu i upute. Ključevi moraju odgovarati modes/index.js na poslužitelju.
export const MODES = {
  defense:  { icon: '🛡️', name: 'Obrana',           action: 'VAL',   short: 'Brani svoj gol od hrpe loptica.',
    how: 'Iz svog prstena odbijaj loptice. Svaka loptica u tvom golu = −1 život (od 100). Udarni val odbaci sve loptice oko tebe.' },
  sumo:     { icon: '🥋', name: 'Sumo',             action: 'TRZAJ', short: 'Izguraj protivnike s platforme.',
    how: 'Platforma se smanjuje. Tko padne s ruba, gubi život (ima 3). Trzaj je jak udarac u protivnika.' },
  crystals: { icon: '💎', name: 'Lov na kristale',  action: 'TRZAJ', short: 'Skupi najviše kristala u 60 s.',
    how: 'Pokupi kristale (zlatni vrijedi 5). Trzajem u protivnika izbiješ mu do 3 kristala.' },
  bomb:     { icon: '💣', name: 'Vruća bomba',      action: 'TRZAJ', short: 'Ne drži bombu kad eksplodira!',
    how: 'Bomba prelazi dodirom. Kad fitilj izgori, držač ispada. Zadnji preživjeli pobjeđuje.' },
  tiles:    { icon: '🧱', name: 'Pod koji se ruši', action: 'SKOK',  short: 'Pločice ti se ruše pod nogama.',
    how: 'Pločica na kojoj stojiš puca i nestaje. Skokom preletiš rupu. Zadnji na nogama pobjeđuje.' },
  paint:    { icon: '🎨', name: 'Oboji arenu',      action: 'MRLJA', short: 'Oboji najviše poda u 60 s.',
    how: 'Hodanjem bojiš pod svojom bojom. Mrlja oboji veliki krug oko tebe (svake 4 s).' },
};
export const RANDOM = { icon: '🎲', name: 'Nasumično', short: 'Svaki put druga igra.' };
