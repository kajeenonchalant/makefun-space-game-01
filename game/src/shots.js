// Starlight Salvage — deterministic screenshot states.
// One clear job: put the game into a fixed, photogenic state for ?shot=
// URLs, so screenshots are reproducible renders of the real game.

import { FRAGMENT_COUNT, RESOURCE_KINDS, VIEW_HEIGHT, VIEW_WIDTH, WORLD_HEIGHT, WORLD_WIDTH } from './config.js';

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

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/** How much a body is worth having in frame, for staging searches. */
function frameWeight(b) {
  if (b.kind === 'planet') return 3 + b.radius / 20;
  if (b.kind === 'station') return 3.5;
  return 3; // anomalies and fragments
}

/** The camera rectangle the game would show with the ship at (x, y). */
function viewRect(x, y) {
  return {
    x: clamp(x - VIEW_WIDTH / 2, 0, WORLD_WIDTH - VIEW_WIDTH),
    y: clamp(y - VIEW_HEIGHT / 2, 0, WORLD_HEIGHT - VIEW_HEIGHT),
  };
}

/** Bodies whose centres fall inside the view from a ship at (x, y). */
function bodiesInView(sector, x, y, margin = 30) {
  const cam = viewRect(x, y);
  return sector.bodies.filter((b) => b.x >= cam.x - margin && b.x <= cam.x + VIEW_WIDTH + margin
    && b.y >= cam.y - margin && b.y <= cam.y + VIEW_HEIGHT + margin);
}

/**
 * Score one staging: the ship at (shipX, shipY), featuring `hero`.
 * Returns null when the hero would land outside the calm part of the
 * frame (clear of the top HUD, the banner, the log panel and the minimap).
 */
function scoreStaging(sector, hero, shipX, shipY, heroZone) {
  const sx = clamp(shipX, 40, WORLD_WIDTH - 40);
  const sy = clamp(shipY, 110, WORLD_HEIGHT - 40);
  const cam = viewRect(sx, sy);
  const hx = hero.x - cam.x;
  const hy = hero.y - cam.y;
  if (hx < heroZone.x0 || hx > heroZone.x1 || hy < heroZone.y0 || hy > heroZone.y1) return null;
  const vis = bodiesInView(sector, sx, sy);
  // Bodies whose centres fall outside the strict frame count for less:
  // they will be clipped by an edge. Bodies behind the screen furniture
  // (the minimap, the discovery-log panel, the top HUD bar) count for
  // nothing: the panels are drawn over them.
  const inFrame = (b) => b.x >= cam.x && b.x <= cam.x + VIEW_WIDTH
    && b.y >= cam.y && b.y <= cam.y + VIEW_HEIGHT;
  const occluded = (b) => {
    const bx = b.x - cam.x;
    const by = b.y - cam.y;
    return by < 64
      || (bx > 1055 && by < 215)
      || (bx < 350 && by > 610)
      || (bx > 280 && bx < 1000 && by > 88 && by < 190); // the banner
  };
  let score = vis.filter((b) => b !== hero)
    .reduce((s, b) => s + (occluded(b) ? 0 : frameWeight(b) * (inFrame(b) ? 1 : 0.35)), 0);
  if (vis.filter((b) => b.kind === 'planet').length >= 2) score += 2;
  if (vis.some((b) => b.kind === 'anomaly')) score += 1.5;
  if (vis.some((b) => b.kind === 'fragment')) score += 1.5;
  if (vis.some((b) => b.kind === 'station')) score += 1;
  return { shipX: sx, shipY: sy, score };
}

/** Ship positions that put the hero on a chosen screen spot. */
function heroPlacements(hero, spots) {
  return spots.map(([hx, hy]) => ({
    shipX: hero.x - (hx - VIEW_WIDTH / 2),
    shipY: hero.y - (hy - VIEW_HEIGHT / 2),
  }));
}

/**
 * Pick the densest flight framing in the sector: an unharvested planet to
 * fly at, staged so the planet, its neighbours and the scan ring all
 * share one frame, with the planet clear of the screen furniture.
 */
function pickCoverFrame(sector) {
  const zone = { x0: 330, x1: 980, y0: 250, y1: 520 };
  const spots = [[880, 330], [400, 330], [880, 470], [400, 470], [820, 400], [460, 400]];
  let best = null;
  for (const p of sector.bodies.filter((b) => b.kind === 'planet' && !b.harvested)) {
    const candidates = heroPlacements(p, spots);
    // Plus the classic approach: approach from the far side of its company.
    const nbrs = sector.bodies.filter((o) => o !== p
      && Math.hypot(o.x - p.x, o.y - p.y) <= 1250);
    if (nbrs.length > 0) {
      let cx = 0;
      let cy = 0;
      for (const n of nbrs) { cx += n.x; cy += n.y; }
      cx /= nbrs.length;
      cy /= nbrs.length;
      let dx = cx - p.x;
      let dy = cy - p.y;
      const d = Math.hypot(dx, dy) || 1;
      candidates.push({ shipX: p.x - (dx / d) * 430, shipY: p.y - (dy / d) * 430 });
    }
    for (const c of candidates) {
      const s = scoreStaging(sector, p, c.shipX, c.shipY, zone);
      if (!s) continue;
      const total = s.score + p.radius / 15 + (p.ring ? 1.5 : 0);
      if (!best || total > best.score) best = { anchor: p, shipX: s.shipX, shipY: s.shipY, score: total };
    }
  }
  return best;
}

/**
 * Pick the best fragment-recovery framing: a fragment with a planet and a
 * revealed anomaly for company, the ship closing in on it, the fragment
 * staged clear of the screen furniture.
 */
function pickDiscoveryFrame(sector, exclude = null) {
  const zone = { x0: 300, x1: 980, y0: 240, y1: 540 };
  const spots = [[760, 360], [520, 360], [760, 470], [520, 470], [640, 330]];
  let best = null;
  for (const f of sector.bodies.filter((b) => b.kind === 'fragment' && b !== exclude)) {
    const nbrs = sector.bodies.filter((o) => o !== f
      && Math.hypot(o.x - f.x, o.y - f.y) <= 1150);
    if (!nbrs.some((b) => b.kind === 'anomaly')) continue;
    if (!nbrs.some((b) => b.kind === 'planet')) continue;
    const candidates = heroPlacements(f, spots);
    let cx = 0;
    let cy = 0;
    for (const n of nbrs) { cx += n.x; cy += n.y; }
    cx /= nbrs.length;
    cy /= nbrs.length;
    let dx = cx - f.x;
    let dy = cy - f.y;
    const d = Math.hypot(dx, dy) || 1;
    candidates.push({ shipX: f.x - (dx / d) * 170, shipY: f.y - (dy / d) * 170 });
    for (const c of candidates) {
      const s = scoreStaging(sector, f, c.shipX, c.shipY, zone);
      if (!s) continue;
      const total = s.score + 4;
      if (!best || total > best.score) best = { fragment: f, shipX: s.shipX, shipY: s.shipY, score: total };
    }
  }
  if (best) return best;
  // Fallback: the fragment with the most company of any kind, approached
  // from the far side of that company.
  for (const f of sector.bodies.filter((b) => b.kind === 'fragment' && b !== exclude)) {
    const nbrs = sector.bodies.filter((o) => o !== f
      && Math.hypot(o.x - f.x, o.y - f.y) <= 1150);
    let cx = f.x + 170;
    let cy = f.y;
    if (nbrs.length > 0) {
      cx = 0;
      cy = 0;
      for (const n of nbrs) { cx += n.x; cy += n.y; }
      cx /= nbrs.length;
      cy /= nbrs.length;
    }
    let dx = cx - f.x;
    let dy = cy - f.y;
    const d = Math.hypot(dx, dy) || 1;
    const s = scoreStaging(sector, f, f.x - (dx / d) * 170, f.y - (dy / d) * 170,
      { x0: 200, x1: 1080, y0: 200, y1: 600 });
    if (s && (!best || nbrs.length > best.count)) {
      best = { fragment: f, shipX: s.shipX, shipY: s.shipY, score: s.score, count: nbrs.length };
    }
  }
  return best;
}

function giveProgress(game, bankFragment = null) {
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
  const fragment = bankFragment
    ?? game.sector.bodies.find((b) => b.kind === 'fragment');
  if (fragment) {
    fragment.discovered = true;
    fragment.harvested = true;
    fragment.charted = true;
    s.fragments = 1;
    game.log.addFragment(fragment.fragmentIndex);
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
    // The cover: a dense flight frame, searched from the sector itself —
    // ship in flight toward a large planet, its neighbours in frame, the
    // scan ring mid-pulse right through the target.
    const frame = pickCoverFrame(game.sector);
    const target = frame.anchor;
    target.discovered = true;
    target.charted = true;
    const ship = game.state.ship;
    ship.x = frame.shipX;
    ship.y = frame.shipY;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = Math.atan2(target.y - ship.y, target.x - ship.x);
    ship.waypoint = { x: target.x, y: target.y };
    // Everything the camera can see was caught by the scan that just fired.
    for (const b of bodiesInView(game.sector, ship.x, ship.y)) b.discovered = true;
    // Scan ring frozen mid-burst (main.js does not advance it in shot mode),
    // its rim reaching just past the target planet.
    const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
    game.scan = {
      active: true, x: ship.x, y: ship.y,
      radius: Math.round(dist) + 30, maxRadius: 950,
    };
    game.scanCooldown = 0;
    const kind = RESOURCE_KINDS[target.resource.kind];
    game.showBanner(`${target.name.toUpperCase()} — SCAN COMPLETE`,
      `${kind.label} ${target.resource.amount} · ${target.resource.credits} CR salvage — press F to dock`, '#7fe7ff');
    return;
  }

  if (shot === 'discovery') {
    game.mode = 'play';
    // Pick the recovery framing first, then bank a DIFFERENT fragment —
    // the one nearest home — as the fragment already recovered, so the
    // staged fragment is a second recovery, not the banked one.
    const frame = pickDiscoveryFrame(game.sector, null);
    const frag = frame.fragment;
    const banked = sector.bodies
      .filter((b) => b.kind === 'fragment' && b !== frag)
      .sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))[0];
    giveProgress(game, banked);
    // The recovery instant: fragment banked, banner up, burst still flying.
    frag.discovered = true;
    frag.charted = true;
    frag.harvested = true;
    game.state.fragments = 2;
    game.log.addFragment(frag.fragmentIndex);
    const ship = game.state.ship;
    ship.x = frame.shipX;
    ship.y = frame.shipY;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = Math.atan2(frag.y - ship.y, frag.x - ship.x);
    ship.waypoint = { x: frag.x, y: frag.y };
    for (const b of bodiesInView(game.sector, ship.x, ship.y)) b.discovered = true;
    game.spawnBurst(frag.x, frag.y, '#ffd94d');
    game.showBanner(`BEACON FRAGMENT ${frag.fragmentIndex} RECOVERED`,
      `${FRAGMENT_COUNT - game.state.fragments} to go — the old chain wakes up`, '#ffd94d');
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
