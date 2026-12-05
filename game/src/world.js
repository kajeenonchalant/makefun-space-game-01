// Starlight Salvage — the sector itself.
// One clear job: build a seeded star map of planets, stations, anomalies and
// beacon fragments, and answer "what is near the ship?".

import { FRAGMENT_COUNT, PLANET_NAMES, PLANET_PALETTES, WORLD_HEIGHT, WORLD_WIDTH } from './config.js';
import { makeRng } from './random.js';

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Build one sector from a seed. Same seed, same map, every time. */
export function buildSector(seed) {
  const rng = makeRng(seed);
  const bodies = [];
  const used = [];

  function freeSpot(minGap, margin = 260) {
    for (let tries = 0; tries < 400; tries++) {
      const x = rng.range(margin, WORLD_WIDTH - margin);
      const y = rng.range(margin, WORLD_HEIGHT - margin);
      if (used.every((p) => distance(x, y, p.x, p.y) > minGap)) {
        used.push({ x, y });
        return { x, y };
      }
    }
    return { x: rng.range(margin, WORLD_WIDTH - margin), y: rng.range(margin, WORLD_HEIGHT - margin) };
  }

  // The home station, where the run begins.
  const home = freeSpot(0, 420);
  bodies.push({
    id: 'home', kind: 'station', name: 'Halcyon Gate', x: home.x, y: home.y,
    radius: 46, palette: ['#7fb3d4', '#3a6a8f', '#cfe8f5'],
    resource: null, discovered: true, charted: true, harvested: false,
    blurb: 'Home station — refuel and upgrades here.',
  });

  // A second, distant station, for long routes.
  const far = freeSpot(900, 420);
  bodies.push({
    id: 'far', kind: 'station', name: 'Nyx Anchorage', x: far.x, y: far.y,
    radius: 42, palette: ['#c9a86a', '#8f6a2a', '#f0dcae'],
    resource: null, discovered: false, charted: false, harvested: false,
    blurb: 'A lonely refuelling post on the far rim.',
  });

  // Planets: the sites worth reaching. Richer ones sit further from home.
  const planetCount = 8;
  const names = [...PLANET_NAMES].filter((n) => n !== 'Halcyon Gate' && n !== 'Nyx Anchorage');
  for (let i = 0; i < planetCount; i++) {
    const spot = freeSpot(560);
    const distFromHome = distance(spot.x, spot.y, home.x, home.y);
    const richness = 0.6 + Math.min(1.4, distFromHome / 1800);
    const palette = rng.pick(PLANET_PALETTES);
    const kind = rng.pick(['helium', 'mineral', 'mineral', 'helium', 'relic']);
    const amount = Math.round(rng.range(18, 42) * richness);
    const credits = Math.round(rng.range(12, 30) * richness);
    bodies.push({
      id: `planet-${i}`, kind: 'planet', name: names[i % names.length],
      x: spot.x, y: spot.y, radius: rng.range(34, 62),
      palette, resource: { kind, amount, credits },
      discovered: false, charted: false, harvested: false,
      ring: rng.chance(0.35),
      blurb: kind === 'relic'
        ? 'Old ruins hum under the dust. Relics here.'
        : `Rich in ${kind === 'helium' ? 'Helium-3' : 'minerals'}.`,
    });
  }

  // Hidden anomalies: scan to reveal them, dock to claim them.
  for (let i = 0; i < 4; i++) {
    const spot = freeSpot(480);
    const kind = rng.pick(['helium', 'mineral', 'relic']);
    bodies.push({
      id: `anomaly-${i}`, kind: 'anomaly', name: `Anomaly ${'ABCD'[i]}`,
      x: spot.x, y: spot.y, radius: 22,
      palette: ['#e08cff', '#7a3a8f', '#f0c0ff'],
      resource: { kind, amount: rng.int(20, 38), credits: rng.int(15, 30) },
      discovered: false, charted: false, harvested: false, hidden: true,
      blurb: 'Something strange is buried here.',
    });
  }

  // The three lost beacon fragments: the win arc. Hidden until scanned.
  for (let i = 0; i < FRAGMENT_COUNT; i++) {
    const spot = freeSpot(520);
    bodies.push({
      id: `fragment-${i}`, kind: 'fragment', name: `Beacon Fragment ${i + 1}`,
      x: spot.x, y: spot.y, radius: 18,
      palette: ['#ffd94d', '#b8860b', '#fff3b0'],
      resource: null, discovered: false, charted: false, harvested: false, hidden: true,
      fragmentIndex: i + 1,
      blurb: 'A piece of the old beacon chain. Recover it.',
    });
  }

  // Nebula clouds and background stars, purely decorative.
  const nebulae = [];
  for (let i = 0; i < 12; i++) {
    nebulae.push({
      x: rng.range(0, WORLD_WIDTH), y: rng.range(0, WORLD_HEIGHT),
      radius: rng.range(260, 620),
      color: rng.pick(['rgba(90,60,160,0.15)', 'rgba(40,110,140,0.15)', 'rgba(160,60,90,0.13)', 'rgba(60,90,180,0.16)']),
    });
  }
  const stars = [];
  for (let i = 0; i < 680; i++) {
    stars.push({
      x: rng.range(0, WORLD_WIDTH), y: rng.range(0, WORLD_HEIGHT),
      size: rng.range(0.6, 2.6), twinkle: rng.range(0, Math.PI * 2),
      layer: rng.pick([0.25, 0.5, 1]),
    });
  }

  return { seed, bodies, nebulae, stars, home: { x: home.x, y: home.y } };
}

/** Bodies the ship can dock with, nearest first. */
export function dockableNear(sector, x, y) {
  return sector.bodies
    .filter((b) => !b.hidden || b.discovered)
    .filter((b) => !b.harvested || b.kind === 'station')
    .map((b) => ({ body: b, d: distance(x, y, b.x, b.y) - b.radius }))
    .filter((o) => o.d < 100)
    .sort((a, b) => a.d - b.d);
}

/** Count charted sites as a percentage of everything chartable. */
export function chartPercent(sector) {
  const chartable = sector.bodies.filter((b) => b.kind !== 'station' || b.id === 'home');
  const done = chartable.filter((b) => b.charted).length;
  return Math.round((done / chartable.length) * 100);
}

export function fragmentsFound(sector) {
  return sector.bodies.filter((b) => b.kind === 'fragment' && b.harvested).length;
}

export function sectorComplete(sector) {
  return chartPercent(sector) >= 100 && fragmentsFound(sector) >= FRAGMENT_COUNT;
}
