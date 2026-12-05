// Starlight Salvage — everything drawn on screen.
// One clear job: paint the sector, the ship, the HUD, the log, the minimap
// and every overlay, from game state alone. No game logic lives here.

import { FRAGMENT_COUNT, GAME_SUBTITLE, GAME_TITLE, REFUEL_COST, RESOURCE_KINDS, SECTOR_LORE, UPGRADES, VIEW_HEIGHT, VIEW_WIDTH, WORLD_HEIGHT, WORLD_WIDTH } from './config.js';

const FONT = "'Trebuchet MS', 'Segoe UI', Verdana, sans-serif";
const MONO = "'Consolas', 'Lucida Console', monospace";

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(8, 16, 32, ${alpha})`;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(127, 231, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, align = 'left', font = FONT, weight = '') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

export function drawBackground(ctx, cam, sector, time) {
  ctx.fillStyle = '#04060f';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

  // Nebulae drift with the camera at half speed.
  for (const n of sector.nebulae) {
    const sx = n.x - cam.x * 0.85;
    const sy = n.y - cam.y * 0.85;
    if (sx < -n.radius || sx > VIEW_WIDTH + n.radius || sy < -n.radius || sy > VIEW_HEIGHT + n.radius) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.radius);
    g.addColorStop(0, n.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, n.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Second nebula pass: additive glow so the clouds read as luminous gas,
  // not just a tint on black.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.5;
  for (const n of sector.nebulae) {
    const sx = n.x - cam.x * 0.85;
    const sy = n.y - cam.y * 0.85;
    if (sx < -n.radius || sx > VIEW_WIDTH + n.radius || sy < -n.radius || sy > VIEW_HEIGHT + n.radius) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.radius);
    g.addColorStop(0, n.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, n.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  // Parallax starfield: three depths, gentle twinkle.
  for (const s of sector.stars) {
    const sx = s.x - cam.x * s.layer;
    const sy = s.y - cam.y * s.layer;
    const wx = ((sx % (WORLD_WIDTH * s.layer)) + WORLD_WIDTH * s.layer) % (WORLD_WIDTH * s.layer);
    const wy = ((sy % (WORLD_HEIGHT * s.layer)) + WORLD_HEIGHT * s.layer) % (WORLD_HEIGHT * s.layer);
    if (wx > VIEW_WIDTH || wy > VIEW_HEIGHT) continue;
    const tw = 0.55 + 0.45 * Math.sin(time * 1.7 + s.twinkle);
    ctx.fillStyle = `rgba(220, 235, 255, ${0.85 * tw})`;
    ctx.fillRect(wx, wy, s.size, s.size);
    // The brightest stars get a small cross sparkle for depth.
    if (s.size > 1.9) {
      const arm = s.size * 2.6;
      const cx = wx + s.size / 2;
      const cy = wy + s.size / 2;
      ctx.strokeStyle = `rgba(220, 235, 255, ${0.5 * tw})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - arm, cy);
      ctx.lineTo(cx + arm, cy);
      ctx.moveTo(cx, cy - arm);
      ctx.lineTo(cx, cy + arm);
      ctx.stroke();
    }
  }
}

function drawPlanet(ctx, b, cam, time) {
  const sx = b.x - cam.x;
  const sy = b.y - cam.y;
  if (sx < -b.radius - 40 || sx > VIEW_WIDTH + b.radius + 40 || sy < -b.radius - 40 || sy > VIEW_HEIGHT + b.radius + 40) return;
  const [base, dark, light] = b.palette;

  const g = ctx.createRadialGradient(sx - b.radius * 0.35, sy - b.radius * 0.35, b.radius * 0.1, sx, sy, b.radius);
  g.addColorStop(0, light);
  g.addColorStop(0.55, base);
  g.addColorStop(1, dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, b.radius, 0, Math.PI * 2);
  ctx.fill();

  // Surface detail, clipped to the sphere: translucent latitude bands and a
  // terminator darkening the side away from the light (upper-left).
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, b.radius, 0, Math.PI * 2);
  ctx.clip();
  const bands = [
    { off: -0.55, h: 0.16, style: 'rgba(255,255,255,0.12)' },
    { off: -0.18, h: 0.20, style: 'rgba(0,0,0,0.13)' },
    { off: 0.22, h: 0.15, style: 'rgba(255,255,255,0.10)' },
    { off: 0.55, h: 0.22, style: 'rgba(0,0,0,0.14)' },
  ];
  for (const band of bands) {
    ctx.fillStyle = band.style;
    ctx.fillRect(sx - b.radius, sy + band.off * b.radius, b.radius * 2, band.h * b.radius);
  }
  const term = ctx.createLinearGradient(sx - b.radius * 0.4, sy - b.radius * 0.4, sx + b.radius, sy + b.radius);
  term.addColorStop(0, 'rgba(0,0,0,0)');
  term.addColorStop(0.55, 'rgba(0,0,0,0)');
  term.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = term;
  ctx.fillRect(sx - b.radius, sy - b.radius, b.radius * 2, b.radius * 2);
  ctx.restore();

  // Surface shading: a few darker blotches, seeded by position.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  const blotches = 4;
  for (let i = 0; i < blotches; i++) {
    const a = (i * 1.7 + b.x * 0.01) % (Math.PI * 2);
    const bx = sx + Math.cos(a) * b.radius * 0.45;
    const by = sy + Math.sin(a) * b.radius * 0.45;
    ctx.beginPath();
    ctx.arc(bx, by, b.radius * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  if (b.ring) {
    ctx.strokeStyle = 'rgba(220, 220, 240, 0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(sx, sy, b.radius * 1.55, b.radius * 0.42, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Atmosphere glow.
  ctx.strokeStyle = 'rgba(160, 210, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, b.radius + 3, 0, Math.PI * 2);
  ctx.stroke();

  drawBodyLabel(ctx, b, sx, sy, time);
}

function drawStation(ctx, b, cam, time) {
  const sx = b.x - cam.x;
  const sy = b.y - cam.y;
  if (sx < -80 || sx > VIEW_WIDTH + 80 || sy < -80 || sy > VIEW_HEIGHT + 80) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(Math.sin(time * 0.4) * 0.03);
  ctx.fillStyle = '#9fb4c4';
  ctx.strokeStyle = '#dfe9f2';
  ctx.lineWidth = 2;
  // Ring habitat.
  ctx.beginPath();
  ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#22303e';
  ctx.beginPath();
  ctx.arc(0, 0, b.radius * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(0, 0, b.radius * 0.28, 0, Math.PI * 2);
  ctx.fill();
  // Docking arms.
  ctx.strokeStyle = '#9fb4c4';
  ctx.lineWidth = 5;
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * b.radius * 0.9, Math.sin(a) * b.radius * 0.9);
    ctx.lineTo(Math.cos(a) * (b.radius + 16), Math.sin(a) * (b.radius + 16));
    ctx.stroke();
  }
  // Blinking beacon.
  const blink = Math.sin(time * 3) > 0;
  ctx.fillStyle = blink ? '#ff5f5f' : '#7a2020';
  ctx.beginPath();
  ctx.arc(0, -b.radius - 16, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawBodyLabel(ctx, b, sx, sy, time);
}

function drawAnomaly(ctx, b, cam, time) {
  const sx = b.x - cam.x;
  const sy = b.y - cam.y;
  if (sx < -60 || sx > VIEW_WIDTH + 60 || sy < -60 || sy > VIEW_HEIGHT + 60) return;
  const pulse = 0.6 + 0.4 * Math.sin(time * 2.4);
  ctx.strokeStyle = `rgba(224, 140, 255, ${0.5 + 0.4 * pulse})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, b.radius + 6 * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#e08cff';
  ctx.beginPath();
  ctx.arc(sx, sy, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f0c0ff';
  ctx.beginPath();
  ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
  ctx.fill();
  drawBodyLabel(ctx, b, sx, sy, time);
}

function drawFragment(ctx, b, cam, time) {
  const sx = b.x - cam.x;
  const sy = b.y - cam.y;
  if (sx < -60 || sx > VIEW_WIDTH + 60 || sy < -60 || sy > VIEW_HEIGHT + 60) return;
  const bob = Math.sin(time * 2 + b.x) * 4;
  ctx.save();
  ctx.translate(sx, sy + bob);
  ctx.rotate(Math.sin(time) * 0.25);
  ctx.fillStyle = '#ffd94d';
  ctx.strokeStyle = '#fff3b0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(11, 0);
  ctx.lineTo(0, 16);
  ctx.lineTo(-11, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7a5c00';
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const glow = 0.35 + 0.2 * Math.sin(time * 3);
  ctx.strokeStyle = `rgba(255, 217, 77, ${glow})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy + bob, 26, 0, Math.PI * 2);
  ctx.stroke();
  drawBodyLabel(ctx, b, sx, sy + bob, time);
}

function drawBodyLabel(ctx, b, sx, sy, time) {
  const labelY = sy + b.radius + 20;
  // Never draw a label over the top HUD bar.
  if (labelY < 78) return;
  ctx.font = `600 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(4, 8, 18, 0.65)';
  const w = ctx.measureText(b.name).width + 12;
  roundRect(ctx, sx - w / 2, labelY - 14, w, 18, 5);
  ctx.fill();
  ctx.fillStyle = b.harvested ? '#9fb4c4' : '#eaf6ff';
  ctx.fillText(b.name, sx, labelY);
  if (b.kind === 'planet' && !b.harvested && b.discovered) {
    const kind = RESOURCE_KINDS[b.resource.kind];
    ctx.font = `11px ${MONO}`;
    ctx.fillStyle = kind.color;
    ctx.fillText(`${kind.short} ${b.resource.amount} · ${b.resource.credits} CR`, sx, labelY + 16);
  }
  if (b.kind === 'fragment' && !b.harvested) {
    ctx.font = `11px ${MONO}`;
    ctx.fillStyle = '#ffd94d';
    ctx.fillText('◆ BEACON FRAGMENT — fly close to recover', sx, labelY + 16);
  }
  if (b.kind === 'planet' && b.harvested) {
    ctx.font = `11px ${MONO}`;
    ctx.fillStyle = '#9fb4c4';
    ctx.fillText('harvested ✓', sx, labelY + 16);
  }
}

export function drawBodies(ctx, sector, cam, time) {
  for (const b of sector.bodies) {
    if (b.hidden && !b.discovered) continue;
    if (b.kind === 'planet') drawPlanet(ctx, b, cam, time);
    else if (b.kind === 'station') drawStation(ctx, b, cam, time);
    else if (b.kind === 'anomaly') drawAnomaly(ctx, b, cam, time);
    else if (b.kind === 'fragment') drawFragment(ctx, b, cam, time);
  }
}

export function drawShip(ctx, ship, cam, time, thrusting) {
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);

  // Engine flame when thrusting.
  if (thrusting) {
    const flick = 14 + Math.sin(time * 40) * 6 + Math.random() * 6;
    const g = ctx.createLinearGradient(-12, 0, -12 - flick, 0);
    g.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
    g.addColorStop(0.5, 'rgba(255, 140, 60, 0.8)');
    g.addColorStop(1, 'rgba(255, 80, 40, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.lineTo(-12 - flick, 0);
    ctx.lineTo(-12, 6);
    ctx.closePath();
    ctx.fill();
  }

  // Hull: a survey skiff with a swept nose and twin wings.
  ctx.fillStyle = '#dfe9f2';
  ctx.strokeStyle = '#7fe7ff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-6, -12);
  ctx.lineTo(-14, -16);
  ctx.lineTo(-10, -4);
  ctx.lineTo(-10, 4);
  ctx.lineTo(-14, 16);
  ctx.lineTo(-6, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cockpit.
  ctx.fillStyle = '#2a7fa8';
  ctx.beginPath();
  ctx.ellipse(6, 0, 6, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Survey dish.
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-12, 0, 5, Math.PI * 0.6, Math.PI * 1.4);
  ctx.stroke();
  ctx.restore();

  // Autopilot waypoint marker.
  if (ship.waypoint) {
    const wx = ship.waypoint.x - cam.x;
    const wy = ship.waypoint.y - cam.y;
    ctx.strokeStyle = 'rgba(127, 231, 255, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(wx, wy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(wx, wy, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(wx - 14, wy);
    ctx.lineTo(wx + 14, wy);
    ctx.moveTo(wx, wy - 14);
    ctx.lineTo(wx, wy + 14);
    ctx.stroke();
  }
}

export function drawScanRing(ctx, scan, cam) {
  if (!scan.active) return;
  const sx = scan.x - cam.x;
  const sy = scan.y - cam.y;
  const alpha = Math.max(0, 1 - scan.radius / scan.maxRadius);
  ctx.strokeStyle = `rgba(127, 231, 255, ${0.85 * alpha})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sx, sy, scan.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(127, 231, 255, ${0.35 * alpha})`;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(sx, sy, scan.radius * 0.85, 0, Math.PI * 2);
  ctx.stroke();
}

export function drawParticles(ctx, particles, cam) {
  for (const p of particles) {
    const sx = p.x - cam.x;
    const sy = p.y - cam.y;
    ctx.fillStyle = p.color;
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.beginPath();
    ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function bar(ctx, x, y, w, h, frac, color, bg = 'rgba(255,255,255,0.12)') {
  ctx.fillStyle = bg;
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.005) {
    roundRect(ctx, x, y, w * clamp(frac, 0, 1), h, 4);
    ctx.fill();
  }
}

export function drawHud(ctx, game) {
  const s = game.state;
  // Top bar.
  panel(ctx, 8, 8, VIEW_WIDTH - 16, 52, 0.82);
  text(ctx, GAME_TITLE, 22, 30, 19, '#7fe7ff', 'left', FONT, '700');
  text(ctx, `SECTOR CHART ${game.chartPercent}%`, 22, 50, 12, '#9fb4c4', 'left', MONO);
  // Fuel.
  const fuelFrac = s.fuel / s.fuelMax;
  text(ctx, 'FUEL', 300, 28, 12, '#9fb4c4', 'left', MONO);
  bar(ctx, 300, 32, 150, 10, fuelFrac, fuelFrac < 0.25 ? '#ff5f5f' : '#7fe7ff');
  text(ctx, `${Math.ceil(s.fuel)} / ${s.fuelMax}`, 456, 42, 12, '#eaf6ff', 'left', MONO);
  // Resources.
  const res = [
    [`He-3 ${s.resources.helium}`, '#7fe7ff'],
    [`MIN ${s.resources.mineral}`, '#ffb454'],
    [`REL ${s.resources.relic}`, '#e08cff'],
    [`◈ ${s.credits} CR`, '#ffd94d'],
  ];
  let rx = 560;
  for (const [label, color] of res) {
    text(ctx, label, rx, 40, 15, color, 'left', MONO, '700');
    rx += ctx.measureText(label).width + 26;
  }
  // Fragments.
  const fx = VIEW_WIDTH - 150;
  text(ctx, 'BEACON', fx, 28, 12, '#9fb4c4', 'left', MONO);
  for (let i = 0; i < FRAGMENT_COUNT; i++) {
    ctx.fillStyle = i < s.fragments ? '#ffd94d' : 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    ctx.moveTo(fx + 8 + i * 26, 36);
    ctx.lineTo(fx + 15 + i * 26, 44);
    ctx.lineTo(fx + 8 + i * 26, 52);
    ctx.lineTo(fx + 1 + i * 26, 44);
    ctx.closePath();
    ctx.fill();
  }
  text(ctx, `${s.fragments}/${FRAGMENT_COUNT}`, fx + 84, 48, 13, '#ffd94d', 'left', MONO, '700');

  // Discovery log panel, bottom-left.
  const logY = VIEW_HEIGHT - 178;
  panel(ctx, 12, logY, 330, 166, 0.8);
  text(ctx, '▸ DISCOVERY LOG', 24, logY + 20, 13, '#7fe7ff', 'left', MONO, '700');
  const entries = game.log.entries;
  if (entries.length === 0) {
    text(ctx, 'Nothing found yet. Fly out and scan (E).', 24, logY + 48, 12, '#9fb4c4');
  } else {
    entries.slice(-6).forEach((e, i) => {
      const color = e.kind === 'fragment' ? '#ffd94d' : e.kind === 'find' ? '#8fd0a8' : '#cfe8f5';
      text(ctx, `• ${fitLine(ctx, e.text, 300)}`, 24, logY + 46 + i * 20, 12.5, color);
    });
  }
  text(ctx, `${game.log.totalFound} discoveries logged`, 24, logY + 158, 11, '#6f8aa0', 'left', MONO);

  drawMinimap(ctx, game);
  drawHints(ctx, game);
}

function drawMinimap(ctx, game) {
  const mw = 200;
  const mh = 138;
  const mx = VIEW_WIDTH - mw - 12;
  const my = 68;
  panel(ctx, mx, my, mw, mh, 0.8);
  text(ctx, 'SECTOR MAP', mx + 10, my + 16, 11, '#7fe7ff', 'left', MONO, '700');
  const ix = mx + 10;
  const iy = my + 22;
  const iw = mw - 20;
  const ih = mh - 32;
  const px = (x) => ix + (x / WORLD_WIDTH) * iw;
  const py = (y) => iy + (y / WORLD_HEIGHT) * ih;
  ctx.strokeStyle = 'rgba(127,231,255,0.2)';
  ctx.strokeRect(ix, iy, iw, ih);
  for (const b of game.sector.bodies) {
    if (b.hidden && !b.discovered) continue;
    const color = b.kind === 'station' ? '#ffd94d' : b.kind === 'fragment' ? '#ffd94d' : b.kind === 'anomaly' ? '#e08cff' : b.palette[0];
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px(b.x), py(b.y), b.kind === 'station' ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ship.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px(game.state.ship.x), py(game.state.ship.y), 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.arc(px(game.state.ship.x), py(game.state.ship.y), 6, 0, Math.PI * 2);
  ctx.stroke();
  // Viewport rectangle.
  ctx.strokeStyle = 'rgba(127,231,255,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px(game.cam.x), py(game.cam.y), (VIEW_WIDTH / WORLD_WIDTH) * iw, (VIEW_HEIGHT / WORLD_HEIGHT) * ih);
}

function drawHints(ctx, game) {
  const hints = [];
  if (game.mode === 'docked') hints.push('Docked — click an upgrade or press 1/2/3 · F to undock');
  else if (game.nearDock) hints.push(`Press F to dock at ${game.nearDock.name}`);
  else hints.push('WASD / arrows — thrust · E or Space — scan · Click a planet — autopilot · Esc — pause · M — mute');
  if (game.state.fuel <= 0) hints.push('OUT OF FUEL — press R for rescue (25 CR)');
  const line = hints.join('   ·   ');
  ctx.font = `12px ${MONO}`;
  const w = ctx.measureText(line).width + 24;
  panel(ctx, (VIEW_WIDTH - w) / 2, VIEW_HEIGHT - 30, w, 22, 0.7);
  text(ctx, line, VIEW_WIDTH / 2, VIEW_HEIGHT - 14, 12, '#cfe8f5', 'center', MONO);
}

/** Shorten a log line with an ellipsis so it stays inside its panel. */
function fitLine(ctx, line, maxWidth) {
  ctx.font = `12.5px ${FONT}`;
  if (ctx.measureText(`• ${line}`).width <= maxWidth) return line;
  let short = line;
  while (short.length > 4 && ctx.measureText(`• ${short}…`).width > maxWidth) {
    short = short.slice(0, -1);
  }
  return `${short}…`;
}

export function drawBanner(ctx, banner, time) {
  if (!banner) return;
  const age = time - banner.born;
  if (age > 3.2) return;
  const alpha = age < 0.3 ? age / 0.3 : age > 2.4 ? (3.2 - age) / 0.8 : 1;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  const y = 96 + (age < 0.3 ? (0.3 - age) * 30 : 0);
  ctx.font = `700 26px ${FONT}`;
  const w = ctx.measureText(banner.title).width + 56;
  const h = banner.sub ? 84 : 54;
  panel(ctx, (VIEW_WIDTH - w) / 2, y, w, h, 0.9);
  text(ctx, banner.title, VIEW_WIDTH / 2, y + 34, 26, banner.color || '#ffd94d', 'center', FONT, '700');
  if (banner.sub) text(ctx, banner.sub, VIEW_WIDTH / 2, y + 66, 14, '#eaf6ff', 'center', MONO);
  ctx.restore();
}

export function drawTitleScreen(ctx, game) {
  ctx.fillStyle = 'rgba(3, 6, 15, 0.38)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  text(ctx, GAME_TITLE, VIEW_WIDTH / 2, 190, 64, '#7fe7ff', 'center', FONT, '800');
  text(ctx, GAME_SUBTITLE, VIEW_WIDTH / 2, 226, 20, '#eaf6ff', 'center', FONT);
  // Thin gold rule under the subtitle.
  ctx.strokeStyle = 'rgba(255, 217, 77, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(VIEW_WIDTH / 2 - 190, 242);
  ctx.lineTo(VIEW_WIDTH / 2 + 190, 242);
  ctx.stroke();
  // Objective card.
  panel(ctx, VIEW_WIDTH / 2 - 360, 260, 720, 150, 0.85);
  text(ctx, '✦  THE MISSION  ✦', VIEW_WIDTH / 2, 288, 14, '#ffd94d', 'center', MONO, '700');
  SECTOR_LORE.forEach((line, i) => {
    text(ctx, line, VIEW_WIDTH / 2, 316 + i * 24, 14.5, '#eaf6ff', 'center', FONT);
  });
  text(ctx, 'Chart the whole sector and recover all 3 beacon fragments.', VIEW_WIDTH / 2, 388, 14.5, '#8fd0a8', 'center', FONT, '700');
  text(ctx, '▶  PRESS ENTER TO LAUNCH', VIEW_WIDTH / 2, 470, 22, Math.sin(game.time * 4) > -0.2 ? '#ffd94d' : '#b8860b', 'center', MONO, '700');
  text(ctx, 'WASD / arrows — thrust    E — scan pulse    F — dock & harvest    Click a planet — autopilot', VIEW_WIDTH / 2, 520, 14, '#9fb4c4', 'center', MONO);
  text(ctx, '1 / 2 / 3 — buy upgrades at a station    R — rescue when stranded    Esc — pause', VIEW_WIDTH / 2, 546, 14, '#9fb4c4', 'center', MONO);
  text(ctx, 'Seed 1 · the sector is the same every run', VIEW_WIDTH / 2, 600, 12, '#6f8aa0', 'center', MONO);
}

export function drawVictoryScreen(ctx, game) {
  ctx.fillStyle = 'rgba(3, 6, 15, 0.62)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  panel(ctx, VIEW_WIDTH / 2 - 360, 150, 720, 380, 0.92);
  text(ctx, '★  SECTOR FULLY CHARTED  ★', VIEW_WIDTH / 2, 210, 32, '#ffd94d', 'center', FONT, '800');
  text(ctx, 'The Veridia beacon chain is lit again.', VIEW_WIDTH / 2, 246, 17, '#eaf6ff', 'center', FONT);
  const s = game.state;
  const rows = [
    ['Charted', '100% of the sector'],
    ['Beacon fragments', `${s.fragments} / ${FRAGMENT_COUNT} recovered`],
    ['Discoveries logged', `${game.log.totalFound}`],
    ['Helium-3', `${s.resources.helium}`],
    ['Minerals', `${s.resources.mineral}`],
    ['Relics', `${s.resources.relic}`],
    ['Credits earned', `${s.credits} CR`],
    ['Time in sector', game.elapsedText()],
  ];
  rows.forEach(([k, v], i) => {
    const y = 288 + i * 26;
    text(ctx, k, VIEW_WIDTH / 2 - 260, y, 15, '#9fb4c4', 'left', MONO);
    text(ctx, v, VIEW_WIDTH / 2 + 260, y, 15, '#eaf6ff', 'right', MONO, '700');
  });
  text(ctx, 'Press R to fly the sector again', VIEW_WIDTH / 2, 512, 15, '#ffd94d', 'center', MONO, '700');
}

export function drawPauseScreen(ctx, game) {
  ctx.fillStyle = 'rgba(3, 6, 15, 0.6)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  text(ctx, 'PAUSED', VIEW_WIDTH / 2, 340, 44, '#7fe7ff', 'center', FONT, '800');
  text(ctx, 'Esc — resume    R — restart run    M — mute sound', VIEW_WIDTH / 2, 390, 15, '#eaf6ff', 'center', MONO);
}

export function drawDockedPanel(ctx, game) {
  const body = game.dockedBody;
  if (!body) return;
  const isStation = body.kind === 'station';
  ctx.fillStyle = 'rgba(3, 6, 15, 0.45)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  const pw = 620;
  const px = (VIEW_WIDTH - pw) / 2;
  const py = 120;
  const ph = isStation ? 430 : 330;
  panel(ctx, px, py, pw, ph, 0.94);
  text(ctx, body.name.toUpperCase(), VIEW_WIDTH / 2, py + 40, 26, '#7fe7ff', 'center', FONT, '800');
  text(ctx, body.blurb, VIEW_WIDTH / 2, py + 66, 14, '#cfe8f5', 'center', FONT);

  if (!isStation && body.resource && !body.harvested) {
    const kind = RESOURCE_KINDS[body.resource.kind];
    text(ctx, `Survey reads: ${body.resource.amount} ${kind.label} · ${body.resource.credits} CR salvage`, VIEW_WIDTH / 2, py + 108, 15, kind.color, 'center', MONO, '700');
    drawButton(ctx, game, 'harvest', VIEW_WIDTH / 2 - 130, py + 132, 260, 44, '⛏  HARVEST SITE  (F)');
  } else if (!isStation && body.harvested) {
    text(ctx, 'This site is harvested — its stores are aboard your ship.', VIEW_WIDTH / 2, py + 108, 14, '#9fb4c4', 'center', FONT);
  }

  if (isStation) {
    text(ctx, 'Your credits: ' + game.state.credits + ' CR', VIEW_WIDTH / 2, py + 90, 13, '#ffd94d', 'center', MONO);
    text(ctx, '— STATION SERVICES —', VIEW_WIDTH / 2, py + 118, 14, '#ffd94d', 'center', MONO, '700');
    // Refuel button.
    const canRefuel = game.state.fuel < game.state.fuelMax && game.state.credits >= REFUEL_COST;
    drawButton(ctx, game, 'refuel', VIEW_WIDTH / 2 - 220, py + 136, 440, 40,
      `REFUEL TO FULL — ${REFUEL_COST} CR`, canRefuel ? null : '#5a6a7a');
    text(ctx, '— UPGRADES —', VIEW_WIDTH / 2, py + 210, 14, '#ffd94d', 'center', MONO, '700');
    UPGRADES.forEach((u, i) => {
      const owned = game.state.upgrades[u.id];
      const y = py + 228 + i * 52;
      const afford = game.state.credits >= u.cost;
      const label = owned ? `${u.name} — INSTALLED ✓` : `${u.key}. ${u.name} — ${u.blurb} — ${u.cost} CR`;
      drawButton(ctx, game, `buy:${u.id}`, VIEW_WIDTH / 2 - 220, y, 440, 42, label,
        owned ? '#5a6a7a' : afford ? null : '#8a4a3a');
    });
  }

  const btnY = py + ph - 58;
  drawButton(ctx, game, 'undock', VIEW_WIDTH / 2 - 110, btnY, 220, 42, 'UNDOCK  (F)');
}

function drawButton(ctx, game, id, x, y, w, h, label, disabledColor = null) {
  const hover = game.input.mouse.inside
    && game.input.mouse.x >= x && game.input.mouse.x <= x + w
    && game.input.mouse.y >= y && game.input.mouse.y <= y + h;
  const disabled = disabledColor !== null;
  ctx.fillStyle = disabled ? 'rgba(60, 70, 90, 0.7)' : hover ? 'rgba(127, 231, 255, 0.28)' : 'rgba(127, 231, 255, 0.14)';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = disabled ? 'rgba(255,255,255,0.15)' : 'rgba(127, 231, 255, 0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 5, 14, disabled ? disabledColor : '#eaf6ff', 'center', MONO, '700');
  if (!game.buttons) game.buttons = {};
  game.buttons[id] = { x, y, w, h, disabled };
}
