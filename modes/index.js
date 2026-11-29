// Popis svih igara. Ključ se šalje pregledniku; nazivi i opisi su i u public/modes.js.
const { Game: Defense } = require('../game');
const { Sumo } = require('./sumo');
const { Crystals } = require('./crystals');
const { HotBomb } = require('./bomb');
const { Tiles } = require('./tiles');
const { Paint } = require('./paint');

const MODES = {
  defense:  { name: 'Obrana',            Game: Defense },
  sumo:     { name: 'Sumo',              Game: Sumo },
  crystals: { name: 'Lov na kristale',   Game: Crystals },
  bomb:     { name: 'Vruća bomba',       Game: HotBomb },
  tiles:    { name: 'Pod koji se ruši',  Game: Tiles },
  paint:    { name: 'Oboji arenu',       Game: Paint },
};
const MODE_IDS = Object.keys(MODES);

module.exports = { MODES, MODE_IDS };
