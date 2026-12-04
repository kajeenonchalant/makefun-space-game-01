// Starlight Salvage — tuning, names and fiction constants.
// One clear job: every number and name the rest of the game reads.

export const GAME_TITLE = 'STARLIGHT SALVAGE';
export const GAME_SUBTITLE = 'a survey run through the Veridia Sector';

export const WORLD_WIDTH = 4200;
export const WORLD_HEIGHT = 3000;
export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 800;

export const SHIP = {
  radius: 14,
  thrustAccel: 260,
  maxSpeed: 320,
  drag: 0.35,
  fuelMax: 100,
  thrustBurnPerSecond: 5.5,
  scanCost: 4,
  rescueCost: 25,
  rescueFuel: 50,
};

export const SCAN = {
  baseRadius: 520,
  rangePerLevel: 180,
  cooldownSeconds: 2.5,
  ringSpeed: 620,
  revealRadius: 700,
};

export const UPGRADES = [
  { id: 'tank', name: 'Extended Fuel Tank', key: '1', cost: 40, blurb: '+50 max fuel' },
  { id: 'scanner', name: 'Long-Range Scanner', key: '2', cost: 35, blurb: '+180 scan range' },
  { id: 'engine', name: 'Ion Drive Mk II', key: '3', cost: 50, blurb: '+35% thrust' },
];

export const REFUEL_COST = 10;
export const REFUEL_AMOUNT = 100;

export const FRAGMENT_COUNT = 3;

export const RESOURCE_KINDS = {
  helium: { label: 'Helium-3', short: 'He-3', color: '#7fe7ff' },
  mineral: { label: 'Minerals', short: 'MIN', color: '#ffb454' },
  relic: { label: 'Relics', short: 'REL', color: '#e08cff' },
  credits: { label: 'Credits', short: 'CR', color: '#ffd94d' },
};

// Original names for the sector's worlds. No borrowed fiction anywhere.
export const PLANET_NAMES = [
  'Vesska', 'Tarn Hollow', 'Ilyra', 'Kestrel Rock', 'Morrow Deep',
  'Pell Station', 'Sable Drift', 'Orun Prime', 'Callow Reef', 'Nyx Anchorage',
  'Halcyon Gate', 'Bruma', 'Vireo', 'Sundered Light',
];

export const PLANET_PALETTES = [
  ['#c96f3f', '#8a4a26', '#e8a06a'],
  ['#4f8f6b', '#2f5d46', '#8fd0a8'],
  ['#5b7fd4', '#33507f', '#9db9f0'],
  ['#b0a89a', '#6f675c', '#ddd2bd'],
  ['#8a5fd0', '#5a3a8f', '#c0a0f0'],
  ['#d45f5f', '#8f3333', '#f09a9a'],
  ['#4fb3a9', '#2a6f68', '#93ddd4'],
  ['#d4a24f', '#8f6a2a', '#f0cd8a'],
];

export const SECTOR_LORE = [
  'The Veridia Sector went dark thirty years ago, when its beacon chain failed.',
  'Three beacon fragments drift somewhere out here. Find them, chart the sector, bring it back on the map.',
  'Fuel is everything. Every burn is a decision. Stations sell fuel, upgrades and second chances.',
];
