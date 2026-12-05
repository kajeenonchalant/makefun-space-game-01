// Starlight Salvage — deterministic screenshot states.
// One clear job: put the game into a fixed, photogenic state for ?shot=
// URLs, so screenshots are reproducible renders of the real game.

import { FRAGMENT_COUNT } from './config.js';

/** Place the ship beside a body, facing it, at rest. */
function parkBeside(game, body, dist = 190) {
  const ship = game.state.ship;
  ship.x = body.x - dist;
  ship.y = body.y - 40;
  ship.vx = 0;
  ship.vy = 0;
  ship.angle = Math.atan2(body.y - ship.y, body.x - ship.x);
  ship.waypoint = null;
}

function giveProgress(game) {
  // A mid-run state: some sites charted, some resources aboard, log full.
  const s = game.state;
  s.resources.helium = 64;
  s.resources.mineral = 41;
  s.resources.relic = 12;
  s.credits = 128;
  const planets = game.sector.bodies.filter((b) => b.kind === 'planet');
  const harvested = planets.slice(0, 2);
  for (const b of harvested) {
    b.discovered = true;
    b.charted = true;
    b.harvested = true;
  }
  for (const b of planets.slice(2, 5)) {
    b.discovered = true;
    b.charted = true;
  }
  for (const b of game.sector.bodies) {
    if (b.kind === 'anomaly') b.discovered = true;
  }
  game.log.add('Launched from Halcyon Gate. Chart the Veridia Sector.', 'info');
  game.log.add(`${harvested[0].name}: +38 Helium-3, +22 CR`, 'find');
  game.log.add(`${harvested[1].name}: +27 minerals, +18 CR`, 'find');
  game.log.add('Scan pulse revealed 3 sites', 'scan');
  game.log.add('Anomaly C: +24 relics, +26 CR', 'find');
  game.log.add('Beacon fragment 1 recovered — the old chain wakes up', 'fragment');
  const fragment = game.sector.bodies.find((b) => b.kind === 'fragment');
  if (fragment) {
    fragment.discovered = true;
    fragment.harvested = true;
    fragment.charted = true;
    s.fragments = 1;
  }
}

export function applyShot(game, shot) {
  const sector = game.sector;
  const home = sector.bodies.find((b) => b.id === 'home');
  const planets = sector.bodies.filter((b) => b.kind === 'planet');

  if (shot === 'start') {
    game.mode = 'title';
    // Ship hangs 300px directly above Halcyon Gate, so the station renders
    // large at bottom-centre behind the title, clear of the mission card.
    const ship = game.state.ship;
    ship.x = home.x;
    ship.y = home.y - 300;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = Math.atan2(home.y - ship.y, home.x - ship.x);
    ship.waypoint = null;
    // The three nearest planets are already discovered, so the minimap and
    // the backdrop read as a lived-in sector.
    const nearest = [...planets]
      .sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))
      .slice(0, 3);
    for (const b of nearest) b.discovered = true;
    return;
  }

  if (shot === 'play') {
    game.mode = 'play';
    giveProgress(game);
    // Feature a single target: the unharvested planet with the most
    // other bodies within 1250px (tie-break: larger resource amount).
    const candidates = planets.filter((b) => !b.harvested);
    const pool = candidates.length > 0 ? candidates : planets;
    const amount = (b) => (b.resource ? b.resource.amount : 0);
    let target = null;
    let targetCount = -1;
    for (const b of pool) {
      const count = sector.bodies.filter((o) => o !== b
        && Math.hypot(o.x - b.x, o.y - b.y) <= 1250).length;
      if (count > targetCount
        || (count === targetCount && target && amount(b) > amount(target))) {
        target = b;
        targetCount = count;
      }
    }
    target.discovered = true;
    parkBeside(game, target, 175);
    game.state.ship.waypoint = { x: target.x, y: target.y };
    // Scan ring frozen mid-burst (main.js does not advance it in shot mode).
    game.scan = {
      active: true, x: game.state.ship.x, y: game.state.ship.y,
      radius: 250, maxRadius: 950,
    };
    game.scanCooldown = 0;
    // If the nearest beacon fragment is near the target,
    // reveal it so its gold marker can appear in frame.
    const fragments = sector.bodies
      .filter((b) => b.kind === 'fragment')
      .sort((a, b) => Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y));
    if (fragments.length > 0
      && Math.hypot(fragments[0].x - target.x, fragments[0].y - target.y) <= 1100) {
      fragments[0].discovered = true;
    }
    game.showBanner(`${target.name.toUpperCase()} — SCAN COMPLETE`, 'Helium-3 34 · 24 CR salvage — press F to dock', '#7fe7ff');
    return;
  }

  if (shot === 'station') {
    game.mode = 'docked';
    giveProgress(game);
    game.state.credits = 96;
    // A run in progress: the Extended Fuel Tank is already installed, so
    // its button reads INSTALLED ✓ and the HUD fuel reads 150/150.
    game.state.upgrades.tank = true;
    game.state.fuelMax = 150;
    game.state.fuel = 150;
    game.dockedBody = home;
    home.charted = true;
    parkBeside(game, home, 0);
    game.state.ship.x = home.x;
    game.state.ship.y = home.y;
    return;
  }

  if (shot === 'end') {
    game.mode = 'victory';
    giveProgress(game);
    // A real run time (12:34) on the victory screen, not 0:00.
    game.elapsed = 754;
    // Complete everything: every site charted, every fragment recovered.
    for (const b of sector.bodies) {
      b.discovered = true;
      b.charted = true;
      if (b.kind === 'fragment') b.harvested = true;
    }
    game.state.fragments = FRAGMENT_COUNT;
    game.state.resources.helium = 148;
    game.state.resources.mineral = 96;
    game.state.resources.relic = 41;
    game.state.credits = 312;
    game.log.add('Beacon fragment 2 recovered — the old chain wakes up', 'fragment');
    game.log.add('Beacon fragment 3 recovered — the old chain wakes up', 'fragment');
    game.log.add('Sector fully charted — 100%', 'find');
    const last = sector.bodies.find((b) => b.kind === 'planet' && b.x > 2000) || planets[0];
    parkBeside(game, last, 230);
    return;
  }

  // Unknown ?shot=: play normally from the title screen.
  game.mode = 'title';
}
